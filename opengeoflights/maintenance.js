// OpenGeoFlights · Maintenance — database errors found by the Overpass checks.
// Source: data/latest/airline_routes_errors.json (copied there by the sync script);
// falls back to the live file when the local copy is missing.
//
// ADD A NEW ERROR TYPE: add one object to ERROR_TYPES (before "other"). Nothing else changes.
(function(){
'use strict';

const DATA_BASE='data/latest/';
const REMOTE='https://data.opengeofiction.net/utility/airline_routes_errors.json';

// First match wins. match(text) returns a regex match or null; fix(e,m) returns the suggested fix.
const ERROR_TYPES=[
  {id:'recip-dest',label:'Missing reciprocal (destination tag)',color:'#e67e22',
   re:/missing reciprocal:\s*([A-Z0-9]+) does not list ([A-Z0-9]+) in destination:([A-Z0-9]+)/i,
   target:(e,m)=>m[1],
   fix:(e,m)=>`On airport ${m[1]}, add ${m[2]} to the destination:${m[3]} tag.`},
  {id:'recip-airline',label:'Missing reciprocal (airline)',color:'#d35400',
   re:/missing reciprocal:\s*([A-Z0-9]+) does not list ([A-Z0-9]+) routes/i,
   target:(e,m)=>m[1],
   fix:(e,m)=>`On airport ${m[1]}, add airline ${m[2]} with a route to ${e.origin} (or remove ${m[2]} from ${e.origin}).`},
  {id:'unknown-dest',label:'Destination not found',color:'#c0392b',
   re:/destination airport ([A-Z0-9]+) not found/i,
   fix:(e,m)=>`${m[1]} is not an airport in the canonical list: correct the code on ${e.origin}, or add the airport.`},
  {id:'unknown-origin',label:'Origin not found',color:'#8e44ad',
   re:/origin airport ([A-Z0-9]+) not found/i,
   fix:(e,m)=>`${m[1]} is not an airport in the canonical list: correct the code or add the airport.`},
  {id:'other',label:'Other',color:'#7f8c8d',re:/[\s\S]*/,fix:()=>'Check the airport tags on the wiki.'}
];

const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const flag=c=>typeof flagHtml==='function'?flagHtml(c):'';
const lastPart=s=>String(s||'').split(',').pop().trim();

// ogf:permission of the airport that is MISSING the reciprocal tag (the one that would have to be edited)
// yes -> green: proceed · ask -> yellow: proceed only after the owner's OK · no -> red: stop
const PERMS={
  ok:{label:'OK',color:'#27ae60',fg:'#fff',hint:'You can proceed.'},
  ask:{label:'Ask first',color:'#f1c40f',fg:'#222',hint:'Proceed only after the owner has given the OK.'},
  stop:{label:'Stop',color:'#e74c3c',fg:'#fff',hint:'This airport only accepts flights decided by its owner.'},
  unknown:{label:'Unknown',color:'#95a5a6',fg:'#fff',hint:'Airport or ogf:permission tag not found: treat as "ask first".'},
  na:{label:'Not needed',color:'#dfe6e9',fg:'#445',hint:'The fix is on the origin airport.'}
};
function permOf(e){
  if(!e.target)return 'na';
  const a=M.airports.get(e.target);
  const p=a&&a.permission;
  return p==='yes'?'ok':p==='ask'?'ask':p==='no'?'stop':'unknown';
}
function fixText(e){
  const p=permOf(e);
  if(p==='stop')return `Do not edit ${e.target}: its owner only accepts flights they decide. Leave it, or remove the ${e.airline} route from ${e.origin}.`;
  if(p==='ask'||p==='unknown')return `Get the owner's OK for ${e.target} first. Then: ${e.fix}`;
  return e.fix;
}

function classify(e){
  const text=String(e.text||'');
  for(const t of ERROR_TYPES){const m=text.match(t.re);if(m)return {type:t,fix:t.fix(e,m),target:t.target?t.target(e,m):''};}
}

const M={ERROR_TYPES,PERMS,permOf,classify,errors:[],airports:new Map(),airlines:new Map(),
  filters:{type:'',perm:'',airline:'',airport:'',q:''},group:'none',limit:100};
window.Maintenance=M;


// ---------- data ----------

async function getJson(url,opt){
  const r=await fetch(url,{cache:'no-cache'});
  if(!r.ok)throw new Error(url+': HTTP '+r.status);
  return r.json();
}

function normalize(list){
  return list.map((e,i)=>{
    const c=classify(e);
    return {id:i,airline:e.airline||'',origin:e.origin||'',destination:e.destination||'',text:e.text||'',type:c.type,fix:c.fix,target:c.target};
  });
}

async function load(){
  let raw;
  try{raw=await getJson(DATA_BASE+'airline_routes_errors.json');}
  catch(e){console.warn('local copy unavailable, trying the live file',e);raw=await getJson(REMOTE);}
  M.errors=normalize(Array.isArray(raw)?raw:[]);
  try{
    for(const a of await getJson(DATA_BASE+'airports.json'))if(a.ref)M.airports.set(a.ref,{name:a.name||'',permission:String(a['ogf:permission']||'').toLowerCase(),country:lastPart(a['is_in:country:wiki']||a['is_in:country']||'')});
  }catch(e){console.warn('airports.json unavailable',e);}
  try{
    for(const r of await getJson(DATA_BASE+'airline_routes.json'))if(r.airline_code&&!M.airlines.has(r.airline_code))M.airlines.set(r.airline_code,r.airline_name||'');
  }catch(e){console.warn('airline_routes.json unavailable',e);}
}


// ---------- filtering ----------

function filtered(){
  const f=M.filters,q=f.q.trim().toLowerCase(),ap=f.airport.trim().toUpperCase();
  return M.errors.filter(e=>
    (!f.type||e.type.id===f.type)&&(!f.perm||permOf(e)===f.perm)&&
    (!f.airline||e.airline===f.airline)&&
    (!ap||e.origin===ap||e.destination===ap)&&
    (!q||`${e.airline} ${M.airlines.get(e.airline)||''} ${e.origin} ${e.destination} ${e.text}`.toLowerCase().includes(q)));
}

const apLabel=c=>{const a=M.airports.get(c);return `<span class="mono"><b>${esc(c)}</b></span>`+(a?`<span class="muted"> ${flag(a.country)}${esc(a.name)}</span>`:'');};
const alLabel=c=>`<b>${esc(c)}</b>`+(M.airlines.get(c)?` <span class="muted">${esc(M.airlines.get(c))}</span>`:'');
const permBadge=p=>`<span class="badge" title="${esc(PERMS[p].hint)}" style="background:${PERMS[p].color};color:${PERMS[p].fg}">${esc(PERMS[p].label)}</span>`;
const badge=t=>`<span class="badge" style="background:${t.color}">${esc(t.label)}</span>`;


// ---------- rendering ----------

function renderFilters(){
  const f=M.filters;
  const airlines=[...new Set(M.errors.map(e=>e.airline))].sort();
  document.getElementById('mFilters').innerHTML=
   `<label>Search<input id="m-q" type="search" placeholder="Text, airline, airport…" value="${esc(f.q)}"></label>
    <label>Type<select id="m-type"><option value="">All types</option>${ERROR_TYPES.filter(t=>M.errors.some(e=>e.type===t)).map(t=>`<option value="${t.id}"${f.type===t.id?' selected':''}>${esc(t.label)}</option>`).join('')}</select></label>
    <label>Permission<select id="m-perm"><option value="">All</option>${Object.entries(PERMS).map(([k,v])=>`<option value="${k}"${f.perm===k?' selected':''}>${esc(v.label)}</option>`).join('')}</select></label>
    <label>Airline<select id="m-airline"><option value="">All airlines</option>${airlines.map(a=>`<option value="${esc(a)}"${f.airline===a?' selected':''}>${esc(a)}${M.airlines.get(a)?' · '+esc(M.airlines.get(a)):''}</option>`).join('')}</select></label>
    <label>Airport code<input id="m-airport" placeholder="e.g. HST" value="${esc(f.airport)}" style="min-width:90px;max-width:110px"></label>
    <label>Group by<select id="m-group">${[['none','No grouping'],['airline','Airline'],['origin','Origin airport'],['destination','Destination airport'],['type','Error type'],['perm','Permission']].map(([v,l])=>`<option value="${v}"${M.group===v?' selected':''}>${l}</option>`).join('')}</select></label>
    <button type="button" id="m-reset">Reset</button>
    <button type="button" id="m-csv">Export CSV</button>`;
  const bind=(id,key,ev)=>document.getElementById(id).addEventListener(ev,e=>{M.filters[key]=e.target.value;saveUrl();renderView();});
  bind('m-q','q','input');bind('m-type','type','change');bind('m-perm','perm','change');bind('m-airline','airline','change');bind('m-airport','airport','input');
  document.getElementById('m-group').onchange=e=>{M.group=e.target.value;renderView();};
  document.getElementById('m-reset').onclick=()=>{M.filters={type:'',perm:'',airline:'',airport:'',q:''};M.group='none';saveUrl();renderFilters();renderView();};
  document.getElementById('m-csv').onclick=exportCsv;
}

function renderView(){
  const rows=filtered(),el=document.getElementById('mView');
  const countBy=k=>{const m=new Map();for(const e of rows)m.set(k(e),(m.get(k(e))||0)+1);return m;};

  const byType=new Map(ERROR_TYPES.map(t=>[t.id,0]));
  for(const e of M.errors)byType.set(e.type.id,byType.get(e.type.id)+1);
  const chips=ERROR_TYPES.filter(t=>byType.get(t.id)).map(t=>
    `<button type="button" class="chip${M.filters.type===t.id?' on':''}" data-type="${t.id}" style="border-left:5px solid ${t.color}"><b>${byType.get(t.id)}</b><span>${esc(t.label)}</span></button>`).join('');

  const pc={ok:0,ask:0,stop:0,unknown:0};
  for(const e of M.errors){const p=permOf(e);if(p in pc)pc[p]++;}
  const permChips=['ok','ask','stop','unknown'].filter(p=>pc[p]).map(p=>
    `<button type="button" class="chip${M.filters.perm===p?' on':''}" data-perm="${p}" style="border-left:5px solid ${PERMS[p].color}"><b>${pc[p]}</b><span>${esc(PERMS[p].label)} · ${esc(PERMS[p].hint)}</span></button>`).join('');

  const card=(k,v,s)=>`<div class="card"><div class="k">${esc(k)}</div><div class="v">${v}</div><div class="s">${s||'&nbsp;'}</div></div>`;
  const worstAl=[...countBy(e=>e.airline)].sort((a,b)=>b[1]-a[1])[0];
  const worstAp=[...countBy(e=>e.origin)].sort((a,b)=>b[1]-a[1])[0];
  const cards=card('Errors shown',rows.length,'of '+M.errors.length+' total')+
    card('Airlines affected',new Set(rows.map(e=>e.airline)).size,worstAl?'most: '+esc(worstAl[0])+' · '+worstAl[1]:'')+
    card('Origin airports affected',new Set(rows.map(e=>e.origin)).size,worstAp?'most: '+esc(worstAp[0])+' · '+worstAp[1]:'');

  let table;
  if(!rows.length)table='<div class="empty">No errors match these filters 🎉</div>';
  else if(M.group==='none'){
    const shown=M.limit>0?rows.slice(0,M.limit):rows;
    table=`<table class="stats"><thead><tr><th>Type</th><th>Permission</th><th>Airline</th><th>Route</th><th>Problem</th><th>Suggested fix</th></tr></thead><tbody>`+
      shown.map(e=>`<tr>
        <td>${badge(e.type)}</td>
        <td>${e.target?permBadge(permOf(e))+' <span class="muted mono">'+esc(e.target)+'</span>':permBadge('na')}</td>
        <td>${alLabel(e.airline)}</td>
        <td>${apLabel(e.origin)} <span class="muted">→</span> ${apLabel(e.destination)}</td>
        <td class="msg">${esc(e.text)}</td>
        <td class="fix">${esc(fixText(e))}</td></tr>`).join('')+`</tbody></table>`;
  }else{
    const key={airline:e=>e.airline,origin:e=>e.origin,destination:e=>e.destination,type:e=>e.type.id,perm:e=>permOf(e)}[M.group];
    const groups=new Map();
    for(const e of rows){const k=key(e);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(e);}
    const label=k=>M.group==='airline'?alLabel(k):M.group==='type'?badge(ERROR_TYPES.find(t=>t.id===k)):M.group==='perm'?permBadge(k):apLabel(k);
    table=`<table class="stats"><thead><tr><th>${esc(M.group)}</th><th class="num">Errors</th><th>By type</th></tr></thead><tbody>`+
      [...groups].sort((a,b)=>b[1].length-a[1].length).map(([k,list])=>{
        const t=new Map();for(const e of list)t.set(e.type,(t.get(e.type)||0)+1);
        return `<tr class="group" data-key="${esc(k)}"><td class="ap">${label(k)}</td><td class="num">${list.length}</td>
          <td>${[...t].map(([ty,n])=>`<span class="pill" style="border-left:4px solid ${ty.color}">${esc(ty.label)}: ${n}</span>`).join('')}</td></tr>`;
      }).join('')+`</tbody></table>`;
  }

  const more=(M.group==='none'&&M.limit>0&&rows.length>M.limit)
    ?`<p class="muted">Showing ${M.limit} of ${rows.length}. <a href="#" id="m-all">Show all</a></p>`:'';

  el.innerHTML=`<div class="chips">${chips}</div><div class="chips">${permChips}</div><div class="cards">${cards}</div><div class="table-wrap">${table}</div>${more}`;

  el.querySelectorAll('.chip[data-type]').forEach(b=>b.onclick=()=>{
    M.filters.type=M.filters.type===b.dataset.type?'':b.dataset.type;
    saveUrl();renderFilters();renderView();
  });
  el.querySelectorAll('.chip[data-perm]').forEach(b=>b.onclick=()=>{
    M.filters.perm=M.filters.perm===b.dataset.perm?'':b.dataset.perm;
    saveUrl();renderFilters();renderView();
  });
  el.querySelectorAll('tr.group').forEach(tr=>tr.onclick=()=>{
    const f={airline:'airline',origin:'airport',destination:'airport',type:'type',perm:'perm'}[M.group];
    M.filters[f]=tr.dataset.key;M.group='none';
    saveUrl();renderFilters();renderView();
  });
  const all=document.getElementById('m-all');
  if(all)all.onclick=ev=>{ev.preventDefault();M.limit=0;renderView();};
}

function exportCsv(){
  const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  const csv=['type,permission,airport_to_edit,airline,origin,destination,text,suggested_fix',
    ...filtered().map(e=>[e.type.label,permOf(e),e.target,e.airline,e.origin,e.destination,e.text,fixText(e)].map(q).join(','))].join('\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
  a.download='airline_routes_errors.csv';a.click();
  URL.revokeObjectURL(a.href);
}

function saveUrl(){
  const p=new URLSearchParams();
  for(const [k,v] of Object.entries(M.filters))if(v)p.set(k,v);
  const s=p.toString();
  history.replaceState(null,'',location.pathname+(s?'?'+s:''));
}
function loadUrl(){
  const p=new URLSearchParams(location.search);
  for(const k of Object.keys(M.filters))if(p.has(k))M.filters[k]=p.get(k);
}

async function start(){
  try{
    await load();
    loadUrl();
    renderFilters();
    renderView();
  }catch(err){
    console.error(err);
    document.getElementById('mView').innerHTML=`<p class="muted">Data not available: ${esc(err.message)}</p>`;
  }
}
document.addEventListener('DOMContentLoaded',start);
})();
