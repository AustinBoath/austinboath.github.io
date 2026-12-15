// Render a sampled surface-wind field and advect particles through it.
const windUnits={'km/h':1,kt:1/1.852,mph:1/1.609344};
let windUnit='km/h',windTimeOverride=null,scalarOverlay=null;
const windTime=()=>windTimeOverride??Date.now();
const windSpeedLabel=speed=>Math.round(speed*windUnits[windUnit])+' '+windUnit;
const windToggle=document.getElementById('showWind'),windLegend=document.getElementById('windLegend');
const flowPane=map.createPane('surfaceFlow');
flowPane.style.zIndex=350;
flowPane.style.pointerEvents='none';
const windCanvases=['wind-colours','wind-particles'].map(name=>{
 const canvas=document.createElement('canvas');
 canvas.className='surface-flow '+name;canvas.hidden=true;canvas.setAttribute('aria-hidden','true');
 flowPane.append(canvas);return canvas;
});
const [windColours,windParticles]=windCanvases,windCtx=windParticles.getContext('2d');
const windStops=[[0,38,87,156],[20,39,154,126],[40,203,174,47],[65,218,105,50],[100,167,61,133],[145,218,117,209],[220,251,213,242]];
let windGrid,windFrame=0,windPrevious=0,windTimer=0,windMoving=false,windPoints=[];
function windColour(speed,stops=windStops){
 const i=stops.findIndex(stop=>speed<=stop[0]);
 if(i<=0)return i===0?stops[0].slice(1):stops.at(-1).slice(1);
 const a=stops[i-1],b=stops[i],mix=(speed-a[0])/(b[0]-a[0]);
 return a.slice(1).map((v,j)=>Math.round(v+mix*(b[j+1]-v)));
}
function resetWindPoint(point,width,height){
 point.x=Math.random()*width;point.y=Math.random()*height;point.life=40+Math.random()*110;
}
function sampleWindMap(){
 if(!windToggle.checked||windMoving)return;
 const {x:width,y:height}=map.getSize();
 if(!width||!height)return;
 L.DomUtil.setPosition(flowPane,map.containerPointToLayerPoint([0,0]));
 for(const canvas of windCanvases){
  canvas.style.width=width+'px';
  canvas.style.height=height+'px';
 }
 const cols=Math.max(3,Math.ceil(width/15)+1),rows=Math.max(3,Math.ceil(height/15)+1),field=[];
 const time=windTime(),storms=activeCyclones(time);
 const resized=windParticles.width!==width||windParticles.height!==height||!windGrid;
 windColours.width=cols;windColours.height=rows;
 const ctx=windColours.getContext('2d'),image=ctx.createImageData(cols,rows);
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const point=map.containerPointToLatLng([i*width/(cols-1),j*height/(rows-1)]);
  const location=[point.lat,point.lng],k=4*(j*cols+i);
  if(scalarOverlay){
   const value=scalarOverlay.sample(location,time);
   if(value!==null)image.data.set([...windColour(value,scalarOverlay.stops),145],k);
  }else{
   const {east,north}=surfaceWind(location,time,storms);
   field.push([east,-north]);
   image.data.set([...windColour(Math.hypot(east,north)),114],k);
  }
 }
 ctx.putImageData(image,0,0);
 windGrid={width,height,cols,rows,field};
 if(resized){
  windParticles.width=width;windParticles.height=height;
  const count=Math.min(1700,Math.max(200,Math.round(width*height/680)));
  windPoints=Array.from({length:count},()=>{const point={};resetWindPoint(point,width,height);return point;});
 }
 windColours.hidden=false;windParticles.hidden=!!scalarOverlay;
 refreshWindReadout();
}
function windVector(x,y,{width,height,cols,rows,field}){
 const gx=x/width*(cols-1),gy=y/height*(rows-1),i=Math.min(cols-2,Math.floor(gx)),j=Math.min(rows-2,Math.floor(gy));
 const tx=gx-i,ty=gy-j,k=j*cols+i;
 return field[k].map((a,n)=>{
  const top=a+(field[k+1][n]-a)*tx,b=field[k+cols][n],bottom=b+(field[k+cols+1][n]-b)*tx;
  return top+(bottom-top)*ty;
 });
}
function animateWind(time){
 if(!windToggle.checked)return;
 const dt=windPrevious?Math.min(2,(time-windPrevious)/16.67):1;
 windPrevious=time;
 if(windGrid&&!windMoving&&!scalarOverlay){
  const {width,height}=windGrid;
  windCtx.globalCompositeOperation='destination-out';
  windCtx.fillStyle='rgba(0,0,0,.10)';windCtx.fillRect(0,0,width,height);
  windCtx.globalCompositeOperation='source-over';
  windCtx.strokeStyle='rgba(245,252,255,.50)';windCtx.lineWidth=.85;windCtx.beginPath();
  for(const p of windPoints){
   if(p.life--<=0||p.x<0||p.x>=width||p.y<0||p.y>=height){resetWindPoint(p,width,height);continue;}
   const [x,y]=windVector(p.x,p.y,windGrid),scale=dt*.12/(1+Math.hypot(x,y)/85);
   windCtx.moveTo(p.x,p.y);p.x+=x*scale;p.y+=y*scale;windCtx.lineTo(p.x,p.y);
  }
  windCtx.stroke();
 }
 windFrame=requestAnimationFrame(animateWind);
}
function startWind(){
 sampleWindMap();windPrevious=0;
 windFrame=requestAnimationFrame(animateWind);
 windTimer=setInterval(sampleWindMap,20000);
}
function stopWind(){
 cancelAnimationFrame(windFrame);clearInterval(windTimer);
 windCanvases.forEach(canvas=>canvas.hidden=true);windGrid=null;
}
const windPopup=L.popup({className:'wind-readout',autoPan:false});
function refreshWindReadout(){
 if(!windPopup.isOpen())return;
 const point=windPopup.getLatLng(),location=[point.lat,point.lng],time=windTime();
 if(scalarOverlay){
  const temperature=scalarOverlay.sample(location,time);
  windPopup.setContent(temperature===null?'No mapped water at this point':scalarOverlay.label+': '+temperature.toFixed(1)+' °C');
 }else windPopup.setContent('Surface wind: '+windSpeedLabel(weatherAt(location,time).wind));
}
map.on('click',({latlng})=>{
 if(!windToggle.checked)return;
 windPopup.setLatLng(latlng).setContent('').openOn(map);
 refreshWindReadout();
});
windToggle.addEventListener('change',()=>{
 windLegend.hidden=!windToggle.checked;
 if(windToggle.checked)startWind();
 else{windPopup.remove();stopWind();}
});
map.on('movestart zoomstart',()=>{
 windMoving=true;windCanvases.forEach(canvas=>canvas.hidden=true);
});
map.on('moveend zoomend resize',()=>{
 windMoving=false;windGrid=null;sampleWindMap();
});
if(windToggle.checked){windLegend.hidden=false;startWind();}
