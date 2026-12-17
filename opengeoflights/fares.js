'use strict';
// Fare breakdown, booking classes and per-class seat availability.
// Uses globals from booking.js at call time: fareMultiplier, legFare, km, hash, airports, element, priced, DAY,
// businessMinSeconds, localJSON, walletKey, fleet.

// [letter, share of cabin seats sellable up to this class, price anchor, minimum demand multiplier]
const classLadder={
 economy:[['T',.20,.70,0],['Q',.32,.80,.75],['L',.44,.90,.85],['K',.56,1.00,.95],['H',.68,1.12,1.05],['M',.80,1.30,1.2],['B',.92,1.50,1.4],['Y',1,1.70,1.6]],
 business:[['D',.50,.85,0],['C',.80,1.20,1],['J',1,1.60,1.4]]
};
const userSeats=new Map();

function seatsFor(s,type){
 const spec=(typeof fleet!=='undefined'&&fleet[s.type])||{};
 const total=spec.seats||spec.capacity||spec.pax||(s.seconds>9*3600?300:s.seconds>3.5*3600?200:s.seconds>1.5*3600?150:90);
 return type==='business'?Math.max(8,Math.round(total*.12)):Math.round(total*.88);
}

// Availability of one flight in one cabin: open class, seats left (max 9 shown) and price uplift.
function classInfo(f,cabin,party=1){
 const type=cabin==='business'&&f.s.seconds>businessMinSeconds?'business':'economy',ladder=classLadder[type];
 const total=seatsFor(f.s,type);
 const days=Math.max(0,(f.start-Date.now())/DAY);
 const load=.55+(hash('load'+type+f.id)%45)/100;
 const sold=Math.round(total*load*Math.pow(1-Math.min(1,days/75),1.2))+(userSeats.get(f.id+'|'+type)||0);
 if(total-sold<party)return {type,cls:ladder.at(-1)[0],left:0,soldOut:true,uplift:1};
 const m=fareMultiplier(f,Date.now());
 let target=0;
 ladder.forEach((c,i)=>{if(m>=c[3])target=i;});
 let eff=target;
 while(eff<ladder.length-1&&Math.floor(total*ladder[eff][1]-sold)<=0)eff++;
 const left=Math.max(1,Math.min(9,Math.floor(total*ladder[eff][1]-sold)));
 return {type,cls:ladder[eff][0],left,soldOut:false,uplift:ladder[eff][2]/ladder[target][2]};
}

const bookingClass=(f,cabin)=>classInfo(f,cabin).cls;

// Seats already bought in this browser reduce availability.
function rebuildUserSeats(){
 userSeats.clear();
 for(const t of localJSON(walletKey,[]))for(const part of [t,t.returnTrip])if(part)for(const f of part.legs){
  const key=f.id+'|'+(part.cabin||'economy');
  userSeats.set(key,(userSeats.get(key)||0)+(t.party||1));
 }
}

function legBreakdown(f,cabin){
 const total=legFare(f,cabin),[a,b]=f.s.ends,distance=km(airports[a].p,airports[b].p);
 const fuel=Math.min(Math.round(total*.18),Math.round(8+distance*.012));
 const security=Math.min(Math.round(total*.05),4+hash('sec'+a)%5);
 const airport=Math.min(Math.round(total*.10),6+hash('apt'+a)%10+hash('apt'+b)%6);
 return {fuel,security,airport};
}

function breakdownNode(ticket){
 const b=ticket.breakdown;
 if(!b)return null;
 const box=element('div','','fare-breakdown');
 box.append(element('strong','Fare breakdown · '+ticket.pax));
 for(const [label,value] of [['Base fare',b.base],['Fuel surcharge',b.fuel],['Airport fees',b.airport],['Security charge',b.security]]){
  const row=element('div','','fare-line');
  row.append(element('span',label),priced('span','',value,''));
  box.append(row);
 }
 const total=element('div','','fare-line fare-total');
 total.append(element('strong','Total'),priced('strong','',b.base+b.fuel+b.airport+b.security,''));
 box.append(total);
 return box;
}
// Stay rules by fare class: [minimum days, maximum days] between outbound arrival and return departure.
const stayRules={T:[3,60],Q:[3,60],L:[2,90],K:[0,180],H:[0,180]};
function stayLimits(ticket){
 let min=0,max=Infinity;
 for(const c of ticket.classes||[]){
  const r=stayRules[c];
  if(r){min=Math.max(min,r[0]);max=Math.min(max,r[1]);}
 }
 return {min,max};
}
