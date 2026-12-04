'use strict';
const STUDY_SECONDS=1800, SAMPLE=10;
function distance(a,b){
 const radians=Math.PI/180;
 const y=(b[0]-a[0])*111195,x=(b[1]-a[1])*111195*Math.cos((a[0]+b[0])*radians/2);
 return Math.hypot(x,y);
}
function buildRoads(data){
 const ways=data.elements.filter(x=>x.type==='way'&&x.geometry&&x.nodes);
 const nodes=new Map(),roads=[],signals=new Set(data.elements.filter(x=>x.type==='node'&&x.tags?.highway==='traffic_signals').map(x=>x.id));
 const counts=new Map();
 for(const w of ways)for(const id of new Set(w.nodes))counts.set(id,(counts.get(id)||0)+1);
 for(const w of ways){
  const tags=w.tags||{},one=tags.oneway??(tags.junction==='roundabout'||tags.highway==='motorway'?'yes':'no');
  const taggedSpeed=parseFloat(tags.maxspeed),speed=taggedSpeed?(String(tags.maxspeed).includes('mph')?taggedSpeed*1.609344:taggedSpeed):({motorway:100,trunk:80,primary:60,secondary:50,tertiary:50,residential:40,living_street:20,service:20})[tags.highway]||40;
  const two=!['yes','1','true','-1'].includes(one),lanes=Number(tags.lanes)||1;
  let start=0;
  for(let i=1;i<w.nodes.length;i++){
   const id=w.nodes[i];
   if(i<w.nodes.length-1&&!signals.has(id)&&counts.get(id)===1)continue;
   const ids=[w.nodes[start],id],points=w.geometry.slice(start,i+1).map(p=>[p.lat,p.lon]);start=i;
   if(ids[0]===ids[1])continue;
   nodes.set(ids[0],points[0]);nodes.set(ids[1],points.at(-1));
   const shared={id:w.id+':'+i,name:tags.name||tags.ref||tags.highway||'Road',speed,assumed:!taggedSpeed||!tags.lanes};
   if(one!=='-1')roads.push({...shared,from:ids[0],to:ids[1],points,lanes:Number(tags['lanes:forward'])||(two?Math.max(1,Math.floor(lanes/2)):lanes)});
   if(two||one==='-1')roads.push({...shared,from:ids[1],to:ids[0],points:[...points].reverse(),lanes:Number(tags['lanes:backward'])||(two?Math.max(1,Math.ceil(lanes/2)):lanes)});
  }
 }
 return {nodes,roads,signals};
}
function shortest(graph,from,to){
 const open=new Set([from]),cost=new Map([[from,0]]),previous=new Map();
 while(open.size){
  let node;
  for(const n of open)if(node===undefined||cost.get(n)<cost.get(node))node=n;
  if(node===to){
   const path=[];
   while(previous.has(node)){const e=previous.get(node);path.push(e);node=e.from;}
   return path.reverse();
  }
  open.delete(node);
  for(const edge of graph.get(node)||[]){
   const next=cost.get(node)+edge.free;
   if(next<(cost.get(edge.to)??Infinity)){cost.set(edge.to,next);previous.set(edge.to,edge);open.add(edge.to);}
  }
 }
 return [];
}
function simulate(roads,signals,trips){
 const graph=new Map(),firstDirection=new Map();
 const edges=roads.map(road=>{
  const length=road.points.slice(1).reduce((n,p,i)=>n+distance(road.points[i],p),0);
  if(!firstDirection.has(road.id))firstDirection.set(road.id,road.from);
  const e={...road,reverse:firstDirection.get(road.id)!==road.from,free:Math.max(1,length/Math.max(1,road.speed)*3.6),capacity:Math.max(1,Math.floor(length/7.5)*road.lanes),length,
   headway:2/road.lanes,line:[],release:0};
  if(!graph.has(e.from))graph.set(e.from,[]);
  graph.get(e.from).push(e);return e;
 });
 const flows=trips.map(trip=>({path:shortest(graph,trip.from,trip.to),rate:trip.rate,credit:0,waiting:[],head:0}));
 const frames=[];let completed=0,delay=0,peak=0,blocked=0,generated=0,unrouted=0;
 for(let t=0;t<STUDY_SECONDS;t++){
  for(const edge of edges){
   const vehicle=edge.line[0];
   if(!vehicle||vehicle.ready>t||edge.release>t)continue;
   if(signals.has(edge.to)&&(t+Math.abs(Number(edge.to)%31)+(edge.points[0][0]>edge.points.at(-1)[0]?30:0))%60>=30)continue;
   const next=vehicle.path[vehicle.index+1];
   if(next&&next.line.length>=next.capacity){blocked++;continue;}
   edge.line.shift();edge.release=Math.max(t,edge.release)+edge.headway;
   if(next){
    vehicle.index++;vehicle.ready=t+next.free;next.line.push(vehicle);
   }else{completed++;delay+=Math.max(0,t+1-vehicle.created-vehicle.free);}
  }
  for(const flow of flows){
   flow.credit+=flow.rate/3600;
   while(flow.credit+1e-9>=1){
    flow.credit--;generated++;
    if(!flow.path.length){unrouted++;continue;}
    flow.waiting.push(t);
   }
   const first=flow.path[0];
   while(flow.head<flow.waiting.length&&first.line.length<first.capacity){
    first.line.push({path:flow.path,index:0,created:flow.waiting[flow.head++],ready:t+first.free,free:flow.path.reduce((sum,e)=>sum+e.free,0)});
   }
  }
  let total=0;const frame={};
  for(const e of edges){
   const queued=e.line.filter(v=>v.ready<=t).length;
   total+=queued;
   if(t%SAMPLE===0&&e.line.length){
    const ratio=queued/e.capacity;
    const particles=e.line.slice(0,16).map((v,i)=>v.ready>t?Math.max(0,1-(v.ready-t)/e.free):Math.max(0,1-i*e.lanes**-1*7.5/Math.max(e.length,1)));
    const previous=frame[e.id];
    if(!previous||ratio>previous.ratio)frame[e.id]={ratio,particles,reverse:e.reverse};
   }
  }
  total+=flows.reduce((n,f)=>n+f.waiting.length-f.head,0);peak=Math.max(peak,total);
  if(t%SAMPLE===0)frames.push(frame);
 }
 return {frames,completed,generated,unrouted,unfinished:generated-completed-unrouted,peak,blocked,delay:completed?delay/completed:null};
}
