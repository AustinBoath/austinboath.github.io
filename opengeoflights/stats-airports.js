// OpenGeoFlights · Stats — "Most connected airports".
// Template for new statistics: register one object with an id, a title and a render(ctx, el) function.
// ctx.filters = current shared filters · ctx.compute(filters) = per-airport rows · ctx.data = raw data.
Stats.register({
  id:'airports',
  title:'Most connected airports',
  description:'Ranked by direct destinations. Use the filters to rank by alliance, airline, country or domestic / international links.',

  sort:{key:'dest',dir:-1},
  top:25,

  columns:[
    {key:'ap',   label:'Airport',      get:r=>r.ap.name.toLowerCase(), text:true},
    {key:'ctry', label:'Country',      get:r=>r.ap.country.toLowerCase(), text:true},
    {key:'type', label:'Category',     get:r=>({global:4,international:3,regional:2}[r.ap.type]||1), text:true},
    {key:'dest', label:'Destinations', get:r=>r.dest, num:true},
    {key:'dom',  label:'Domestic',     get:r=>r.dom, num:true},
    {key:'intl', label:'Int\'l',       get:r=>r.intl, num:true},
    {key:'airlines',label:'Airlines',  get:r=>r.airlines, num:true},
    {key:'pairs',label:'Airline routes',get:r=>r.pairs, num:true}
  ],

  render(ctx,el){
    const self=this,esc=ctx.esc;
    const rows=ctx.compute(ctx.filters);
    const col=self.columns.find(c=>c.key===self.sort.key)||self.columns[3];
    const dir=self.sort.dir;
    rows.sort((a,b)=>{
      const x=col.get(a),y=col.get(b);
      const c=typeof x==='string'?x.localeCompare(y):x-y;
      return c*dir||b.dest-a.dest||a.ap.ref.localeCompare(b.ap.ref);
    });

    const shown=self.top>0?rows.slice(0,self.top):rows;
    const max=Math.max(1,...shown.map(r=>r.dest));
    const best=[...rows].sort((a,b)=>b.dest-a.dest||a.ap.ref.localeCompare(b.ap.ref))[0];
    const avg=rows.length?rows.reduce((s,r)=>s+r.dest,0)/rows.length:0;
    const intlLeader=[...rows].sort((a,b)=>b.intl-a.intl)[0];

    const card=(k,v,s)=>`<div class="card"><div class="k">${esc(k)}</div><div class="v">${v}</div><div class="s">${s||'&nbsp;'}</div></div>`;
    const cards=rows.length
      ?card('Airports with routes',rows.length,'in the current selection')+
       card('Most connected',esc(best.ap.ref),ctx.flag(best.ap.country)+esc(best.ap.name)+' · '+best.dest)+
       card('Average destinations',avg.toFixed(1),'per airport')+
       card('Most international',esc(intlLeader.ap.ref),esc(intlLeader.ap.name)+' · '+intlLeader.intl+' int\'l')
      :'';

    const head=self.columns.map(c=>{
      const on=c.key===self.sort.key;
      return `<th class="${c.num?'num':''}${on?' sorted':''}" data-key="${c.key}">${esc(c.label)}${on?(dir<0?' ▼':' ▲'):''}</th>`;
    }).join('');

    const body=shown.map((r,n)=>{
      const a=r.ap;
      return `<tr>
        <td class="rank">${n+1}</td>
        <td class="ap"><div class="ap-box">${ctx.flag(a.country)}<b>${esc(a.ref)}</b>${esc(a.name)}<div class="muted">${esc(a.serves)}</div></div></td>
        <td>${esc(a.country)}</td>
        <td><span class="cat" style="background:${ctx.Stats.typeColor(a.type)}"></span>${esc(ctx.Stats.typeLabel(a.type))}</td>
        <td class="num bar-cell"><span class="bar" style="width:${Math.round(r.dest/max*110)}px"></span>${r.dest}</td>
        <td class="num">${r.dom}</td>
        <td class="num">${r.intl}</td>
        <td class="num">${r.airlines||'—'}</td>
        <td class="num">${r.pairs||'—'}</td>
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
         :'<div class="empty">No airports match these filters.</div>'}</div>
       <p class="muted">${shown.length} of ${rows.length} airports shown.</p>`;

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
