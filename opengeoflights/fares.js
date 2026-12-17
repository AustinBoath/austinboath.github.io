'use strict';
// Fare breakdown and booking classes for the "Buy flights" page.
// Uses globals from booking.js at call time: fareMultiplier, legFare, km, hash, airports, element, priced.

// Fare class letters by demand multiplier (high multiplier = expensive class).
const economyClasses=[[1.6,'Y'],[1.4,'B'],[1.2,'M'],[1.05,'H'],[.95,'K'],[.85,'L'],[.75,'Q'],[0,'T']];
const businessClasses=[[1.4,'J'],[1,'C'],[0,'D']];

function bookingClass(f,cabin){
 const m=fareMultiplier(f,Date.now()),table=cabin==='business'?businessClasses:economyClasses;
 return table.find(([min])=>m>=min)[1];
}

// Split a leg fare into fuel surcharge and taxes. The base fare is the rest, so the parts always sum to the total.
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
