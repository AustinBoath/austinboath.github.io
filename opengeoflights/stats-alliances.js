// OpenGeoFlights · Stats — "Alliances".
// Filters: Country = airline's home country · Alliance / Airline · Destinations = domestic / international routes.
Stats.register({
  id:'alliances',
  title:'Alliances',
  description:'Network of each alliance, built from its member airlines. Routes are airport pairs, counted once even if several members fly them. Airlines outside any alliance are grouped separately.',

  sort:{key:'routes',dir:-1},

  columns:[
    {key:'name',   label:'Alliance',     get:r=>r.name.toLowerCase(), text:true},
    {key:'members',label:'Airlines',     get:r=>r.members, num:true},
    {key:'routes', label:'Routes',       get:r=>r.routes, num:true},
    {key:'airports',label:'Airports',    get:r=>r.airports, num:true},
    {key:'countries',label:'Countries',  get:r=>r.countries, num:true},
    {key:'dom',    label:'Domestic',     get:r=>r.dom, num:true},
    {key:'intl',   label:'Int\'l',       get:r=>r.intl, num:true},
    {key:'share',  label:'Int\'l share', get:r=>r.share, num:true},
    {key:'longest',label:'Longest route',get:r=>r.longest, num:true},
    {key:'hub',    label:'Main hub',     get:r=>r.hubDeg, num:true}
  ],

  build(ctx){
    const d=ctx.data,f=ctx.filters,rad=Math.PI/180;
    const km=(a,b)=>{
      const x=Math.sin((b.lat-a.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lon-a.lon)*rad/2)**2;
      return 2*6371*Math.asin(Math.sqrt(x));
    };
    const groups=new Map();
    for(const r of d.routes){
      const al=d.airlines.get(r.akey);
      if(f.airline&&r.akey!==f.airline)continue;
      if(f.alliance&&al.alliance!==f.alliance)continue;
      if(f.country&&ctx.lastPart(al.country)!==f.country)continue;
      const A=d.byRef.get(r.o),B=d.byRef.get(r.d),same=A.ckey===B.ckey;
      if(f.scope==='domestic'&&!same)continue;
      if(f.scope==='international'&&same)continue;
      const id=al.alliance||'';
      if(!groups.has(id))groups.set(id,{id,airlines:new Set(),pairs:new Map()});
      const g=groups.get(id);
      g.airlines.add(r.akey);
      const pk=[r.o,r.d].sort().join('-');
      if(!g.pairs.has(pk))g.pairs.set(pk,{o:r.o<r.d?r.o:r.d,d:r.o<r.d?r.d:r.o,dist:Math.round(r.km||km(A,B)),same});
    }
    const q=(f.q||'').trim().toLowerCase();
    const rows=[];
    for(const g of groups.values()){
      const name=g.id?(d.allianceName(g.id)||g.id):'No alliance';
      if(q&&!name.toLowerCase().includes(q))continue;
      const list=[...g.pairs.values()],ports=new Map();
      for(const p of list)for(const c of [p.o,p.d])ports.set(c,(ports.get(c)||0)+1);
      let hub='',hubDeg=0;
      for(const [c,n] of ports)if(n>hubDeg||(n===hubDeg&&c<hub)){hub=c;hubDeg=n;}
      const far=list.reduce((m,p)=>p.dist>m.dist?p:m,list[0]);
      const dom=list.filter(p=>p.same).length;
      const logo=(typeof alliances!=='undefined'&&alliances&&g.id&&alliances[g.id])?alliances[g.id].logo||'':'';
      rows.push({id:g.id,name,logo,none:!g.id,members:g.airlines.size,routes:list.length,airports:ports.size,
        countries:new Set([...ports.keys()].map(c=>d.byRef.get(c).ckey)).size,
        dom,intl:list.length-dom,share:Math.round((list.length-dom)/list.length*100),
        longest:far.dist,longestPair:far.o+'–'+far.d,hub,hubDeg});
    }
    return rows;
  },

  render(ctx,el){
    const self=this,esc=ctx.esc;
    const rows=self.build(ctx);
    const col=self.columns.find(c=>c.key===self.sort.key)||self.columns[2];
    const dir=self.sort.dir;
    rows.sort((a,b)=>{
      const x=col.get(a),y=col.get(b);
      const c=typeof x==='string'?x.localeCompare(y):x-y;
      return c*dir||b.routes-a.routes||a.name.localeCompare(b.name);
    });

    const max=Math.max(1,...rows.map(r=>r.routes));
    const real=rows.filter(r=>!r.none);
    const by=(k,list=real)=>[...list].sort((a,b)=>b[k]-a[k]||a.name.localeCompare(b.name))[0];
    const card=(k,v,s)=>`<div class="card"><div class="k">${esc(k)}</div><div class="v">${v}</div><div class="s">${s||'&nbsp;'}</div></div>`;
    const cards=real.length
      ?card('Alliances',real.length,'with routes in the selection')+
       card('Largest network',esc(by('routes').name),by('routes').routes+' routes')+
       card('Widest reach',esc(by('countries').name),by('countries').countries+' countries')+
       card('Most international',esc(by('share').name),by('share').share+'% int\'l routes')
      :'';

    const head=self.columns.map(c=>{
      const on=c.key===self.sort.key;
      return `<th class="${c.num?'num':''}${on?' sorted':''}" data-key="${c.key}">${esc(c.label)}${on?(dir<0?' ▼':' ▲'):''}</th>`;
    }).join('');

    const body=rows.map((r,n)=>{
      const hubAp=ctx.data.byRef.get(r.hub);
      const logo=r.logo?`<img class="al-logo" src="${esc(r.logo)}" alt="" onerror="this.remove()">`:'';
      return `<tr${r.none?' style="color:#667"':''}>
        <td class="rank">${n+1}</td>
        <td class="ap"><div class="ap-box">${logo}<b>${esc(r.name)}</b></div></td>
        <td class="num">${r.members}</td>
        <td class="num bar-cell"><span class="bar" style="width:${Math.round(r.routes/max*110)}px"></span>${r.routes}</td>
        <td class="num">${r.airports}</td>
        <td class="num">${r.countries}</td>
        <td class="num">${r.dom}</td>
        <td class="num">${r.intl}</td>
        <td class="num">${r.share}%</td>
        <td class="num" title="${esc(r.longestPair)}">${r.longest} km</td>
        <td>${hubAp?ctx.flag(hubAp.country):''}<b>${esc(r.hub)}</b> <span class="muted">${r.hubDeg} routes</span></td>
      </tr>`;
    }).join('');

    el.innerHTML=
      `<div class="stat-head"><div><h2>${esc(self.title)}</h2><p class="muted">${esc(self.description)}</p></div></div>
       <div class="cards">${cards}</div>
       <div class="table-wrap">${rows.length
         ?`<table class="stats"><thead><tr><th>#</th>${head}</tr></thead><tbody>${body}</tbody></table>`
         :'<div class="empty">No alliances match these filters.</div>'}</div>`;

    el.querySelectorAll('th[data-key]').forEach(th=>th.onclick=()=>{
      const c=self.columns.find(x=>x.key===th.dataset.key);
      if(self.sort.key===c.key)self.sort.dir*=-1;
      else self.sort={key:c.key,dir:c.text?1:-1};
      ctx.Stats.refresh();
    });
  }
});
