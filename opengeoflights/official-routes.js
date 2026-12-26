// The Aviation Index is generated from this OGF map-derived route feed.
const officialRouteURL='https://data.opengeofiction.net/utility/airline_routes.json';
const officialRouteCache='ogf-route-feed-v2',officialAirportCache='ogf-feed-airports-v1';
const feedAirports=localJSON(officialAirportCache,[]);
for(const airport of feedAirports)airports.push(airport);
function compactOfficialRoutes(rows){
 if(!Array.isArray(rows)||!rows.length)throw Error('Empty route feed');
 return rows.filter(row=>row.return!==1).map(row=>[
  row.airline_code,row.airline_name,row.origin_code,row.origin_lat,row.origin_lon,
  row.dest_code,row.dest_lat,row.dest_lon,row.origin_name,row.origin_city,row.dest_name,row.dest_city
 ]);
}
// The bundled timetable was generated while a code pointed at the wrong airport:
// services still using the wrong airport's index are moved to the right one (by code).
const staleAirportMoves=[['ATU','ASA'],['MCB','MDG']]; // [wrong code, right code]
function fixStaleAirports(){
 const find=code=>airports.findIndex((_,i)=>codeAt(i).toUpperCase()===code);
 for(const [wrong,right] of staleAirportMoves){
  const from=find(wrong),to=find(right);
  if(from<0||to<0||from===to)continue;
  for(const c of defaultCarriers){
   if(Array.isArray(c.hubs))c.hubs=c.hubs.map(i=>i===from?to:i);
   for(const s of c.services)if(s.ends.includes(from))s.ends=s.ends.map(i=>i===from?to:i);
  }
 }
}
// Flight numbers: majors use 3 digits (international/long-haul 100-398, domestic 400-898,
// overflow 900-998 then 1000-1998); low cost use 1000-5998 then 6000-9998.
// Outbound (hub to destination) is even, the return flight is +1.
const lowCostCarriers=new Set([]); // add carrier codes here, e.g. ['XX','YY']
const countryAt=i=>(airportPlaces[i]?.[1]||airports[i].city||'').split(',').pop().trim();
function pickFlightNumber(code,a,b,routeKey,used,distance){
 const lcc=lowCostCarriers.has(code),intl=countryAt(a)!==countryAt(b);
 const ranges=lcc?[[1000,5998],[6000,9998]]:(intl||distance>4500)?[[100,398],[900,998],[1000,1998]]:[[400,898],[900,998],[1000,1998]];
 for(const [lo,hi] of ranges){
  const slots=Math.floor((hi-lo)/2)+1,start=hash(routeKey)%slots;
  for(let k=0;k<slots;k++){
   const n=lo+((start+k)%slots)*2;
   if(!used.has(n)&&!used.has(n+1))return n;
  }
 }
 return -1;
}
function mergeOfficialRoutes(rows){
 fixStaleAirports();
 const byCode=new Map(),carriersByCode=new Map(defaultCarriers.map(c=>[c.code,c]));
 airports.forEach((_,i)=>{
  const code=codeAt(i).toUpperCase();
  if(!byCode.has(code))byCode.set(code,[]);
  byCode.get(code).push(i);
 });
 function airport(code,lat,lon,name,city){
  if(!/^[A-Z0-9]{3}$/.test(code)||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return -1;
  let best=-1,limit=45;
  for(const i of byCode.get(code)||[]){
   const distance=km([lat,lon],airports[i].p);
   if(distance<limit){best=i;limit=distance;}
  }
  if(best>=0)return best;
  limit=2;
  for(let i=0;i<airports.length;i++){
   const distance=km([lat,lon],airports[i].p);
   if(distance<limit){best=i;limit=distance;}
  }
  if(best>=0)return best;
  if(typeof name!=='string'||!name.trim())return -1;
  const record={n:name.trim(),c:code,i:'',p:[lat,lon],r:[],city:typeof city==='string'?city:''};
  const index=airports.push(record)-1;
  feedAirports.push(record);
  if(!byCode.has(code))byCode.set(code,[]);
  byCode.get(code).push(index);
  return index;
 }
 let added=0,unmatched=0;
 for(const [code,name,ac,alat,alon,bc,blat,blon,an,acity,bn,bcity] of rows){
  if(!/^[A-Z0-9]{2}$/.test(code)||typeof name!=='string'||!name.trim())continue;
  const a=airport(ac,alat,alon,an,acity),b=airport(bc,blat,blon,bn,bcity);
  if(a<0||b<0){unmatched++;continue;}
  if(a===b)continue;
  let carrier=carriersByCode.get(code);
  if(!carrier){
   carrier={id:'wiki-'+code,code,name:name.trim(),call:name.trim().toUpperCase(),hubs:[a],services:[]};
   carriersByCode.set(code,carrier);defaultCarriers.push(carrier);
  }
  const has=(from,to)=>carrier.services.some(s=>s.ends[0]===from&&s.ends[1]===to);
  if(has(a,b)&&has(b,a))continue;
  const routeKey=code+':'+[ac,bc].sort().join(':'),used=new Set(carrier.services.map(s=>s.number));
  const distance=km(airports[a].p,airports[b].p),type=distance>4500?'a359':distance<320?'atr':'a320';
  const number=pickFlightNumber(code,a,b,routeKey,used,distance);
  if(number<0)continue;
  const minute=420+hash('depart:'+routeKey)%930,departure=Math.floor(minute/60)*100+minute%60;
  for(const service of hubServices(code,a,[b,number,type,[departure]],distance>4500?120:60)){
   const [from,to]=service.ends;
   if(has(from,to)&&!carrier.services.some(s=>s.officialRoute===routeKey&&s.ends[0]===from&&s.ends[1]===to))continue;
   carrier.services.push({...service,officialRoute:routeKey});added++;
  }
 }
 try{localStorage.setItem(officialAirportCache,JSON.stringify(feedAirports));}catch{/* Storage may be disabled. */}
 return {added,unmatched};
}
async function loadOfficialRoutes(){
 let rows=localJSON(officialRouteCache,[]);
 try{
  const reply=await fetch(officialRouteURL,{signal:AbortSignal.timeout(6500)});
  if(!reply.ok)throw Error('Route feed unavailable');
  const latest=compactOfficialRoutes(await reply.json());
  if(latest.length)rows=latest;
  try{localStorage.setItem(officialRouteCache,JSON.stringify(rows));}catch{/* Storage may be disabled. */}
 }catch{/* Use the last successful feed or the bundled timetable. */}
 if(Array.isArray(rows))mergeOfficialRoutes(rows);
}
async function startWithOfficialRoutes(...scripts){
 try{await loadOfficialRoutes();}catch(error){console.warn('Official route import failed',error);}
 for(const src of scripts)await new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src=src;script.onload=resolve;script.onerror=reject;document.body.append(script);
 });
}
