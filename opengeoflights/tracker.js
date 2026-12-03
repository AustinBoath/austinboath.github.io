const flights=new Map(),storageKey='ogf-flight-log-v1';
let tracking=null;
function saveFlights(){
  try{localStorage.setItem(storageKey,JSON.stringify([...flights.values()].filter(f=>!f.record.service).map(f=>f.record)));}catch{el('saveMessage').textContent='Browser storage is unavailable. Keep this tab open to track this session.';}
}
function addFlight(record,route){
  const [a,b]=record.ends.map(i=>airports[i]),plane=fleet[record.type];
  if(!a||!b||a===b||!plane||!Number.isFinite(record.start))return;
  route=route||flight(a,b,...record.runways);
  if(!route.distance)return;
  const perf=performanceProfile(route,plane,record.id+"|"+record.start);
  const marker=L.marker(position(route.line[0]),{title:record.id,alt:record.id,zIndexOffset:1500,icon:L.divIcon({className:'air-icon',html:'<span aria-hidden="true">✈</span>',iconSize:[34,34],iconAnchor:[17,17]})}).addTo(map);
  const f={record,route,perf,marker,a,b,plane};
  flights.set(record.id,f);
  marker.bindTooltip(safe([record.airline,record.id].filter(Boolean).join(" · ")));marker.on('click',()=>inspect(record.id));
  el('tracked').add(new Option(record.id+' · '+(a.c||a.n)+' → '+(b.c||b.n),record.id));
  el('tracker').hidden=false;
  return f;
}
function planMode(){
  tracking=null;document.querySelector('aside').classList.remove('tracking');
  el('info').hidden=true;el('newPlan').hidden=true;el('tracked').value='';
}
function inspect(id){
  const f=flights.get(id);if(!f)return;
  tracking=f;selected.splice(0,2,f.a,f.b);runway.splice(0,2,...f.record.runways);
  selected.forEach((a,i)=>el('a'+i).value=title(a));el('aircraft').value=f.record.type;
  refresh(false);
  document.querySelector('aside').classList.add('tracking');el('tracked').value=id;
  el('info').hidden=false;el('newPlan').hidden=false;
  el('call').textContent=id;el('model').textContent=[f.record.airline,f.plane.name].filter(Boolean).join(' · ');
  el('citypair').textContent=f.a.n+' → '+f.b.n;
  el('departureUtc').textContent=new Date(f.record.start).toLocaleString('en-AU',{timeZone:'UTC',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const eta=new Date(f.record.start+f.perf.seconds*1000);
  el('eta').textContent=new Intl.DateTimeFormat('en-AU',{timeZone:'UTC',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(eta);
  const now=flightState(f.perf,f.route,Math.max(0,(Date.now()-f.record.start)/1000));
  if(el('follow').checked)map.setView(position(now.p),now.phase==='Takeoff roll'?14:8,{animate:false});else fit();
  tick();document.querySelector('aside').scrollTop=0;
}
function tick(updatePanel=true){
  for(const f of flights.values()){
    const dt=Math.max(0,(Date.now()-f.record.start)/1000),s=flightState(f.perf,f.route,dt),p=position(s.p);
    f.marker.setLatLng(p);
    const icon=f.marker.getElement();
    if(icon){
      icon.classList.toggle('active',f===tracking);
      const pixel=map.project(p,map.getZoom());
      const x=pixel.x-Math.round(pixel.x),y=pixel.y-Math.round(pixel.y);
      icon.firstChild.style.transform='translate('+x+'px,'+y+'px) rotate('+(s.heading-90)+'deg)';
    }
    if(f!==tracking||!updatePanel)continue;
    const elapsed=Math.floor(Math.min(dt,f.perf.seconds));
    el('phase').textContent=Date.now()<f.record.start?'Scheduled':s.phase;el('gs').textContent=Math.round(s.speed)+' km/h';
    el('alt').textContent=Math.round(s.alt).toLocaleString()+' m · '+Math.round(s.alt/.3048).toLocaleString()+' ft';
    el('hdg').textContent=String(Math.round(s.heading)%360).padStart(3,'0')+'°';
    el('remaining').textContent=Math.max(0,f.route.distance-s.d).toLocaleString('en-AU',{maximumFractionDigits:1})+' km';
    el('elapsed').textContent=[Math.floor(elapsed/3600),Math.floor(elapsed/60)%60,elapsed%60].map(n=>String(n).padStart(2,'0')).join(':');
    el('progress').value=100*s.d/f.route.distance;
    if(el('follow').checked&&!map.getBounds().pad(-.18).contains(p))map.panTo(p,{animate:true,duration:.5});
  }
}
el('aircraft').onchange=()=>refresh(false);
el('timing').onchange=()=>{
  const later=el('timing').value==='later';
  el('scheduleField').hidden=!later;
  el('startFlight').textContent=later?'Schedule flight':'Start flight';
  if(later&&!el('departureTime').value){
    const next=new Date(Date.now()+3600000);
    el('departureTime').value=new Date(next.getTime()-next.getTimezoneOffset()*60000).toISOString().slice(0,16);
  }
};
el('departureTime').oninput=e=>e.target.setCustomValidity('');
el('startFlight').onclick=()=>{
  if(!plan||!profile?.seconds)return;
  const id='OGF'+(Math.max(100,...[...flights.keys()].filter(k=>/^OGF[0-9]+$/.test(k)).map(k=>Number(k.slice(3))||0))+1);
  const field=el('departureTime');
  const start=el('timing').value==='later'?new Date(field.value).getTime():Date.now();
  if(el('timing').value==='later'&&(!Number.isFinite(start)||start<=Date.now())){
    field.setCustomValidity('Choose a departure in the future.');field.reportValidity();return;
  }
  addFlight({id,start,ends:selected.map(a=>airports.indexOf(a)),runways:[...runway],type:el('aircraft').value},plan);
  saveFlights();inspect(id);
};
el('tracked').onchange=e=>inspect(e.target.value);
el('newPlan').onclick=()=>{planMode();fit();};
el('follow').onchange=()=>{if(tracking&&el('follow').checked)tick();};
map.on('dragstart',()=>{if(tracking)el('follow').checked=false;});
el('fit').onclick=()=>{if(tracking)el('follow').checked=false;fit();};
refresh(true);
try{
  for(const r of JSON.parse(localStorage.getItem(storageKey)||'[]'))addFlight(r);
}catch{}
if(flights.size)inspect([...flights.keys()].at(-1));
let lastFrame=0,lastPanel=0;
function animate(t){
  if(t-lastFrame>=30){const panel=t-lastPanel>=500;tick(panel);lastFrame=t;if(panel)lastPanel=t;}
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
