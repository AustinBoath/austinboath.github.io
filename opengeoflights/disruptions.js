// Simulated regional weather and flight variance, shared across viewers.
const minuteMs=60000;
function severeWeather(point,time){
 if(surfaceWind(point,time).cyclone)return 'Tropical cyclone';
 const [lat,lon]=point,band=Math.floor((lat+90)/4),sector=Math.floor((((lon+180)%360+360)%360)/5);
 const window=Math.floor(time/(4*3600000));
 const seed=hash('weather:'+band+':'+sector+':'+window);
 if(seed%1000>=18)return '';
 return Math.abs(lat)>37&&weatherAt(point,time).temperature<2?'Snow squall':
  ['Severe thunderstorms','Heavy rain','Severe wind gusts'][Math.floor(seed/1000)%3];
}
const operationalCache=new Map();
function operationalFlight(s,plannedStart,depth=4){
 const id=s.key+'@'+plannedStart;
 if(depth===4&&operationalCache.has(id))return operationalCache.get(id);
 const plannedEnd=plannedStart+s.seconds*1000;
 const seed=hash('operations:'+id),chance=seed%100;
 const origin=severeWeather(airports[s.ends[0]].p,plannedStart);
 const destination=severeWeather(airports[s.ends[1]].p,plannedEnd);
 const ground=origin?28+Math.floor(seed/117)%48:chance<13?8+Math.floor(seed/109)%33:0;
 const durationChange=destination?12+Math.floor(seed/133)%29:chance>=82?-(4+Math.floor(seed/113)%16):
  chance>=70?4+Math.floor(seed/113)%12:0;
 let start=plannedStart+ground*minuteMs;
 let reason=origin?origin+' at departure':destination?destination+' near arrival':ground?'Ground operations delay':
  durationChange<0?'Faster en route':durationChange>0?'Longer en route':'';
 if(depth>0){
  const previous=(byAircraft.get(aircraftKey(s))||[]).flatMap(leg=>{
   if(leg.ends[1]!==s.ends[0])return [];
   return occurrences(leg,plannedStart-DAY,plannedStart-1).map(time=>({leg,time,end:time+leg.seconds*1000}));
  }).filter(f=>f.end<=plannedStart).sort((a,b)=>b.end-a.end)[0];
  if(previous){
   const prior=operationalFlight(previous.leg,previous.time,depth-1);
   const turnaround=Math.min(15*minuteMs,plannedStart-previous.end);
   const ready=prior.start+prior.s.seconds*1000+turnaround;
   if(ready>start){start=ready;if(!origin&&!destination)reason='Late inbound aircraft';}
  }
 }
 const seconds=Math.max(s.seconds*.75,s.seconds+durationChange*60);
 const f={id,s:{...s,seconds},start,plannedStart,plannedEnd,reason};
 if(depth===4){
  if(operationalCache.size>=8500)operationalCache.delete(operationalCache.keys().next().value);
  operationalCache.set(id,f);
 }
 return f;
}
function timingLabel(f,arrivalSide){
 const offset=arrivalSide?f.start+f.s.seconds*1000-(f.plannedEnd??(f.start+f.s.seconds*1000)):f.start-(f.plannedStart??f.start);
 const minutes=Math.round(offset/minuteMs);
 return minutes?Math.abs(minutes)+' min '+(minutes<0?'early':'late'):'';
}
