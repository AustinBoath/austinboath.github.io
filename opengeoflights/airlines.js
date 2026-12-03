// Each airline owns a separate browser record so adding one keeps other timetables intact.
const airlinePrefix='ogf-airline-v1:', companies=new Map(),dayMs=86400000;
const routeCache=new Map();
function serviceRoute(service){
  const key=service.ends.join(':');
  if(!routeCache.has(key))routeCache.set(key,flight(...service.ends.map(i=>airports[i]),'',''));
  return routeCache.get(key);
}
function destinations(hub,type){
  const base=airports[hub],limits=({wide:[2800,5400,7600,10000],heavy:[2600,5200,7500,10000],jet:[900,2200,4200,5500],regional:[400,950,1600,2200],prop:[220,480,740,1050],utility:[100,200,350,600],light:[90,170,300,480]})[fleet[type].family];
  const pool=rankedHubs.filter(x=>x.i!==hub).map(x=>({...x,d:km(base.p,x.a.p),angle:bearing(base.p,x.a.p)}));
  const chosen=[];
  for(const target of limits){
    let winner,score=Infinity;
    for(const x of pool){
      if(chosen.includes(x)||x.d<35||x.d>limits.at(-1)*1.2)continue;
      const overlap=chosen.some(y=>Math.abs(wrap(x.angle-y.angle))<45);
      const cost=Math.abs(Math.log(x.d/target))+(overlap?.55:0)-x.rank*.045;
      if(cost<score){score=cost;winner=x;}
    }
    if(winner)chosen.push(winner);
  }
  return chosen.map(x=>x.i);
}
function makeCompany(name,hub,type,id,demo){
  const now=Date.now(),epoch=demo?Math.floor(now/dayMs)*dayMs-dayMs:Math.ceil(now/60000)*60000;
  const company={id,name,hub,type,services:[]};
  const code=name.toUpperCase().replace(/[^A-Z]/g,'').slice(0,3)||'OGL';
  const suffix=company.id.slice(-4).toUpperCase();
  for(const [i,dest] of destinations(hub,type).entries()){
    const outbound={id:code+'-'+suffix+'-'+(101+2*i),ends:[hub,dest],first:epoch+(demo?i*6*3600000:i*90*60000)};
    const duration=performanceProfile(serviceRoute(outbound),fleet[type]).seconds;
    const turnaround=Math.ceil(duration/60+50)*60000;
    company.services.push(outbound,{id:code+'-'+suffix+'-'+(102+2*i),ends:[dest,hub],first:outbound.first+turnaround});
  }
  return company;
}
function persistCompany(c){
  if(!c.services.length)throw Error('No suitable destinations for this aircraft at the selected hub.');
  localStorage.setItem(airlinePrefix+c.id,JSON.stringify(c));companies.set(c.id,c);
}
function scheduleAt(first,now,duration){
  const latest=first+Math.max(0,Math.floor((now-first)/dayMs))*dayMs;
  return now>=latest+duration?latest+dayMs:latest;
}
function syncTimetable(){
  const now=Date.now(),trackedId=tracking?.record.id,valid=new Set();
  let needsInspect=false;
  for(const c of companies.values())for(const s of c.services){
    valid.add(s.id);
    const current=flights.get(s.id),route=serviceRoute(s);
    const duration=(current?.perf||performanceProfile(route,fleet[c.type])).seconds*1000;
    const start=scheduleAt(s.first,now,duration);
    if(current?.record.start===start)continue;
    if(current)removeService(s.id);
    addFlight({id:s.id,ends:s.ends,service:true,airline:c.name,type:c.type,runways:['',''],start},route);
    if(trackedId===s.id)needsInspect=true;
  }
  for(const [id,f] of flights)if(f.record.service&&!valid.has(id))removeService(id);
  if(needsInspect)inspect(trackedId);
  else if(trackedId&&!flights.has(trackedId))planMode();
  if(!flights.size)el('tracker').hidden=true;
  if(!tracking)el("tracked").selectedIndex=-1;
}
function removeService(id){
  flights.get(id)?.marker.remove();flights.delete(id);
  const option=Array.from(el('tracked').options).find(o=>o.value===id);option?.remove();
}
function displayCompanies(){
  const box=el('carriers');box.replaceChildren();
  for(const c of companies.values()){
    const section=document.createElement('details'),title=document.createElement('summary'),list=document.createElement('ul');
    title.textContent=c.name+' · '+c.services.length+' daily flights';section.append(title,list);
    for(const s of c.services){
      const [a,b]=s.ends.map(i=>airports[i]),row=document.createElement('li');
      row.textContent=(a.c||a.n)+' → '+(b.c||b.n)+' · '+new Date(s.first).toISOString().slice(11,16)+' UTC';
      list.append(row);
    }
    const remove=document.createElement('button');remove.textContent='Remove timetable';
    remove.onclick=()=>{if(!confirm('Remove the daily timetable for '+c.name+'?'))return;
      localStorage.removeItem(airlinePrefix+c.id);companies.delete(c.id);syncTimetable();displayCompanies();};
    section.append(remove);box.append(section);
  }
  el('worldDemo').disabled=['demo-west','demo-east','demo-north','demo-south'].every(id=>companies.has(id));
}
function loadCompanies(){
  companies.clear();
  try{for(let i=0;i<localStorage.length;i++){
    const key=localStorage.key(i);if(!key?.startsWith(airlinePrefix))continue;
    try{const c=JSON.parse(localStorage.getItem(key));if(c.id&&fleet[c.type]&&Array.isArray(c.services)&&c.services.every(s=>s.ends?.length===2&&s.ends.every(i=>airports[i])&&Number.isFinite(s.first)))companies.set(c.id,c);}catch{}
  }}catch{el('airlineMsg').textContent='Browser storage is unavailable.';}
  syncTimetable();displayCompanies();
}
el('makeCarrier').onclick=()=>{
  const field=el('carrierName'),name=field.value.trim();
  if(!name){field.focus();el('airlineMsg').textContent='Enter an airline name.';return;}
  try{
    const c=makeCompany(name,airports.indexOf(selected[0]),el('aircraft').value,crypto.randomUUID(),false);
    persistCompany(c);syncTimetable();displayCompanies();field.value='';
    el('airlineMsg').textContent=c.name+' saved. Departures repeat daily at the listed UTC times.';
  }catch(e){el('airlineMsg').textContent='Timetable could not be saved. '+e.message;}
};
el('worldDemo').onclick=()=>{
  const hubs=[],names=['Western Skies','Meridian Airways','Northern Arc','Southern Cross Air'];
  try{
    for(const [i,id] of ['demo-west','demo-east','demo-north','demo-south'].entries()){
      const hub=rankedHubs.slice(0,160).reduce((best,x)=>{
        const spread=hubs.length?Math.min(...hubs.map(h=>km(h.p,x.a.p))):x.rank;
        return spread>best.spread?{i:x.i,spread}:best;
      },{i:0,spread:-1}).i;
      hubs.push(airports[hub]);
      if(!companies.has(id))persistCompany(makeCompany(names[i],hub,'a320',id,true));
    }
    if(tracking)planMode();map.setView([12,0],2);
    el('airlineMsg').textContent='Worldwide demo loaded. Select an aircraft to follow its daily service.';
  }catch(e){el('airlineMsg').textContent='Demo could not be saved. '+e.message;}
  syncTimetable();displayCompanies();
};
window.addEventListener('storage',e=>{if(!e.key||e.key.startsWith(airlinePrefix))loadCompanies();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncTimetable();});
loadCompanies();setInterval(syncTimetable,15000);
