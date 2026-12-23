const el=id=>document.getElementById(id);
const map=L.map('map',{zoomControl:false,minZoom:2,maxZoom:19,maxBounds:[[-85.05113,-Infinity],[85.05113,Infinity]]}).setView([18,6],3);
L.control.zoom({position:'topright'}).addTo(map);
L.control.scale({imperial:false}).addTo(map);
const tiles=L.tileLayer('https://tiles05.opengeofiction.net/ogf-carto/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://opengeofiction.net/copyright">OpenGeofiction contributors</a>'}).addTo(map);
tiles.on('tileerror',()=>el('notice').hidden=false);
tiles.on('tileload',()=>el('notice').hidden=true);
const overlay=L.layerGroup().addTo(map), stops=[null,null],names=['A','B'];
let active=0, route;
const history=[];
function draw(){
  overlay.clearLayers();
  const bounds=map.getBounds(),west=bounds.getWest(),east=bounds.getEast();
  function copies(min,max,render){
    for(let k=Math.ceil((west-max-1)/360);k<=Math.floor((east-min+1)/360);k++) render(360*k);
  }
  if(route){
    const lons=route.points.map(p=>p[1]);
    copies(Math.min(...lons),Math.max(...lons),shift=>{
      const pts=route.points.map(([lat,lon])=>[lat,lon+shift]);
      L.polyline(pts,{color:'white',weight:7,interactive:false}).addTo(overlay);
      L.polyline(pts,{color:'#a9472d',weight:3.5,interactive:false}).addTo(overlay);
    });
  }
  stops.forEach((p,i)=>{if(p) copies(p[1],p[1],shift=>L.marker([p[0],p[1]+shift],{interactive:false,keyboard:false,icon:L.divIcon({className:'',iconSize:[30,30],iconAnchor:[15,15],html:'<span class="pin '+(i?'end':'')+'">'+names[i]+'</span>'})}).addTo(overlay));});
}
function refresh(){
  route=stops.every(Boolean)?greatCircle(...stops):null;
  names.forEach((name,i)=>{
    const btn=el(name.toLowerCase()),p=stops[i];
    btn.querySelector('small').textContent=p?p.map(v=>v.toFixed(4)).join(', '):'Unselected';
    btn.setAttribute('aria-pressed',active===i);
  });
  el('letter').textContent=names[active];el('clear').disabled=!stops.some(Boolean);
  el('instruction').textContent=(route?'Select either point to reposition it on the map.':'Select '+(active?'an end':'a start')+' point on the map, or enter its coordinates.')+(history.length?' Right-click (or long-press) to undo.':'');
  el('distance').textContent=route?(route.km<1?Math.round(route.km*1000):route.km.toLocaleString('en-AU',{maximumFractionDigits:2})):'—';
  el('unit').textContent=route&&route.km<1?' m':' km';draw();
}
function place(lat,lon){history.push({i:active,prev:stops[active]});stops[active]=[lat,wrap(lon)];if(!stops[1-active])active=1-active;el('position').value='';refresh();}
function undo(){const h=history.pop();if(!h)return;stops[h.i]=h.prev;active=h.i;el('position').value='';refresh();}
map.on('click',e=>place(e.latlng.lat,e.latlng.lng));map.on('moveend',draw);
map.on('contextmenu',e=>{L.DomEvent.preventDefault(e.originalEvent);undo();});
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!/^(INPUT|TEXTAREA)$/.test(e.target.tagName)){e.preventDefault();undo();}
});
names.forEach((n,i)=>el(n.toLowerCase()).onclick=()=>{active=i;el('position').value='';refresh();});
el('clear').onclick=()=>{stops.fill(null);active=0;history.length=0;el('position').value='';refresh();};
el('position').oninput=e=>e.target.setCustomValidity('');
el('coords').onsubmit=e=>{
  e.preventDefault();const field=el('position'),parts=field.value.split(',').map(s=>s.trim());
  const [lat,lon]=parts.map(Number);
  if(parts.length!==2||parts.some(s=>!s)||!Number.isFinite(lat+lon)||Math.abs(lat)>90||Math.abs(lon)>180){
    field.setCustomValidity('Enter latitude (−90 to 90), then longitude (−180 to 180), separated by a comma.');field.reportValidity();return;
  }
  place(lat,lon);map.panTo([Math.max(-85,Math.min(85,lat)),lon]);
};
refresh();
