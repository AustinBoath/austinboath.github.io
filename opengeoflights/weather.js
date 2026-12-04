// Shared fictional atmosphere. Longitude harmonics meet continuously at the date line.
function weatherAt([latitude,longitude],time){
 const radians=Math.PI/180,lat=latitude*radians,lon=longitude*radians;
 const day=time/86400000,cycle=2*Math.PI,date=new Date(time),year=date.getUTCFullYear();
 const season=(time-Date.UTC(year,0,1))/(Date.UTC(year+1,0,1)-Date.UTC(year,0,1));
 const front=.6*Math.sin(cycle*day/4.7+3*lon+5*lat)+.4*Math.sin(cycle*day/2.8-lon+7*lat);
 const cloud=(front+1)/2;
 const seasonal=16*Math.sin(lat)*Math.cos(cycle*(season-.55));
 const daylight=Math.cos(cycle*(day%1-15/24)+lon)*Math.cos(lat);
 const temperature=27-52*(1-Math.cos(lat))+seasonal+(6-3*cloud)*daylight-4*front;
 const east=18*Math.sin(3*lat)+17*Math.cos(cycle*day/4.7+3*lon+5*lat);
 const north=14*Math.sin(cycle*day/2.8-lon+7*lat);
 const wind=Math.round(Math.hypot(east,north));
 const direction=(Math.atan2(-east,-north)/radians+360)%360;
 const rain=Math.max(0,Math.round((front-.48)*120)/10);
 return {temperature,wind,windFrom:direction,direction:['N','NE','E','SE','S','SW','W','NW'][Math.round(direction/45)%8],
  gust:Math.round(wind*(1.12+.32*cloud)),rain,pressure:Math.round(1014-17*front),
  condition:rain>0?(temperature<1?'Snow':'Rain'):cloud>.62?'Cloudy':cloud>.33?'Partly cloudy':'Clear'};
}
function outsideTemperature(point,time,altitude){
 const surface=weatherAt(point,time).temperature;
 // Blend towards a polar or tropical tropopause as the aircraft climbs.
 const tropopause=16000-7000*Math.abs(Math.sin(point[0]*Math.PI/180));
 const fraction=Math.min(1,Math.max(0,altitude)/tropopause);
 return Math.round(surface+fraction*((-55-17*Math.cos(point[0]*Math.PI/180))-surface));
}
