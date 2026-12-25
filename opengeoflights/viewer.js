// Board filtering, arrival/departure switching, UTC clock and escaping adapted
// from AeroBoard display.js (MIT, see vendor/AeroBoard-LICENSE.txt).
function escapeHtml(str){return String(str??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
const E=escapeHtml,map=L.map('map',{preferCanvas:true,minZoom:2,maxZoom:19}).setView([12,10],2);
L.tileLayer('https://tiles05.opengeofiction.net/ogf-carto/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://opengeofiction.net/copyright">OpenGeofiction contributors</a>'}).addTo(map);
L.control.scale({imperial:false}).addTo(map);
let schedule=timetable(),selected=null,mode='traffic',boardType='departure',boardId=publishedPairs[0][2][0][0];
const marks=new Map(),routeLine=L.layerGroup().addTo(map),groundLine=L.layerGroup().addTo(map);
const byAircraft=new Map();
for(const service of schedule){
 const key=aircraftKey(service);
 if(!byAircraft.has(key))byAircraft.set(key,[]);
 byAircraft.get(key).push(service);
}
const visibleUntil=f=>rotationFor(f)?.start??arrival(f)+600000;
const times=t=>new Date(t).toLocaleString('en-AU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC'});
let centerLng=map.getCenter().lng;
map.on('move',()=>{centerLng=map.getCenter().lng;});
const anchorPoint=p=>[p[0],p[1]+360*Math.round((centerLng-p[1])/360)];
const arrival=f=>f.start+f.s.seconds*1000;
function status(f,now){return now<f.start?(f.start>(f.plannedStart??f.start)?'Delayed':'Scheduled'):now>=arrival(f)?'Landed':'En route';}
function groundState(route,elapsed,d,phase){
 const fraction=Math.max(0,Math.min(1,elapsed/route.seconds));
 const progress=fraction-Math.sin(2*Math.PI*fraction)/(2*Math.PI);
 const distance=route.distance*progress;
 const p=trackPosition(route,distance);
 const heading=bearing(trackPosition(route,Math.max(0,distance-.008)),trackPosition(route,Math.min(route.distance,distance+.008)));
 return {p,heading,d,phase,taxiDistance:distance,alt:0,speed:route.distance*3600/route.seconds*(1-Math.cos(2*Math.PI*fraction))};
}
function fullState(f,now){
 const {p,r}=f.geo||(f.geo=f.s.training?trainingGeometry(f):geometry(f.s,f.start));
 const [out,back]=f.taxi||(f.taxi=[r.dep,r.arr].map((rw,i)=>taxiRoute(rw,f.s.ends[i],hash(aircraftKey(f.s)+f.s.ends[i]),!!i,onboard(f.s).capacity>0)));
 const elapsed=(now-f.start)/1000;
 // Keep the published block times and the scheduled gate turnaround intact.
 const scale=Math.min(1,f.s.seconds*.35/((out?.seconds||0)+(back?.seconds||0)));
 const outTime=(out?.seconds||0)*scale,backTime=(back?.seconds||0)*scale;
 if(out&&elapsed<=outTime)return groundState(out,elapsed/scale,0,elapsed<0?'At gate':'Taxiing out');
 const landing=f.s.seconds-backTime;
 if(back&&elapsed>=landing)return groundState(back,(elapsed-landing)/scale,r.distance,elapsed>=f.s.seconds?'At gate':'Taxiing in');
 return flightState(p,r,Math.max(0,Math.min(p.seconds,(elapsed-outTime)*p.seconds/(landing-outTime))));
}
function collect(from,to){
 const rows=[];for(const s of schedule)for(const start of occurrences(s,from-4*3600000,to+20*60000))rows.push(operationalFlight(s,start));
 return rows;
}
const airportPins=new Map();
const servedAirports=new Set(schedule.flatMap(s=>s.ends));
if(tuttlefield>=0)servedAirports.add(tuttlefield);
function refreshAirportPins(){
 const zoom=map.getZoom(),bounds=map.getBounds().pad(.1);
 const detail=Math.min(1,Math.max(0,(zoom-3)/6));
 const style={color:'#536576',weight:1,opacity:.36+.58*detail,fillColor:'#728698',fillOpacity:.28+.62*detail};
 airports.forEach((airport,i)=>{
  const point=anchorPoint(airport.p),pin=airportPins.get(i);
  if(!bounds.contains(point)||(zoom<6&&!servedAirports.has(i)&&!(mode==='board'&&i===boardId))){
   if(pin){pin.remove();airportPins.delete(i);}
   return;
  }
  if(pin){pin.setLatLng(point).setStyle(style).setRadius(4+2*detail);return;}
  const marker=L.circleMarker(point,{...style,radius:4+2*detail,bubblingMouseEvents:false})
   .bindTooltip(E(airportName(i))).on('click',()=>openAirport(i)).addTo(map);
  airportPins.set(i,marker);
 });
}
map.on('moveend',refreshAirportPins);
function openAirport(i){
 boardId=i;
 get('boardAirport').value=airportName(i);
 setMode('board');
 document.querySelector('aside').scrollTop=0;
}
function showAirport(i){
 openAirport(i);
 map.stop().setView(anchorPoint(airports[i].p),Math.max(map.getZoom(),13),{animate:false});
 refreshAirportPins();
 airportPins.get(i)?.openTooltip();
}
function renderAirportWeather(point,now){
 const w=weatherAt(point,now);
 const severe=severeWeather(point,now);
 get('airportWeather').textContent=Math.round(w.temperature)+' °C · '+(severe||w.condition)+(severe?' · Simulated alert':'');
 get('weatherDetails').textContent='Wind '+w.direction+' '+w.wind+' km/h · Gusts '+w.gust+' km/h · '+w.pressure+' hPa';
 const hour=3600000,nextHour=now-now%hour+hour;
 get('hourlyWeather').innerHTML=Array.from({length:24},(_,i)=>{
  const t=nextHour+i*hour,forecast=weatherAt(point,t);
  return '<tr><td>'+clock(t)+'</td><td>'+Math.round(forecast.temperature)+'°<small>'+(severeWeather(point,t)||forecast.condition)+'</small></td><td>'+forecast.direction+' '+forecast.wind+'<small>Gust '+forecast.gust+'</small></td><td>'+forecast.rain.toFixed(1)+'</td></tr>';
 }).join('');
}
function setMode(m){
 mode=m;get('legend').hidden=m!=='detail';for(const id of ['traffic','detail','board'])get(id).hidden=id!==m;
 get('trafficTab').setAttribute('aria-pressed',m!=='board');get('boardTab').setAttribute('aria-pressed',m==='board');
 if(m!=='detail'){get('follow').checked=false;selected=null;routeLine.clearLayers();groundLine.clearLayers();}
 refreshLists();
}
function metrics(rows){return '<dl class="metrics">'+rows.map(([k,v])=>'<div><dt>'+E(k)+'</dt><dd>'+E(v)+'</dd></div>').join('')+'</dl>';}
function endpoint(f,idx){
 const i=f.s.ends[idx],h=handling(f.s,idx),timing=timingLabel(f,idx),plan=idx?f.plannedEnd:f.plannedStart;
 const place=airportPlaces[i]?.[1]||airports[i].city;
 return '<div><small>'+['Departure','Arrival'][idx]+'</small><button type="button" class="airport-link" data-airport="'+i+'" aria-label="Show '+E(airports[i].n)+' on map"><b>'+E(codeAt(i)||'—')+'</b><span>'+E(airports[i].n)+'</span></button><small>'+flagHtml(place)+E(place)+'</small><p>'+times(idx?arrival(f):f.start)+' UTC</p><small>'+times(airportTime(i,idx?arrival(f):f.start))+' local · '+zoneLabel(i)+'</small>'+(timing?'<small><strong>'+timing+'</strong> · Scheduled '+clock(airportTime(i,plan))+' local</small>':'')+'<small>Terminal '+h.terminal+' · Gate '+h.gate+(idx?' · Belt '+h.belt:'')+'</small></div>';
}
get('card').addEventListener('click',event=>{
 const button=event.target.closest('button[data-airport]');
 if(button)showAirport(Number(button.dataset.airport));
});
function selectFlight(f){
 selected=f;setMode('detail');const s=f.s,d=planeDetails(s),g=s.training?trainingGeometry(f):geometry(s,f.start);f.geo=g;
 get('card').innerHTML='<div class="row"><h1>'+E(s.ident)+'</h1><span class="status" id="phase"></span></div>'+(s.training?'':'<strong>'+logoHtml(s)+E(s.carrier)+'</strong>')+'<small>'+E(s.call?s.call+' · ':'')+E(equipment[s.type][0])+(s.training?(s.night?' · Unscheduled night IFR training':' · Unscheduled circuit'):'')+'</small><div class="pair">'+endpoint(f,0)+endpoint(f,1)+'</div>'+(s.training||!f.reason?'':'<p class="muted">'+E(f.reason)+'</p>')+'<div class="progress-label"><span>Flight progress</span><strong id="progressPct">0%</strong></div><div id="progress" role="progressbar" aria-label="Distance flown" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span id="progressFill"></span></div><div id="liveMetrics"></div><section class="ground-ops" id="groundOps"></section><h2>Aircraft</h2><strong>'+E(fleet[s.type].name)+'</strong><div class="fleet-art"><svg viewBox="0 0 320 76" role="img" aria-label="Illustrated aircraft profile"><path d="M20 49 L52 47 L32 17 L45 17 L80 43 L205 42 L235 40 Q252 40 270 48 Q292 55 267 58 L184 61 L140 72 L121 72 L146 60 L65 57 L23 53Z" fill="currentColor"/><path d="M74 48H239" stroke="#b9dcd9" stroke-width="2" stroke-dasharray="4 4"/></svg></div>'+metrics([['Registration',d.registration],['Type code',d.type],['Simulated hex',d.hex],['Engines',d.engine],['Age',d.age],['First flight',d.first],['Registered',d.registered],['Delivered',d.delivered],['Rollout',d.rollout]])+'<details><summary>Flight path</summary><p>'+E(g.r.steps.map(i=>i.name).join(' › '))+'</p></details><p class="muted">Simulated timetable, handling and aircraft records. </p>';
 routeLine.clearLayers();groundLine.clearLayers();
 f.trail={next:1,tip:null,band:null,remaining:null,color:null,shift:null};
 const here=anchorPoint(fullState(f,Date.now()).p);
 if(!map.getBounds().contains(here))map.panTo(here,{animate:false});
 updateDetail(Date.now());document.querySelector('aside').scrollTop=0;
}
const altitudePalette=[[235,173,25],[85,166,76],[21,159,158],[39,125,193],[102,84,172],[153,58,165]];
function trailColor(height){
 const position=Math.max(0,Math.min(100,Math.round(height/110)));
 const index=Math.min(4,Math.floor(position/20)),mix=(position-index*20)/20;
 return 'rgb('+altitudePalette[index].map((value,c)=>Math.round(value+(altitudePalette[index+1][c]-value)*mix)).join(',')+')';
}
function extendTrail(f,state){
 const {r,p}=f.geo,t=f.trail;
 const shift=360*Math.round((map.getCenter().lng-r.line[Math.max(0,t.next-1)][1])/360);
 if(t.shift!==shift){routeLine.clearLayers();Object.assign(t,{next:1,tip:null,band:null,remaining:null,color:null,shift});}
 const point=q=>[q[0],q[1]+shift];
 function paint(a,b,from,to,layer,stroke){
   const slices=Math.max(1,Math.ceil(Math.abs(heightAt(p,to)-heightAt(p,from))/110));
   for(let j=0;j<slices;j++){
     const color=trailColor(heightAt(p,from+(to-from)*(j+.5)/slices));
     const at=x=>point([a[0]+(b[0]-a[0])*x,a[1]+(b[1]-a[1])*x]);
     if(stroke.color!==color){
       stroke.color=color;
       stroke.band=L.polyline([at(j/slices)],{weight:3,color,interactive:false}).addTo(layer);
     }
     stroke.band.addLatLng(at((j+1)/slices));
   }
 }
 while(t.next<r.line.length&&r.chain[t.next]<=state.d){
   const i=t.next++;
   paint(r.line[i-1],r.line[i],r.chain[i-1],r.chain[i],routeLine,t);
 }
 const prev=r.line[t.next-1],end=[state.p[0],prev[1]+wrap(state.p[1]-prev[1])];
 if(t.tip)t.tip.clearLayers();
 if(state.d>r.chain[t.next-1]){
   if(!t.tip)t.tip=L.layerGroup().addTo(routeLine);
   paint(prev,end,r.chain[t.next-1],state.d,t.tip,{});
 }
 if(!t.remaining)t.remaining=L.polyline([],{color:'#161616',weight:2,dashArray:'1 6',lineCap:'round',interactive:false}).addTo(routeLine);
 const ahead=state.d<r.distance?[point(end),...r.line.slice(t.next).map(point)]:[];
 t.remaining.setLatLngs(ahead);
}
function paintGround(route,progress,layer){
 if(!route||progress<=0){layer.setLatLngs([]);return;}
 const points=route.line.filter((_,i)=>route.chain[i]<progress);
 points.push(trackPosition(route,progress));
 layer.setLatLngs(points.map(anchorPoint));
}
function updateGround(f,s,now){
 const [out,back]=f.taxi,ops=turnaround(f,now);
 if(!f.groundTrail)f.groundTrail=[];
 if(!groundLine.getLayers().length)f.groundTrail=[0,1].map(()=>L.polyline([],{color:'#555e66',weight:4,interactive:false}).addTo(groundLine));
 paintGround(out,now<f.start?0:s.phase==='Taxiing out'?s.taxiDistance:out?.distance,f.groundTrail[0]);
 paintGround(back,now>=arrival(f)?back?.distance:s.phase==='Taxiing in'?s.taxiDistance:0,f.groundTrail[1]);
 const load=ops||onboard(f.s);
 const phase=ops?.phase||s.phase;
 const path=/Taxiing|At gate/.test(s.phase)?(s.phase==='Taxiing in'||now>=arrival(f)?back:out):null;
 const count=now>=arrival(f)&&!ops?0:load.people;
 const freight=now>=arrival(f)&&!ops?0:load.freight;
 const label=load.capacity?count+' / '+load.capacity+' passengers':'Cargo flight';
 get('groundOps').innerHTML='<h2>'+E(ops?'Turnaround · '+phase:'On board')+'</h2>'+
  (ops?'<progress aria-label="Turnaround progress" max="1" value="'+ops.ratio+'"></progress><small>Next flight '+E(ops.next.s.ident)+' · '+clock(ops.next.start)+' UTC</small>':'')+
  '<p>'+label+' · '+freight.toLocaleString('en-AU')+' kg freight</p>'+
  (load.capacity?'<progress aria-label="Passengers on board" max="'+load.capacity+'" value="'+count+'"></progress>':'')+
  (path?'<small>'+(path.mapped?'Mapped taxiways':'Simulated taxiway')+(f.s.ends[s.phase==='Taxiing in'||now>=arrival(f)?1:0]===801&&load.capacity?' · Domestic Terminal':'')+'</small>':'');
 return phase;
}
function updateDetail(now){
 if(!selected)return;const f=selected,s=fullState(f,now),st=status(f,now),r=f.geo.r;
 get('outsideReading').textContent=outsideTemperature(s.p,now,s.alt)+' °C';
 const percent=st==='Landed'?100:st==='Scheduled'||!r.distance?0:Math.max(0,Math.min(100,100*s.d/r.distance));
 get('progressFill').style.width=percent+'%';
 const label=percent===100?'100%':Math.min(99.9,Math.floor(percent*10)/10)+'%';
 get('progressPct').textContent=label;
 get('progress').setAttribute('aria-valuenow',String(percent));
 const trailPoint=s.phase==='Taxiing out'||st==='Scheduled'?r.line[0]:
  s.phase==='Taxiing in'||st==='Landed'?r.line.at(-1):s.p;
 extendTrail(f,{...s,p:trailPoint});
 get('phase').textContent=updateGround(f,s,now);
 get('liveMetrics').innerHTML=metrics([['Ground speed',Math.round(s.speed)+' km/h'],['Altitude',Math.round(s.alt).toLocaleString()+' m / '+Math.round(s.alt/.3048).toLocaleString()+' ft'],['Heading',Math.round(s.heading)%360+'°'],['Travelled',Math.round(s.d).toLocaleString()+' km'],['Remaining',Math.round(r.distance-s.d).toLocaleString()+' km'],['Elapsed',duration(Math.min(f.s.seconds,Math.max(0,(now-f.start)/1000)))],['Time to arrival',duration(Math.max(0,(arrival(f)-now)/1000))]]);
 if(get('follow').checked&&!map.getBounds().pad(-.2).contains(anchorPoint(s.p)))map.panTo(anchorPoint(s.p));
}

// ---- Aircraft markers --------------------------------------------------------
// Performance notes:
//  * A marker lives in the DOM only while it is selected, or on screen and moving
//    (any aircraft, parked ones included, once zoomed in to PARKED_ZOOM).
//  * Off-screen and parked aircraft are refreshed in slices (about every 3 s), not all at once.
//  * New flights get their first expensive computation spread over frames (6 ms budget).
const PARKED_ZOOM=8;
let marksList=[],marksDirty=false;
const rebuildMarks=()=>{marksList=[...marks.values()];marksDirty=false;};
function syncMarkers(now){
 const wanted=new Set();let changed=false;
 const candidates=[...collect(now-DAY,now+15*60000).filter(f=>now<visibleUntil(f)&&f.start<=now+15*60000),...trainingFlights(now)];
 const parked=new Set(candidates.filter(f=>now>=arrival(f)&&rotationFor(f)).map(f=>aircraftKey(f.s)+'|'+f.s.ends[1]));
 for(const f of candidates){
  if(f.start>now&&parked.has(aircraftKey(f.s)+'|'+f.s.ends[0]))continue;
  wanted.add(f.id);if(marks.has(f.id))continue;
  const marker=L.marker(anchorPoint(airports[f.s.ends[0]].p),{icon:L.divIcon({className:f.s.type==='c172'?'plane light-plane':'plane',html:f.s.type==='c172'?'<span><i></i></span>':'<span>✈</span>',iconSize:[28,28],iconAnchor:[14,14]})});
  marker.bindTooltip(E(f.s.ident));marker.on('click',()=>selectFlight(f));
  marks.set(f.id,{f,marker,shown:false});changed=true;
 }
 for(const [id,m] of marks)if(!wanted.has(id)){m.marker.remove();marks.delete(id);changed=true;}
 if(changed)rebuildMarks();
}
function updateMark(m,now,view,zoom){
 const {f,marker}=m,isSel=f.id===selected?.id;
 if(now-(m.untilAt||0)>1000){m.until=visibleUntil(f);m.untilAt=now;}
 if(now>=m.until){marker.remove();marks.delete(f.id);marksDirty=true;return;}
 const state=fullState(f,now),p=anchorPoint(state.p),moving=state.speed>.01;
 m.p=p;m.idle=!moving;
 const show=isSel||(view.contains(p)&&(moving||zoom>=PARKED_ZOOM));
 if(!show){if(m.shown){marker.remove();m.shown=false;}return;}
 if(!m.shown){marker.addTo(map);m.shown=true;m.px=null;}
 const h=state.heading,px=map.project(p);
 // Skip the DOM write when the plane has not visibly moved.
 if(m.px&&m.sel===isSel&&m.moving===moving&&Math.abs(px.x-m.px.x)<.4&&Math.abs(px.y-m.px.y)<.4&&Math.abs(h-m.h)<2)return;
 m.px=px;m.h=h;m.moving=moving;m.sel=isSel;
 marker.setLatLng(p);
 const icon=marker.getElement();
 if(!icon)return;
 icon.classList.toggle('idle',!moving);icon.classList.toggle('selected',isSel);
 icon.firstChild.style.transform='translate('+(px.x-Math.round(px.x))+'px,'+(px.y-Math.round(px.y))+'px) rotate('+(h-90)+'deg)';
}
let previous=0,cursor=0;
function animate(t){
 const t0=performance.now(),now=Date.now(),zoom=map.getZoom(),view=map.getBounds().pad(.3);
 // Update rate depends on zoom: planes barely move on screen when zoomed out.
 const gap=zoom<5?1000:zoom<7?400:zoom<9?150:40;
 for(const m of marksList){
  if(m.p!==undefined)continue;
  if(performance.now()-t0>6)break;
  updateMark(m,now,view,zoom);
 }
 if(t-previous>=gap){
  previous=t;
  const hidden=[];
  for(const m of marksList){
   if(m.p===undefined)continue;
   if(m.f.id===selected?.id||(view.contains(m.p)&&(!m.idle||zoom>=PARKED_ZOOM)))updateMark(m,now,view,zoom);
   else hidden.push(m);
  }
  const n=Math.min(hidden.length,Math.ceil(hidden.length*gap/3000));
  for(let k=0;k<n;k++)updateMark(hidden[(cursor+k)%hidden.length],now,view,zoom);
  cursor+=n;
  if(marksDirty)rebuildMarks();
 }
 requestAnimationFrame(animate);
}
map.on('moveend zoomend',()=>{previous=0;});

// ---- Lists and board ---------------------------------------------------------
function attach(container,rows){
 container.querySelectorAll('button[data-row]').forEach(btn=>btn.onclick=()=>selectFlight(rows[+btn.dataset.row]));
}
let limit=45;
const searchText=f=>f.s._q||(f.s._q=[f.s.ident,f.s.carrier,f.s.tail,...f.s.ends.map(airportName)].join(' ').toLowerCase());
function refreshLists(){
 const now=Date.now();if(mode==='detail')return;
 if(mode==='board'){
  const airport=airports[boardId],place=airportPlaces[boardId]?.[1]||airport.city;
  get('boardTitle').textContent=airport.n;
  get('airportInfo').textContent=[codeAt(boardId),airport.i,place,airport.p.map(n=>n.toFixed(3)+'°').join(', '),airport.r.length+' mapped runway'+(airport.r.length===1?'':'s')].filter(Boolean).join(' · ');
  renderAirportWeather(airport.p,now);
  const dir=boardType==='arrival'?1:0,time=f=>dir?arrival(f):f.start;
  const rows=collect(now-2*3600000,now+DAY).filter(f=>f.s.ends[dir]===boardId&&time(f)>=now-2*3600000&&time(f)<=now+DAY).sort((a,b)=>time(a)-time(b));
  get('boardClock').textContent=times(airportTime(boardId,now))+' local · '+zoneLabel(boardId)+' · Previous 2 h and next 24 h';
  get('deps').setAttribute('aria-pressed',!dir);get('arrs').setAttribute('aria-pressed',!!dir);
  get('boardRows').innerHTML=rows.length?'<table><thead><tr><th>Local / UTC</th><th>Flight / '+(dir?'From':'To')+'</th><th>Status</th><th>'+(dir?'Belt':'Gate')+'</th></tr></thead><tbody>'+rows.map((f,i)=>'<tr><td>'+clock(airportTime(boardId,time(f)))+'<small>'+clock(time(f))+' UTC</small></td><td><button data-row="'+i+'">'+E(f.s.ident)+'</button><small>'+E(airportName(f.s.ends[1-dir]))+'</small></td><td>'+status(f,now)+(timingLabel(f,dir)?'<small>'+timingLabel(f,dir)+'</small>':'')+'</td><td>'+handling(f.s,dir)[dir?'belt':'gate']+'</td></tr>').join('')+'</tbody></table>':'<p>No flights in this window.</p>';
  attach(get('boardRows'),rows);return;
 }
 const term=get('filter').value.trim().toLowerCase();
 const rows=[...collect(now-600000,term?now+DAY:now),...trainingFlights(now)].filter(f=>(term?f.start<=now+DAY:f.start<=now&&now<arrival(f))&&searchText(f).includes(term)).sort((a,b)=>Math.abs(a.start-now)-Math.abs(b.start-now));
 get('count').textContent=rows.length+(term?' matching flights':' flights in progress');
 const shown=rows.slice(0,limit);get('flightList').innerHTML=shown.map((f,i)=>'<button class="tile" data-row="'+i+'"><strong>'+E(f.s.ident)+'</strong>'+(f.s.training?(f.s.night?'Night IFR training':'Circuit training'):logoHtml(f.s)+E(f.s.carrier))+'<small>'+E(f.s.ends.map(i=>codeAt(i)||airports[i].n).join(' → '))+' · '+status(f,now)+'</small></button>').join('')+(rows.length>limit?'<button id="more">Show more flights</button>':'');
 attach(get('flightList'),shown);if(get('more'))get('more').onclick=()=>{limit+=50;refreshLists();};
}
let typing;
get('filter').oninput=()=>{limit=45;clearTimeout(typing);typing=setTimeout(refreshLists,200);};get('trafficTab').onclick=get('back').onclick=()=>setMode('traffic');get('boardTab').onclick=()=>setMode('board');
for(const [id,value] of [['deps','departure'],['arrs','arrival']])get(id).onclick=()=>{boardType=value;refreshLists();};
const airportChoices=new Map(airports.map((a,i)=>[airportName(i),i]));for(const label of airportChoices.keys())get('apList').append(new Option(label));
get('boardAirport').value=airportName(boardId);get('boardAirport').onfocus=e=>e.target.select();
function boardChoice(value){
 const val=value.trim(),idx=Object.keys(airportPlaces).find(i=>airportPlaces[i][0]===val.toUpperCase());
 return airportChoices.get(val)??(idx===undefined?airports.findIndex((a,i)=>codeAt(i)&&codeAt(i).toUpperCase()===val.toUpperCase()):Number(idx));
}
get('boardAirport').oninput=e=>{const i=boardChoice(e.target.value);if(i>=0){showAirport(i);}};
get('boardAirport').onchange=e=>{const i=boardChoice(e.target.value);if(i>=0)boardId=i;e.target.value=airportName(boardId);refreshLists();};
get('follow').onchange=()=>{if(get('follow').checked&&selected)map.setView(anchorPoint(fullState(selected,Date.now()).p),8);};
map.on('dragstart',()=>get('follow').checked=false);
window.addEventListener('storage',()=>location.reload());
const airways=L.layerGroup();
get('showAirways').onchange=e=>{
 if(!e.target.checked){airways.remove();return;}
 if(!airways.getLayers().length)for(const [a,b] of edges)L.polyline(greatCircle(nodes[a].p,nodes[b].p).points,{color:'#476775',opacity:.35,weight:1,interactive:false}).addTo(airways);
 airways.addTo(map);
};
setMode('traffic');refreshAirportPins();syncMarkers(Date.now());requestAnimationFrame(animate);
setInterval(()=>{if(document.hidden)return;syncMarkers(Date.now());refreshLists();},15000);setInterval(()=>updateDetail(Date.now()),1000);
