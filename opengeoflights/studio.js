const aptMap=new Map(airports.map((a,i)=>[airportName(i),i]));
for(const label of aptMap.keys())get('airports').append(new Option(label));
for(const [k,a] of Object.entries(fleet))get('type').add(new Option(a.name,k));
let current,editing=null,pendingHubs=[];
let serviceDayShift=0;
function syncTimes(id,i,base,shift,fromLocal=false){
 const utc=get(id),local=get(id+'Local'),hint=get(id+'Zone');
 get(id+'UtcDay').textContent=new Date(base+shift*DAY).toISOString().slice(0,10);
 local.disabled=!airports[i];
 if(local.disabled){local.value='';hint.textContent='Choose an origin airport';return shift;}
 const source=fromLocal?local:utc,target=fromLocal?utc:local;
 if(!source.value){target.value='';hint.textContent=zoneLabel(i);return shift;}
 const [hour,minute]=source.value.split(':').map(Number);
 const offset=offsetAt(i),minutes=hour*60+minute;
 if(fromLocal){
  const utcMinutes=Number(local.dataset.day||0)*1440+minutes-offset;
  shift=Math.floor(utcMinutes/1440);utc.value=clock(utcMinutes*60000);
 }
 const stamp=fromLocal?base+Number(local.dataset.day||0)*DAY+minutes*60000:base+shift*DAY+(minutes+offset)*60000;
 local.value=clock(stamp);local.dataset.day=Math.floor((stamp-base)/DAY);
 hint.textContent=new Date(stamp).toISOString().slice(0,10)+' · '+zoneLabel(i);
 get(id+'UtcDay').textContent=new Date(base+shift*DAY).toISOString().slice(0,10);
 return shift;
}
function syncService(fromLocal=false){
 const existing=current.services.find(s=>s.key===editing);
 const base=Math.floor((existing?.first??Date.now())/DAY)*DAY;
 serviceDayShift=syncTimes('time',resolve(get('origin').value),base,serviceDayShift,fromLocal);
}
get('time').oninput=()=>{serviceDayShift=0;syncService();};
get('timeLocal').oninput=()=>syncService(true);
get('origin').oninput=()=>syncService();
function message(s){get('message').textContent=s;}
function resolve(val){const canonical=Object.keys(airportPlaces).find(i=>airportPlaces[i][0]===val.trim().toUpperCase());return aptMap.get(val)??(canonical!==undefined?Number(canonical):airports.findIndex((a,i)=>codeAt(i)&&codeAt(i).toUpperCase()===val.trim().toUpperCase()));}
function write(c){
 try{localStorage.setItem(studioPrefix+c.id,JSON.stringify(c));current=c;return true;}catch{message('Browser storage is unavailable. Changes were not saved.');return false;}
}
function showHubs(){
 const box=get('hubs');box.replaceChildren();
 pendingHubs.forEach(i=>{const b=document.createElement('button');b.type='button';b.textContent=airportName(i)+' ×';b.onclick=()=>{pendingHubs=pendingHubs.filter(j=>j!==i);showHubs();};box.append(b);});
}
function runways(id,pick){
 const sel=get(id),i=resolve(get(pick).value);
 sel.replaceChildren(new Option(airports[i]?.c==='DCO'?'Wind assigned · 02/20':'Wind assigned',''));sel.disabled=true;
}
function blankLeg(){
 editing=null;serviceDayShift=0;get('number').value=Math.max(99,...current.services.map(s=>Number(s.number)||0))+1;get('origin').value=pendingHubs.length?airportName(pendingHubs[0]):'';get('dest').value='';
 get('tail').value='OG-'+current.code+String(current.services.length+1).padStart(3,'0');get('time').value='08:00';get('period').value=1;get('pair').checked=true;get('submitLeg').textContent='Add service';runways('depR','origin');runways('arrR','dest');syncService();
}
function list(){
 const box=get('services');box.replaceChildren();const reg=new Set(current.services.map(s=>s.tail)).size;
 get('stats').textContent=current.hubs.length+' hubs · '+reg+' aircraft · '+current.services.length+' scheduled legs';
 if(!current.services.length){box.textContent='Your first route will appear here.';return;}
 const table=document.createElement('table');table.innerHTML='<thead><tr><th>Flight</th><th>Route</th><th>Departure → arrival (UTC)</th><th>Aircraft</th><th>Actions</th></tr></thead>';const body=table.createTBody();
 for(const s of [...current.services].sort((a,b)=>a.first%DAY-b.first%DAY||a.number-b.number)){
 const tr=body.insertRow();for(const text of [current.code+s.number,s.ends.map(i=>codeAt(i)||airports[i].n).join(' → '),s.tail])tr.insertCell().textContent=text;
 const timeCell=tr.insertCell(2),timeButton=document.createElement('button');
 timeButton.className='time-button';timeButton.textContent=clock(s.first)+' → '+relativeClock(s.first+flightSeconds(s)*1000,s.first);
 timeButton.title='Edit departure time';timeButton.onclick=()=>openTiming(s);timeCell.append(timeButton);
 const repeat=document.createElement('small');repeat.textContent=s.period===DAY?'Daily':'Every '+s.period/DAY+' days';timeCell.append(repeat);
 const actions=tr.insertCell();for(const name of ['Edit','Remove']){
 const b=document.createElement('button');b.textContent=name;b.onclick=()=>{
 if(name==='Remove'){if(!confirm('Remove '+current.code+s.number+' from your local timetable?'))return;
 if(write({...current,services:current.services.filter(x=>x.key!==s.key)})){list();blankLeg();message('Service removed.');}return;}
 editing=s.key;get('number').value=s.number;get('origin').value=airportName(s.ends[0]);get('dest').value=airportName(s.ends[1]);get('tail').value=s.tail;get('type').value=s.type;get('time').value=clock(s.first);get('period').value=s.period/DAY;get('pair').checked=false;get('submitLeg').textContent='Save service';
 runways('depR','origin');runways('arrR','dest');get('depR').value=s.runways?.[0]||'';get('arrR').value=s.runways?.[1]||'';serviceDayShift=0;syncService();get('number').focus();
 };actions.append(b);}
 }box.append(table);
}
function select(c){
 current=structuredClone(c);pendingHubs=[...current.hubs];get('name').value=c.name;get('prefix').value=c.code;get('callsign').value=c.call;showHubs();blankLeg();list();
}
function menu(id){
 const all=carriers().sort((a,b)=>a.name.localeCompare(b.name));get('carrier').replaceChildren(...all.map(c=>new Option(c.name,c.id)));
 const c=all.find(x=>x.id===id)||all[0];get('carrier').value=c.id;select(c);
}
get('carrier').onchange=e=>menu(e.target.value);
get('new').onclick=()=>{get('carrier').selectedIndex=-1;select({id:crypto.randomUUID(),name:'',code:'',call:'',hubs:[],services:[]});get('name').focus();message('Enter your airline identity and save it before scheduling flights.');};
get('addHub').onclick=()=>{const i=resolve(get('hub').value);if(i<0)return message('Select a mapped airport.');if(!pendingHubs.includes(i))pendingHubs.push(i);get('hub').value='';showHubs();};
get('identity').onsubmit=e=>{e.preventDefault();const name=get('name').value.trim(),code=get('prefix').value.trim().toUpperCase(),call=get('callsign').value.trim().toUpperCase();
 if(!name||!call)return message('Enter an airline name and radio callsign.');
 if(carriers().some(c=>c.id!==current.id&&c.code===code))return message('Another airline uses that flight prefix.');
 if(write({...current,name,code,call,hubs:[...pendingHubs]})){menu(current.id);message('Airline saved on this device.');}};
get('prefix').oninput=e=>e.target.value=e.target.value.toUpperCase();
get('origin').onchange=()=>{runways('depR','origin');syncService();};get('dest').onchange=()=>runways('arrR','dest');get('clearLeg').onclick=blankLeg;
function gcd(a,b){return b?gcd(b,a%b):a;}
function conflict(a,b){
 if(a.tail!==b.tail)return false;
 if(a.type!==b.type)return true;
 const span=gcd(a.period,b.period),gap=((b.first-a.first)%span+span)%span;
 return gap<(a.seconds||geometry(a).p.seconds)*1000+600000||span-gap<(b.seconds||geometry(b).p.seconds)*1000+600000;
}
function flightSeconds(s){return s.seconds||Math.ceil(geometry(s).p.seconds);}
function relativeClock(time,base){
 const days=Math.floor(time/DAY)-Math.floor(base/DAY);
 return clock(time)+(days?' ('+(days>0?'+':'')+days+'d)':'');
}
let timingLeg,returnLeg,dayShift;
function openTiming(s){
 timingLeg=s;dayShift=0;
 const landing=s.first+flightSeconds(s)*1000;
 const next=current.services.filter(x=>x.key!==s.key&&x.tail===s.tail&&x.first>=landing)
  .sort((a,b)=>a.first-b.first)[0];
 returnLeg=next&&next.ends[0]===s.ends[1]&&next.ends[1]===s.ends[0]&&
  next.period===s.period&&next.type===s.type&&next.number===s.number+1&&next.first<s.first+s.period?next:null;
 get('timingRoute').textContent=current.code+s.number+' · '+s.ends.map(airportName).join(' → ');
 get('retime').value=clock(s.first);get('linkReturn').hidden=!returnLeg;get('moveReturn').checked=!!returnLeg;
 previewTiming();get('timing').showModal();get('retime').focus();
}
function timingChanges(){
 if(!get('retime').value)return [];
 const [h,m]=get('retime').value.split(':').map(Number);
 const delta=dayShift*DAY+(h*60+m)*60000-Math.floor(timingLeg.first%DAY/60000)*60000;
 const legs=returnLeg&&get('moveReturn').checked?[timingLeg,returnLeg]:[timingLeg];
 return legs.map(s=>({...s,first:s.first+delta}));
}
function previewTiming(){
 syncTimes('retime',timingLeg.ends[0],Math.floor(timingLeg.first/DAY)*DAY,dayShift);
 const changes=timingChanges(),preview=get('timingPreview');preview.replaceChildren();
 let issue=changes.length?'':'Enter a departure time.';
 for(const leg of changes){
  const line=document.createElement('p'),end=leg.first+flightSeconds(leg)*1000;
  line.textContent=current.code+leg.number+' · '+relativeClock(leg.first,timingLeg.first)+' → '+relativeClock(end,timingLeg.first)+' UTC · '+duration(flightSeconds(leg));preview.append(line);
  const clash=current.services.map(s=>changes.find(x=>x.key===s.key)||s).find(s=>s.key!==leg.key&&conflict(leg,s));
  if(clash)issue=leg.tail+' needs more time between '+current.code+leg.number+' and '+current.code+clash.number+'.';
 }
 get('timingIssue').textContent=issue;get('saveTime').disabled=!!issue;return changes;
}
get('timingForm').oninput=e=>{if(e.target===get('retime'))dayShift=0;
 if(e.target===get('retimeLocal'))dayShift=syncTimes('retime',timingLeg.ends[0],Math.floor(timingLeg.first/DAY)*DAY,dayShift,true);
 previewTiming();};
for(const button of document.querySelectorAll('[data-shift]'))button.onclick=()=>{
 const [h,m]=(get('retime').value||clock(timingLeg.first)).split(':').map(Number);
 const minutes=h*60+m+Number(button.dataset.shift);dayShift+=Math.floor(minutes/1440);
 get('retime').value=clock(((minutes+1440)%1440)*60000);previewTiming();
};
get('cancelTime').onclick=()=>get('timing').close();
get('timingForm').onsubmit=e=>{
 e.preventDefault();const changes=previewTiming();if(get('saveTime').disabled)return;
 const services=current.services.map(s=>changes.find(x=>x.key===s.key)||s);
 if(!write({...current,services})){get('timingIssue').textContent='Browser storage is unavailable.';return;}
 get('timing').close();list();
 if(changes.some(s=>s.key===editing)){get('time').value=clock(changes.find(s=>s.key===editing).first);serviceDayShift=0;syncService();}
 message('Departure times saved on this device.');
};
get('leg').onsubmit=e=>{
 e.preventDefault();if(!current.name)return message('Save the airline identity first.');
 const a=resolve(get('origin').value),b=resolve(get('dest').value),type=get('type').value,tail=get('tail').value.trim().toUpperCase(),number=Number(get('number').value),period=Number(get('period').value)*DAY;
 if(a<0||b<0||a===b||!tail)return message('Choose two different mapped airports and an aircraft registration.');
 const other=current.services.filter(s=>s.key!==editing),existing=current.services.find(s=>s.key===editing);
 const firstDay=existing?Math.floor(existing.first/DAY)*DAY:Math.floor(Date.now()/DAY)*DAY;
 const [h,m]=get('time').value.split(':').map(Number);
 const first=firstDay+serviceDayShift*DAY+(h*60+m)*60000;
 const s={key:editing||crypto.randomUUID(),number,ends:[a,b],type,tail,period,first,runways:[get('depR').value,get('arrR').value]};
 s.seconds=Math.ceil(geometry(s).p.seconds);const additions=[s];
 if(get('pair').checked){const rev={...s,key:crypto.randomUUID(),number:number+1,first:first+(Math.ceil(s.seconds/60)+Number(get('turn').value))*60000,ends:[b,a],runways:['','']};rev.seconds=Math.ceil(geometry(rev).p.seconds);additions.push(rev);}
 for(const leg of additions){if(leg.number>9999||(leg.key!==existing?.key||leg.number!==existing.number)&&other.some(x=>x.number===leg.number))return message('Choose unused flight numbers below 10000.');
 if(leg.seconds*1000+600000>period||other.some(x=>conflict(x,leg)))return message('This registration has a conflicting rotation. Change the aircraft, departure or repeat interval.');other.push(leg);}
 if(write({...current,services:other})){list();blankLeg();message('Timetable saved. The flight viewer uses this schedule.');}
};
menu();

function sharedSchedule(){
 const saved=carriers().find(c=>c.id===current.id);
 if(!saved?.services.length){message('Save an airline with flights before exporting.');return null;}
 const rows=saved.services.map(s=>[
  saved.code+s.number,codeAt(s.ends[0])||airports[s.ends[0]].n,codeAt(s.ends[1])||airports[s.ends[1]].n,
  new Date(s.first).toISOString().slice(0,16).replace('T',' ')+' UTC',
  s.period===DAY?'Daily':'Every '+s.period/DAY+' days',fleet[s.type].name,s.tail
 ]);
 return {name:saved.name,rows};
}
const exportHeader=['Flight','Origin','Destination','First departure','Frequency','Aircraft','Registration'];
function wikiCell(text){
 return String(text).replace(/[&<>\[\]{}|\n\r]/g,c=>'&#'+c.charCodeAt(0)+';');
}
function generateExport(wiki){
 const schedule=sharedSchedule();
 if(!schedule)return;
 const text=wiki?
  ['== '+wikiCell(schedule.name)+' timetable ==','{| class="wikitable"','! '+exportHeader.join(' !! '),
   ...schedule.rows.flatMap(row=>['|-','| '+row.map(wikiCell).join(' || ')]),'|}'].join('\n'):
  ['To: austinboath_ (OGF Discord)','Could you add this '+schedule.name+' timetable to OpenGeoFlights?',
   exportHeader.join(' | '),...schedule.rows.map(row=>row.join(' | '))].join('\n');
 get('routeExport').value=text;get('exportPanel').hidden=false;
 message(wiki?'Wikitext ready. Paste it into the agreed airline timetable page.':
  'Discord request ready. Copy it into Discord, or download it as a text attachment.');
}
get('exportWiki').onclick=()=>generateExport(true);
get('exportDiscord').onclick=()=>generateExport(false);
get('copyExport').onclick=async()=>{
 const field=get('routeExport');
 try{await navigator.clipboard.writeText(field.value);message('Export copied.');}
 catch{field.focus();field.select();message('Export selected. Use your browser’s copy command.');}
};
get('downloadExport').onclick=()=>{
 const url=URL.createObjectURL(new Blob([get('routeExport').value],{type:'text/plain;charset=utf-8'}));
 const link=document.createElement('a');link.href=url;link.download='opengeoflights-timetable.txt';link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
};
