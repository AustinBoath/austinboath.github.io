// OpenGeoFlights · Stats — core.
// Loads the data once, owns the shared filters and the tabs, and gives every statistic
// (one stats-xxx.js file each) a ready-made "ctx" to work with.
//
// ADD A NEW STATISTIC:
//   1. create stats-xxx.js with  Stats.register({id,title,description,render(ctx,el){...}});
//   2. add <script src="stats-xxx.js"></script> to stats.html (after stats.js).
// Nothing in this file needs to change.
(function(){
'use strict';

const DATA_BASE='data/latest/';

const TYPE_LABEL={global:'Global hub',international:'International',regional:'Regional'};
const TYPE_COLOR={global:'#c0392b',international:'#e67e22',regional:'#2980b9'};
const OTHER_COLOR='#7f8c8d';

const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const lastPart=s=>String(s||'').split(',').pop().trim();
const flag=c=>typeof flagHtml==='function'?flagHtml(c):'';

const DEFAULT_FILTERS={country:'',alliance:'',airline:'',scope:'all',type:'',q:''};

const Stats={
  modules:[],
  data:null,
  filters:{...DEFAULT_FILTERS},
  current:null,
  esc,lastPart,flag,
  typeLabel:t=>TYPE_LABEL[t]||'Domestic / minor',
  typeColor:t=>TYPE_COLOR[t]||OTHER_COLOR
};
window.Stats=Stats;


// ---------- modules ----------

Stats.register=function(mod){
  Stats.modules.push(mod);
  if(Stats.data){renderTabs();if(!Stats.current)open(mod.id);}
};

function open(id){
  const mod=Stats.modules.find(m=>m.id===id)||Stats.modules[0];
  if(!mod)return;
  Stats.current=mod;
  history.replaceState(null,'',location.pathname+location.search+'#'+mod.id);
  renderTabs();
  renderView();
}

function renderTabs(){
  const nav=document.getElementById('tabs');
  nav.hidden=Stats.modules.length<2;
  nav.innerHTML=Stats.modules.map(m=>
    `<button type="button" data-id="${esc(m.id)}"${Stats.current&&Stats.current.id===m.id?' class="active"':''}>${esc(m.title)}</button>`
  ).join('');
  nav.querySelectorAll('button').forEach(b=>b.onclick=()=>open(b.dataset.id));
}

function renderView(){
  const el=document.getElementById('view');
  if(!Stats.current){el.innerHTML='';return;}
  el.innerHTML='';
  try{Stats.current.render(makeCtx(),el);}
  catch(e){console.error(e);el.innerHTML=`<p class="muted">Error in "${esc(Stats.current.title)}": ${esc(e.message)}</p>`;}
}
Stats.refresh=renderView;

function makeCtx(){
  return {data:Stats.data,filters:{...Stats.filters},compute:Stats.compute,Stats,esc,lastPart,flag};
}


// ---------- data ----------

async function getJson(name){
  const r=await fetch(DATA_BASE+name,{cache:'no-cache'});
  if(!r.ok)throw new Error(name+': HTTP '+r.status);
  return r.json();
}

Stats.setData=function(airportsRaw,routesRaw){
  const airports=airportsRaw.map((a,i)=>{
    const country=lastPart(a['is_in:country:wiki']||a['is_in:country']||'');
    return {
      i,ref:a.ref||'',name:a.name||'',serves:a.serves||'',lat:a.lat,lon:a.lon,
      type:a.type||'',runways:Array.isArray(a.runways)?a.runways.length:0,
      country,ckey:country,dest:Array.isArray(a.destinations)?a.destinations:[]
    };
  });
  const byRef=new Map(airports.map(a=>[a.ref,a]));

  // Undirected adjacency from airports.json (used when no airline filter is active).
  const adj=new Map();
  const link=(m,x,y)=>{if(!m.has(x))m.set(x,new Set());m.get(x).add(y);};
  for(const a of airports)for(const code of a.dest){
    if(code===a.ref||!byRef.has(code))continue;
    link(adj,a.ref,code);link(adj,code,a.ref);
  }

  const routes=(routesRaw||[]).map(rt=>({
    o:rt.origin_code,d:rt.dest_code,
    akey:(rt.airline_code||'')+'|'+(rt['airline_ogf:id']||''),
    acode:rt.airline_code||'',aname:rt.airline_name||'',acountry:rt.airline_country||'',
    color:rt.color||'',km:rt.distance_km
  })).filter(r=>byRef.has(r.o)&&byRef.has(r.d)&&r.o!==r.d);

  const airlines=new Map();
  for(const r of routes)if(!airlines.has(r.akey))airlines.set(r.akey,{key:r.akey,code:r.acode,name:r.aname,country:r.acountry,color:r.color});

  const allianceId=code=>(typeof allianceOf!=='undefined'&&allianceOf)?allianceOf[code]:undefined;
  const allianceName=id=>(typeof alliances!=='undefined'&&alliances&&alliances[id])?alliances[id].name:'';
  for(const al of airlines.values()){al.alliance=allianceId(al.code)||'';}

  Stats.data={airports,byRef,adj,routes,airlines,allianceName,
    countries:[...new Set(airports.map(a=>a.country).filter(Boolean))].sort((a,b)=>a.localeCompare(b)),
    alliances:[...new Set([...airlines.values()].map(a=>a.alliance).filter(Boolean))]
      .map(id=>({id,name:allianceName(id)||id})).sort((a,b)=>a.name.localeCompare(b.name))
  };
};


// ---------- shared computation ----------
// One row per airport, recomputed from the current filters.
//   dest      = distinct airports reachable nonstop
//   airlines  = distinct airlines serving it
//   pairs     = airline × destination combinations
//   dom/intl  = destinations in the same / another country

Stats.compute=function(f){
  const d=Stats.data;
  const useRoutes=!!(f.alliance||f.airline);
  const partners=new Map(),airl=new Map(),pairs=new Map();
  const add=(ref,other,akey)=>{
    const A=d.byRef.get(ref),B=d.byRef.get(other);
    if(f.scope==='domestic'&&A.ckey!==B.ckey)return;
    if(f.scope==='international'&&A.ckey===B.ckey)return;
    if(!partners.has(ref)){partners.set(ref,new Set());airl.set(ref,new Set());pairs.set(ref,new Set());}
    partners.get(ref).add(other);
    if(akey){airl.get(ref).add(akey);pairs.get(ref).add(akey+'>'+other);}
  };

  if(!useRoutes)for(const [ref,set] of d.adj)for(const other of set)add(ref,other,null);

  for(const r of d.routes){
    const al=d.airlines.get(r.akey);
    if(f.airline&&r.akey!==f.airline)continue;
    if(f.alliance&&al.alliance!==f.alliance)continue;
    add(r.o,r.d,r.akey);
    add(r.d,r.o,r.akey);
  }

  const q=(f.q||'').trim().toLowerCase();
  const rows=[];
  for(const a of d.airports){
    if(f.country&&a.country!==f.country)continue;
    if(f.type&&(a.type||'other')!==f.type)continue;
    if(q&&!(`${a.ref} ${a.name} ${a.serves} ${a.country}`.toLowerCase().includes(q)))continue;
    const p=partners.get(a.ref);
    if(!p||!p.size)continue;
    let dom=0;
    for(const o of p)if(d.byRef.get(o).ckey===a.ckey)dom++;
    rows.push({ap:a,dest:p.size,dom,intl:p.size-dom,airlines:airl.get(a.ref).size,pairs:pairs.get(a.ref).size});
  }
  return rows;
};


// ---------- filters ----------

function optionList(items,selected,allLabel){
  return `<option value="">${esc(allLabel)}</option>`+items.map(([v,l])=>
    `<option value="${esc(v)}"${v===selected?' selected':''}>${esc(l)}</option>`).join('');
}

function renderFilters(){
  const d=Stats.data,f=Stats.filters,box=document.getElementById('filters');
  const airlineItems=[...d.airlines.values()].sort((a,b)=>a.name.localeCompare(b.name)).map(a=>[a.key,`${a.name} (${a.code})`]);
  box.innerHTML=
   `<label>Search<input id="f-q" type="search" placeholder="Airport, code, city…" value="${esc(f.q)}"></label>
    <label>Country<select id="f-country">${optionList(d.countries.map(c=>[c,c]),f.country,'All countries')}</select></label>
    <label>Alliance<select id="f-alliance">${optionList(d.alliances.map(a=>[a.id,a.name]),f.alliance,'All alliances')}</select></label>
    <label>Airline<select id="f-airline">${optionList(airlineItems,f.airline,'All airlines')}</select></label>
    <label>Destinations<select id="f-scope">${optionList([['domestic','Domestic only'],['international','International only']],f.scope==='all'?'':f.scope,'All destinations')}</select></label>
    <label>Airport category<select id="f-type">${optionList([['global','Global hub'],['international','International'],['regional','Regional'],['other','Domestic / minor']],f.type,'All categories')}</select></label>
    <button type="button" id="f-reset">Reset</button>`;
  const bind=(id,key,ev)=>{
    document.getElementById(id).addEventListener(ev,e=>{
      let v=e.target.value;
      if(key==='scope'&&!v)v='all';
      Stats.filters[key]=v;
      // alliance and single airline filters would contradict each other
      if(key==='alliance'&&v){Stats.filters.airline='';document.getElementById('f-airline').value='';}
      if(key==='airline'&&v){Stats.filters.alliance='';document.getElementById('f-alliance').value='';}
      saveUrl();renderView();
    });
  };
  bind('f-q','q','input');bind('f-country','country','change');bind('f-alliance','alliance','change');
  bind('f-airline','airline','change');bind('f-scope','scope','change');bind('f-type','type','change');
  document.getElementById('f-reset').onclick=()=>{Stats.filters={...DEFAULT_FILTERS};saveUrl();renderFilters();renderView();};
}

function saveUrl(){
  const p=new URLSearchParams();
  for(const [k,v] of Object.entries(Stats.filters))if(v&&v!==DEFAULT_FILTERS[k])p.set(k,v);
  const s=p.toString();
  history.replaceState(null,'',location.pathname+(s?'?'+s:'')+location.hash);
}
function loadUrl(){
  const p=new URLSearchParams(location.search);
  for(const k of Object.keys(DEFAULT_FILTERS))if(p.has(k))Stats.filters[k]=p.get(k);
}


// ---------- start ----------

async function start(){
  const view=document.getElementById('view');
  try{
    const airports=await getJson('airports.json');
    let routes=[];
    try{routes=await getJson('airline_routes.json');}catch(e){console.warn('airline_routes.json unavailable',e);}
    Stats.setData(airports,routes);
    loadUrl();
    renderFilters();
    renderTabs();
    const wanted=location.hash.slice(1);
    if(Stats.modules.length)open(Stats.modules.some(m=>m.id===wanted)?wanted:Stats.modules[0].id);
  }catch(err){
    console.error(err);
    view.innerHTML=`<p class="muted">Data not available: ${esc(err.message)}</p>`;
  }
}
document.addEventListener('DOMContentLoaded',start);

})();
