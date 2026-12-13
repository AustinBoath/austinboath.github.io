'use strict';
const hotelWalletKey='ogf-hotels-v1',hotelRadius=45000;
let hotelLookup;
async function nearbyHotels(airport,signal){
 const [lat,lon]=airports[airport].p;
 const query='[out:json][timeout:15];nwr["tourism"="hotel"](around:'+hotelRadius+','+lat+','+lon+');out center;';
 const request=await fetch('https://overpass.opengeofiction.net/api/interpreter?data='+encodeURIComponent(query),{signal});
 if(!request.ok)throw Error('OGF lookup failed');
 const data=await request.json();
 return (data.elements||[]).flatMap(item=>{
  const point=item.center||item;
  if(!Number.isFinite(point.lat)||!Number.isFinite(point.lon))return [];
  return [{key:item.type+'/'+item.id,name:item.tags?.name||'Unnamed hotel',distance:km([lat,lon],[point.lat,point.lon])}];
 }).sort((a,b)=>a.distance-b.distance).slice(0,15);
}
function sameStay(a,b){
 return a.key===b.key&&a.reference===b.reference&&a.checkIn===b.checkIn&&a.checkOut===b.checkOut;
}
function renderHotels(){
 const stays=localJSON(hotelWalletKey,[]);
 get('hotelWallet').hidden=!stays.length;
 get('savedHotels').replaceChildren(...stays.map(stay=>{
  const card=element('article','','sheet hotel-item');
  const remove=element('button','✕','ticket-remove');
  remove.type='button';remove.title='Delete this stay';remove.setAttribute('aria-label','Delete this stay');
  remove.onclick=()=>{
   if(!confirm('Delete your stay at '+stay.name+' ('+stay.checkIn+' → '+stay.checkOut+')? This cannot be undone.'))return;
   const rest=localJSON(hotelWalletKey,[]).filter(s=>!sameStay(s,stay));
   try{localStorage.setItem(hotelWalletKey,JSON.stringify(rest));}
   catch{get('hotelStatus').textContent='This browser could not update the saved stays.';return;}
   renderHotels();
  };
  card.append(element('strong',stay.name),element('p',stay.checkIn+' → '+stay.checkOut+' · Flight booking '+stay.reference),remove);
  return card;
 }));
}
function saveHotel(hotel,ticket){
 const checkIn=get('hotelCheckIn'),checkOut=get('hotelCheckOut'),status=get('hotelStatus');
 if(!checkIn.value||!checkOut.value||checkIn.value<checkIn.min||checkOut.value<=checkIn.value){
  status.textContent='Choose check-in on or after arrival and check-out on a later date.';return;
 }
 const stays=localJSON(hotelWalletKey,[]);
 if(stays.some(s=>s.key===hotel.key&&s.reference===ticket.reference&&s.checkIn===checkIn.value&&s.checkOut===checkOut.value)){
  status.textContent='This stay is already saved.';return;
 }
 try{localStorage.setItem(hotelWalletKey,JSON.stringify([...stays,{...hotel,reference:ticket.reference,checkIn:checkIn.value,checkOut:checkOut.value}]));}
 catch{status.textContent='This browser could not save the stay.';return;}
 renderHotels();status.textContent='Fictional stay saved. No payment was taken.';
}
async function offerHotels(ticket){
 hotelLookup?.abort();
 const lookup=new AbortController();hotelLookup=lookup;
 const last=ticket.legs.at(-1),airport=last.s.ends[1],checkIn=get('hotelCheckIn'),checkOut=get('hotelCheckOut');
 const arriving=localDate(airport,arrive(last));
 const returning=ticket.returnTrip?.legs[0];
 const departure=returning?localDate(returning.s.ends[0],returning.start):'';
 checkIn.min=checkIn.value=arriving;
 checkOut.value=departure>arriving?departure:isoDay(Date.parse(arriving)+DAY);
 get('hotelTitle').textContent='Book a hotel near '+(codeAt(airport)||airports[airport].n);
 get('hotelContext').textContent='Hotels within 45 km of '+airportName(airport)+', sorted by straight-line distance. Stays are fictional.';
 const panel=get('hotelPanel'),results=get('hotelResults'),status=get('hotelStatus');
 panel.hidden=false;results.replaceChildren();status.textContent='Looking up mapped hotels…';
 panel.scrollIntoView({block:'start'});
 const timeout=setTimeout(()=>lookup.abort(),20000);
 try{
  const hotels=await nearbyHotels(airport,lookup.signal);
  if(hotelLookup!==lookup)return;
  status.textContent=hotels.length?'Choose a hotel to save a stay.':'No mapped hotels found within 45 km.';
  results.replaceChildren(...hotels.map(hotel=>{
   const row=element('article','','hotel-item'),name=element('a',hotel.name),book=element('button','Book fictional stay','primary');
   name.href='https://opengeofiction.net/'+hotel.key;name.target='_blank';name.rel='noopener';
   book.type='button';book.onclick=()=>saveHotel(hotel,ticket);
   row.append(name,element('small',hotel.distance.toFixed(1)+' km from airport'),book);return row;
  }));
 }catch{
  if(hotelLookup!==lookup)return;
  status.textContent='The hotel lookup could not load. Try again from your flight ticket.';
 }finally{clearTimeout(timeout);}
}
get('clearHotels').onclick=()=>{
 const count=localJSON(hotelWalletKey,[]).length;
 if(!count||!confirm('Delete all '+count+' saved hotel stay'+(count===1?'':'s')+'? This cannot be undone.'))return;
 try{localStorage.removeItem(hotelWalletKey);}catch{}
 renderHotels();
};
renderHotels();
