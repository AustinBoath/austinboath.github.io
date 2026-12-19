// OGF supplies route pairs. All flights, UTC timings, fleet and handling details are simulated.
const DAY=86400000,anchor=Date.UTC(2020,0,1),studioPrefix='ogf-studio-v1:';
const get=id=>document.getElementById(id);
const hash=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const codeAt=i=>airportPlaces[i]?.[0]||airports[i].c||airports[i].i||'';
const airportName=i=>[codeAt(i),airports[i].n].filter(Boolean).join(' · ');
const clock=t=>new Date(t).toISOString().slice(11,16);
const duration=s=>Math.floor(s/3600)+'h '+String(Math.floor(s/60)%60).padStart(2,'0')+'m';
const equipment=Object.fromEntries(Object.entries(fleet).map(([k,p])=>[k,[p.icao,p.engine]]));

// Local standard-time offset (minutes) of an airport.
const localOffset=i=>airportOffsets[i]??Math.floor(airports[i].p[1]/15)*60;

// Night rules, local time:For flights up to 5 hours, no departures/arrivals between 23:00 and 05:30; for longer flights, none between 01:00 and 05:00.
const localMinute=x=>((Math.round(x)%1440)+1440)%1440;
const isQuiet=(x,seconds)=>{const t=localMinute(x);return seconds>18000?(t>=60&&t<300):(t>=1380||t<330);};
function nightFree(a,b,out,back,turn,m){
 const oa=localOffset(a),ob=localOffset(b),o=Math.ceil(out/60),r=o+turn;
 return !(isQuiet(m+oa,out)||isQuiet(m+o+ob,out)||isQuiet(m+r+ob,back)||isQuiet(m+r+Math.ceil(back/60)+oa,back));
}
function quietStart(a,b,out,back,turn,seed){
 const base=hash(seed)%1440,good=[];
 for(let m=0;m<1440;m+=5)if(nightFree(a,b,out,back,turn,m))good.push(m);
 return good.length?good[base%good.length]:base;
}
function feederStart(a,b,out,back,turn,want){
 for(let k=0;k<=144;k++)for(const sign of k?[1,-1]:[1]){
  const m=want+sign*k*5;
  if(nightFree(a,b,out,back,turn,m))return m;
 }
 return want;
}

// Feeder routes: short flights (up to 4 h per leg) that touch the carrier's hub.
// Daily round trips grow with the number of connections of the feeder airport.
const feederMaxSeconds=4*3600;
const feederTiers=[[20,6],[12,5],[7,4],[4,3],[2,2]];
const feederFrequency=w=>(feederTiers.find(([min])=>w>=min)||[0,1])[1];
const networkDegree=new Map();
{
 const seen=new Set();
 for(const [,,pairs] of publishedPairs)for(const [a,b] of pairs){
  const key=a<b?a+'-'+b:b+'-'+a;
  if(seen.has(key))continue;
  seen.add(key);
  networkDegree.set(a,1+(networkDegree.get(a)||0));
  networkDegree.set(b,1+(networkDegree.get(b)||0));
 }
}
function carrierHub(pairs){
 const degree=new Map();
 for(const [a,b] of pairs){
  degree.set(a,1+(degree.get(a)||0));
  degree.set(b,1+(degree.get(b)||0));
 }
 return [...degree.keys()].sort((x,y)=>degree.get(y)-degree.get(x))[0];
}

// Rotation fallback: used when rotation-times.js has no (or an implausible) entry for a pair.
const rotationClasses=[
 [400,['dh8d','at46','atr','pc12']],
 [1500,['e175','e190','crj9','a220','dh8d']],
 [4000,['a320','b738','a321','a220','e295']],
 [9000,['a339','b789','a359','b752','a333']],
 [Infinity,['b789','a359','b77w','a35k','a388']]
];
function estimateRotation(a,b,seed){
 const d=km(airports[a].p,airports[b].p),h=hash(seed);
 const list=rotationClasses.find(([max])=>d<max)[1],type=list[h%list.length];
 const base=Math.round(900+d/(fleet[type].cruise*.88)*3600);
 return [type,base,base+(h>>>8)%240-120];
}
function pairRotation(a,b,saved,seed){
 const guess=estimateRotation(a,b,seed+a+'-'+b);
 const ok=saved&&fleet[saved[0]]&&[saved[1],saved[2]].every(s=>s>guess[1]*.8&&s<guess[1]*1.3);
 return ok?saved:guess;
}

// ---- Frequency model: daily totals are computed per market and shared between carriers ----
const feederMaxKm=1500,strongDegree=12;
const countryOf=i=>String(airportPlaces[i]?.[1]||'').split(',').pop().trim();
const norm=s=>String(s||'').toLowerCase().replace(/[^a-z]/g,'');
const sameCountry=(x,y)=>{const p=norm(x),q=norm(y);return !!p&&!!q&&(p===q||p.startsWith(q)||q.startsWith(p));};
const corridors=[
 ['Izaland','Kojo'],['Izaland','Taira'],['Izaland','Ugawa'],['Plevia','Castellan'],['Valonne','Plevia'],
 ['Huaxia','Cinasia'],['Federal States','Deodeca'],['Vodeo','Freedemia'],['Freedemia','Barzona'],
 ['Geklinia-Dregolesia','Suria'],['Kojo','Taira'],['Terolask','Wyster'],['Izaland','Khaiwoon'],['Izaland','Gobrassanya']
];
// Ground alternatives by airport code: 'hsr' (high-speed rail, fewer flights), 'road', 'island' (more flights, at least 2).
const groundAccess={
 // 'XXX':'hsr',
};
const accessFactors={hsr:.5,road:.8,island:1.4};
const accessOf=i=>groundAccess[codeAt(i)]||'';
function accessFactor(a,b){
 const f=[a,b].map(i=>accessFactors[accessOf(i)]||1),low=Math.min(...f);
 return low<1?low:Math.max(...f);
}
const distanceFactor=d=>d<150?.4:d<400?.8:d<900?1:d<2000?.9:.6;
function scopeFactor(a,b,minDegree,dist){
 const x=countryOf(a),y=countryOf(b);
 if(sameCountry(x,y))return 1;
 if(corridors.some(([p,q])=>(sameCountry(x,p)&&sameCountry(y,q))||(sameCountry(x,q)&&sameCountry(y,p))))return 1.2;
 return minDegree>=strongDegree&&dist<=feederMaxKm?1:.5;
}
function marketSlots(a,b,hubTouch){
 const dist=km(airports[a].p,airports[b].p),minDegree=Math.min(networkDegree.get(a)||1,networkDegree.get(b)||1);
 const eligible=(hubTouch||minDegree>=strongDegree)&&dist<=feederMaxKm;
 if(!eligible)return {eligible:false,slots:1};
 const island=[a,b].some(i=>accessOf(i)==='island');
 const n=Math.round(feederFrequency(minDegree)*scopeFactor(a,b,minDegree,dist)*distanceFactor(dist)*accessFactor(a,b));
 return {eligible:true,slots:Math.min(8,Math.max(island?2:1,n))};
}

// Tiered city-pair markets: total daily flights per direction across all carriers and airport pairs.
const tierFlights={S:40,A:16,B:7,C:5,D:4};
const marketSpec=`
S SUL/KNU/TSW-SNP
S GWP-KHA
S SJM-GYX/GYD
A FTN/FTC-TRG
A DKT-LCX
A SUL/TSW-GWP
A LCX-STI/STN
A LCX-BNA
A LRV-MAF
A DSS-WHA
A DSS-DKT
A ANA-ASA
A GYX/GYD-ZBA
A SUL/TSW-HRT
A SUL/TSW-EUF
A SUL/TSW-SRN
A SUL/TSW/KNU-PSM
A PSM-SRN
A SUL/TSW/KNU-NAM
A ESD-EUF
A DTU-TEL
A CIR-MGC
A MGC-OSI/OCL/MVA
A OSI/OCL/MVA-GDF/NVG/NVX
A OSI/OCL/MVA-MON
A OSI/OCL/MVA-CRA
A IOL-MGC
A SAV-QBX
A HCB-QBX
A KNU/TSW-SAG
A KNU/TSW-AJL
B SOI-GWP
B KNU-SZH
B SUL/KNU-REM
B SUL/KNU/TSW-WRN/KTS
B PSM-NAM
B PSM-FIN
B EUF-NTC
B ESD-NTC
B OSI-TEM
B GDF/NVX/NVG-MON
B NAX-MGC
B EVA-OSI
B EVA-MGC
B EVA-GDF/NVX/NVG
B EVA-RIV
B CIR-CHA
B OSI-TEL
B MGC-TEL
B CLR-KKB
B SOI-DHY
B SAV-SOI
B QBX-VIA
B LCX-MAF
B DIA-MAF
B DIA-STI
B MKX-STI
B MKX-LCX
B DKT-ASA
B ASA-STI
B PLG-RBJ
B HDU-GYD
B SYS-HDU
B ARC-MAF
B GWP-DDA
B ASQ-QBX
B BAR-SAV
D LCX-GWP
`;
const codeIndex=new Map();
airports.forEach((_,i)=>{const c=codeAt(i);if(c&&!codeIndex.has(c))codeIndex.set(c,i);});
const tierMarkets=marketSpec.trim().split('\n').map(l=>l.trim()).filter(Boolean).map(l=>{
 const tier=l[0],sides=l.slice(1).trim().split('-').map(g=>g.split('/').map(c=>c.trim()).filter(Boolean));
 const missing=sides.flat().filter(c=>!codeIndex.has(c));
 if(missing.length)console.warn('Market '+l+': airport code not found: '+missing.join(', '));
 return {tier,sides,sets:sides.map(s=>new Set(s.map(c=>codeIndex.get(c)).filter(i=>i!==undefined)))};
});
const tierFor=(a,b)=>tierMarkets.find(m=>(m.sets[0].has(a)&&m.sets[1].has(b))||(m.sets[0].has(b)&&m.sets[1].has(a)))||null;

// Split a market total between edges (each edge gets at least one flight), then interleave them evenly.
function allocate(weights,total){
 const sum=weights.reduce((x,y)=>x+y,0)||1,out=weights.map(()=>1),left=total-weights.length;
 if(left<=0)return out;
 const raw=weights.map(w=>left*w/sum),floor=raw.map(Math.floor);
 floor.forEach((f,i)=>{out[i]+=f;});
 const rest=left-floor.reduce((x,y)=>x+y,0);
 raw.map((r,i)=>[r-floor[i],i]).sort((x,y)=>y[0]-x[0]||x[1]-y[1]).slice(0,rest).forEach(([,i])=>{out[i]++;});
 return out;
}
function interleave(counts){
 const total=counts.reduce((x,y)=>x+y,0),credit=counts.map(()=>0),used=counts.map(()=>0),seq=[];
 for(let n=0;n<total;n++){
  counts.forEach((c,i)=>{credit[i]+=c;});
  let best=-1;
  counts.forEach((c,i)=>{if(used[i]<c&&(best<0||credit[i]>credit[best]))best=i;});
  credit[best]-=total;used[best]++;seq.push(best);
 }
 return seq;
}
// Local departure minutes: even spread across the day; two flights = morning and evening feeders.
function departureMinutes(n,tiered){
 if(n===2&&!tiered)return [450,1110];
 const [from,to]=tiered?[360,1290]:[360,1200];
 return Array.from({length:n},(_,p)=>Math.round((from+(p+.5)*(to-from)/n)/5)*5);
}
const suffix=n=>n<26?String.fromCharCode(65+n):String.fromCharCode(64+Math.floor(n/26))+String.fromCharCode(65+n%26);

const planned=publishedPairs.map(([code,name,pairs],ci)=>{
 const id='wiki-'+code,hub=carrierHub(pairs);
 const edges=pairs.map(([a,b],j)=>{
  const [type,out,back]=pairRotation(a,b,rotationTimes[ci]?.[j],id);
  const turn=['wide','heavy'].includes(fleet[type].family)?95:['prop','utility','light'].includes(fleet[type].family)?40:60;
  const period=DAY*Math.ceil((out+back+120*turn)/86400);
  const tier=tierFor(a,b),hubTouch=a===hub||b===hub;
  const key=tier?'T'+tierMarkets.indexOf(tier):'P'+Math.min(a,b)+'-'+Math.max(a,b);
  const weight=((networkDegree.get(a)||1)+(networkDegree.get(b)||1))*(hubTouch?2:1);
  return {j,a,b,type,out,back,turn,period,cycleDays:period/DAY,tier,key,hubTouch,weight,positions:[]};
 });
 return {code,name,id,hub,edges};
});
const markets=new Map();
for(const c of planned)for(const e of c.edges){
 if(!markets.has(e.key))markets.set(e.key,{key:e.key,tier:e.tier,edges:[]});
 markets.get(e.key).edges.push(e);
}
for(const m of markets.values()){
 const first=m.edges[0];
 const info=m.tier?{eligible:true,slots:tierFlights[m.tier.tier]}:marketSlots(first.a,first.b,m.edges.some(e=>e.hubTouch));
 m.eligible=info.eligible;
 m.total=Math.max(info.slots,m.edges.length);
 m.spread=m.eligible&&m.total>1;
 if(m.spread){
  const seq=interleave(allocate(m.edges.map(e=>e.weight),m.total));
  seq.forEach((k,p)=>m.edges[k].positions.push(p));
  m.minutes=departureMinutes(m.total,!!m.tier);
  m.jitter=hash(m.key)%20;
 }else m.edges.forEach(e=>e.positions.push(null));
}

const defaultCarriers=planned.map(({code,name,id,hub,edges})=>{
 const services=[];
 let counter=0;
 for(const e of edges){
  const m=markets.get(e.key);
  const flip=m.spread&&(m.tier?m.tier.sets[1].has(e.a)&&!m.tier.sets[0].has(e.a):e.a>e.b);
  const [a,b,out,back]=flip?[e.b,e.a,e.back,e.out]:[e.a,e.b,e.out,e.back];
  const {type,turn,period,cycleDays}=e,tail0='OG-'+code+String(e.j+1).padStart(3,'0');
  const days=m.eligible?cycleDays:1,copy=e.positions.length*days>1,h=hash(id+a+'-'+b);
  e.positions.forEach((pos,s)=>{
   const number=100+2*counter++;
   const minute=m.spread
    ?feederStart(a,b,out,back,turn,m.minutes[pos]+m.jitter-localOffset(a))
    :m.eligible?feederStart(a,b,out,back,turn,360+h%840-localOffset(a))
    :quietStart(a,b,out,back,turn,id+a+'-'+b);
   for(let d=0;d<days;d++){
    const tail=copy?tail0+suffix(s*days+d):tail0;
    const start=anchor+(minute+d*1440)*60000;
    for(const [k,ends,seconds,first] of [[0,[a,b],out,start],[1,[b,a],back,start+(Math.ceil(out/60)+turn)*60000]]){
     services.push({key:id+'-'+number+'-'+k+(copy?'-'+tail:''),number:number+k,ends,seconds,first,period,type,tail,runways:['','']});
    }
   }
  });
 }
 return {id,name,code,call:name.toUpperCase(),hubs:hub===undefined?[]:[hub],services};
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
function hubServices(code,hub,[airport,number,type,departures,fixed],turn){
 const [out,back]=fixed?[fixed,fixed]:[[hub,airport],[airport,hub]].map(ends=>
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
// IZ: hub KNU, feeders and the 180-minute international transit link to SUL.
const iataIndex=code=>airports.findIndex((_,i)=>codeAt(i)===code);
const izAir=defaultCarriers.find(c=>c.code==='IZ');
const knu=iataIndex('KNU');
const knuRoutes=[
 ['SNP',6101,'a359',[800,1500]],
 ['SZH',6111,'a320',[700,1200,1800]],
 ['SAG',6121,'a359',[900,1700]],
 ['AJL',6131,'a359',[1000,1900]],
 ['TYS',6141,'a320',[730,1330,1930]],
 ['MRY',6151,'a320',[830,1630]],
 ['SUL',6901,'a359',[930,2130],180]
].flatMap(([iata,number,type,times,fixed])=>{
 const airport=iataIndex(iata);
 if(airport<0){console.warn('IZ: airport '+iata+' not found');return [];}
 return [[airport,number,type,times,fixed]];
});
if(knu>=0){
 izAir.hubs.push(knu);
 izAir.services.push(...knuRoutes.flatMap(route=>hubServices('IZ',knu,route,60)));
}else console.warn('IZ: hub KNU not found');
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
