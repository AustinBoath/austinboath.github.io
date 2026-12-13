// OGF supplies route pairs. All flights, UTC timings, fleet and handling details are simulated.
const DAY=86400000,anchor=Date.UTC(2020,0,1),studioPrefix='ogf-studio-v1:';
const get=id=>document.getElementById(id);
const hash=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const codeAt=i=>airportPlaces[i]?.[0]||airports[i].c||airports[i].i||'';
const airportName=i=>[codeAt(i),airports[i].n].filter(Boolean).join(' · ');
const clock=t=>new Date(t).toISOString().slice(11,16);
const duration=s=>Math.floor(s/3600)+'h '+String(Math.floor(s/60)%60).padStart(2,'0')+'m';
const equipment=Object.fromEntries(Object.entries(fleet).map(([k,p])=>[k,[p.icao,p.engine]]));
const localOffset=i=>airportOffsets[i]??Math.floor(airports[i].p[1]/15)*60;
function quietStart(a,b,out,back,turn,seed){
 const base=hash(seed)%1440;
 if(out<=18000&&back<=18000)return base;
 const oa=localOffset(a),ob=localOffset(b),legOut=Math.ceil(out/60),ret=legOut+turn;
 const quiet=x=>{const t=((x%1440)+1440)%1440;return t>=60&&t<300;};
 const good=[];
 for(let m=0;m<1440;m+=5){
  const bad=(out>18000&&(quiet(m+oa)||quiet(m+out/60+ob)))
   ||(back>18000&&(quiet(m+ret+ob)||quiet(m+ret+back/60+oa)));
  if(!bad)good.push(m);
 }
 return good.length?good[base%good.length]:base;
}
const defaultCarriers=publishedPairs.map(([code,name,pairs],ci)=>{
 const id='wiki-'+code,services=[],freq=new Map();
 pairs.forEach(([a,b],j)=>{
  const [type,out,back]=rotationTimes[ci][j],number=100+2*j,tail='OG-'+code+String(j+1).padStart(3,'0');
  const turn=['wide','heavy'].includes(fleet[type].family)?95:['prop','utility','light'].includes(fleet[type].family)?40:60;
  const start=anchor+quietStart(a,b,out,back,turn,id+a+'-'+b)*60000;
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
  const c=localJSON(key,null);if(!c?.id||!Array.isArray(c.services))continue;
  const baseline=list.get(c.id);
  const live=(baseline?.services||[]).filter(s=>s.officialRoute&&!c.services.some(x=>x.ends[0]===s.ends[0]&&x.ends[1]===s.ends[1]));
  list.set(c.id,{...c,services:[...c.services,...live]});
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
// Hub departures are expressed in local standard time.
const concordia=801,newReydon=1678;
const oceanicRoutes=[
 [1376,101,'a320',[500,700,1000,1200,1600,1800,2000,2200]],
 [1420,121,'atr',[520,725,900,1600,2000]],
 [2147,141,'atr',[600,900,1230,1630,2000]],
 [2332,161,'a320',[700,1300,1900]],
 [1117,171,'a320',[900]],
 [2144,181,'a320',[630,930,1230,1630,2030]],
 [536,201,'a320',[730,1330,1930]],
 [1527,211,'a320',[1000]],
 [newReydon,221,'a320',[1030]]
];
function hubServices(code,hub,[airport,number,type,departures],turn){
 const [out,back]=[[hub,airport],[airport,hub]].map(ends=>
  Math.ceil(geometry({ends,type,key:code+'-'+hub+'-'+airport}).p.seconds/60));
 const cycle=Math.ceil((out+turn+back+60)/1440);
 return departures.flatMap((hhmm,i)=>Array.from({length:cycle},(_,day)=>{
  const n=number+2*i,tail='OG-'+code+n+String.fromCharCode(65+day);
  const minutes=Math.floor(hhmm/100)*60+hhmm%100-(airportOffsets[hub]??Math.floor(airports[hub].p[1]/15)*60);
  const first=anchor+day*DAY+minutes*60000;
  return [[n,[hub,airport],out,first],[n+1,[airport,hub],back,first+(out+turn)*60000]]
   .map(([number,ends,minutes,first])=>({number,ends,first,key:tail+'-'+number,type,tail,
    period:cycle*DAY,seconds:minutes*60,runways:['','']}));
 }).flat());
}
defaultCarriers.push({id:'oceanic-concordia',name:'Oceanic Airlines',code:'OC',call:'OCEANIC',
 hubs:[concordia],services:oceanicRoutes.flatMap(route=>hubServices('OC',concordia,route,60))});
defaultCarriers.find(c=>c.code==='IZ').services.push(...hubServices('IZ',concordia,[2530,8101,'a359',[2200]],360));
// Deodeca's international-airport registry, plus mapped international gateways
// in the Aviation Index and Concordia.
const newReydonRoutes=[
 [801,301,'a320',[700,1230,1815]],   // Concordia
 [1376,311,'a320',[715,1315,1900]],  // Kingstown
 [2147,321,'a320',[645,1200,1730]],  // Stradworth
 [1420,331,'a220',[810,1610]],       // Lamington
 [2144,341,'a220',[830,1640]],       // Stonesipher
 [1103,351,'a220',[850,1700]],       // Glenburn
 [960,361,'a220',[910,1745]],        // Fayette–Dilworth
 [830,371,'atr',[1010]],             // Culverden
 [1054,381,'a220',[1040]],           // Frontenac–Inlet
 [2372,391,'atr',[1110]],            // Winding River
 [1555,401,'atr',[1130]],            // Massif
 [1166,411,'atr',[1150]],            // Hanapila
 [1454,421,'a220',[1410]],           // Liernase
 [822,431,'a220',[1440]]             // Creswick
];
const deodecaAir=defaultCarriers.find(c=>c.code==='DA');
deodecaAir.hubs.push(newReydon);
deodecaAir.services.push(...newReydonRoutes.flatMap(route=>hubServices('DA',newReydon,route,60)));
// Additional domestic connections from Stonesipher, in local standard time.
const stonesipher=2144;
const stonesipherRoutes=[
 [1376,501,'a220',[700,1240,1810]],
 [2147,511,'a220',[715,1310,1840]],
 [1420,521,'a220',[820,1630]],
 [1103,531,'atr',[900,1710]],
 [1678,541,'a220',[1035]],
 [960,551,'atr',[1110]],
 [822,561,'atr',[1440]],
 [2372,571,'atr',[1505]],
 [1454,581,'a220',[1545]]
];
deodecaAir.hubs.push(stonesipher);
deodecaAir.services.push(...stonesipherRoutes.flatMap(route=>hubServices('DA',stonesipher,route,60)));
const khaiwoon=1366;
const airKhaiwoon=defaultCarriers.find(c=>c.code==='KH');
airKhaiwoon.services.push(
 ...hubServices('KH',khaiwoon,[concordia,7101,'a359',[2130]],120),
 ...hubServices('KH',khaiwoon,[1376,7103,'a359',[1930]],120)
);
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
