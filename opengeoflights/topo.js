'use strict';
const topoMap=L.map('topoMap',{minZoom:2,maxZoom:19}).setView([12,10],2);
const tiles=L.tileLayer('https://tile.opengeofiction.net/ttopo/{z}/{x}/{y}.png',{
 maxZoom:19,attribution:'Topo tiles and coastline © <a href="https://opengeofiction.net/copyright">OpenGeofiction contributors</a>'
}).addTo(topoMap);
tiles.on('tileerror',({tile,coords})=>{
 if(tile.dataset.fallback)return;
 tile.dataset.fallback='yes';
 tile.src='https://tiles05.opengeofiction.net/ogf-carto/'+coords.z+'/'+coords.x+'/'+coords.y+'.png';
});
L.control.scale({imperial:false}).addTo(topoMap);
const terrainPane=topoMap.createPane('inferredTerrain');
terrainPane.style.zIndex=300;terrainPane.style.pointerEvents='none';
const topoCoverage=L.layerGroup();
const wrapTopo=lon=>((lon+180)%360+360)%360-180;
function hasTopoContours(lat,lon){
 return topoSourceSquares.has(Math.floor(lat)+','+Math.floor(wrapTopo(lon)));
}
for(const square of topoSourceSquares){
 const [lat,lon]=square.split(',').map(Number);
 L.rectangle([[lat,lon],[lat+1,lon+1]],{color:'#17588a',weight:1.4,fillOpacity:.05,interactive:false}).addTo(topoCoverage);
}
// The existing global OGF water mask has one bit per Web Mercator pixel.
const coastSize=512,coastDistance=new Uint16Array(coastSize**2);
coastDistance.fill(65535);
const waterQueue=new Uint32Array(coastDistance.length);
let head=0,tail=0;
for(let i=0;i<coastDistance.length;i++){
 if(seaMask.charCodeAt(i>>3)&(1<<(i&7))){
  coastDistance[i]=0;waterQueue[tail++]=i;
 }
}
while(head<tail){
 const i=waterQueue[head++],x=i%coastSize,y=Math.floor(i/coastSize);
 const left=y*coastSize+(x+coastSize-1)%coastSize,right=y*coastSize+(x+1)%coastSize;
 for(const j of [left,right,y?i-coastSize:i,y<coastSize-1?i+coastSize:i]){
  if(coastDistance[j]!==65535)continue;
  coastDistance[j]=coastDistance[i]+1;waterQueue[tail++]=j;
 }
}
function terrainNoise(lat,lon,period){
 const x=(wrapTopo(lon)+180)/360*period,y=(lat+90)/360*period;
 const i=Math.floor(x),j=Math.floor(y);
 const smooth=v=>v*v*(3-2*v);
 const u=smooth(x-i),v=smooth(y-j);
 const lattice=(a,b)=>{
  let seed=Math.imul(a%period+47,2654435761)^Math.imul(b+61,1597334677);
  seed=Math.imul(seed^(seed>>>16),0x45d9f3b);
  return ((seed^(seed>>>16))>>>0)/4294967295;
 };
 const top=lattice(i,j)*(1-u)+lattice(i+1,j)*u,bottom=lattice(i,j+1)*(1-u)+lattice(i+1,j+1)*u;
 return top*(1-v)+bottom*v;
}
function estimatedElevation(lat,lon){
 const latitude=Math.max(-85.0511,Math.min(85.0511,lat));
 const x=Math.floor((wrapTopo(lon)+180)/360*coastSize);
 const y=Math.floor((1-Math.asinh(Math.tan(latitude*Math.PI/180))/Math.PI)*coastSize/2);
 const pixels=coastDistance[Math.min(511,Math.max(0,y))*coastSize+x];
 if(!pixels)return null;
 const inland=Math.min(1,pixels/9);
 const region=terrainNoise(lat,lon,25),ridge=1-Math.abs(2*terrainNoise(lat,lon,54)-1);
 const detail=terrainNoise(lat,lon,170);
 return 15+inland*(80+300*region+2400*Math.pow(region,2)*ridge**1.6+250*detail);
}
const reliefStops=[[0,143,178,114],[500,199,180,114],[1500,157,119,97],[2500,239,237,228]];
function reliefColor(height,shade){
 const i=Math.max(1,reliefStops.findIndex(stop=>height<=stop[0]));
 const end=height>2500?reliefStops.length-1:i,a=reliefStops[end-1],b=reliefStops[end];
 const ratio=Math.max(0,Math.min(1,(height-a[0])/(b[0]-a[0])));
 return a.slice(1).map((channel,j)=>Math.max(0,Math.min(255,Math.round((channel+(b[j+1]-channel)*ratio)*shade))));
}
const InferredTerrain=L.GridLayer.extend({
 createTile(coords){
  const canvas=document.createElement('canvas'),size=96;
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),image=ctx.createImageData(size,size);
  const world=2**coords.z;
  for(let y=0;y<size;y++){
   const lat=Math.atan(Math.sinh(Math.PI*(1-2*(coords.y+(y+.5)/size)/world)))*180/Math.PI;
   for(let x=0;x<size;x++){
    const lon=(coords.x+(x+.5)/size)/world*360-180;
    if(hasTopoContours(lat,lon))continue;
    const height=estimatedElevation(lat,lon);
    if(height===null)continue;
    const neighbor=estimatedElevation(lat+.12,lon-.12)??height;
    const shade=Math.max(.76,Math.min(1.16,1+(height-neighbor)/240));
    image.data.set([...reliefColor(height,shade),124],4*(y*size+x));
   }
  }
  ctx.putImageData(image,0,0);
  return canvas;
 }
});
const inferred=new InferredTerrain({pane:'inferredTerrain',maxNativeZoom:7,maxZoom:19}).addTo(topoMap);
const inferTerrain=document.getElementById('inferTerrain'),showCoverage=document.getElementById('showCoverage');
const terrainPopup=L.popup({autoPan:false});
inferTerrain.addEventListener('change',()=>{
 if(inferTerrain.checked)inferred.addTo(topoMap);else inferred.remove();
 terrainPopup.remove();
});
showCoverage.addEventListener('change',()=>{
 if(showCoverage.checked)topoCoverage.addTo(topoMap);else topoCoverage.remove();
});
topoMap.on('click',({latlng:{lat,lng}})=>{
 const source=document.createElement('strong');
 if(hasTopoContours(lat,lng))source.textContent='Mapped OGF contour square';
 else{
  const height=estimatedElevation(lat,lng);
  source.textContent=height===null?'Mapped water':inferTerrain.checked?
   'Estimated elevation ≈ '+Math.round(height/25)*25+' m':'No mapped contours recorded here';
 }
 terrainPopup.setLatLng([lat,lng]).setContent(source).openOn(topoMap);
});
