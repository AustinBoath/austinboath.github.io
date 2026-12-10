// Use the same surface wind snapshot as the active runway selector.
const windToggle=document.getElementById('showWind');
const windPane=map.createPane('surfaceWind');
windPane.style.zIndex=350;
windPane.style.pointerEvents='none';
const windLayer=L.layerGroup();
function drawWind(){
 if(!windToggle.checked)return;
 windLayer.clearLayers();
 const time=runwayWindTime(Date.now()),size=map.getSize();
 for(let y=55;y<size.y-25;y+=96){
  for(let x=48;x<size.x-25;x+=96){
   const point=map.containerPointToLatLng([x,y]);
   const w=weatherAt([point.lat,point.lng],time);
   const heading=(Math.round(w.windFrom)+180)%360;
   const icon=L.divIcon({className:'surface-wind',iconSize:[44,38],iconAnchor:[22,19],
    html:'<span style="transform:rotate('+heading+'deg)">'+(w.wind<2?'•':'↑')+'</span><small>'+w.wind+'</small>'});
   L.marker(point,{pane:'surfaceWind',icon,interactive:false,keyboard:false}).addTo(windLayer);
  }
 }
}
windToggle.addEventListener('change',()=>{
 if(windToggle.checked){windLayer.addTo(map);drawWind();}
 else{windLayer.remove();windLayer.clearLayers();}
});
map.on('moveend resize',drawWind);
setInterval(drawWind,60000);
