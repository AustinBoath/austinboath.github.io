// Synthetic local flying. Seed by UTC slot so viewers share the same traffic.
const tuttlefield=airports.findIndex(a=>a.n==='Tuttlefield Airport');
const trainingSlot=20*60000;
function trainingFlights(now){
 if(tuttlefield<0)return [];
 const airport=airports[tuttlefield],slot=Math.floor(now/trainingSlot)*trainingSlot,rows=[];
 for(const startSlot of [slot-trainingSlot,slot]){
  const localHour=new Date(startSlot+(airportOffsets[tuttlefield]??Math.floor(airport.p[1]/15)*60)*60000).getUTCHours();
  if(localHour<8||localHour>=18)continue;
  const w=weatherAt(airport.p,startSlot);
  if(w.rain>0||w.gust>=40)continue;
  const limit=w.gust>=29||w.condition==='Cloudy'?1:3;
  const count=hash('Tuttlefield:'+startSlot)%(limit+1);
  for(let i=0;i<count;i++){
   const key='tuttlefield-'+startSlot+'-'+i,seed=hash(key);
   const start=startSlot+(i*3+seed%4)*60000,seconds=540+(seed%6)*60;
   if(now<start||now>=start+seconds*1000)continue;
   const ident='TUT-'+String(101+i);
   rows.push({id:key,start,s:{key,ident,call:ident,number:101+i,tail:'OG-TUT'+(i+1),
    type:'c172',carrier:'Tuttlefield Flight Training',ends:[tuttlefield,tuttlefield],seconds,training:true}});
  }
 }
 return rows;
}
function trainingGeometry(f){
 if(f.geo)return f.geo;
 const runway=choose(airports[tuttlefield],f.start),h=runway.h;
 const up=project(runway.q,h,2.5),final=project(runway.p,h+180,2.5);
 const steps=[
  {p:runway.p,name:'RWY '+runway.label,kind:'runway'},
  {p:runway.q,name:'Liftoff',via:'RWY',kind:'runway'},
  {p:up,name:'Upwind',kind:'terminal'},
  {p:project(up,h-90,1.9),name:'Crosswind',kind:'terminal'},
  {p:project(final,h-90,1.9),name:'Downwind',kind:'terminal'},
  {p:final,name:'Base to final',kind:'terminal'},
  {p:runway.p,name:'Threshold',via:'APP',kind:'runway'},
  {p:runway.q,name:'Landing roll',via:'RWY',kind:'runway'}
 ];
 const r={...flyByTrack(steps),steps,dep:runway,arr:runway};
 const p=performanceProfile(r,fleet.c172,f.s.key,windRefTime(f.start));
 const peak=Math.max(1,...p.stages.map(s=>s.h)),scale=Math.min(1,320/peak);
 for(const stage of p.stages){stage.h*=scale;stage.height*=scale;}
 return f.geo={r,p};
}
