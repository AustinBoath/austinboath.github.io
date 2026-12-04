'use strict';
const $=id=>document.getElementById(id);
const map=L.map('map',{preferCanvas:true,zoomControl:true}).setView([-38.47,136.6],14);
const tiles=L.tileLayer('https://tiles05.opengeofiction.net/ogf-carto/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://opengeofiction.net/copyright">OpenGeofiction contributors</a>'});
const streets=L.layerGroup().addTo(map),dots=L.layerGroup().addTo(map),pins=L.layerGroup().addTo(map);
let network, demo=false, pick='',from=null,to=null,connector=null,trips=[],additions=[],widened=new Map(),runs=null,timer=null,requests=0;
const layers=new Map(), incident=new Map();
function status(text){$('status').textContent=text;}
function setPick(mode){
 pick=mode;connector=null;map.getContainer().style.cursor=mode?'crosshair':'';
 for(const id of ['origin','destination','link','widen'])$(id).setAttribute('aria-pressed',id===mode);
}
function stop(){
 clearInterval(timer);timer=null;$('play').textContent='Play';
}
function invalidate(){
 stop();runs=null;$('replay').hidden=true;$('results').replaceChildren();dots.clearLayers();
 for(const {line,road} of layers.values())line.setStyle(style(road));
}
function style(road){
 return {color:road.added?'#6851ac':widened.has(road.id)?'#176958':'#466763',opacity:road.added?.85:.72,weight:road.added||widened.has(road.id)?5:3,dashArray:road.added?'5 5':null};
}
function list(id,entries,onRemove){
 const ul=$(id);ul.replaceChildren();
 entries.forEach((label,index)=>{
  const li=document.createElement('li'),button=document.createElement('button');
  li.textContent=label;button.textContent='Remove';button.onclick=()=>onRemove(index);li.append(button);ul.append(li);
 });
}
function refreshInputs(){
 pins.clearLayers();
 for(const [id,label,color] of [[from,'Origin','#146452'],[to,'Destination','#aa4e26'],[connector,'Connection start','#6851ac']]){
  if(id!==null)L.circleMarker(network.nodes.get(id),{radius:7,color,fillOpacity:1,interactive:false}).bindTooltip(label,{permanent:true,direction:'top'}).addTo(pins);
 }
 const name=id=>incident.get(id)||'Junction '+id;
 list('trips',trips.map(t=>name(t.from)+' → '+name(t.to)+' · '+t.rate+' veh/h'),i=>{trips.splice(i,1);invalidate();refreshInputs();});
 const keys=[...widened.keys()];
 list('edits',[...keys.map(id=>layers.get(id)?.road.name+' · +'+widened.get(id)+' lane(s) per direction'),...additions.filter((_,i)=>i%2===0).map(r=>r.name)],i=>{
  if(i<keys.length)widened.delete(keys[i]);else additions.splice((i-keys.length)*2,2);
  invalidate();renderRoads();refreshInputs();
 });
 $('run').disabled=!trips.length;
}
function renderRoads(){
 streets.clearLayers();layers.clear();incident.clear();
 for(const road of [...network.roads,...additions]){
  incident.set(road.from,road.name);incident.set(road.to,road.name);
  if(layers.has(road.id))continue;
  const line=L.polyline(road.points,{...style(road),bubblingMouseEvents:true}).addTo(streets);
  line.on('mouseover',()=>{
   const popup=document.createElement('span');
   popup.textContent=road.name+' · '+road.lanes+' lane(s) in shown direction · '+road.speed+' km/h'+(road.assumed?' · includes defaults':'');
   line.bindTooltip(popup).openTooltip();
  });
  line.on('click',e=>{
   if(pick!=='widen')return;
   L.DomEvent.stopPropagation(e);
   if(road.added){status('Pick an existing road to widen.');return;}
   widened.set(road.id,(widened.get(road.id)||0)+1);
   setPick('');invalidate();refreshInputs();status('Added a lane in each mapped direction of '+road.name+'.');
  });
  layers.set(road.id,{line,road});
 }
}
function setNetwork(next,isDemo){
 network=next;demo=isDemo;from=to=null;trips=[];additions=[];widened.clear();
 if(demo)tiles.remove();else tiles.addTo(map);
 setPick('');invalidate();renderRoads();refreshInputs();
 $('network').textContent=(demo?'Synthetic demo · ':'OGF roads · ')+layers.size+' road links · '+network.signals.size+' mapped signals';
}
function showDemo(){
 requests++;$('load').disabled=false;
 const coords=[[-38.473,136.552],[-38.49,136.55],[-38.48,136.573],[-38.48,136.581],[-38.48,136.622],[-38.466,136.592]];
 const nodes=new Map(coords.map((p,i)=>[i,p]));
 const specs=[[0,2,'University Hill'],[1,2,'South Kingsley'],[2,3,'School junction'],[3,4,'Town centre road'],[0,5,'Ridge Road'],[5,4,'East bypass']];
 const roads=specs.flatMap(([from,to,name],i)=>[[from,to],[to,from]].map(([from,to])=>({id:'demo'+i,from,to,name,points:[nodes.get(from),nodes.get(to)],speed:i>=4?20:50,lanes:1})));
 setNetwork({nodes,roads,signals:new Set([3])},true);
 from=0;to=4;trips=[{from,to,rate:1450}];widened.set('demo2',1);renderRoads();refreshInputs();
 map.fitBounds(coords,{padding:[22,22]});status('Demo ready. Run the comparison to see what an extra lane changes.');
}
async function load(){
 if(map.getZoom()<14){status('Zoom to a neighbourhood first (zoom 14 or closer).');return;}
 const b=map.getBounds();
 if(b.getNorth()-b.getSouth()>.095||b.getEast()-b.getWest()>.13){status('Zoom in one more level to keep the study area small.');return;}
 const box=[b.getSouth(),b.getWest(),b.getNorth(),b.getEast()].map(x=>x.toFixed(6)).join(',');
 const query='[out:json][timeout:20];(way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service)(_link)?$"]('+box+');node["highway"="traffic_signals"]('+box+'););out geom;';
 const generation=++requests;$('load').disabled=true;status('Loading road geometry from OGF…');
 try{
  const res=await fetch('https://overpass.opengeofiction.net/api/interpreter?data='+encodeURIComponent(query),{signal:AbortSignal.timeout(25000)});
  if(!res.ok)throw Error('HTTP '+res.status);
  const next=buildRoads(await res.json());
  if(generation!==requests)return;
  if(!next.roads.length){status('No drivable roads found in this view. Try a built-up area.');return;}
  if(next.roads.length>5000){status('This area has too many links. Zoom in before loading.');return;}
  setNetwork(next,false);status('Roads loaded. Pick an origin and a destination.');
 }catch(e){if(generation===requests)status('OGF roads could not load. Retry or use the demo network.');}
 finally{if(generation===requests)$('load').disabled=false;}
}
function nearest(point){
 let best=null,min=Infinity;
 for(const [id,p] of network.nodes){
  const d=distance(p,point);if(d<min){min=d;best=id;}
 }
 return best;
}
map.on('click',e=>{
 if(!pick||pick==='widen')return;
 const id=nearest([e.latlng.lat,e.latlng.lng]);if(id===null)return;
 if(pick==='link'){
  if(connector===null){connector=id;status('Pick the other end of the connection.');refreshInputs();return;}
  if(connector===id){status('Choose a different junction.');return;}
  const a=connector,b=id;
  if(additions.some(r=>r.from===a&&r.to===b)){status('This connection already exists.');return;}
  const name='New connection '+(additions.length/2+1),key='new:'+a+':'+b;
  for(const [from,to] of [[a,b],[b,a]])additions.push({id:key,name,from,to,points:[network.nodes.get(from),network.nodes.get(to)],speed:40,lanes:1,added:true});
  setPick('');invalidate();renderRoads();status('Added a two-way, 40 km/h test connection.');
 }else{
  if(pick==='origin')from=id;else to=id;
  setPick('');status(from!==null&&to!==null?'Ready to add this trip demand.':'Pick the other end of the trip.');
 }
 refreshInputs();
});
for(const id of ['origin','destination','widen','link'])$(id).onclick=()=>{
 setPick(pick===id?'':id);refreshInputs();status(pick==='widen'?'Click a road to widen it.':pick?'Select a point on the road network.':'');
};
$('load').onclick=load;$('demo').onclick=showDemo;
$('location').onsubmit=e=>{
 e.preventDefault();
 const raw=$('place').value.trim(),match=raw.match(/#map=(\d+)\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/)||raw.match(/^()([+-]?\d+(?:\.\d+)?)[,\s]+([+-]?\d+(?:\.\d+)?)$/);
 if(!match||Math.abs(Number(match[2]))>85||Math.abs(Number(match[3]))>180){status('Enter an OGF map link or latitude and longitude.');return;}
 tiles.addTo(map);map.setView([Number(match[2]),Number(match[3])],Math.max(14,Math.min(19,Number(match[1])||15)));status('Select Load roads in view to import this area.');
};
$('demand').onsubmit=e=>{
 e.preventDefault();
 if(from===null||to===null||from===to){status('Pick two different road junctions.');return;}
 if(trips.length>=12){status('Remove a trip demand before adding another (12 maximum).');return;}
 trips.push({from,to,rate:Number($('rate').value)});invalidate();refreshInputs();status('Trip demand added.');
};
$('reset').onclick=()=>{widened.clear();additions=[];invalidate();renderRoads();refreshInputs();};
function drawFrame(){
 if(!runs)return;
 const scenario=Number($('scenario').value),time=Number($('time').value);
 $('clock').textContent=String(Math.floor(time*SAMPLE/60)).padStart(2,'0')+':'+String(time*SAMPLE%60).padStart(2,'0');
 const frame=runs[scenario].frames[time];
 dots.clearLayers();
 for(const [id,{line,road}] of layers){
  const state=frame[id],ratio=state?.ratio||0;
  line.setStyle({...style(road),color:ratio>=.85?'#bd352d':ratio>.25?'#ba771a':state?'#15785b':style(road).color,opacity:road.added&&!scenario ? .23 : .86});
  if(!state||map.getZoom()<14)continue;
  const points=state.reverse?[...road.points].reverse():road.points;
  const cumulative=[0];
  for(let i=1;i<points.length;i++)cumulative.push(cumulative.at(-1)+distance(points[i-1],points[i]));
  for(const fraction of state.particles){
   const d=fraction*cumulative.at(-1),i=Math.max(1,cumulative.findIndex(x=>x>=d)),a=points[i-1],b=points[i],u=(d-cumulative[i-1])/(cumulative[i]-cumulative[i-1]||1);
   L.circleMarker([a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u],{radius:2.6,color:'#fff8dc',weight:1,fillColor:'#12363a',fillOpacity:1,interactive:false}).addTo(dots);
  }
 }
}
$('scenario').onchange=$('time').oninput=drawFrame;
$('play').onclick=()=>{
 if(timer){stop();return;}
 if(Number($('time').value)===Number($('time').max))$('time').value=0;
 $('play').textContent='Pause';timer=setInterval(()=>{
  $('time').value=Number($('time').value)+1;drawFrame();
  if(Number($('time').value)===Number($('time').max))stop();
 },180);
};
$('run').onclick=()=>{
 stop();const first=simulate(network.roads,network.signals,trips);
 const changed=network.roads.map(r=>({...r,lanes:r.lanes+(widened.get(r.id)||0)}));
 runs=[first,simulate([...changed,...additions],network.signals,trips)];
 const rows=[['Trips completed',x=>x.completed],['Still in network or waiting',x=>x.unfinished],['No route',x=>x.unrouted],
  ['Peak vehicles queued',x=>x.peak],['Blocked link-seconds',x=>x.blocked],['Mean delay (completed)',x=>x.delay===null?'—':Math.round(x.delay)+' s']];
 const table=document.createElement('table');
 table.innerHTML='<thead><tr><th>Metric</th><th>Original</th><th>Changed</th></tr></thead><tbody>'+rows.map(([label,value])=>'<tr><th>'+label+'</th>'+runs.map(r=>'<td>'+value(r)+'</td>').join('')+'</tr>').join('')+'</tbody>';
 $('results').replaceChildren(table);$('replay').hidden=false;$('time').value=90;drawFrame();
 status('Both runs use the same demand. Turn restrictions and real signal timings are not modelled.');
};
showDemo();
