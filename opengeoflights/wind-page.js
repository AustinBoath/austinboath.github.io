const windHours=document.getElementById('windHours'),windUnitPicker=document.getElementById('windUnit');
const windPlay=document.getElementById('windPlay'),windNow=document.getElementById('windNow');
const windDate=document.getElementById('windDate'),windPhase=document.getElementById('windPhase');
const windHourMs=3600000;
let windTimelineBase=Date.now(),windPlayback;
function updateWindTimeline(){
 const hours=Number(windHours.value);
 if(hours===0&&!windPlayback)windTimelineBase=Date.now();
 windTimeOverride=hours?windTimelineBase+hours*windHourMs:null;
 const date=new Date(windTime());
 const iso=date.toISOString();
 windDate.textContent=iso.slice(0,10)+' '+iso.slice(11,16)+' UTC';
 windPhase.textContent=hours<0?Math.abs(hours)+' h ago':hours>0?'+'+hours+' h forecast':'Live conditions';
 windHours.setAttribute('aria-valuetext',windPhase.textContent+' · '+windDate.textContent);
 sampleWindMap();
}
const airStops=[[-45,67,49,146],[-20,56,96,184],[0,65,168,184],[15,99,174,99],[27,244,196,60],[39,231,98,55],[52,166,41,85]];
const seaStops=[[-2,66,49,141],[5,51,108,184],[12,54,173,192],[20,98,177,109],[26,237,195,63],[30,224,107,62],[33,164,42,92]];
const weatherModes={
 air:{label:'Surface air temperature',sample:(p,t)=>weatherAt(p,t).temperature,stops:airStops},
 sea:{label:'Sea surface temperature',sample:oceanTemperature,stops:seaStops}
};
function showWindUnits(){
 windUnit=windUnitPicker.value;
 const stops=scalarOverlay?.stops||windStops;
 const legend=scalarOverlay?stops.map(s=>s[0]):[0,20,40,65,100];
 const labels=legend.map((value,i)=>{
  const span=document.createElement('span');
  span.textContent=scalarOverlay?value+'°':Math.round(value*windUnits[windUnit])+(i===4?'+':'');return span;
 });
 const colors=(scalarOverlay?stops:stops.slice(0,5)).map(([,r,g,b])=>'rgb('+[r,g,b].join(',')+')');
 document.getElementById('weatherScale').style.background='linear-gradient(90deg,'+colors.join(',')+')';
 document.getElementById('windScaleLabels').replaceChildren(...labels);
 refreshWindReadout();
}
const weatherLayer=document.getElementById('weatherLayer');
weatherLayer.addEventListener('change',()=>{
 scalarOverlay=weatherModes[weatherLayer.value]||null;
 document.getElementById('weatherLayerTitle').textContent=scalarOverlay?.label||'Surface wind';
 document.getElementById('windUnitRow').hidden=!!scalarOverlay;
 windGrid=null;showWindUnits();sampleWindMap();
});
function pauseWindTimeline(){
 clearInterval(windPlayback);windPlayback=null;windPlay.textContent='Play';
}
windHours.addEventListener('input',updateWindTimeline);
windUnitPicker.addEventListener('change',showWindUnits);
windNow.onclick=()=>{pauseWindTimeline();windHours.value=0;updateWindTimeline();};
windPlay.onclick=()=>{
 if(windPlayback){pauseWindTimeline();return;}
 if(Number(windHours.value)===72)windHours.value=-72;
 windPlay.textContent='Pause';
 windPlayback=setInterval(()=>{
  windHours.value=Number(windHours.value)+1;
  updateWindTimeline();
  if(Number(windHours.value)>=72)pauseWindTimeline();
 },420);
 updateWindTimeline();
};
setInterval(()=>{if(Number(windHours.value)===0&&!windPlayback)updateWindTimeline();},30000);
showWindUnits();updateWindTimeline();
