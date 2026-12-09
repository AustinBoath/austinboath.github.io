// Synthetic local flying. Seed by UTC slot so viewers share the same traffic.
const tuttlefield=airports.findIndex(a=>a.n==='Tuttlefield Airport');
const trainingSlot=20*60000;
function trainingFlights(now){
 if(tuttlefield<0)return [];
 const airport=airports[tuttlefield],slot=Math.floor(now/trainingSlot)*trainingSlot,rows=[];
 for(const startSlot of [slot-trainingSlot,slot]){
  const localHour=new Date(startSlot+(airportOffsets[tuttlefield]??Math.floor(airport.p[1]/15)*60)*60000).getUTCHours();
  const night=localHour>=21||localHour===0;
  if(!night&&(localHour<8||localHour>=18))continue;
  const w=weatherAt(airport.p,startSlot);
  if(w.rain>0||w.gust>=40)continue;
  const limit=w.gust>=29||w.condition==='Cloudy'?1:3;
  const activity=hash('Tuttlefield:'+startSlot);
  const count=night?Number(w.gust<29&&activity%9===0):activity%(limit+1);
  for(let i=0;i<count;i++){
   const key='tuttlefield-'+startSlot+'-'+i,seed=hash(key);
   const start=startSlot+(i*3+seed%4)*60000,seconds=(night?900:540)+(seed%6)*60;
   if(now<start||now>=start+seconds*1000)continue;
   const carrier='Flight Training Concordia';
   rows.push({id:key,start,s:{key,ident:carrier,call:'',tail:'OG-TUT'+(night?4:i+1),
    type:'c172',carrier,ends:[tuttlefield,tuttlefield],seconds,training:true,night}});
  }
 }
 return rows;
}
function trainingGeometry(f){
 if(f.geo)return f.geo;
 const runway=choose(airports[tuttlefield],f.start),h=runway.h;
 const leg=f.s.night?6:2.5,width=f.s.night?3.5:1.9;
 const up=project(runway.q,h,leg),final=project(runway.p,h+180,leg);
 const steps=[
  {p:runway.p,name:'RWY '+runway.label,kind:'runway'},
  {p:runway.q,name:'Liftoff',via:'RWY',kind:'runway'},
  {p:up,name:'Upwind',kind:'terminal'},
  {p:project(up,h-90,width),name:'Crosswind',kind:'terminal'},
  {p:project(final,h-90,width),name:'Downwind',kind:'terminal'},
  {p:final,name:f.s.night?'Simulated instrument final':'Base to final',kind:'terminal'},
  {p:runway.p,name:'Threshold',via:'APP',kind:'runway'},
  {p:runway.q,name:'Landing roll',via:'RWY',kind:'runway'}
 ];
 const r={...flyByTrack(steps),steps,dep:runway,arr:runway};
 const p=performanceProfile(r,fleet.c172,f.s.key,windRefTime(f.start));
 const peak=Math.max(1,...p.stages.map(s=>s.h)),scale=Math.min(1,(f.s.night?750:320)/peak);
 for(const stage of p.stages){stage.h*=scale;stage.height*=scale;}
 return f.geo={r,p};
}
