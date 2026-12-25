'use strict';
// Airline code of a flight: s.code when present, otherwise the 2-character prefix of the flight number.
const flightCode=s=>s.code||String(s.ident||'').match(/^([A-Z0-9]{2})\d+$/)?.[1]||'';
// Low-cost carriers: lower base fares and steeper dynamic pricing. Later: paid baggage and other extras.
const lowCostCodes=new Set(['AF','SC','ND','PU','DS','8M','9M','VO','NS']);
const isLowCost=s=>lowCostCodes.has(s.operatorCode||flightCode(s));
const hybridCodes=new Set(['NS']);   // low-cost with softer pricing
const hybridBase=.85;                // 0.72 for pure low-cost carriers
const codeshareMarkup=1.10;          // low-cost flight sold by a full-service partner: +10%
const baseSchedule=timetable().map(s=>s.code?s:{...s,code:flightCode(s)}).filter(s=>s.period>0&&!/\dF\b|freighter/i.test(fleet[s.type].name));
// Codeshare: partner airlines also sell the operator's flights under their own code (same key, so delays and fares match).
const carrierName=new Map(baseSchedule.map(s=>[s.code,s.carrier]));
const codeshares=[...new Map(
 agreements.filter(x=>x.type==='codeshare')
 .flatMap(x=>x.operator?[[x.operator,x.marketer]]:[[x.a,x.b],[x.b,x.a]])
 .flatMap(([operator,marketer])=>carrierName.has(marketer)
  ?baseSchedule.filter(s=>s.code===operator).map(s=>({...s,code:marketer,carrier:carrierName.get(marketer),operatedBy:s.carrier,operatorCode:operator,ident:marketer+s.number}))
  :[])
 .map(s=>[s.code+'|'+s.key,s])
).values()];
const ticketSchedule=[...baseSchedule,...codeshares];
const allianceLabel=f=>alliances[allianceOf[flightCode(f.s)]]?.name||'';
// Minimum connection time (ms): shorter inside an alliance or agreement, longer for separate tickets.
const minConnection=(a,b)=>{const p=partnership(flightCode(a.s),flightCode(b.s));return (p==='same'||p==='alliance'?60:p?75:120)*60000;};
const byAircraft=new Map(),places=new Map(),aliases=new Map();
const served=new Set(ticketSchedule.flatMap(s=>s.ends));
function addPlace(map,label,i){
 if(!label)return;
 const key=String(label).trim().toLowerCase();
 if(!key)return;
 if(!map.has(key))map.set(key,new Set());
 map.get(key).add(i);
}
for(const s of ticketSchedule){
 const key=aircraftKey(s);
 if(!byAircraft.has(key))byAircraft.set(key,[]);
 byAircraft.get(key).push(s);
}
const iataPattern=/^[A-Za-z0-9]{3}$/,placeEntries=[],cityNames=new Set(),cityCountry=new Map();
for(const i of served){
 const airport=airports[i];
 if(!airport)continue;
 const full=String(airportName(i)||airport.n||''),plain=String(airport.n||full),code=String(codeAt(i)||(typeof airportPlaces!=='undefined'?airportPlaces[i]?.[0]:'')||'').trim().toUpperCase();
 const extra=typeof airportPlaces!=='undefined'?airportPlaces[i]?.[1]?.split(',')[0]:'';
 const cities=[airport.city?.split(',')[0],extra].filter(Boolean);
 const short=plain.replace(/\s+(?:International\s+)?(?:Airport|Aerodrome).*$/i,'');
 const city=cities[0]||short;
 const hasCode=iataPattern.test(code);
  const country=typeof airportPlaces!=='undefined'?String(airportPlaces[i]?.[1]||'').split(',').pop().trim():'';
 placeEntries.push({
  code:hasCode?code:'',
  label:hasCode?code+' · '+plain+(city&&!plain.includes(city)?', '+city:''):plain,
  title:plain,
  country,
  name:plain.toLowerCase(),
  city:city.toLowerCase()
 });
 cityNames.add(city);
 if(!cityCountry.has(city))cityCountry.set(city,country);
 addPlace(places,full,i);addPlace(places,code,i);addPlace(places,airport.n,i);
 for(const label of [short,...cities,short.split(' ')[0]])addPlace(aliases,label,i);
}
for(const city of cityNames)placeEntries.push({code:'',label:city,title:city,country:cityCountry.get(city)||'',name:city.toLowerCase(),city:'',cityOnly:true});
placeEntries.sort((x,y)=>(x.code?0:1)-(y.code?0:1)||(x.code||x.label).localeCompare(y.code||y.label));

function placeRank(e,q){
 const c=e.code.toLowerCase();
 if(c&&c===q)return 0;
 if(c&&c.startsWith(q))return 1;
 if(e.cityOnly)return e.name.startsWith(q)?2.5:e.name.includes(q)?3.5:-1;
 if(e.name.startsWith(q))return 2;
 if(e.city.startsWith(q))return 2.5;
 if(e.name.includes(q))return 3;
 if(e.city.includes(q))return 3.5;
 return -1;
}
function matchPlaces(value){
 const q=String(value||'').trim().toLowerCase();
 return q
  ?placeEntries.map(e=>[placeRank(e,q),e]).filter(([r])=>r>=0)
    .sort((x,y)=>x[0]-y[0]||(x[1].code||x[1].label).localeCompare(y[1].code||y[1].label))
    .slice(0,30).map(([,e])=>e)
  :placeEntries.slice(0,30);
}
function attachPlacePicker(input){
 input.removeAttribute('list');
 input.setAttribute('autocomplete','off');
 input.setAttribute('role','combobox');
 input.setAttribute('aria-autocomplete','list');
 const box=document.createElement('div');
 box.className='ac-list';box.setAttribute('role','listbox');box.hidden=true;
 input.parentElement.append(box);
 let items=[],active=-1;
 const close=()=>{box.hidden=true;active=-1;};
 const mark=n=>{
  active=n;
  [...box.children].forEach((c,i)=>c.classList.toggle('active',i===n));
  box.children[n]?.scrollIntoView({block:'nearest'});
 };
 const pick=e=>{input.value=e.label;close();input.dispatchEvent(new Event('change',{bubbles:true}));};
 const open=()=>{
  items=matchPlaces(input.value);
  if(!items.length){close();return;}
  box.replaceChildren(...items.map((e,n)=>{
   const row=element('div','','ac-item'+(e.cityOnly?' ac-city':''));
   row.setAttribute('role','option');
   row.append(
    element('span',e.code||'City','ac-code'),
    element('span',e.cityOnly?e.title+' · all airports':e.title,'ac-name'),
    (()=>{const c=element('span','','ac-country'),f=flagNode(e.country);if(f.nodeType===1)c.append(f);c.append(document.createTextNode(e.country||''));return c;})()
   );
   row.onmousedown=ev=>{ev.preventDefault();pick(e);};
   row.onmouseenter=()=>mark(n);
   return row;
  }));
  box.hidden=false;active=-1;
 };
 input.addEventListener('input',open);
 input.addEventListener('focus',open);
 input.addEventListener('blur',close);
 input.addEventListener('keydown',ev=>{
  if(ev.key==='Escape'){close();return;}
  if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){
   ev.preventDefault();
   if(box.hidden)open();
   if(!items.length)return;
   const step=ev.key==='ArrowDown'?1:-1;
   mark((active+step+items.length)%items.length);
  }
  if(ev.key==='Enter'&&!box.hidden&&active>=0){ev.preventDefault();pick(items[active]);}
 });
}
attachPlacePicker(get('from'));
attachPlacePicker(get('to'));
function resolvePlace(value){
 const text=String(value||'').trim(),key=text.toLowerCase();
 const code=text.match(/^([A-Za-z0-9]{3})(?:\s*·|$)/)?.[1].toLowerCase();
 if(code&&places.has(code))return [...places.get(code)];
 return [...(places.get(key)||aliases.get(key)||[])];
}
const maxLayover=12*3600000,minLayover=75*60000;
const arrive=f=>f.start+f.s.seconds*1000;
const businessMinSeconds=5*3600;
const businessMultiplier=seconds=>2.4+Math.min(1.1,(seconds-businessMinSeconds)/3600*.1);
const advanceTiers=[[2,1.45],[6,1.30],[13,1.15],[20,1.05],[59,1],[120,.90],[Infinity,.93]];
const weekdayFactor=[1.10,1.00,.92,.92,1.00,1.12,.95];            // Sun … Sat
const seasonFactor=[.92,.92,.95,1,1,1.12,1.18,1.18,1,1,.92,1];  // Jan … Dec (northern)
const holidays=[                                                  // [from mmdd, to mmdd, factor, zone]
 [1225,1225,1,'all'],[101,101,1,'all'],
 [1220,1231,1.35,'all'],[101,105,1.35,'all'],
 [710,831,1.30,'north'],[106,131,1.25,'south']
];
const lowCostBase=.72;
const lowCostAdvanceTiers=[[2,1.9],[6,1.6],[13,1.3],[20,1.1],[59,.9],[120,.75],[Infinity,.7]];
function fareMultiplier(f,now,lowCost=false){
 const a=f.s.ends[0],local=new Date(airportTime(a,f.start)),lat=airports[a].p[0];
 const month=local.getUTCMonth(),md=(month+1)*100+local.getUTCDate();
 const days=Math.max(0,(f.start-now)/DAY);
 const advance=(lowCost?lowCostAdvanceTiers:advanceTiers).find(([max])=>days<=max)[1];
 const weekday=weekdayFactor[local.getUTCDay()];
 const holiday=holidays.find(([from,to,,zone])=>md>=from&&md<=to&&(zone==='all'||(zone==='north'?lat>=15:lat<=-15)));
 const season=Math.abs(lat)<15?1:seasonFactor[lat>=0?month:(month+6)%12];
 return Math.min(lowCost?2.6:2,Math.max(lowCost?.5:.7,advance*weekday*(holiday?holiday[2]:season)));
}
function legFare(f,cabin){
 const [a,b]=f.s.ends.map(i=>airports[i].p),distance=km(a,b),lowCost=isLowCost(f.s);
 const factor=lowCost?.85+(hash(f.id)%41)/100:.91+(hash(f.id)%22)/100;
 const economy=Math.round((42+distance*(distance>3000?.064:.105))*factor*fareMultiplier(f,Date.now(),lowCost)*classInfo(f,cabin).uplift*(lowCost?(hybridCodes.has(f.s.operatorCode||flightCode(f.s))?hybridBase:lowCostBase):1)*(f.s.operatorCode&&lowCost?codeshareMarkup:1));
 return cabin==='business'&&f.s.seconds>businessMinSeconds?Math.round(economy*businessMultiplier(f.s.seconds)):economy;
}
const itineraryFare=(legs,cabin='economy')=>legs.reduce((price,f)=>price+legFare(f,cabin),0);

const timeSlots={morning:[5,12],afternoon:[12,18],evening:[18,29]};
function inSlot(f,slot){
 if(!slot||slot==='any')return true;
 const h=new Date(airportTime(f.s.ends[0],f.start)).getUTCHours(),[from,to]=timeSlots[slot];
 return (h>=from&&h<to)||(to>24&&h+24<to);
}
const pax={adults:1,children:0,infants:0};
const paxCount=(n,one,many)=>n+' '+(n===1?one:many);
function paxText(p=pax){
 const parts=[paxCount(p.adults,'adult','adults')];
 if(p.children)parts.push(paxCount(p.children,'child','children'));
 if(p.infants)parts.push(paxCount(p.infants,'infant','infants'));
 return parts.join(', ');
}
const paxFactor=p=>p.adults+p.children*.75+p.infants*.1;
function renderPax(){
 for(const k of ['adults','children','infants'])get('pax'+k[0].toUpperCase()+k.slice(1)).textContent=pax[k];
 get('paxSummary').textContent=paxText();
 const total=pax.adults+pax.children;
 document.querySelectorAll('[data-pax]').forEach(b=>{
  const k=b.dataset.pax,down=Number(b.dataset.step)<0;
  b.disabled=down
   ?(k==='adults'?pax.adults<=Math.max(1,pax.infants):pax[k]<=0)
   :(k==='infants'?pax.infants>=pax.adults:total>=9);
 });
}
function togglePax(open){
 get('paxPanel').hidden=!open;
 get('paxButton').setAttribute('aria-expanded',String(open));
}
document.querySelectorAll('[data-pax]').forEach(b=>b.onclick=()=>{pax[b.dataset.pax]+=Number(b.dataset.step);renderPax();});
get('paxButton').onclick=()=>togglePax(get('paxPanel').hidden);
get('paxDone').onclick=()=>togglePax(false);
document.addEventListener('click',e=>{if(!e.target.closest('.f-pax'))togglePax(false);});
document.addEventListener('keydown',e=>{if(e.key==='Escape')togglePax(false);});
renderPax();

// Cache operational flights so the 7-day fare calendar does not recompute the same flights.
const flightCache=new Map();
function cachedFlight(s,t){
 const key=s.key+'|'+t;
 let f=flightCache.get(key);
 if(!f){
  if(flightCache.size>60000)flightCache.clear();
  f=operationalFlight(s,t);
  if(!f.s.code)f.s={...f.s,code:flightCode(f.s)};
  flightCache.set(key,f);
 }
 return f;
}
// Reverse links of the timetable graph, used to prune connection searches.
const reverseLinks=new Map();
for(const s of ticketSchedule){
 const [from,to]=s.ends;
 if(!reverseLinks.has(to))reverseLinks.set(to,new Set());
 reverseLinks.get(to).add(from);
}
// Airport size = number of distinct destinations served; the safe layover depends on it.
const routeCount=new Map();
for(const s of ticketSchedule){
 const [a,b]=s.ends;
 for(const [x,y] of [[a,b],[b,a]]){
  if(!routeCount.has(x))routeCount.set(x,new Set());
  routeCount.get(x).add(y);
 }
}
const airportRoutes=i=>routeCount.get(i)?.size||0;
// [min routes, size, recommended layover in minutes]; 45 extra minutes on separate tickets.
const sizeTiers=[[40,'large',105],[15,'medium',85],[0,'small',70]];
function connectionInfo(prev,next){
 const routes=airportRoutes(next.s.ends[0]),[,size,base]=sizeTiers.find(([min])=>routes>=min);
 const separate=!partnership(flightCode(next.s),flightCode(prev.s)),need=base+(separate?45:0);
 const gap=Math.round((next.start-arrive(prev))/60000);
 return {gap,need,size,routes,short:gap<need};
}
const hasShortConnection=t=>t.legs.some((f,i)=>i&&connectionInfo(t.legs[i-1],f).short);
// Minimum number of legs from each airport to the targets (0, 1 or 2).
function legsTo(targets){
 const hops=new Map([...targets].map(i=>[i,0]));
 let frontier=[...targets];
 for(let n=1;n<=2&&frontier.length;n++){
  const next=[];
  for(const t of frontier)for(const f of reverseLinks.get(t)||[])if(!hops.has(f)){hops.set(f,n);next.push(f);}
  frontier=next;
 }
 return hops;
}

function searchTickets(schedule,origins,destinations,date,now,options={}){
 const target=new Set(destinations),offsets=origins.map(i=>offsetAt(i)*60000);
 const party=options.pax?options.pax.adults+options.pax.children:1;
 const hops=legsTo(target);
 const from=Math.max(now,date-Math.max(...offsets)),until=date+DAY-Math.min(...offsets);
 const departures=new Map();
 for(const s of schedule){
  if(options.allow&&!options.allow(s))continue;
  const airport=s.ends[0];
  if(!departures.has(airport))departures.set(airport,[]);
  const bucket=departures.get(airport);
  for(const t of occurrences(s,from-4*3600000,until+3*DAY)){
   const f=cachedFlight(s,t);
   if(f.start>=from&&f.start<until+3*DAY&&!classInfo(f,options.cabin,party).soldOut)bucket.push(f);
  }
 }
 for(const bucket of departures.values())bucket.sort((a,b)=>a.start-b.start);
 const first=origins.flatMap(i=>(departures.get(i)||[]).filter(f=>f.start<date+DAY-offsetAt(i)*60000&&f.start>=date-offsetAt(i)*60000))
  .filter(f=>inSlot(f,options.slot));
 const direct=first.filter(f=>target.has(f.s.ends[1])).map(f=>[f]);
 const directTickets=direct.length?rankTickets(direct,options):[];
 if(options.directOnly)return directTickets;
 const connected=[];
 function extend(path,seen){
  if(connected.length>=500)return;
  const last=path.at(-1),airport=last.s.ends[1],land=arrive(last);
  if(target.has(airport)){connected.push(path);return;}
  if(path.length===3)return;
  const left=3-path.length;
  for(const next of departures.get(airport)||[]){
   if(next.start<land+minConnection(last,next))continue;
   if(next.start>land+maxLayover)break;
   const reach=hops.get(next.s.ends[1]);
   if(reach===undefined||reach>left-1)continue;
   if(seen.includes(next.s.ends[1]))continue;
   extend([...path,next],[...seen,next.s.ends[1]]);
  }
 }
 for(const f of first){
  if(target.has(f.s.ends[1]))continue;
  const r=hops.get(f.s.ends[1]);
  if(r!==undefined&&r<=2)extend([f],f.s.ends);
 }
 // Prefer itineraries where every connection is partnered; keep the others only if none exists.
 const linked=connected.filter(path=>path.every((f,i)=>!i||partnership(flightCode(f.s),flightCode(path[i-1].s))));
 const stops=rankTickets(linked.length?linked:connected,options);
 if(!directTickets.length)return stops;
 // Nonstop flights exist: connections are shown up front only when cheaper than every nonstop.
 const cheapest=Math.min(...directTickets.map(t=>t.fare)),fastest=Math.min(...directTickets.map(t=>t.minutes));
 const cheaper=[],others=[];
 for(const t of stops)(t.fare<cheapest&&t.minutes<=fastest*3+120?cheaper:others).push(t);
 return [
  ...directTickets,
  ...cheaper.map(t=>({...t,cheaper:true})),
  ...others.sort((a,b)=>a.fare-b.fare).slice(0,20).map(t=>({...t,extra:true}))
 ].sort((a,b)=>a.minutes-b.minutes||a.fare-b.fare||a.legs[0].start-b.legs[0].start);
}
function rankTickets(paths,options={}){
 const wanted=options.cabin||'economy',p=options.pax||{adults:1,children:0,infants:0},factor=paxFactor(p);
 return paths.map(legs=>{
  const long=legs.some(f=>f.s.seconds>businessMinSeconds),cabin=wanted==='business'&&long?'business':'economy';
  const fare=Math.round(itineraryFare(legs,cabin)*factor);
  const parts=legs.map(f=>legBreakdown(f,cabin));
  const sum=k=>Math.round(parts.reduce((s,x)=>s+x[k],0)*factor);
  const fuel=sum('fuel'),airport=sum('airport'),security=sum('security');
  return {legs,cabin,cabinNote:wanted==='business'&&!long,pax:paxText(p),
   separate:legs.some((f,i)=>i&&!partnership(flightCode(f.s),flightCode(legs[i-1].s))),
   minutes:Math.round((arrive(legs.at(-1))-legs[0].start)/60000),
   fare,breakdown:{base:fare-fuel-airport-security,fuel,airport,security},
   classes:legs.map(f=>bookingClass(f,cabin)),left:legs.map(f=>classInfo(f,cabin).left),party:p.adults+p.children};
 }).sort((a,b)=>a.minutes-b.minutes||a.fare-b.fare||a.legs[0].start-b.legs[0].start);
}
const numberFormat=new Intl.NumberFormat('en',{maximumFractionDigits:0});
const currencies=[
 ['FSD','Federal States Dollar','$',1],
 ['EGL','Egal','Ⲉ',.541],
 ['BZL','Barzonan lira','L',.035],
 ['IZE','Etsi','Є',.832],
 ['FRD','Freedemian Freedin','FĐ',.9317],
 ['GDU','Geklin-Dregolesian Universa','Ʉ',.2163],
 ['GOD','Gobrassian Dara','Ð',1.154],
 ['GWP','Gwopai','GP',.728],
 ['IVL','Iviran Leŭ','L',.0391],
 ['NAD','Navennese Ducat','∂',.877],
 ['MAN','Maureti Numa','Ɲ',.291],
 ['OKD','Ohemian Kod','Ӄ',.612],
 ['KZB','Zubi','Z',.0435],
 ['SEL','Lare','Ꝉ',.0856]
];
const currencyKey='ogf-currency-v1',currencyByCode=new Map(currencies.map(c=>[c[0],c]));
let savedCurrency=null;
try{savedCurrency=localStorage.getItem(currencyKey);}catch{}
let activeCurrency=currencyByCode.get(savedCurrency)||currencies[0];
const fareText=value=>numberFormat.format(value/activeCurrency[3])+' '+activeCurrency[0];
function priced(tag,pre,value,post,cls){
 const node=document.createElement(tag);
 if(cls)node.className=cls;
 node.dataset.fsd=value;node.dataset.pre=pre;node.dataset.post=post;
 node.textContent=pre+fareText(value)+post;
 return node;
}
function refreshPrices(){
 document.querySelectorAll('[data-fsd]').forEach(n=>{n.textContent=n.dataset.pre+fareText(Number(n.dataset.fsd))+n.dataset.post;});
}
const picker=get('currency');
picker.replaceChildren(...currencies.map(([code,name,symbol])=>new Option(code+' · '+name+' ('+symbol+')',code)));
picker.value=activeCurrency[0];
picker.onchange=()=>{
 activeCurrency=currencyByCode.get(picker.value)||currencies[0];
 try{localStorage.setItem(currencyKey,activeCurrency[0]);}catch{}
 refreshPrices();
};
const localDate=(i,t)=>new Date(airportTime(i,t)).toISOString().slice(0,10);
const localTime=(i,t)=>localDate(i,t)+' '+clock(airportTime(i,t))+' local';
get('travelDate').value=localDate(801,Date.now());
function element(tag,value,cls){
 const node=document.createElement(tag);node.textContent=value;if(cls)node.className=cls;return node;
}
const badgeIcons={
 direct:'<svg viewBox="0 0 16 16"><path d="M2 8h11M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
 cheapest:'<svg viewBox="0 0 16 16"><path d="M2 2h6l6 6-6 6-6-6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="5.5" cy="5.5" r="1.2" fill="currentColor"/></svg>',
 fastest:'<svg viewBox="0 0 16 16"><path d="M9.5 1L3 9h4.2L6 15l7-8.5H8.8z" fill="currentColor"/></svg>',
 warn:'<svg viewBox="0 0 16 16"><path d="M8 1.5L15 14H1z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8 6v4M8 12v.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
};
function badgeRow(badges){
 const row=element('span','','result-badges');
 badges.forEach(([text,kind])=>{
  const badge=element('span','','badge badge-'+kind),icon=element('span','','badge-icon');
  icon.innerHTML=badgeIcons[kind]||'';
  icon.setAttribute('aria-hidden','true');
  badge.append(icon,document.createTextNode(text));
  row.append(badge);
 });
 return row;
}
function allianceBadges(legs){
 const ids=[...new Set(legs.map(f=>allianceOf[flightCode(f.s)]).filter(Boolean))];
 if(!ids.length)return null;
 const wrap=element('span','','alliance-icons');
 ids.forEach(id=>{
  const al=alliances[id];
  if(al.logo){
   const img=document.createElement('img');
   img.src=al.logo;img.alt=al.name;img.title=al.name;img.className='alliance-logo';
   wrap.append(img);
  }else wrap.append(element('span',al.name,'alliance-ph'));
 });
 return wrap;
}
function ticketCard(ticket,bookable,badges=[]){
 const {legs,minutes,fare}=ticket,first=legs[0],last=legs.at(-1),a=first.s.ends[0],b=last.s.ends[1];
 const card=element('article','','sheet ticket-card'),top=element('div','','ticket-head');
 top.append(element('h2',airportName(a)+' → '+airportName(b)),priced('strong','',fare,'','ticket-fare'));card.append(top);
 const stops=legs.length===1?'Nonstop':(legs.length-1)+' stop'+(legs.length===2?'':'s');
 let body=card;
 if(bookable){
  card.replaceChildren();
  const details=document.createElement('details'),summary=element('summary','','result-row');
  const operator=element('span','','result-operator');
  const alliance=allianceBadges(legs);
  operator.append(withLogo(element('strong',first.s.carrier),first.s),element('small',legs.map(f=>f.s.ident).join(' · ')+(legs.some(f=>isLowCost(f.s))?' · Low-cost':'')),...(alliance?[alliance]:[]),badgeRow(badges));
  const time=element('span','','result-time');
  const depart=airportTime(a,first.start),land=airportTime(b,arrive(last));
  const dayOffset=Math.floor(land/DAY)-Math.floor(depart/DAY);
  time.append(element('strong',clock(depart)+' → '+clock(land)+(dayOffset?' ('+(dayOffset>0?'+':'')+dayOffset+')':'')),
    element('small',(codeAt(a)||airports[a].n)+' → '+(codeAt(b)||airports[b].n)));
  const journey=element('span','','result-journey');
  journey.append(element('strong',duration(minutes*60)),element('small',stops+(ticket.cheaper?' · cheaper than nonstop':'')+(ticket.cabin==='business'?' · Business':'')));
  summary.append(operator,time,journey,priced('span','',fare,'','result-price'),element('span','⌄','result-chevron'));
  body=element('div','','result-expanded');
  details.append(summary,body);card.append(details);
  details.addEventListener('toggle',()=>{if(details.open){drawMap(ticket);previewTicket=ticket;renderSummary();}});
 }else card.append(element('p',stops+' · '+duration(minutes*60)+' total'+(ticket.cabin==='business'?' · Business class':'')+(ticket.pax?' · '+ticket.pax:'')));
 legs.forEach((f,i)=>{
  const [from,to]=f.s.ends;
  if(i){    const c=connectionInfo(legs[i-1],f);    body.append(element('p','Layover in '+airportName(from)+' · '+duration((f.start-arrive(legs[i-1]))/1000)+(c.short?' · ⚠ Short connection':''),'ticket-layover'+(c.short?' short':'')));    if(c.short)body.append(element('p','Only '+c.gap+' min to change planes at a '+c.size+' airport ('+c.routes+' routes); at least '+c.need+' min recommended.','ticket-note'));   }
  const leg=element('div','','ticket-leg');
  leg.append(withLogo(element('strong',f.s.ident+' · '+f.s.carrier+(f.s.operatedBy?' · Operated by '+f.s.operatedBy:'')+' · Flight time '+duration(f.s.seconds)),f.s),
    element('p',airportName(from)+' · '+localTime(from,f.start)),
    element('p',airportName(to)+' · '+localTime(to,arrive(f))));
  if(ticket.classes?.[i])leg.append(element('p','Fare class '+ticket.classes[i]+' · '+(ticket.cabin==='business'?'Business':'Economy')+(ticket.left?.[i]&&ticket.left[i]<=5?' · '+ticket.left[i]+' seat'+(ticket.left[i]===1?'':'s')+' left at this fare':''),'ticket-note'));
  body.append(leg);
 });
 if(bookable&&search?.round&&!outbound){
  const r=stayLimits(ticket),parts=[];
  if(r.min)parts.push('return at least '+r.min+' day'+(r.min===1?'':'s')+' after arrival');
  if(r.max<Infinity)parts.push('return within '+r.max+' days of arrival');
  if(parts.length)body.append(element('p','Fare conditions: '+parts.join(', ')+'.','ticket-note'));
 }
 if(ticket.pairing)body.append(element('p',ticket.pairing,'ticket-note'));
 const fares=breakdownNode(ticket);if(fares)body.append(fares);
 if(ticket.separate)body.append(element('p','Separate tickets: these airlines have no agreement. Allow extra time and check in again at the connection.','ticket-note'));
 if(bookable){
  body.append(element('p','Passengers: '+ticket.pax+' · '+(ticket.cabin==='business'?'Business':'Economy')+(ticket.cabinNote?' (business cabin is only offered on flights over 5 h)':''),'ticket-note'));
  const label=search?.round?(outbound?'Select return':'Select outbound'):'Buy fictional ticket';
  const button=element('button',label,'primary');button.type='button';
  button.onclick=()=>search?.round?selectDirection(ticket):purchase(ticket,button);
  body.append(button);
 }else if(ticket.reference)card.append(element('p','Booking '+ticket.reference,'ticket-note'));
 return card;
}
const walletKey='ogf-tickets-v1';
function renderWallet(){
 rebuildUserSeats();
 const tickets=localJSON(walletKey,[]);
 get('ticketWallet').hidden=!tickets.length;
 get('savedTickets').replaceChildren(...tickets.map(ticket=>{
  const card=ticket.returnTrip?roundReceipt(ticket):ticketCard(ticket,false);
  const hotel=element('button','Find hotels at destination');hotel.type='button';hotel.onclick=()=>offerHotels(ticket);
  const remove=element('button','✕','ticket-remove');
  remove.type='button';remove.title='Delete this booking';remove.setAttribute('aria-label','Delete this booking');
  remove.onclick=()=>{
   if(!confirm('Delete booking '+(ticket.reference||'')+'? This cannot be undone.'))return;
   const rest=localJSON(walletKey,[]).filter(t=>t.key!==ticket.key);
   try{localStorage.setItem(walletKey,JSON.stringify(rest));}
   catch{get('ticketStatus').textContent='This browser could not update the saved tickets.';return;}
   renderWallet();
  };
  card.prepend(remove);card.append(hotel);return card;
 }));
}
function purchase(ticket,button){
 if(ticket.legs[0].start<=Date.now()){get('ticketStatus').textContent='This flight has already departed. Search again for a later itinerary.';return;}
 const cabins=[ticket.cabin,ticket.returnTrip?.cabin].map(c=>c==='business'?'J':'Y').join('');
 const tickets=localJSON(walletKey,[]),key=[...ticket.legs,...(ticket.returnTrip?.legs||[])].map(f=>f.id).join('|')+(cabins.includes('J')?'|'+cabins:'')+'|'+(ticket.pax||'');
 if(tickets.some(t=>t.key===key)){button.textContent='Already booked';button.disabled=true;return;}
 const reference=hash(key).toString(36).toUpperCase();
 try{localStorage.setItem(walletKey,JSON.stringify([...tickets,{...ticket,key,reference}]));}
 catch{get('ticketStatus').textContent='This browser could not save the fictional ticket.';return;}
 button.textContent='Booked · '+reference;button.disabled=true;renderWallet();
  bookedRef=reference;renderSummary();
 get('ticketStatus').textContent='Fictional ticket saved in this browser. No payment was taken.';
 offerHotels({...ticket,reference});
}
let displayedTickets=[],search=null,outbound=null,calendarStart=0,showAll=false,airlineFilter='all';
let previewTicket=null,bookedRef='';
const isoDay=time=>new Date(time).toISOString().slice(0,10);
const valueDay=id=>Date.parse(get(id).value+'T00:00:00Z');
const dateFormat=new Intl.DateTimeFormat('en',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
get('returnDate').value=isoDay(valueDay('travelDate')+7*DAY);
// ---- Route map (Leaflet): selected flight plus alternatives ----
let flightMap=null,mapLayer=null,visibleTickets=[];
const routeColors=['#7c3aed','#2e86de','#10ac84','#22d3ee','#ee5253','#ff9f43','#8395a7','#6d214f'];
function ensureMap(){
 if(flightMap)return flightMap;
 flightMap=L.map('flightMap',{worldCopyJump:true}).setView([0,0],2);
 L.tileLayer('https://tile.opengeofiction.net/ogf-carto/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://opengeofiction.net/copyright">OpenGeofiction</a> contributors'}).addTo(flightMap);
 mapLayer=L.layerGroup().addTo(flightMap);
 return flightMap;
}

function drawMap(selected,fit=false){
 const box=document.getElementById('flightMap'),tickets=visibleTickets;
 if(!box)return;
 if(!tickets.length||typeof L==='undefined'){box.hidden=true;return;}
 box.hidden=false;
 const map=ensureMap();
 map.invalidateSize();
 mapLayer.clearLayers();
 const bounds=[],seen=new Set(),origins=new Set(),dests=new Set(),stops=new Set();
 const keyOf=t=>t.legs.map(f=>f.s.ends.join('>')).join('|');
 const selectedKey=selected?keyOf(selected):'';
 const draw=(t,isSelected,i)=>{
  const lines=t.legs.map(f=>greatCircle(...f.s.ends.map(k=>airports[k].p)).points);
  lines.forEach(l=>bounds.push(...l));
  L.polyline(lines,isSelected
   ?{color:'#1a1aff',weight:5,opacity:.95}
   :{color:routeColors[i%routeColors.length],weight:3,opacity:.75,dashArray:'7 7'}).addTo(mapLayer);
 };
 tickets.forEach((t,i)=>{
  const k=keyOf(t);
  if(!seen.has(k)&&k!==selectedKey){seen.add(k);draw(t,false,i);}
  origins.add(t.legs[0].s.ends[0]);
  dests.add(t.legs.at(-1).s.ends[1]);
  t.legs.forEach((f,j)=>{if(j)stops.add(f.s.ends[0]);});
 });
 if(selected)draw(selected,true,0);
 const pin=(i,color,permanent,radius)=>L.circleMarker(airports[i].p,{radius,color:'#fff',weight:2,fillColor:color,fillOpacity:1})
  .bindTooltip(codeAt(i)||airports[i].n,{permanent,direction:'top'}).addTo(mapLayer);
 stops.forEach(i=>{if(!origins.has(i)&&!dests.has(i))pin(i,'#64748b',false,5);});
 origins.forEach(i=>pin(i,'#2563eb',true,8));
 dests.forEach(i=>pin(i,'#dc2626',true,8));
 if(fit&&bounds.length)map.fitBounds(bounds,{padding:[30,30]});
}
// ---- Live booking summary ----
const shortPlace=v=>{const t=String(v||'').trim();return t?(t.match(/^([A-Za-z0-9]{3})\s*·/)?.[1]||t):'—';};
function summaryRow(label,value){
 const row=element('div','','sum-row');
 row.append(element('span',label,'sum-label'),typeof value==='string'?element('strong',value):value);
 return row;
}
function summaryFlight(title,t,preview){
 const first=t.legs[0],last=t.legs.at(-1),a=first.s.ends[0],b=last.s.ends[1];
 const box=element('div','','sum-flight'+(preview?' preview':'')),head=element('div','','sum-flight-head');
 head.append(element('strong',title),priced('strong','',t.fare,''));
 box.append(head,
  element('div',(codeAt(a)||airports[a].n)+' → '+(codeAt(b)||airports[b].n)+' · '+t.legs.map(f=>f.s.ident).join(' + '),'sum-line'),
  element('div',localDate(a,first.start)+' · '+clock(airportTime(a,first.start))+' → '+clock(airportTime(b,arrive(last)))+' · '+duration(t.minutes*60)+' · '+(t.legs.length===1?'Nonstop':(t.legs.length-1)+' stop'+(t.legs.length>2?'s':'')),'sum-line'));
 return box;
}
function renderSummary(){
 const body=document.getElementById('summaryBody');
 if(!body)return;
 const round=get('tripType').value==='round',nodes=[];
 if(bookedRef)nodes.push(element('div','Booked · '+bookedRef,'sum-booked'));
 nodes.push(summaryRow('Trip',round?'Round trip':'One way'),
  summaryRow('Route',shortPlace(get('from').value)+' → '+shortPlace(get('to').value)),
  summaryRow('Departure',get('travelDate').value||'—'));
 if(round)nodes.push(summaryRow('Return',get('returnDate').value||'—'));
 nodes.push(summaryRow('Passengers',paxText()),summaryRow('Class',get('cabinClass').selectedOptions[0]?.text||'Economy'));
 if(get('directOnly')?.checked)nodes.push(summaryRow('Filter','Direct only'));
 const current=previewTicket&&previewTicket!==outbound?previewTicket:null,tickets=[outbound,current].filter(Boolean);
 if(outbound)nodes.push(summaryFlight('Outbound',outbound,false));
 if(current)nodes.push(summaryFlight(outbound?'Return':round?'Outbound':'Flight',current,!bookedRef));
 if(!tickets.length)nodes.push(element('p',search?'Open a flight in the list to see its price here.':'Search for flights to build your trip.','sum-hint'));
 else{
  const sum=k=>tickets.reduce((s,t)=>s+(t.breakdown?.[k]||0),0);
  nodes.push(summaryRow('Base fare',priced('strong','',sum('base'),'')),
   summaryRow('Fuel surcharge',priced('strong','',sum('fuel'),'')),
   summaryRow('Airport charges',priced('strong','',sum('airport'),'')),
   summaryRow('Security',priced('strong','',sum('security'),'')));
  const total=element('div','','sum-total');
  total.append(element('span',round&&tickets.length<2?'Total so far':'Total'),priced('strong','',tickets.reduce((s,t)=>s+t.fare,0),''));
  nodes.push(total);
 }
 body.replaceChildren(...nodes);
}
function renderResults(){
 const sort=get('ticketSort').value,options=[...displayedTickets];
 if(sort==='cheapest')options.sort((a,b)=>a.fare-b.fare||a.minutes-b.minutes);
 if(sort==='earliest')options.sort((a,b)=>a.legs[0].start-b.legs[0].start||a.minutes-b.minutes);
 get('resultsBar').hidden=!options.length;
 get('resultsTitle').textContent=(outbound?'Returning flights':'Departing flights')+(options.length?' ('+options.length+')':'');
 const cheapestFare=Math.min(...options.map(t=>t.fare)),fastestMinutes=Math.min(...options.map(t=>t.minutes));
 const badgesOf=t=>[
  ...(t.legs.length===1?[['Direct','direct']]:[]),
  ...(t.fare===cheapestFare?[['Cheapest','cheapest']]:[]),
  ...(t.minutes===fastestMinutes?[['Fastest','fastest']]:[]),
  ...(hasShortConnection(t)?[['Short connection','warn']]:[])
 ];
 const pool=showAll?options:options.filter(t=>!t.extra);
 const carrierOf=t=>{const names=[...new Set(t.legs.map(f=>f.s.carrier))];return names.length===1?names[0]:null;};
 const counts=new Map();
 pool.forEach(t=>{const c=carrierOf(t);if(c)counts.set(c,(counts.get(c)||0)+1);});
 const named=[...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,4).map(([n])=>n);
 const groupOf=t=>{const c=carrierOf(t);return named.includes(c)?c:'__other';};
 const otherCount=pool.filter(t=>groupOf(t)==='__other').length;
 const entries=[['all','All results',pool.length],...named.map(n=>[n,n,counts.get(n)]),...(otherCount?[['__other','Other',otherCount]]:[])];
 if(!entries.some(([k])=>k===airlineFilter))airlineFilter='all';
 const tabs=get('airlineTabs');
 tabs.hidden=entries.length<3;
 tabs.replaceChildren(...entries.map(([key,label,n])=>{
  const b=element('button',label+' ('+n+')','airline-tab'+(key===airlineFilter?' active':''));
  b.type='button';b.setAttribute('role','tab');b.setAttribute('aria-selected',String(key===airlineFilter));
  b.onclick=()=>{airlineFilter=key;showAll=false;renderResults();};
  return b;
 }));
 const inGroup=t=>airlineFilter==='all'||groupOf(t)===airlineFilter;
 const list=pool.filter(inGroup).slice(0,showAll?60:12);
 const cards=list.map(ticket=>ticketCard(ticket,true,badgesOf(ticket)));
 const more=Math.min(options.filter(inGroup).length,60)-list.length;
 if(!showAll&&more>0){
  const button=element('button','Show more flights ('+more+')','show-more');
  button.type='button';button.style.cssText='display:block;margin:1rem auto';
  button.onclick=()=>{showAll=true;renderResults();};
  cards.push(button);
 }
 get('itineraries').replaceChildren(...cards);
 visibleTickets=list;
 drawMap(list[0]||null,true);
}
const returnEarliest=()=>{
 const land=arrive(outbound.legs.at(-1));
 return Math.max(land+minLayover,land+stayLimits(outbound).min*DAY);
};
function minimumDate(){
 const now=search.now,earliest=outbound?Math.max(now,returnEarliest()):now;
 const airports=outbound?search.destinations:search.origins;
 return Math.min(...airports.map(i=>Date.parse(localDate(i,earliest)+'T00:00:00Z')));
}
function discountReturn(out,t){
 const outCodes=new Set(out.legs.map(f=>flightCode(f.s)));
 const same=t.legs.every(f=>outCodes.has(flightCode(f.s)));
 const rate=same?.10:.05,cut=v=>Math.round(v*(1-rate));
 const pairing=same?'Same-airline round trip: 10% off this flight':'Alliance round trip: 5% off this flight';
 const b=t.breakdown,fare=cut(t.fare);
 if(!b)return {...t,fare,pairing};
 const fuel=cut(b.fuel),airport=cut(b.airport),security=cut(b.security);
 return {...t,fare,breakdown:{base:fare-fuel-airport-security,fuel,airport,security},pairing};
}
function quotes(day){
 const direction=outbound?'return':'outbound';
 const key=direction+':'+day;
 if(search.cache.has(key))return search.cache.get(key);
 let options=search.options;
 if(outbound){
  const codes=[...new Set(outbound.legs.map(f=>flightCode(f.s)))];
  options={...options,allow:s=>codes.every(c=>partnership(flightCode(s),c))};
 }
 let results=searchTickets(ticketSchedule,
  outbound?search.destinations:search.origins,outbound?search.origins:search.destinations,day,
  outbound?Math.max(search.now,returnEarliest()):search.now,options);
 if(outbound)results=results.map(t=>discountReturn(outbound,t));
 if(outbound){
  const latest=arrive(outbound.legs.at(-1))+stayLimits(outbound).max*DAY;
  results=results.filter(t=>t.legs[0].start<=latest);
 }
 search.cache.set(key,results);
 return results;
}
function renderCalendar(){
 const selected=valueDay(outbound?'returnDate':'travelDate'),min=minimumDate();
 get('fareCalendar').hidden=false;
 get('calendarTitle').textContent=outbound?'Return fare calendar':'Departure fare calendar';
 get('priorWeek').disabled=calendarStart<=min;
 const days=Array.from({length:7},(_,i)=>{
  const date=calendarStart+i*DAY,available=date>=min?quotes(date):[];
  const best=available.reduce((fare,option)=>Math.min(fare,option.fare),Infinity);
  const button=element('button','','fare-day');
  button.type='button';button.disabled=!available.length;button.setAttribute('aria-pressed',date===selected);
  button.append(element('strong',dateFormat.format(date)),available.length?priced('small','From ',best,''):element('small','No flights'));
  button.onclick=()=>{
   get(outbound?'returnDate':'travelDate').value=isoDay(date);
   if(!outbound&&valueDay('returnDate')<date)get('returnDate').value=isoDay(date+DAY);
   showDirection();
  };
  return button;
 });
 get('fareDays').replaceChildren(...days);
}
function showDirection(){
 showAll=false;
 airlineFilter='all';
  previewTicket=null;
 const date=valueDay(outbound?'returnDate':'travelDate');
 displayedTickets=quotes(date);renderResults();renderCalendar();
 get('ticketStatus').textContent=displayedTickets.length?
  (outbound?'Choose your return flight.':search.round?'Choose your outbound flight.':'Choose a flight to book.'):'No flights match this date and filters. Try another day in the fare calendar or change the time of day.';
  renderSummary();
}
function roundReceipt(ticket){
 const container=element('div','','round-receipt');
 container.append(priced('h3','Round trip · ',ticket.fare,' total'));
 for(const [label,part] of [['Outbound',ticket],['Return',ticket.returnTrip]]){
  container.append(element('strong',label),ticketCard({...part,fare:part.directionFare??part.fare,reference:ticket.reference},false));
 }
 return container;
}
function selectDirection(ticket){
 if(!outbound){
  outbound=ticket;
  const selection=get('tripSelection'),change=element('button','Change outbound');
  change.type='button';change.onclick=()=>{outbound=null;selection.hidden=true;selection.replaceChildren();calendarStart=valueDay('travelDate');showDirection();};
  const first=ticket.legs[0],last=ticket.legs.at(-1);
  selection.replaceChildren(priced('strong','Outbound selected · '+airportName(first.s.ends[0])+' → '+airportName(last.s.ends[1])+' · ',ticket.fare,''),change);
  selection.hidden=false;
  for(const key of search.cache.keys())if(key.startsWith('return:'))search.cache.delete(key);
  calendarStart=Math.max(valueDay('returnDate'),minimumDate());
  get('returnDate').value=isoDay(calendarStart);
  showDirection();
  return;
 }
  previewTicket=ticket;renderSummary();
 displayedTickets=[];renderResults();
 get('fareCalendar').hidden=true;
 const combined={...outbound,directionFare:outbound.fare,returnTrip:ticket,fare:outbound.fare+ticket.fare};
 const review=roundReceipt(combined),buy=element('button','Buy fictional round trip','primary'),change=element('button','Change return');
 buy.type=change.type='button';buy.onclick=()=>purchase(combined,buy);change.onclick=showDirection;
 review.append(buy,change);get('itineraries').replaceChildren(review);get('ticketStatus').textContent='Review your outbound and return before booking.';
}
get('ticketSort').onchange=renderResults;
get('priorWeek').onclick=()=>{calendarStart=Math.max(minimumDate(),calendarStart-7*DAY);renderCalendar();};
get('nextWeek').onclick=()=>{calendarStart+=7*DAY;renderCalendar();};
get('swap').onclick=()=>{
 const from=get('from'),to=get('to');
 [from.value,to.value]=[to.value,from.value];
};
(()=>{
 const input=document.getElementById('tripType'),box=document.querySelector('.trip-toggle');
 if(!input||!box)return;
 const apply=value=>{
  input.value=value;
  box.querySelectorAll('button[data-trip]').forEach(b=>{
   const on=b.dataset.trip===value;
   b.classList.toggle('active',on);
   b.setAttribute('aria-pressed',String(on));
  });
  const one=value==='one',ret=document.getElementById('returnField'),retDate=document.getElementById('returnDate');
  if(ret){ret.hidden=one;ret.style.display=one?'none':'';}
  if(retDate)retDate.required=!one;
 };
 box.addEventListener('click',e=>{
  const b=e.target.closest('button[data-trip]');
  if(!b)return;
  e.preventDefault();
  apply(b.dataset.trip);
 });
 apply(input.value||'round');
})();
get('ticketSearch').onsubmit=e=>{
 e.preventDefault();
 flightCache.clear();showAll=false;
 const origins=resolvePlace(get('from').value),destinations=resolvePlace(get('to').value).filter(i=>!origins.includes(i));
 const date=valueDay('travelDate'),now=Date.now(),round=get('tripType').value==='round';
 get('fareCalendar').hidden=true;get('tripSelection').hidden=true;outbound=null;
  previewTicket=null;bookedRef='';renderSummary();
 displayedTickets=[];renderResults();
 if(!origins.length||!destinations.length){get('ticketStatus').textContent='Choose two different listed cities or airports.';return;}
 if(round&&valueDay('returnDate')<date){get('ticketStatus').textContent='The return date must be on or after departure.';return;}
 search={origins,destinations,now,round,cache:new Map(),options:{slot:get('timeSlot').value,cabin:get('cabinClass').value,pax:{...pax},directOnly:get('directOnly')?.checked||false}};
 calendarStart=Math.max(date,minimumDate());showDirection();
};
get('clearTickets').onclick=()=>{
 const count=localJSON(walletKey,[]).length;
 if(!count||!confirm('Delete all '+count+' saved ticket'+(count===1?'':'s')+'? This cannot be undone.'))return;
 try{localStorage.removeItem(walletKey);}catch{}
 renderWallet();
};
get('directOnly')?.addEventListener('change',()=>{
 if(!search)return;
 search.options={...search.options,directOnly:get('directOnly').checked};
 search.cache.clear();
 showDirection();
});
renderWallet();
