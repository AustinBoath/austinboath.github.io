// Mapped centerlines and parking positions © OpenGeofiction contributors.
function decodeGround(encoded){
 const bytes=atob(encoded),lines=[];
 let offset=0;
 function read(){
  let n=0,part,shift=0;
  do{part=bytes.charCodeAt(offset++);n+=(part&127)*2**shift;shift+=7;}while(part&128);
  return n%2?-(n+1)/2:n/2;
 }
 while(offset<bytes.length){
  const count=read(),line=[];
  let lat=0,lon=0;
  for(let i=0;i<count;i++){lat+=read();lon+=read();line.push([lat/1e6,lon/1e6]);}
  lines.push(line);
 }
 return lines;
}
const groundLayouts={};
const taxiNetworks=new Map();
function mappedTaxi(airport,standIndex,end,passenger){
 if(!groundEncoded[airport])return null;
 const [ways,parking]=groundEncoded[airport];
 const layout=groundLayouts[airport]??={ways:decodeGround(ways),stands:decodeGround(parking)[0]||[]};
 if(!layout?.ways.length)return null;
 if(!taxiNetworks.has(airport)){
  const nodes=new Map();
  for(const way of layout.ways){
   let prev;
   for(const p of way){
    const key=p.join(',');
    if(!nodes.has(key))nodes.set(key,{p,links:new Map()});
    const node=nodes.get(key);
    if(prev&&prev!==node){const length=km(prev.p,node.p);prev.links.set(node,length);node.links.set(prev,length);}
    prev=node;
   }
  }
  taxiNetworks.set(airport,[...nodes.values()]);
 }
 const nodes=taxiNetworks.get(airport);
 const nearest=p=>nodes.reduce((best,n)=>km(p,n.p)<km(p,best.p)?n:best);
 const domestic=project([-38.5188638,136.5637382],125,.045+(standIndex%5)*.012);
 const stands=airport===801&&passenger?[domestic]:layout.stands.length?layout.stands:layout.ways.map(way=>way[Math.floor(way.length/2)]);
 const stand=stands[standIndex%stands.length],start=nearest(stand);
 const cost=new Map([[start,0]]),parent=new Map(),open=new Set([start]);
 let goal=start,best=km(start.p,end);
 while(open.size){
  const node=[...open].reduce((a,b)=>cost.get(a)<=cost.get(b)?a:b);
  open.delete(node);
  const gap=km(node.p,end);
  if(gap<best){goal=node;best=gap;}
  for(const [neighbor,length] of node.links){
   const candidate=cost.get(node)+length;
   if(candidate<(cost.get(neighbor)??Infinity)){
    cost.set(neighbor,candidate);parent.set(neighbor,node);open.add(neighbor);
   }
  }
 }
 if(best>.6||km(stand,start.p)>.85)return null;
 const path=[];
 for(let node=goal;node;node=parent.get(node))path.push(node.p);
 return [stand,...path.reverse(),end];
}
function taxiRoute(runway,airportIndex,standIndex,inbound,passenger){
 if(!runway)return null;
 const airport=airports[airportIndex],end=inbound?runway.q:runway.p;
 let path=mappedTaxi(airportIndex,standIndex,end,passenger);
 const mapped=!!path;
 if(!path){
  // Simulated parallel taxiway, holding point and stand at unmapped fields.
  const [first,last]=airport.r[Number(runway.id.split('-')[0])];
  const heading=bearing(first,last),mid=along(first,last,.5);
  const side=Math.sin((bearing(mid,airport.p)-heading)*Math.PI/180)<0?-90:90;
  const apron=project(mid,heading+side,.26);
  path=[project(apron,heading,(standIndex%25-12)*.014),apron,project(mid,heading+side,.15),project(end,heading+side,.15),end];
 }
 if(inbound)path.reverse();
 const route=flyByTrack(path.map((p,i)=>({p,kind:i&&i<path.length-1?'terminal':'runway'})));
 return {...route,mapped,seconds:Math.max(25,route.distance*3600/22)};
}
function rotationFor(f){
 if('rotation' in f)return f.rotation;
 const airport=f.s.ends[1],plannedEnd=f.plannedEnd??arrival(f);
 const next=(byAircraft.get(aircraftKey(f.s))||[]).flatMap(s=>
  s.ends[0]===airport?occurrences(s,plannedEnd,plannedEnd+DAY).filter(t=>t>=plannedEnd).map(t=>operationalFlight(s,t)):[])
  .sort((a,b)=>a.start-b.start)[0];
 return f.rotation=next&&next.start>=arrival(f)?next:null;
}
function aircraftKey(s){return s.carrier+'|'+s.tail;}
function onboard(s){
 const family=fleet[s.type].family;
 const capacity=/\dF\b|freighter/i.test(fleet[s.type].name)?0:
  ({light:3,utility:12,prop:68,regional:120,jet:189,wide:320,heavy:440})[family]||150;
 const fraction=.58+(hash(s.key)%39)/100;
 return {capacity,people:Math.round(capacity*fraction),freight:Math.round((capacity?capacity*8:52000)*fraction)};
}
function turnaround(f,now){
 const next=rotationFor(f);
 if(!next||now<arrival(f)||now>=next.start)return null;
 const ratio=(now-arrival(f))/(next.start-arrival(f));
 const phase=ratio<.3?'Unloading':ratio<.62?'Refuelling':ratio<.95?'Loading':'Ready at gate';
 const load=ratio<.3?onboard(f.s):onboard(next.s);
 const fill=ratio<.3?1-ratio/.3:Math.max(0,Math.min(1,(ratio-.62)/.33));
 return {...load,people:Math.round(load.people*fill),freight:Math.round(load.freight*fill),phase,ratio,next};
}
