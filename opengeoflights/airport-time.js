// Unmapped airports use the 15-degree WUT bands on the OGF index map.
function offsetAt(i){
 return airportOffsets[i]??Math.floor(airports[i].p[1]/15)*60;
}
function zoneLabel(i){
 const offset=offsetAt(i),minutes=Math.abs(offset);
 return 'UTC'+(offset<0?'−':'+')+String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')+
  (airportOffsets[i]==null?' · longitude estimate':' · standard time');
}
function airportTime(i,utc){return utc+offsetAt(i)*60000;}
function updateHeaderClock(){get('utcClock').textContent=new Date().toISOString().slice(11,19)+' UTC';}
updateHeaderClock();setInterval(updateHeaderClock,1000);
