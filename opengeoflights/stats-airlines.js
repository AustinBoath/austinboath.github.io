// OpenGeoFlights · Stats — "Airlines".
// Same pattern as stats-airports.js: register an id, a title and a render(ctx, el).
// Filters: Country = airline's home country · Alliance / Airline as usual · Destinations = domestic / international routes.
Stats.register({
  id:'airlines',
  title:'Airlines',
  description:'Network size, reach and main hub of every airline. "Country" filters by the airline\'s home country; "Destinations" counts only domestic or international routes.',

  sort:{key:'routes',dir:-1},
  top:25,

  columns:[
    {key:'name',   label:'Airline',        get:r=>r.al.name.toLowerCase(), text:true},
    {key:'country',label:'Country',        get:r=>r.al.country.toLowerCase(), text:true},
    {key:'alliance',label:'Alliance',      get:r=>r.allianceName.toLowerCase(), text:true},
    {key:'routes', label:'Routes',         get:r=>r.routes, num:true},
    {key:'airports',label:'Airports',      get:r=>r.airports, num:true},
    {key:'countries',label:'Countries',    get:r=>r.countries, num:true},
    {key:'dom',    label:'Domestic',       get:r=>r.dom, num:true},
    {key:'intl',   label:'Int\'l',         get:r=>r.intl, num:true},
    {key:'avg',    label:'Avg km',         get:r=>r.avg, num:true},
    {key:'longest',label:'Longest route',  get:r=>r.longest, num:true},
    {key:'hub',    label:'Main hub',       get:r=>r.hubDeg, num:true}
  ],

  build(ctx){
    const d=ctx.data,f=ctx.filters,rad=Math.PI/180;
    const km=(a,b)=>{
      const x=Math.sin((b.lat-a.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lon-a.lon)*rad/2)**2;
      return 2*6371*Math.asin(Math.sqrt(x));
    };
    const per=new Map();
    for(const r of d.routes){
      const al=d.airlines.get(r.akey);
      if(f.airline&&r.akey!==f.airline)continue;
      if(f.alliance&&al.alliance!==f.alliance)continue;
      if(f.country&&ctx.lastPart(al.country)!==f.country)continue;
      const A=d.byRef.get(r.o),B=d.byRef.get(r.d);
      const same=A.ckey===B.ckey;
      if(f.scope==='domestic'&&!same)continue;
      if(f.scope==='international'&&same)continue;
      if(!per.has(r.akey))per.set(r.akey,{al,pairs:new Map()});
      const pk=[r.o,r.d].sort().join('-');
      const dist=Math.round(r.km||km(A,B));
      per.get(r.akey).pairs.set(pk,{o:r.o<r.d?r.o:r.d,d:r.o<r.d?r.d:r.o,dist,same});
    }
    const q=(f.q||'').trim().toLowerCase();
    const rows=[];
    for(const {al,pairs} of per.values()){
      if(q&&!`${al.code} ${al.name} ${al.country}`.toLowerCase().includes(q))continue;
      const list=[...pairs.values()];
      const ports=new Map();
      for(const p of list){
        for(const c of [p.o,p.d])ports.set(c,(ports.get(c)||0)+1);
      }
      let hub='',hubDeg=0;
      for(const [c,n] of ports)if(n>hubDeg||(n===hubDeg&&c<hub)){hub=c;hubDeg=n;}
      const far=list.reduce((m,p)=>p.dist>m.dist?p:m,list[0]);
      rows.push({
        al,allianceName:d.allianceName(al.alliance)||'',
        routes:list.length,airports:ports.size,
        countries:new Set([...ports.keys()].map(c=>d.byRef.get(c).ckey)).size,
        dom:list.filter(p=>p.same).length,intl:list.filter(p=>!p.same).length,
        avg:Math.round(list.reduce((s,p)=>s+p.dist,0)/list.length),
        longest:far.dist,longestPair:far.o+'–'+far.d,hub,hubDeg
      });
    }
    return rows;
  },

  render(ctx,el){
    const self=this,esc=ctx.esc;
    const logo=a=>typeof logoHtml==='function'?logoHtml({code:a.code,carrier:a.name}):'';
    const rows=self.build(ctx);
    const col=self.columns.find(c=>c.key===self.sort.key)||self.columns[3];
    const dir=self.sort.dir;
    rows.sort((a,b)=>{
      const x=col.get(a),y=col.get(b);
      const c=typeof x==='string'?x.localeCompare(y):x-y;
      return c*dir||b.routes-a.routes||a.al.code.localeCompare(b.al.code);
    });

    const shown=self.top>0?rows.slice(0,self.top):rows;
    const max=Math.max(1,...shown.map(r=>r.routes));
    const by=k=>[...rows].sort((a,b)=>b[k]-a[k]||a.al.code.localeCompare(b.al.code))[0];
    const card=(k,v,s)=>`<div class="card"><div class="k">${esc(k)}</div><div class="v">${v}</div><div class="s">${s||'&nbsp;'}</div></div>`;
    const cards=rows.length
      ?card('Airlines',rows.length,'in the current selection')+
       card('Largest network',esc(by('routes').al.code),esc(by('routes').al.name)+' · '+by('routes').routes+' routes')+
       card('Widest reach',esc(by('countries').al.code),esc(by('countries').al.name)+' · '+by('countries').countries+' countries')+
       card('Longest route',by('longest').longest+' km',esc(by('longest').al.code)+' · '+esc(by('longest').longestPair))
      :'';

    const head=self.columns.map(c=>{
      const on=c.key===self.sort.key;
      return `<th class="${c.num?'num':''}${on?' sorted':''}" data-key="${c.key}">${esc(c.label)}${on?(dir<0?' ▼':' ▲'):''}</th>`;
    }).join('');

    const body=shown.map((r,n)=>{
      const al=r.al,hubAp=ctx.data.byRef.get(r.hub);
      return `<tr>
        <td class="rank">${n+1}</td>
        <td class="ap"><div class="ap-box"><span class="cat" style="background:${esc(al.color||'#555')}"></span>${logo(al)}<b>${esc(al.code)}</b>${esc(al.name)}</div></td>
        <td>${ctx.flag(al.country)}${esc(ctx.lastPart(al.country))}</td>
        <td>${r.allianceName?allianceTag(r.allianceName):'<span class="muted">—</span>'}</td>
        <td class="num bar-cell"><span class="bar" style="width:${Math.round(r.routes/max*110)}px;background:${esc(al.color||'#2980b9')}"></span>${r.routes}</td>
        <td class="num">${r.airports}</td>
        <td class="num">${r.countries}</td>
        <td class="num">${r.dom}</td>
        <td class="num">${r.intl}</td>
        <td class="num">${r.avg}</td>
        <td class="num" title="${esc(r.longestPair)}">${r.longest} km</td>
        <td>${hubAp?ctx.flag(hubAp.country):''}<b>${esc(r.hub)}</b> <span class="muted">${r.hubDeg} routes</span></td>
      </tr>`;
    }).join('');

    el.innerHTML=
      `<div class="stat-head">
         <div><h2>${esc(self.title)}</h2><p class="muted">${esc(self.description)}</p></div>
         <label class="muted">Show
           <select id="topN">${[10,25,50,100,0].map(n=>`<option value="${n}"${n===self.top?' selected':''}>${n?'Top '+n:'All'}</option>`).join('')}</select>
         </label>
       </div>
       <div class="cards">${cards}</div>
       <div class="table-wrap">${rows.length
         ?`<table class="stats"><thead><tr><th>#</th>${head}</tr></thead><tbody>${body}</tbody></table>`
         :'<div class="empty">No airlines match these filters.</div>'}</div>
       <p class="muted">${shown.length} of ${rows.length} airlines shown. A route is one airport pair, counted once for both directions.</p>`;

    el.querySelectorAll('th[data-key]').forEach(th=>th.onclick=()=>{
      const c=self.columns.find(x=>x.key===th.dataset.key);
      if(self.sort.key===c.key)self.sort.dir*=-1;
      else self.sort={key:c.key,dir:c.text?1:-1};
      ctx.Stats.refresh();
    });
    const sel=el.querySelector('#topN');
    if(sel)sel.onchange=()=>{self.top=+sel.value;ctx.Stats.refresh();};
  }
});
