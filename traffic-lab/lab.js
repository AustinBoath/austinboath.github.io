'use strict';
const $=id=>document.getElementById(id);
const map=L.map('map',{preferCanvas:true,zoomControl:true}).setView([-38.47,136.6],14);
const tiles=L.tileLayer('https://tiles05.opengeofiction.net/ogf-carto/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://opengeofiction.net/copyright">OpenGeofiction contributors</a>'});
const streets=L.layerGroup().addTo(map),pins=L.layerGroup().addTo(map);
let network,pick='',connector=null,additions=[],widened=new Map(),runs=null,playing=false,requests=0;
let time=0,lastPaint=0,previous=0,frameKey='',carsBefore=[],carsAfter=new Map();
const layers=new Map();
const overlay=document.createElement('canvas');
overlay.className='vehicles';overlay.setAttribute('aria-hidden','true');map.getContainer().append(overlay);
const ctx=overlay.getContext('2d');
function status(text){$('status').textContent=text;}
function setPick(mode){
 pick=mode;connector=null;map.getContainer().style.cursor=mode?'crosshair':'';
 for(const id of ['link','widen'])$(id).setAttribute('aria-pressed',id===mode);
}
function stop(){
 playing=false;$('play').textContent='Play';
}
function invalidate(){
 stop();runs=null;$('replay').hidden=true;$('results').replaceChildren();ctx.clearRect(0,0,overlay.width,overlay.height);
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
 if(connector!==null)L.circleMarker(network.nodes.get(connector),{radius:7,color:'#6851ac',fillOpacity:1,interactive:false}).bindTooltip('Connection start',{permanent:true,direction:'top'}).addTo(pins);
 const keys=[...widened.keys()];
 list('edits',[...keys.map(id=>layers.get(id)?.road.name+' · +'+widened.get(id)+' lane(s) per direction'),...additions.filter((_,i)=>i%2===0).map(r=>r.name)],i=>{
  if(i<keys.length)widened.delete(keys[i]);else additions.splice((i-keys.length)*2,2);
  invalidate();renderRoads();refreshInputs();
 });

}
function renderRoads(){
 streets.clearLayers();layers.clear();
 for(const road of [...network.roads,...additions]){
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
 network=next;network.activeSignals=junctionSignals(network);additions=[];widened.clear();
 if(isDemo)tiles.remove();else tiles.addTo(map);
 setPick('');invalidate();renderRoads();refreshInputs();
 $('network').textContent=(isDemo?'Synthetic demo · ':'OGF roads · ')+layers.size+' road links · '+network.activeSignals.size+' lights ('+network.signals.size+' mapped)';
}
function showDemo(){
 requests++;$('load').disabled=false;
 const coords=[[-38.473,136.552],[-38.49,136.565],[-38.48,136.573],[-38.48,136.581],[-38.48,136.622],[-38.466,136.581],[-38.496,136.581]];
 const nodes=new Map(coords.map((p,i)=>[i,p]));
 const specs=[[0,2,'University Hill'],[1,2,'South Kingsley'],[2,3,'School junction'],[3,4,'Town centre road'],[0,5,'Ridge Road'],[5,3,'North Cross Road'],[3,6,'South Cross Road'],[6,4,'Town centre ramp']];
 const roads=specs.flatMap(([from,to,name],i)=>[[from,to],[to,from]].map(([from,to])=>({id:'demo'+i,from,to,name,points:[nodes.get(from),nodes.get(to)],speed:i===7?65:45,lanes:1,kind:i===7?'primary_link':i<4?'primary':'residential',rate:i<3&&from===specs[i][0]?580:i===7?150:90})));
 setNetwork({nodes,roads,signals:new Set([3])},true);
 widened.set('demo2',1);renderRoads();refreshInputs();
 map.fitBounds(coords,{padding:[22,22]});run();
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
  if(next.roads.length>2500){status('This area has too many links. Zoom in before loading.');return;}
  setNetwork(next,false);run();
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
 }
 refreshInputs();
});
for(const id of ['widen','link'])$(id).onclick=()=>{
 setPick(pick===id?'':id);refreshInputs();status(pick==='widen'?'Click a road to widen it.':pick?'Select a point on the road network.':'');
};
$('load').onclick=load;$('demo').onclick=showDemo;
$('location').onsubmit=e=>{
 e.preventDefault();
 const raw=$('place').value.trim(),match=raw.match(/#map=(\d+)\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/)||raw.match(/^()([+-]?\d+(?:\.\d+)?)[,\s]+([+-]?\d+(?:\.\d+)?)$/);
 if(!match||Math.abs(Number(match[2]))>85||Math.abs(Number(match[3]))>180){status('Enter an OGF map link or latitude and longitude.');return;}
 tiles.addTo(map);map.setView([Number(match[2]),Number(match[3])],Math.max(14,Math.min(19,Number(match[1])||15)));status('Select Load roads in view to import this area.');
};
$('reset').onclick=()=>{widened.clear();additions=[];invalidate();renderRoads();refreshInputs();};
const colour=load=>load>=.65?'#c83236':load>=.27?'#e7ac22':'#219468';
function resize(){
 const size=map.getSize(),dpr=Math.min(2,devicePixelRatio||1);
 overlay.width=size.x*dpr;overlay.height=size.y*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
}
map.on('resize',resize);resize();
function paint(){
 if(!runs)return;
 const side=Number($('scenario').value),frames=runs[side].frames,index=Math.min(frames.length-1,Math.floor(time/SAMPLE));
 const key=side+':'+index;
 if(key!==frameKey){
  frameKey=key;
  const frame=frames[index];carsBefore=frame.cars;carsAfter=new Map((frames[index+1]?.cars||frame.cars).map(car=>[car[0],car]));
  for(const [id,{line,road}] of layers)line.setStyle({...style(road),color:colour(frame.roads[id]||0),opacity:road.added&&!side ? .2 : .88});
 }
 ctx.clearRect(0,0,overlay.width,overlay.height);
 const ratio=(time-index*SAMPLE)/SAMPLE;
 for(const car of carsBefore){
  const next=carsAfter.get(car[0])||car;
  const lat=car[1]+(next[1]-car[1])*ratio,lon=car[2]+(next[2]-car[2])*ratio;
  const p=map.latLngToContainerPoint([lat,lon]);
  if(p.x<0||p.y<0||p.x>overlay.clientWidth||p.y>overlay.clientHeight)continue;
  const angle=Math.atan2(-car[3],car[4]*Math.cos(lat*Math.PI/180));
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(angle);ctx.translate(0,2);
  ctx.fillStyle='#20353a';ctx.fillRect(-4,-2,8,4);
  ctx.fillStyle=car[0]%3===0?'#f7faf0':car[0]%3===1?'#8bc7fd':'#f8ce9a';
  ctx.fillRect(-3,-1.5,6,3);ctx.restore();
 }
 for(const id of network.activeSignals){
  const p=map.latLngToContainerPoint(network.nodes.get(id));
  for(let axis=0;axis<2;axis++){
   ctx.beginPath();ctx.arc(p.x+(axis?6:-6),p.y-7,4,0,Math.PI*2);
   ctx.fillStyle=greenAt(id,axis,time)?'#0cf18e':'#ff464b';ctx.fill();ctx.lineWidth=1.2;ctx.strokeStyle='#20353a';ctx.stroke();
  }
 }
 $('clock').textContent=String(Math.floor(time/60)).padStart(2,'0')+':'+String(Math.floor(time%60)).padStart(2,'0');
}
function animate(timestamp){
 if(timestamp-lastPaint>=31){
  const dt=previous?Math.min(.15,(timestamp-previous)/1000):0;
  if(playing&&runs){
   time=Math.min(STUDY_SECONDS-SAMPLE,time+dt*6);$('time').value=Math.floor(time);
   if(time>=STUDY_SECONDS-SAMPLE)stop();
  }
  paint();lastPaint=previous=timestamp;
 }
 requestAnimationFrame(animate);
}
$('scenario').onchange=()=>{frameKey='';paint();};
$('time').oninput=()=>{time=Number($('time').value);paint();};
$('play').onclick=()=>{
 if(playing){stop();return;}
 if(time>=STUDY_SECONDS-SAMPLE)time=0;
 playing=true;$('play').textContent='Pause';
};
$('level').oninput=()=>{$('levelLabel').textContent=$('level').value+'%';};
$('level').onchange=()=>run();
function run(){
 stop();
 const intensity=Number($('level').value)/100;
 const first=simulate(network.roads,network.activeSignals,intensity);
 const changed=network.roads.map(r=>({...r,lanes:r.lanes+(widened.get(r.id)||0)}));
 runs=[first,widened.size||additions.length?simulate([...changed,...additions],network.activeSignals,intensity):first];
 const rows=[['Completed trips','completed'],['Waiting or still driving','unfinished'],['Peak vehicles queued','peak'],['Blocked link-seconds','blocked']];
 const table=document.createElement('table');
 table.innerHTML='<thead><tr><th>30-minute total</th><th>Original</th><th>Changed</th></tr></thead><tbody>'+rows.map(([label,value])=>'<tr><th>'+label+'</th>'+runs.map(r=>'<td>'+r[value]+'</td>').join('')+'</tr>').join('')+'</tbody>';
 $('results').replaceChildren(table);$('replay').hidden=false;$('time').max=STUDY_SECONDS-SAMPLE;time=55;$('time').value=time;frameKey='';
 playing=true;$('play').textContent='Pause';paint();
 status('Traffic is running at 6× speed. Signal dots show north–south and east–west phases.');
}
$('run').onclick=run;
showDemo();requestAnimationFrame(animate);
