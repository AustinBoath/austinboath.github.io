// OGF supplies route pairs. All flights, UTC timings, fleet and handling details are simulated.
const DAY=86400000,anchor=Date.UTC(2020,0,1),studioPrefix='ogf-studio-v1:';
const get=id=>document.getElementById(id);
const hash=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const codeAt=i=>airportPlaces[i]?.[0]||airports[i].c||airports[i].i||'';
const airportName=i=>[codeAt(i),airports[i].n].filter(Boolean).join(' · ');
const clock=t=>new Date(t).toISOString().slice(11,16);
const duration=s=>Math.floor(s/3600)+'h '+String(Math.floor(s/60)%60).padStart(2,'0')+'m';
const equipment=Object.fromEntries(Object.entries(fleet).map(([k,p])=>[k,[p.icao,p.engine]]));
const defaultCarriers=publishedPairs.map(([code,name,pairs],ci)=>{
 const id='wiki-'+code,services=[],freq=new Map();
 pairs.forEach(([a,b],j)=>{
  const [type,out,back]=rotationTimes[ci][j],number=100+2*j,tail='OG-'+code+String(j+1).padStart(3,'0');
  const start=anchor+hash(id+a+'-'+b)%1440*60000;
  const turn=['wide','heavy'].includes(fleet[type].family)?95:['prop','utility','light'].includes(fleet[type].family)?40:60;
  const period=DAY*Math.ceil((out+back+120*turn)/86400);
  for(const [k,ends,seconds,first] of [[0,[a,b],out,start],[1,[b,a],back,start+(Math.ceil(out/60)+turn)*60000]]){
   services.push({key:id+'-'+number+'-'+k,number:number+k,ends,seconds,first,period,type,tail,runways:['','']});
   freq.set(ends[0],1+(freq.get(ends[0])||0));
  }
 });
 return {id,name,code,call:name.toUpperCase(),hubs:[...freq.keys()].sort((a,b)=>freq.get(b)-freq.get(a)).slice(0,1),services};
});
function localJSON(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
function carriers(){
 const list=new Map(defaultCarriers.map(c=>[c.id,c]));
 for(const key of Object.keys(localStorage)){
  if(key.startsWith('ogf-airline-v1:')){
   const c=localJSON(key,null);if(!c||!Array.isArray(c.services))continue;
   const code=c.name.replace(/[^A-Za-z]/g,'').toUpperCase().slice(0,3)||'OG';
   list.set(c.id,{...c,code,call:c.name.toUpperCase(),hubs:[c.hub],services:c.services.map((s,i)=>({...s,key:c.id+'-'+i,number:101+i,period:DAY,type:c.type,tail:'OG-'+c.id.slice(-4).toUpperCase()+Math.floor(i/2+1),runways:['','']}))});
  }
 }
 for(const key of Object.keys(localStorage).filter(k=>k.startsWith(studioPrefix))){
  const c=localJSON(key,null);if(c?.id&&Array.isArray(c.services))list.set(c.id,c);
 }
 return [...list.values()];
}
const cache=new Map();
function geometry(s,start=""){
 const key=JSON.stringify([s.ends,s.type,s.runways,s.key,start]);if(cache.has(key))return cache.get(key);
 const depart=start||s.first||Date.now(),land=depart+(s.seconds||0)*1000;
 const r=flight(...s.ends.map(i=>airports[i]),...(s.runways||['','']),depart,land),p=performanceProfile(r,fleet[s.type],s.key+"|"+start);
 if(cache.size>500)cache.delete(cache.keys().next().value);
 const result={r,p};cache.set(key,result);return result;
}
// Concordia departures are expressed in local standard time.
const concordia=801;
const oceanicRoutes=[
 [1376,101,'a320',[500,700,1000,1200,1600,1800,2000,2200]],
 [1420,121,'atr',[520,725,900,1600,2000]],
 [2147,141,'atr',[600,900,1230,1630,2000]],
 [2332,161,'a320',[700,1300,1900]],
 [1117,171,'a320',[900]],
 [2144,181,'a320',[630,930,1230,1630,2030]],
 [536,201,'a320',[730,1330,1930]],
 [1527,211,'a320',[1000]]
];
function concordiaServices(code,[airport,number,type,departures],turn){
 const [out,back]=[[concordia,airport],[airport,concordia]].map(ends=>
  Math.ceil(geometry({ends,type,key:code+'-concordia-'+airport}).p.seconds/60));
 const cycle=Math.ceil((out+turn+back+60)/1440);
 return departures.flatMap((hhmm,i)=>Array.from({length:cycle},(_,day)=>{
  const n=number+2*i,tail='OG-'+code+n+String.fromCharCode(65+day);
  const minutes=Math.floor(hhmm/100)*60+hhmm%100-airportOffsets[concordia];
  const first=anchor+day*DAY+minutes*60000;
  return [[n,[concordia,airport],out,first],[n+1,[airport,concordia],back,first+(out+turn)*60000]]
   .map(([number,ends,minutes,first])=>({number,ends,first,key:tail+'-'+number,type,tail,
    period:cycle*DAY,seconds:minutes*60,runways:['','']}));
 }).flat());
}
defaultCarriers.push({id:'oceanic-concordia',name:'Oceanic Airlines',code:'OC',call:'OCEANIC',
 hubs:[concordia],services:oceanicRoutes.flatMap(route=>concordiaServices('OC',route,60))});
defaultCarriers.find(c=>c.code==='IZ').services.push(...concordiaServices('IZ',[2530,8101,'a359',[2200]],360));
function timetable(){
 const rows=carriers().flatMap(c=>c.services.map(s=>({...s,carrier:c.name,call:c.call,ident:c.code+s.number})));
 for(const r of localJSON('ogf-flight-log-v1',[]))rows.push({...r,key:'single-'+r.id,ident:r.id,carrier:r.airline||'Private flight',call:r.id,first:r.start,period:0,tail:'OG-'+r.id,type:r.type});
 return rows.filter(s=>fleet[s.type]&&s.ends?.every(i=>airports[i])).map(s=>({...s,seconds:s.seconds||geometry(s).p.seconds}));
}
function occurrences(s,from,to){
 if(!s.period)return s.first+s.seconds*1000>=from&&s.first<=to?[s.first]:[];
 const first=Math.max(0,Math.ceil((from-s.seconds*1000-s.first)/s.period));
 const last=Math.floor((to-s.first)/s.period);
 return Array.from({length:Math.max(0,last-first+1)},(_,i)=>s.first+(first+i)*s.period);
}
function planeDetails(s){
 const h=hash(s.tail),first=Date.UTC(2017+h%7,(h>>>6)%12,1+(h>>>12)%26),date=t=>new Date(t).toISOString().slice(0,10);
 return {registration:s.tail,type:equipment[s.type][0],engine:equipment[s.type][1],hex:(h&0xffffff).toString(16).toUpperCase().padStart(6,'0'),rollout:date(first-7*DAY),first:date(first),registered:date(first+12*DAY),delivered:date(first+18*DAY),age:((Date.now()-first)/(365.25*DAY)).toFixed(1)+' years'};
}
function handling(s,end){
 const h=hash(s.key+':'+end);return {terminal:1+h%3,gate:1+(h>>>4)%28,belt:1+(h>>>8)%8};
}
