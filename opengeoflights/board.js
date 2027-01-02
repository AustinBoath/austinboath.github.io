(function(){
 const DAY=86400000,WEEKDAYS=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
 const E=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 const get=id=>document.getElementById(id);
 const codeOf=i=>typeof codeAt==='function'?(codeAt(i)||''):(airportPlaces?.[i]?.[0]||airports[i]?.c||'');
 const pad=n=>String(n).padStart(2,'0');

 // Same airport reassignments as official-routes.js, applied to the bundled timetable.
 const staleAirportMoves=[['ATU','ASA'],['MCB','MDG']];
 for(const [wrong,right] of staleAirportMoves){
  const from=airports.findIndex((_,i)=>codeOf(i).toUpperCase()===wrong),to=airports.findIndex((_,i)=>codeOf(i).toUpperCase()===right);
  if(from<0||to<0||from===to)continue;
  for(const c of defaultCarriers)for(const s of c.services)if(s.ends.includes(from))s.ends=s.ends.map(i=>i===from?to:i);
 }

 const entries=[];
 for(const c of defaultCarriers)for(const s of c.services){
  if(!Array.isArray(s.ends)||s.ends.length<2)continue;
  entries.push({c,s,ident:s.ident||c.code+s.number});
 }

 function localHM(instant,i){
  const d=new Date(airportTime(i,instant));
  return pad(d.getUTCHours())+':'+pad(d.getUTCMinutes());
 }
 function daySet(s){
  const days=Math.max(1,Math.round((s.period||DAY)/DAY)),start=Math.floor((s.first||0)/DAY)%7,set=new Set();
  for(let k=0;k*days<7;k++)set.add((start+k*days+7)%7);
  return set;
 }
 function weeklyCount(s){return daySet(s).size;}
 function localMinutes(s,i){
  const d=new Date(airportTime(i,s.first||0));
  return d.getUTCHours()*60+d.getUTCMinutes();
 }
 function durationText(seconds){
  const m=Math.round((seconds||0)/60);
  return Math.floor(m/60)+'h '+pad(m%60)+'m';
 }
 function servedAirports(){
  const set=new Set();
  for(const {s} of entries)for(const i of s.ends)set.add(i);
  return [...set];
 }
 const airportsServed=servedAirports();

 let mode='airport',airportId=airportsServed[0],airlineCode='',direction='both',source='all',currentRows=[];
 const byCode=new Map();
 for(const i of airportsServed){
  const key=codeOf(i).toUpperCase();
  if(key&&!byCode.has(key))byCode.set(key,i);
 }
 function busiestAirport(){
  const counts=new Map();
  for(const {s} of entries)for(const i of s.ends)counts.set(i,(counts.get(i)||0)+1);
  return [...counts.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0]??airportsServed[0];
 }
 airportId=busiestAirport();

 const datalist=get('apList');
 for(const i of airportsServed.slice().sort((a,b)=>airports[a].n.localeCompare(airports[b].n)))datalist.append(new Option(codeOf(i)+' · '+airports[i].n,airports[i].n));
 const airlineSelect=get('airline');
 airlineSelect.append(new Option('All airlines',''));
 for(const c of defaultCarriers.slice().sort((a,b)=>a.name.localeCompare(b.name)))airlineSelect.append(new Option(c.code+' · '+c.name,c.code));
 get('airport').value=airports[airportId].n;

 function resolveAirport(value){
  const text=value.trim(),up=text.toUpperCase();
  if(byCode.has(up))return byCode.get(up);
  const i=airportsServed.find(i=>airports[i].n.toLowerCase()===text.toLowerCase());
  return i??-1;
 }

 function rowsForAirport(){
  const out=[];
  for(const e of entries){
   const {s}=e,directionIndex=s.ends[0]===airportId?0:s.ends[1]===airportId?1:-1;
   if(directionIndex<0)continue;
   if(direction==='departure'&&directionIndex!==0)continue;
   if(direction==='arrival'&&directionIndex!==1)continue;
   if(airlineCode&&e.c.code!==airlineCode)continue;
   if(source==='feed'&&!s.officialRoute)continue;
   if(source==='bundled'&&s.officialRoute)continue;
   const other=s.ends[1-directionIndex],departure=directionIndex===0?s.ends[0]:s.ends[1],arrival=directionIndex===0?s.ends[1]:s.ends[0];
   out.push({...e,kind:directionIndex===0?'Dep':'Arr',other,departure,arrival,
    depTime:directionIndex===0?localMinutes(s,departure):localMinutes(s,departure),
    arrTime:directionIndex===0?(localMinutes(s,departure)+Math.round((s.seconds||0)/60))%1440:((localMinutes(s,s.ends[1])-Math.round((s.seconds||0)/60))%1440+1440)%1440});
  }
  return out.sort((a,b)=>a.depTime-b.depTime||a.ident.localeCompare(b.ident));
 }
 function rowsForAirline(){
  return entries
   .filter(e=>!airlineCode||e.c.code===airlineCode)
   .filter(e=>source==='all'||(source==='feed'?e.s.officialRoute:!e.s.officialRoute))
   .map(e=>({...e,kind:'',departure:e.s.ends[0],arrival:e.s.ends[1],depTime:localMinutes(e.s,e.s.ends[0]),arrTime:0}))
   .sort((a,b)=>a.c.code.localeCompare(b.c.code)||a.s.number-b.s.number);
 }
 function chips(s){
  const days=daySet(s);
  return '<span class="days">'+WEEKDAYS.map((d,i)=>'<i class="'+(days.has(i)?'on':'')+(i>=5?' we':'')+'" title="'+d+'">'+d[0]+'</i>').join('')+'</span>';
 }
 function logoCell(r){
  const logo=typeof logoHtml==='function'?'<span class="al-logo">'+logoHtml(r.s)+'</span>':'';
  return '<td>'+logo+E(r.c.code)+' · '+E(r.c.name)+'</td>';
 }

 function render(){
  const rows=mode==='airport'?rowsForAirport():rowsForAirline();
  currentRows=rows;
  const heads=mode==='airport'
   ?['Flight','Airline','Local','To / from','Arrives','Days','Duration','Aircraft','Source']
   :['Flight','Route','Local','Days','Duration','Aircraft','Source'];
  const body=rows.map((r,index)=>{
   const place=airportPlaces[r.other]?.[1]||airports[r.other].city||'';
   const arr=mode==='airport'?localHM(r.s.first+r.s.seconds*1000,r.arrival):'';
   const routeCell=mode==='airline'
    ?'<td class="wrap"><b>'+E(codeOf(r.s.ends[0]))+'</b> '+E(airports[r.s.ends[0]].n)+'<br>→ <b>'+E(codeOf(r.s.ends[1]))+'</b> '+E(airports[r.s.ends[1]].n)+'</td>'
    :'<td class="wrap"><b>'+E(codeOf(r.other))+'</b> '+E(airports[r.other].n)+'<small>'+E(place)+'</small></td>';
   const cells=[
    '<td><b>'+E(r.ident)+'</b></td>',
    logoCell(r),
    '<td class="num">'+localHM(r.s.first||0,r.departure)+'<small>'+r.kind+'</small></td>',
    routeCell,
    '<td class="num">'+(arr?arr+'<small>'+codeOf(r.arrival)+'</small>':'—')+'</td>',
    '<td>'+chips(r.s)+'</td>',
    '<td class="num">'+durationText(r.s.seconds)+'</td>',
    '<td>'+E(r.s.type||'')+'</td>',
    '<td>'+(r.s.officialRoute?'feed':'bundled')+'</td>'
   ];
   if(mode==='airline')cells.splice(1,1);
   return '<tr data-row="'+index+'">'+cells.join('')+'</tr>';
  }).join('');
  get('rows').innerHTML=rows.length?'<table class="tt"><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table>':'<p class="empty">No services match these filters.</p>';

  const destinations=new Set(rows.map(r=>r.other)).size,weekly=rows.reduce((n,r)=>n+weeklyCount(r.s),0),carriers=new Set(rows.map(r=>r.c.code)).size;
  get('cards').innerHTML=[['Services',rows.length],['Destinations',destinations],['Airlines',carriers],['Flights per week',weekly]].map(([k,v])=>'<div class="card"><div class="k">'+k+'</div><div class="v">'+v+'</div></div>').join('');
  get('summary').textContent=mode==='airport'
   ?airports[airportId].n+' · '+codeOf(airportId)+' · times local, departures sorted by clock'
   :(airlineCode?(defaultCarriers.find(c=>c.code===airlineCode)?.name||airlineCode):'All airlines')+' · '+rows.length+' services';
  get('airportLabel').hidden=mode!=='airport';
  get('airlineLabel').hidden=false;
 }
 get('mode').onchange=e=>{mode=e.target.value;render();};
 get('airport').onchange=e=>{const i=resolveAirport(e.target.value);if(i>=0){airportId=i;e.target.value=airports[i].n;render();}};
 airlineSelect.onchange=e=>{airlineCode=e.target.value;render();};
 get('direction').onchange=e=>{direction=e.target.value;render();};
 get('source').onchange=e=>{source=e.target.value;render();};
 function csv(){
  const lines=[['flight','airline','from','to','departure_local','arrival_local','days','duration_min','aircraft','source']];
  for(const r of currentRows){
   const from=codeOf(r.s.ends[0]),to=codeOf(r.s.ends[1]);
   lines.push([r.ident,r.c.code,from,to,localHM(r.s.first||0,r.s.ends[0]),localHM((r.s.first||0)+(r.s.seconds||0)*1000,r.s.ends[1]),[...daySet(r.s)].map(d=>WEEKDAYS[d]).join(' '),Math.round((r.s.seconds||0)/60),r.s.type||'',r.s.officialRoute?'feed':'bundled']);
  }
  const content=lines.map(line=>line.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\n');
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([content],{type:'text/csv'}));
  link.download='timetable-'+new Date().toISOString().slice(0,10)+'.csv';
  link.click();URL.revokeObjectURL(link.href);
 }
 get('csv').onclick=csv;
 render();
})();
