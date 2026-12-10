'use strict';
const ticketSchedule=timetable().filter(s=>s.period>0&&!/\dF\b|freighter/i.test(fleet[s.type].name));
const byAircraft=new Map(),places=new Map(),aliases=new Map();
const served=new Set(ticketSchedule.flatMap(s=>s.ends));
function addPlace(map,label,i){
 if(!label)return;
 const key=label.trim().toLowerCase();
 if(!map.has(key))map.set(key,new Set());
 map.get(key).add(i);
}
for(const s of ticketSchedule){
 const key=aircraftKey(s);
 if(!byAircraft.has(key))byAircraft.set(key,[]);
 byAircraft.get(key).push(s);
}
const options=new Set();
for(const i of served){
 const airport=airports[i],name=airportName(i),code=codeAt(i);
 const cities=[airport.city?.split(',')[0],airportPlaces[i]?.[1]?.split(',')[0]].filter(Boolean);
 const short=airport.n.replace(/\s+(?:International\s+)?(?:Airport|Aerodrome).*$/i,'');
 const city=cities[0]||short;
 options.add(city);options.add(name);
 addPlace(places,name,i);addPlace(places,code,i);addPlace(places,airport.n,i);
 for(const label of [short,...cities,short.split(' ')[0]])addPlace(aliases,label,i);
}
get('ticketPlaces').replaceChildren(...[...options].sort((a,b)=>a.localeCompare(b)).map(s=>new Option(s)));
function resolvePlace(value){
 const key=value.trim().toLowerCase();
 return [...(places.get(key)||aliases.get(key)||[])];
}
const maxLayover=12*3600000,minLayover=75*60000;
const arrive=f=>f.start+f.s.seconds*1000;
function itineraryFare(legs){
 return legs.reduce((price,f)=>{
  const [a,b]=f.s.ends.map(i=>airports[i].p),distance=km(a,b);
  const factor=.91+(hash(f.id)%22)/100;
  return price+Math.round((42+distance*(distance>3000?.064:.105))*factor);
 },0);
}
function searchTickets(schedule,origins,destinations,date,now){
 const target=new Set(destinations),offsets=origins.map(i=>offsetAt(i)*60000);
 const from=Math.max(now,date-Math.max(...offsets)),until=date+DAY-Math.min(...offsets);
 const departures=new Map();
 for(const s of schedule){
  const airport=s.ends[0];
  if(!departures.has(airport))departures.set(airport,[]);
  const bucket=departures.get(airport);
  for(const t of occurrences(s,from-4*3600000,until+3*DAY)){
   const f=operationalFlight(s,t);
   if(f.start>=from&&f.start<until+3*DAY)bucket.push(f);
  }
 }
 for(const bucket of departures.values())bucket.sort((a,b)=>a.start-b.start);
 const first=origins.flatMap(i=>(departures.get(i)||[]).filter(f=>f.start<date+DAY-offsetAt(i)*60000&&f.start>=date-offsetAt(i)*60000));
 const direct=first.filter(f=>target.has(f.s.ends[1])).map(f=>[f]);
 if(direct.length)return rankTickets(direct);
 const connected=[];
 function extend(path,seen){
  const last=path.at(-1),airport=last.s.ends[1],land=arrive(last);
  if(target.has(airport)){connected.push(path);return;}
  if(path.length===3)return;
  for(const next of departures.get(airport)||[]){
   if(next.start<land+minLayover)continue;
   if(next.start>land+maxLayover)break;
   if(seen.includes(next.s.ends[1]))continue;
   extend([...path,next],[...seen,next.s.ends[1]]);
  }
 }
 for(const f of first)extend([f],f.s.ends);
 return rankTickets(connected);
}
function rankTickets(paths){
 return paths.map(legs=>({legs,minutes:Math.round((arrive(legs.at(-1))-legs[0].start)/60000),fare:itineraryFare(legs)}))
  .sort((a,b)=>a.minutes-b.minutes||a.fare-b.fare||a.legs[0].start-b.legs[0].start);
}
const currency=new Intl.NumberFormat('en',{maximumFractionDigits:0});
const fareText=value=>currency.format(value)+' FSD';
const localDate=(i,t)=>new Date(airportTime(i,t)).toISOString().slice(0,10);
const localTime=(i,t)=>localDate(i,t)+' '+clock(airportTime(i,t))+' local';
get('travelDate').value=localDate(801,Date.now());
function element(tag,value,cls){
 const node=document.createElement(tag);node.textContent=value;if(cls)node.className=cls;return node;
}
function ticketCard(ticket,bookable){
 const {legs,minutes,fare}=ticket,first=legs[0],last=legs.at(-1),a=first.s.ends[0],b=last.s.ends[1];
 const card=element('article','','sheet ticket-card'),top=element('div','','ticket-head');
 top.append(element('h2',airportName(a)+' → '+airportName(b)),element('strong',fareText(fare),'ticket-fare'));card.append(top);
 const stops=legs.length===1?'Nonstop':(legs.length-1)+' stop'+(legs.length===2?'':'s');
 let body=card;
 if(bookable){
  card.replaceChildren();
  const details=document.createElement('details'),summary=element('summary','','result-row');
  const operator=element('span','','result-operator');
  operator.append(element('strong',first.s.carrier),element('small',legs.map(f=>f.s.ident).join(' · ')));
  const time=element('span','','result-time');
  const depart=airportTime(a,first.start),land=airportTime(b,arrive(last));
  const dayOffset=Math.floor(land/DAY)-Math.floor(depart/DAY);
  time.append(element('strong',clock(depart)+' → '+clock(land)+(dayOffset?' ('+(dayOffset>0?'+':'')+dayOffset+')':'')),
    element('small',(codeAt(a)||airports[a].n)+' → '+(codeAt(b)||airports[b].n)));
  const journey=element('span','','result-journey');
  journey.append(element('strong',duration(minutes*60)),element('small',stops));
  summary.append(operator,time,journey,element('span',fareText(fare),'result-price'),element('span','⌄','result-chevron'));
  body=element('div','','result-expanded');
  details.append(summary,body);card.append(details);
 }else card.append(element('p',stops+' · '+duration(minutes*60)+' total'));
 legs.forEach((f,i)=>{
  const [from,to]=f.s.ends;
  if(i)body.append(element('p','Layover in '+airportName(from)+' · '+duration((f.start-arrive(legs[i-1]))/1000),'ticket-layover'));
  const leg=element('div','','ticket-leg');
  leg.append(element('strong',f.s.ident+' · '+f.s.carrier+' · Flight time '+duration(f.s.seconds)),
    element('p',airportName(from)+' · '+localTime(from,f.start)),
    element('p',airportName(to)+' · '+localTime(to,arrive(f))));
  body.append(leg);
 });
 if(bookable){
  const button=element('button','Buy fictional ticket','primary');button.type='button';
  button.onclick=()=>purchase(ticket,button);body.append(button);
 }else card.append(element('p','Booking '+ticket.reference,'ticket-note'));
 return card;
}
const walletKey='ogf-tickets-v1';
function renderWallet(){
 const tickets=localJSON(walletKey,[]);
 get('ticketWallet').hidden=!tickets.length;
 get('savedTickets').replaceChildren(...tickets.map(ticket=>ticketCard(ticket,false)));
}
function purchase(ticket,button){
 if(ticket.legs[0].start<=Date.now()){get('ticketStatus').textContent='This flight has already departed. Search again for a later itinerary.';return;}
 const tickets=localJSON(walletKey,[]),key=ticket.legs.map(f=>f.id).join('|');
 if(tickets.some(t=>t.key===key)){button.textContent='Already booked';button.disabled=true;return;}
 const reference=hash(key).toString(36).toUpperCase();
 try{localStorage.setItem(walletKey,JSON.stringify([...tickets,{...ticket,key,reference}]));}
 catch{get('ticketStatus').textContent='This browser could not save the fictional ticket.';return;}
 button.textContent='Booked · '+reference;button.disabled=true;renderWallet();
 get('ticketStatus').textContent='Fictional ticket saved in this browser. No payment was taken.';
}
let displayedTickets=[];
function renderResults(){
 const sort=get('ticketSort').value,options=[...displayedTickets];
 if(sort==='cheapest')options.sort((a,b)=>a.fare-b.fare||a.minutes-b.minutes);
 if(sort==='earliest')options.sort((a,b)=>a.legs[0].start-b.legs[0].start||a.minutes-b.minutes);
 get('resultsBar').hidden=!options.length;
 get('resultsTitle').textContent='Departing flights'+(options.length?' ('+options.length+')':'');
 get('itineraries').replaceChildren(...options.slice(0,12).map(ticket=>ticketCard(ticket,true)));
}
get('ticketSort').onchange=renderResults;
get('swap').onclick=()=>{
 const from=get('from'),to=get('to');
 [from.value,to.value]=[to.value,from.value];
};
get('ticketSearch').onsubmit=e=>{
 e.preventDefault();
 const origins=resolvePlace(get('from').value),destinations=resolvePlace(get('to').value);
 const date=Date.parse(get('travelDate').value+'T00:00:00Z'),now=Date.now();
 displayedTickets=[];renderResults();
 if(!origins.length||!destinations.length){get('ticketStatus').textContent='Choose a listed city or airport with scheduled flights.';return;}
 const validDestinations=destinations.filter(i=>!origins.includes(i));
 if(!validDestinations.length){get('ticketStatus').textContent='Choose two different locations.';return;}
 const results=searchTickets(ticketSchedule,origins,validDestinations,date,now);
 get('ticketStatus').textContent=results.length?(results[0].legs.length===1?'Showing nonstop flights.':'No nonstop departures on this date. Showing connections with up to two stops.'):'No available itinerary on this date. Try a different date or airport.';
 displayedTickets=results;renderResults();
};
renderWallet();
