'use strict';
const el=id=>document.getElementById(id);
const param=new URLSearchParams(location.search).get('airport');
const airport=airports[Number(param)]&&param!==null?airports[Number(param)]:airports[801];
const runway=choose(airport);
const runwayName=runway?'RWY '+runway.label:'Practice strip';
el('airportTitle').textContent=airport.n+' · Airport Control';
const ctx=el('radar').getContext('2d');
const cadence=22.5, goal=15, lossLimit=3;
let now=0, previous=0, next=0, served=0, missed=0, serial=0, active=null, running=false;
let waiting=[], buttons=new Map();
function announce(message){el('notice').textContent=message;}
function updateReadout(){
 el('score').textContent=served+'/'+goal+' handled · '+missed+'/'+lossLimit+' lost';
 el('runwayStatus').textContent=runwayName+' · '+(active?'Occupied':'Clear');
}
function spawn(){
 const id='SIM'+(++serial+100),arrival=serial%3!==2;
 const plane={id,arrival,expires:now+(arrival?72:95)};
 const button=document.createElement('button');
 button.type='button';button.addEventListener('click',()=>clear(plane));
 el('queue').append(button);buttons.set(plane,button);waiting.push(plane);
}
function remove(plane){
 buttons.get(plane).remove();buttons.delete(plane);
 waiting=waiting.filter(p=>p!==plane);
}
function clear(plane){
 if(!running||active||!buttons.has(plane))return;
 active={...plane,start:now,end:now+(plane.arrival?12:8)};
 remove(plane);
 announce(plane.id+(plane.arrival?' cleared to land.':' cleared for takeoff.'));
 updateQueue();
}
function updateQueue(){
 for(const [plane,button] of buttons){
  button.disabled=!!active||!running;
  button.textContent=plane.id+' · '+(plane.arrival?'Land':'Take off')+' · '+Math.max(0,Math.ceil(plane.expires-now))+' s';
 }
 updateReadout();
}
function start(){
 now=0;previous=0;next=cadence;served=0;missed=0;serial=0;active=null;running=true;
 waiting=[];buttons.clear();el('queue').replaceChildren();el('restart').textContent='Restart game';
 announce('Select an aircraft in the clearance queue.');spawn();updateQueue();
}
function advance(dt){
 now+=dt;
 if(active&&now>=active.end){served++;announce(active.id+' clear of the runway.');active=null;}
 for(const plane of [...waiting])if(now>=plane.expires){
  remove(plane);missed++;announce(plane.id+(plane.arrival?' diverted.':' cancelled.'));
 }
 if(served>=goal||missed>=lossLimit){
  running=false;announce(served>=goal?'Shift complete. Play again to run another shift.':'Shift ended. Restart to try again.');
 }else if(now>=next){spawn();next+=cadence;}
 updateQueue();
}
function aircraft(x,y,heading,color){
 ctx.save();ctx.translate(x,y);ctx.rotate(heading);
 ctx.fillStyle=color;ctx.beginPath();
 for(const [px,py] of [[16,0],[9,-3],[2,-3],[-6,-12],[-10,-12],[-7,-3],[-14,-2],[-17,-6],[-19,-6],[-17,0],[-19,6],[-17,6],[-14,2],[-7,3],[-10,12],[-6,12],[2,3],[9,3]]){
  ctx.lineTo(px,py);
 }
 ctx.closePath();ctx.fill();ctx.restore();
}
function draw(){
 ctx.fillStyle='#102c34';ctx.fillRect(0,0,720,420);
 ctx.strokeStyle='#284953';ctx.lineWidth=1;
 for(let x=0;x<720;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,420);ctx.stroke();}
 for(let y=0;y<420;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(720,y);ctx.stroke();}
 ctx.fillStyle='#50636a';ctx.fillRect(184,185,350,40);ctx.fillRect(330,225,16,80);ctx.fillRect(330,291,145,35);
 ctx.fillStyle='#e9ebe1';for(let x=198;x<520;x+=24)ctx.fillRect(x,204,12,2);
 ctx.font='bold 16px system-ui';ctx.fillText(runwayName,188,175);ctx.fillText('APRON',398,349);
 waiting.forEach((p,i)=>{
  const phase=now*.38+i*.9;
  const x=p.arrival?105+56*Math.cos(phase):460-i*17,y=p.arrival?105+44*Math.sin(phase):310;
  aircraft(x,y,p.arrival?phase+Math.PI/2:Math.PI,p.arrival?'#59d6c7':'#ffce63');
 });
 if(active){
  const f=(now-active.start)/(active.end-active.start);
  const x=active.arrival?45+Math.min(f/.78,1)*390:184+f*488;
  aircraft(x,active.arrival&&f>.78?205+(f-.78)/.22*98:205,0,'#fff');
 }
}
function frame(time){
 if(previous&&running)advance(Math.min((time-previous)/1000,.1));
 previous=time;draw();requestAnimationFrame(frame);
}
el('restart').onclick=start;updateReadout();requestAnimationFrame(frame);
