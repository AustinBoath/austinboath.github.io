// Approximate solar position from UTC, in radians, using a spherical world.
function sunPosition(time){
 const days=time/86400000-10957.5,degree=Math.PI/180;
 const anomaly=(357.529+.98560028*days)*degree;
 const longitude=(280.459+.98564736*days+1.915*Math.sin(anomaly)+.020*Math.sin(2*anomaly))*degree;
 const tilt=(23.439-.00000036*days)*degree;
 const rightAscension=Math.atan2(Math.cos(tilt)*Math.sin(longitude),Math.cos(longitude));
 return {
  lat:Math.asin(Math.sin(tilt)*Math.sin(longitude)),
  lon:rightAscension-((280.46061837+360.98564736629*days)%360)*degree
 };
}
function nightOpacity(lat,lon,sun){
 const elevation=Math.sin(lat)*Math.sin(sun.lat)+Math.cos(lat)*Math.cos(sun.lat)*Math.cos(lon-sun.lon);
 const twilight=Math.max(0,Math.min(1,-elevation/Math.sin(Math.PI/30)));
 return Math.round(104*twilight*twilight*(3-2*twilight));
}
function daylightLayer(map,toggle){
 map.createPane('daylight');
 const pane=map.getPane('daylight');
 pane.style.zIndex=250;
 pane.style.pointerEvents='none';
 const tiles=new Map();
 let sun=sunPosition(Date.now());
 function paint(canvas,coords){
  const size=canvas.width,ctx=canvas.getContext('2d'),image=ctx.createImageData(size,size);
  const scale=2**coords.z;
  for(let y=0;y<size;y++){
   const lat=Math.atan(Math.sinh(Math.PI*(1-2*(coords.y+(y+.5)/size)/scale)));
   for(let x=0;x<size;x++){
    const lon=Math.PI*(2*(coords.x+(x+.5)/size)/scale-1),i=(y*size+x)*4;
    image.data[i]=13;image.data[i+1]=25;image.data[i+2]=62;
    image.data[i+3]=nightOpacity(lat,lon,sun);
   }
  }
  ctx.putImageData(image,0,0);
 }
 const Shade=L.GridLayer.extend({
  createTile(coords){
   const canvas=document.createElement('canvas');
   canvas.width=canvas.height=coords.z<6?128:32;
   canvas.setAttribute('aria-hidden','true');
   tiles.set(canvas,coords);
   paint(canvas,coords);
   return canvas;
  }
 });
 const layer=new Shade({pane:'daylight',maxZoom:19});
 layer.on('tileunload',e=>tiles.delete(e.tile));
 function refresh(){
  if(!map.hasLayer(layer))return;
  sun=sunPosition(Date.now());
  for(const [canvas,coords] of tiles)paint(canvas,coords);
 }
 toggle.addEventListener('change',()=>{
  if(toggle.checked){sun=sunPosition(Date.now());layer.addTo(map);}
  else{layer.remove();tiles.clear();}
 });
 if(toggle.checked)layer.addTo(map);
 setInterval(refresh,30000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
}
daylightLayer(map,document.getElementById('showDaylight'));
