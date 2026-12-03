elAircraftOptions();
function elAircraftOptions(){const select=document.getElementById('aircraft');select.replaceChildren(...Object.entries(fleet).map(([key,p])=>new Option(p.name,key)));select.value='a320';}
const el=id=>document.getElementById(id);
const map=L.map('map',{zoomControl:false,preferCanvas:true,minZoom:2,maxZoom:19}).setView([-32,137],5);
L.control.zoom({position:'topright'}).addTo(map);
L.control.scale({imperial:false}).addTo(map);
const tiles=L.tileLayer('https://tiles05.opengeofiction.net/ogf-carto/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://opengeofiction.net/copyright">OpenGeofiction contributors</a>'}).addTo(map);
tiles.on('tileerror',()=>el('warning').hidden=false);tiles.on('tileload',()=>el('warning').hidden=true);
const chart=L.layerGroup().addTo(map),overlay=L.layerGroup().addTo(map),airLayer=L.layerGroup().addTo(map);
const selected=['Concordia International Airport','Abbottsville International Airport'].map(n=>airports.find(a=>a.n===n));
const runway=['',''];let plan,profile;
const safe=text=>{const s=document.createElement('span');s.textContent=text;return s;};
function title(a){return [a.c||a.i,a.n].filter(Boolean).join(' · ');}
function selectAirport(i,a){
  if(tracking)planMode();
  selected[i]=a;runway[i]='';el('a'+i).value=title(a);el('choices'+i).replaceChildren();refresh(true);
}
function search(i){
  const list=el('choices'+i),input=el('a'+i);list.replaceChildren();
  const term=input.value===title(selected[i])?'':input.value.trim().toLowerCase();
  const candidates=airports.map(a=>{
    const keys=[a.c,a.i,a.n,a.city].map(x=>x.toLowerCase());
    const score=keys.includes(term)&&term?0:keys.some(k=>k.startsWith(term))?1:keys.some(k=>k.includes(term))?2:3;
    return {a,score};
  }).filter(x=>x.score<3).sort((a,b)=>a.score-b.score).slice(0,35);
  for(const {a} of candidates){
    const btn=document.createElement('button');btn.type='button';btn.textContent=title(a);btn.onclick=()=>selectAirport(i,a);list.append(btn);
  }
  if(!candidates.length)list.append(safe('No matching airports'));
}
for(let i=0;i<2;i++){
  const box=document.createElement('div');box.className='airport';
  box.innerHTML='<label for="a'+i+'">'+(i?'Arrival airport':'Departure airport')+'</label><input id="a'+i+'" aria-controls="choices'+i+'" autocomplete="off" placeholder="Airport name or code"><div class="choices" id="choices'+i+'"></div><div class="rwline"><select id="rw'+i+'" aria-label="'+(i?'Arrival':'Departure')+' runway"></select><button id="view'+i+'">View airport</button></div>';
  el('fields').append(box);const input=el('a'+i);input.value=title(selected[i]);
  input.onfocus=()=>{input.select();search(i);};input.oninput=()=>search(i);
  input.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();el('choices'+i).querySelector('button')?.click();input.blur();}
    if(e.key==='ArrowDown'){e.preventDefault();el('choices'+i).querySelector('button')?.focus();}
    if(e.key==='Escape'){input.value=title(selected[i]);input.blur();}
  };
  box.addEventListener('focusout',e=>{if(!box.contains(e.relatedTarget)){el('choices'+i).replaceChildren();input.value=title(selected[i]);}});
  el('rw'+i).onchange=e=>{runway[i]=e.target.value;refresh(false);};
  el('view'+i).onclick=()=>map.setView(selected[i].p,14);
}
function position(p){return [p[0],p[1]+360*Math.round((map.getCenter().lng-p[1])/360)];}
function nearby(){
  airLayer.clearLayers();if(map.getZoom()<7)return;
  const bounds=map.getBounds();
  for(const a of airports){const p=position(a.p);if(!bounds.contains(p))continue;
    const marker=L.circleMarker(p,{radius:4,color:'#17495d',fillColor:'white',fillOpacity:1,weight:2}).addTo(airLayer);
    marker.bindTooltip(safe(title(a)));
    const menu=document.createElement('div');menu.append(safe(title(a)));
    for(let i=0;i<2;i++){const b=document.createElement('button');b.textContent=i?'Arrive here':'Depart here';b.onclick=()=>{selectAirport(i,a);map.closePopup();};menu.append(document.createElement('br'),b);}
    marker.bindPopup(menu);
  }
}
function network(){
  chart.clearLayers();if(!el('network').checked)return;
  const b=map.getBounds().pad(.12),lines=[];
  for(const [i,j] of edges){
    const p=nodes[i].p,q=nodes[j].p;
    const x=p[1]+wrap(q[1]-p[1]);
    for(let k=Math.ceil((b.getWest()-Math.max(p[1],x))/360); k<=Math.floor((b.getEast()-Math.min(p[1],x))/360);k++)
      lines.push(greatCircle(p,q).points.map(([lat,lon])=>[lat,lon+k*360]));
  }
  L.polyline(lines,{color:'#315e73',opacity:.45,weight:1,dashArray:'4 4',interactive:false}).addTo(chart).bringToBack();
  if(map.getZoom()>=6)for(const n of nodes){const p=position(n.p);if(b.contains(p))L.circleMarker(p,{radius:1.5,weight:1,color:'#456373'}).addTo(chart).bindTooltip(safe(n.name),{permanent:map.getZoom()>=7});}
}
const altitudeStops=[[245,184,31],[95,185,62],[26,174,177],[33,117,201],[72,70,194],[154,57,181]];
function altitudeColor(metres){
  const level=Math.round(Math.min(11000,metres)/11000*100)/20;
  const i=Math.min(4,Math.floor(level)),t=level-i;
  return 'rgb('+altitudeStops[i].map((v,c)=>Math.round(v+(altitudeStops[i+1][c]-v)*t)).join(',')+')';
}
function paint(){
  overlay.clearLayers();if(!plan)return;
  const line=plan.line,bounds=map.getBounds(),lng=line.map(p=>p[1]),min=Math.min(...lng),max=Math.max(...lng);
  for(let k=Math.ceil((bounds.getWest()-max-1)/360);k<=Math.floor((bounds.getEast()-min+1)/360);k++){
    const coords=line.map(p=>[p[0],p[1]+360*k]);
    let start=0,previous=null;
    function drawBand(end){
      if(end>start)L.polyline(coords.slice(start,end+1),{weight:3,color:previous,opacity:1,smoothFactor:0.1,lineCap:'butt',lineJoin:'round',interactive:false}).addTo(overlay);
    }
    for(let i=1;i<coords.length;i++){
      const d=(plan.chain[i]+plan.chain[i-1])/2;
      const altitude=heightAt(profile,d);
      const color=altitudeColor(altitude);
      if(color!==previous){drawBand(i-1);start=i-1;previous=color;}
    }
    drawBand(coords.length-1);
  }
  selected.forEach((a,i)=>{
    const rw=i?plan.arr:plan.dep;

    const p=position(rw?(i?rw.q:rw.p):a.p);
    L.marker(p,{icon:L.divIcon({className:'',html:'<span class="endpoint">'+(i?'B':'A')+'</span>',iconSize:[27,27],iconAnchor:[13,13]})}).addTo(overlay).bindTooltip(safe(title(a)));
  });
}
function fit(){if(plan)map.fitBounds(L.latLngBounds(plan.line),{padding:[36,36],maxZoom:13,animate:false});}
function refresh(autoFit){
  const [a,b]=selected;el('baseInfo').textContent='Hub: '+a.n+' · '+fleet[el('aircraft').value].name+'. Change the departure airport or aircraft below before generating.';plan=a===b?null:flight(a,b,...runway);
  selected.forEach((s,i)=>{
    const pick=el('rw'+i),rw=i?plan?.arr:plan?.dep;pick.replaceChildren(new Option(s.r.length?'Auto runway'+(rw&&!runway[i]?' · '+rw.label:''):'Airport centre · no runway',''));
    for(const r of directions(s))pick.add(new Option('RWY '+r.label+' · '+Math.round(r.km*1000).toLocaleString()+' m',r.id));
    pick.value=runway[i];pick.disabled=!s.r.length;
  });
  el('dist').textContent=plan?Math.round(plan.distance).toLocaleString('en-AU')+' km':'—';
  el('fit').disabled=!plan;el('route').replaceChildren();
  if(plan){
    const list=document.createElement('ol');list.className='legs';
    for(const s of plan.steps){
      if(s.name==='Runway end')continue;
      const li=document.createElement('li');li.append(safe(s.via||'DEP'),document.createTextNode(s.name));list.append(li);
    }
    el('route').append(list);
  }else el('route').textContent='Choose two different airports.';
  profile=plan?performanceProfile(plan,fleet[el('aircraft').value]):null;
  el('time').textContent=profile?durationText(profile.seconds):'—';
  el('startFlight').disabled=!profile||profile.seconds<=0;
  if(autoFit)fit();paint();
}
function durationText(seconds){
  const mins=Math.max(1,Math.round(seconds/60));
  return mins>=60?Math.floor(mins/60)+' h '+mins%60+' min':mins+' min';
}
el('fit').onclick=fit;el('network').onchange=network;
map.on('moveend',()=>{network();nearby();paint();});
