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
 windPhase.textContent=hours<0?Math.abs(hours)+' h ago':hours>0?'+'+hours+' h forecast':'Live wind';
 windHours.setAttribute('aria-valuetext',windPhase.textContent+' · '+windDate.textContent);
 sampleWindMap();
}
function showWindUnits(){
 windUnit=windUnitPicker.value;
 const labels=[0,20,40,65,100].map((speed,i)=>{
  const span=document.createElement('span');
  span.textContent=Math.round(speed*windUnits[windUnit])+(i===4?'+':'');return span;
 });
 document.getElementById('windScaleLabels').replaceChildren(...labels);
 refreshWindReadout();
}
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
