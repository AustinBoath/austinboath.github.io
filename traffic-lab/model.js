'use strict';
const STUDY_SECONDS=1800, SAMPLE=2;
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
   const shared={id:w.id+':'+i,name:tags.name||tags.ref||tags.highway||'Road',speed,kind:tags.highway,assumed:!taggedSpeed||!tags.lanes};
   if(one!=='-1')roads.push({...shared,from:ids[0],to:ids[1],points,lanes:Number(tags['lanes:forward'])||(two?Math.max(1,Math.floor(lanes/2)):lanes)});
   if(two||one==='-1')roads.push({...shared,from:ids[1],to:ids[0],points:[...points].reverse(),lanes:Number(tags['lanes:backward'])||(two?Math.max(1,Math.ceil(lanes/2)):lanes)});
  }
 }
 return {nodes,roads,signals};
}
function axis(road){
 const a=road.points.at(-2),b=road.points.at(-1);
 return Math.abs(b[0]-a[0])>=Math.abs(b[1]-a[1])*Math.cos(b[0]*Math.PI/180)?0:1;
}
function greenAt(node,direction,t){
 return (t+Math.abs(Number(node)%43))%60<29?direction===0:
  (t+Math.abs(Number(node)%43))%60>=31&&direction===1;
}
function junctionSignals(network){
 const approaches=new Map();
 for(const e of network.roads){
  if(!approaches.has(e.to))approaches.set(e.to,[]);
  approaches.get(e.to).push(e);
 }
 const signals=new Set(network.signals);
 for(const [id,roads] of approaches){
  if(roads.length>=3&&new Set(roads.map(axis)).size===2&&roads.some(r=>/^(primary|secondary|tertiary)$/.test(r.kind)))signals.add(id);
 }
 return signals;
}
function simulate(roads,signals,intensity){
 const graph=new Map(),entries=new Map();
 const edges=roads.map(road=>{
  const chain=[0];
  road.points.slice(1).forEach((p,i)=>chain.push(chain.at(-1)+distance(road.points[i],p)));
  const length=chain.at(-1);
  const e={...road,chain,length,axis:axis(road),free:Math.max(1,length/Math.max(1,road.speed)*3.6),capacity:Math.max(1,Math.floor(length/7.5)*road.lanes),line:[],release:0};
  if(!graph.has(e.from))graph.set(e.from,[]);
  graph.get(e.from).push(e);entries.set(e.to,(entries.get(e.to)||0)+1);return e;
 });
 // Seed every mapped direction. More traffic enters at network boundaries and ramps.
 const sources=edges.filter(e=>!e.added);
 const flows=sources.map((e,i)=>{
  const ramp=/_link$/.test(e.kind),boundary=(entries.get(e.from)||0)<=1;
  const rate=(e.rate||(boundary?110:ramp?90:e.speed>=60?48:23))*intensity*Math.min(1,750/Math.max(1,sources.length));
  return {edge:e,rate,credit:(i*0.61803398875)%1,waiting:[],offset:0};
 });
 const frames=[],junctionUse=new Set();
 let completed=0,peak=0,blocked=0,generated=0;
 function enter(vehicle,edge,t){
  vehicle.ready=t+edge.free;vehicle.hops++;
  const options=(graph.get(edge.to)||[]).filter(next=>next.to!==edge.from);
  // Favour continuing along the same corridor, with repeatable turning traffic.
  const straight=options.filter(next=>next.name===edge.name||next.speed>=edge.speed&&axis(next)===edge.axis);
  const hash=(Math.imul(vehicle.id,1664525)+Math.imul(vehicle.hops,1013904223))>>>0;
  const candidates=straight.length&&hash%5<3?straight:options;
  vehicle.next=vehicle.hops>=vehicle.limit?null:candidates[hash%candidates.length]||null;
  edge.line.push(vehicle);
 }
 for(let t=0;t<STUDY_SECONDS;t++){
  junctionUse.clear();
  for(let i=0;i<edges.length;i++){
   const edge=edges[(i+t)%edges.length],vehicle=edge.line[0];
   if(!vehicle||vehicle.ready>t||edge.release>t)continue;
   if(signals.has(edge.to)&&!greenAt(edge.to,edge.axis,t))continue;
   if(junctionUse.has(edge.to))continue;
   const next=vehicle.next;
   if(next&&next.line.length>=next.capacity){blocked++;continue;}
   edge.line.shift();edge.release=t+Math.max(1,2/edge.lanes);
   if((entries.get(edge.to)||0)>1)junctionUse.add(edge.to);
   if(next)enter(vehicle,next,t);else completed++;
  }
  for(const f of flows){
   f.credit+=f.rate/3600;
   while(f.credit>=1){f.credit--;f.waiting.push(++generated);}
   if(f.offset<f.waiting.length&&f.edge.line.length<f.edge.capacity){
    const id=f.waiting[f.offset++];enter({id,hops:0,limit:4+id%7},f.edge,t);
   }
  }
  let total=0;
  const sampled=t%SAMPLE===0, frame=sampled?{roads:{},cars:[]}:null;
  for(const e of edges){
   let queued=0,front=e.length+7.5;
   for(const [i,v] of e.line.entries()){
    const free=Math.min(e.length,Math.max(0,e.length*(1-(v.ready-t)/e.free)));
    const position=Math.max(0,Math.min(free,front-7.5/e.lanes));front=position;
    if(position+1<free||v.ready<=t)queued++;
    if(sampled&&i<28){
     let j=1;
     while(j<e.chain.length-1&&e.chain[j]<position)j++;
     const a=e.points[j-1],b=e.points[j],mix=(position-e.chain[j-1])/(e.chain[j]-e.chain[j-1]||1);
     const lat=a[0]+(b[0]-a[0])*mix,lon=a[1]+(b[1]-a[1])*mix;
     frame.cars.push([v.id,lat,lon,b[0]-a[0],b[1]-a[1]]);
    }
   }
   total+=queued;
   if(sampled&&e.line.length){
    const load=Math.min(1,Math.max(queued/e.capacity*1.7,e.line.length/e.capacity*.75));
    frame.roads[e.id]=Math.max(frame.roads[e.id]||0,load);
   }
  }
  total+=flows.reduce((n,f)=>n+f.waiting.length-f.offset,0);peak=Math.max(peak,total);
  if(sampled)frames.push(frame);
 }
 return {frames,completed,generated,unfinished:generated-completed,peak,blocked};
}
