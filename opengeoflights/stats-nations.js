// OpenGeoFlights · Stats — "Nations".
// Filters: Country = the nation itself · Alliance / Airline restrict the routes counted · Destinations = domestic / international.
// Without an airline or alliance filter, the links listed in airports.json are counted too.
Stats.register({
  id:'nations',
  title:'Nations',
  description:'Airports, airlines and routes of each country. A route is an airport pair, counted once; international routes count for both countries.',

  sort:{key:'routes',dir:-1},
  top:25,

  columns:[
    {key:'name',   label:'Nation',          get:r=>r.name.toLowerCase(), text:true},
    {key:'airports',label:'Airports',       get:r=>r.airports, num:true},
    {key:'served', label:'With routes',     get:r=>r.served, num:true},
    {key:'airlines',label:'Home airlines',  get:r=>r.home, num:true},
    {key:'routes', label:'Routes',          get:r=>r.routes, num:true},
    {key:'dom',    label:'Domestic',        get:r=>r.dom, num:true},
    {key:'intl',   label:'Int\'l',          get:r=>r.intl, num:true},
    {key:'links',  label:'Countries linked',get:r=>r.links, num:true},
    {key:'top',    label:'Top airport',     get:r=>r.topDeg, num:true}
  ],

  build(ctx){
    const d=ctx.data,f=ctx.filters,useRoutes=!!(f.alliance||f.airline);
    const pairs=new Map(),airlinesAt=new Map();
    const addPair=(o,dd,akey)=>{
      const A=d.byRef.get(o),B=d.byRef.get(dd),same=A.ckey===B.ckey;
      if(f.scope==='domestic'&&!same)return;
      if(f.scope==='international'&&same)return;
      const pk=o<dd?o+'-'+dd:dd+'-'+o;
      if(!pairs.has(pk))pairs.set(pk,{a:A,b:B,same});
      if(akey)for(const c of [A.country,B.country]){
        if(!airlinesAt.has(c))airlinesAt.set(c,new Set());
        airlinesAt.get(c).add(akey);
      }
    };
    if(!useRoutes)for(const [ref,set] of d.adj)for(const o of set)if(ref<o)addPair(ref,o,null);
    for(const r of d.routes){
      const al=d.airlines.get(r.akey);
      if(f.airline&&r.akey!==f.airline)continue;
      if(f.alliance&&al.alliance!==f.alliance)continue;
      addPair(r.o,r.d,r.akey);
    }

    const nations=new Map();
    const get=c=>{
      if(!nations.has(c))nations.set(c,{name:c,airports:0,ports:new Map(),dom:new Set(),intl:new Set(),links:new Set(),home:new Set()});
      return nations.get(c);
    };
    for(const a of d.airports)if(a.country)get(a.country).airports++;
    for(const [pk,p] of pairs){
      const A=get(p.a.country),B=get(p.b.country);
      for(const [x,ap,other] of [[A,p.a,p.b],[B,p.b,p.a]]){
        if(!x.ports.has(ap.ref))x.ports.set(ap.ref,new Set());
        x.ports.get(ap.ref).add(other.ref);
        if(p.same)x.dom.add(pk);else{x.intl.add(pk);x.links.add(other.country);}
      }
    }
    for(const al of d.airlines.values()){
      const c=ctx.lastPart(al.country);
      if(c&&nations.has(c)&&(airlinesAt.get(c)||new Set()).has(al.key))nations.get(c).home.add(al.key);
    }

    const q=(f.q||'').trim().toLowerCase();
    const rows=[];
    for(const n of nations.values()){
      if(f.country&&n.name!==f.country)continue;
      if(q&&!n.name.toLowerCase().includes(q))continue;
      if(!n.ports.size)continue;
      let top='',topDeg=0;
      for(const [ref,set] of n.ports)if(set.size>topDeg||(set.size===topDeg&&ref<top)){top=ref;topDeg=set.size;}
      rows.push({name:n.name,airports:n.airports,served:n.ports.size,home:n.home.size,
        routes:n.dom.size+n.intl.size,dom:n.dom.size,intl:n.intl.size,links:n.links.size,top,topDeg});
    }
    return rows;
  },

  render(ctx,el){
    const self=this,esc=ctx.esc;
    const rows=self.build(ctx);
    const col=self.columns.find(c=>c.key===self.sort.key)||self.columns[4];
    const dir=self.sort.dir;
    rows.sort((a,b)=>{
      const x=col.get(a),y=col.get(b);
      const c=typeof x==='string'?x.localeCompare(y):x-y;
      return c*dir||b.routes-a.routes||a.name.localeCompare(b.name);
    });
    const shown=self.top>0?rows.slice(0,self.top):rows;
    const max=Math.max(1,...shown.map(r=>r.routes));
    const by=k=>[...rows].sort((a,b)=>b[k]-a[k]||a.name.localeCompare(b.name))[0];
    const card=(k,v,s)=>`<div class="card"><div class="k">${esc(k)}</div><div class="v">${v}</div><div class="s">${s||'&nbsp;'}</div></div>`;
    const cards=rows.length
      ?card('Nations',rows.length,'with routes in the selection')+
       card('Most routes',ctx.flag(by('routes').name)+esc(by('routes').name),by('routes').routes+' routes')+
       card('Most international',ctx.flag(by('intl').name)+esc(by('intl').name),by('intl').intl+' int\'l routes')+
       card('Best connected',ctx.flag(by('links').name)+esc(by('links').name),by('links').links+' countries linked')
      :'';

    const head=self.columns.map(c=>{
      const on=c.key===self.sort.key;
      return `<th class="${c.num?'num':''}${on?' sorted':''}" data-key="${c.key}">${esc(c.label)}${on?(dir<0?' ▼':' ▲'):''}</th>`;
    }).join('');

    const body=shown.map((r,n)=>{
      const ap=ctx.data.byRef.get(r.top);
      return `<tr>
        <td class="rank">${n+1}</td>
        <td class="ap"><div class="ap-box">${ctx.flag(r.name)}<b>${esc(r.name)}</b></div></td>
        <td class="num">${r.airports}</td>
        <td class="num">${r.served}</td>
        <td class="num">${r.home||'—'}</td>
        <td class="num bar-cell"><span class="bar" style="width:${Math.round(r.routes/max*110)}px"></span>${r.routes}</td>
        <td class="num">${r.dom}</td>
        <td class="num">${r.intl}</td>
        <td class="num">${r.links}</td>
        <td>${ap?`<b>${esc(r.top)}</b> ${esc(ap.name)} <span class="muted">${r.topDeg}</span>`:'—'}</td>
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
         :'<div class="empty">No nations match these filters.</div>'}</div>
       <p class="muted">${shown.length} of ${rows.length} nations shown.</p>`;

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
