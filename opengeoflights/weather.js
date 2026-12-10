// Coarse tropical ocean mask derived from OGF Carto tiles. © OpenGeofiction contributors.
const oceanMask=[
 'fffffffffffffffffeaecefbffffffffffb00000000009fffffffffffffffa5100000000000afefffffffffffffffffffffffff4f900000002a8efff',
 'ffffffffffffffeff98c998aeefffffffff4000000001dfffffffffffffff20000000004212dfdfffffffffffffffffffffffffef700000000007eff',
 'ffffffffffffffe18e9177001ffffffffffb000000011cffffffffffffff80000000012fe108fffefffffffffffffffffedffffa200034134000000c',
 'fffffffffffffff81227fe8658fffffffffa0000001adebffffffffffffb12786d2000afeda6efffffffffffffffffffe5048fdd755b5aedea21113f',
 'ffffffffffffffa30004feeed45efffffff90000007ed26ffffffffffff5aefffd46bb8cedff77ffffffffffffffffffe20003137feb5dfffa3210df',
 'ffffffffffffff400003da8a9d8aedfffffe000001ed205fffffffffffedfffffdeb5404aff80affffffffffffffffffe2000101ac1000fffda205ff',
 'ffffffffffffff200127ffebbaefffffffcb00000696007ffffffffffffffffa5487e002dc802efffffffffffffffffffea0006b800002dffffeabff',
 'ffffffffffffff7008cdffffedeeeffffff400000301003efffffffffffffff31318b01584006fffffffffffffffffffffc201410000005fffffffff',
 'fffffffffffffd800cffedefbdaeffffffb000007870158dfffffffffffffdb40190101100008ffffffffffffffffffffe6400000000000cb9debfff',
 'ffffffffffedf7447afffffddcefffffffa00005ffc16fdbfffffffffffd8510001000000000afffffffffffffffffffff810000000100000041288e',
 'ffffffffffeda77858edeffeeffdbffffe20025cffe6efd8fffffffefff70000100200030002ffffffffffffffffffffffa0019900000100000006ef',
 'fffffffffdefffffb23b7fffd3202efd300006f9cfdeffe6ffffffeffff300020000101c3402faeffffffffffffffffffff457dd5a50200000017fff',
 'ffffffffb65acdfc9de7face54220ab20000077012afffabfffffffffb8001110000009fe600e83efffffffffffffffffffee3aedd6400000024efff',
 'fffffe4dfffffef69eb724aeeffd001d8a6aa400017fffffffffffff90000001200000effeceea18fffffffffffefffffeadbdf7eef7100418cdffff',
 'ffffdbfffffffee7fdfe9ffffffd7efff80000023cfffffffffffff9881010000000029ffeffffd4efffffffffffffebfeffdb8effc200005fffffff',
 'fffffffeeffdebefd85effffffdffffd5000008fffffffeeffffffffff2110000000007beeffffb07fffffffffffea31ffffeffdff4000019fffffff',
 'ffffffffffeffff95aeffe37efffea81000000bfffffffdffffffffffc8f5000000000029effffe07ffffffffeffd406fffffffffc000002afffffff',
 'fffffffffffefdeefffffe89dff746ab4000006effffffdfffffffffffffa0000000000015effdb25ffffffffffee4cffffffffffe310037ffffffff',
 'ffffffffffefffb3bceffffe9dabffffd800004bffffffffffffffffffffe200000000298dffe567afffffffedfffdffffffffffff7001beffffffff',
 'ffffffffffffa64000dfffc842dffffff800001bfffffffffffffffffffff40000000176effe418ffffffd834cfefffffffffffffa00009fefffffff',
 'fffffffffffffa6a68bd8a42128fedff70000047effffffffffffffffffff50430000001ffc8008ffffe8105bfefeffffffffffffda278244fffffff',
 'ffffffffffffccfff9715d7ffffedeff732006ff8dfffffffffffffffffffd8db00004ccff70000affc70006dfdfa2afd7bfedacfffeffd956efffff',
 'ffffffff962411ca4002b74fad7abdefda204b47a1efffffffffffffffffffffe059cb58ffa0001aec52005889a5028ea01099cdaeffffffe5efffff',
 'ffffe2020000000001478b7cddef812200004e5725acfffffffffffffffffffffeffff50aeb100042c4000115eb100020058bebbba8fcefffeefffff',
 'ffff9546100000025bffa7ffeaffe00000005fbfd81afffffffffeffffffffffffffeb920a50010003d015306fd102000000484400002fffffffffff'
];

const weatherDay=86400000, weatherRad=Math.PI/180;
const weatherClamp=n=>Math.min(1,Math.max(0,n));
const weatherWrap=n=>((n+180)%360+360)%360-180;
function oceanFraction(lat,lon){
 const y=Math.round((lat+36)/3),x=Math.floor((weatherWrap(lon)+180)/3);
 return y>=0&&y<oceanMask.length?parseInt(oceanMask[y][x],16)/15:0;
}
function weatherRandom(seed){
 let n=seed|0;
 n=Math.imul(n^(n>>>16),0x45d9f3b);
 n=Math.imul(n^(n>>>16),0x45d9f3b);
 return ((n^(n>>>16))>>>0)/4294967296;
}
function seaTemperature(lat,lon,day){
 return 30.2-.13*Math.abs(lat)+2.5*Math.sin(lat*weatherRad)*Math.cos((day-202)*2*Math.PI/365.2422)
  +1.2*Math.sin(lon*weatherRad*3+day*.11);
}
const cycloneBatches=new Map();
function cycloneSeeds(batch){
 if(cycloneBatches.has(batch))return cycloneBatches.get(batch);
 const storms=[];
 for(let i=0;i<16;i++){
  const seed=Math.imul(batch,17389)+i*17159,random=n=>weatherRandom(seed+n*7919);
  const lat=(5+random(1)*20)*(random(2)<.5?-1:1),lon=random(3)*360-180;
  const start=batch*5+random(4)*4.7,heat=seaTemperature(lat,lon,start);
  const shear=Math.abs(Math.sin(lon*weatherRad*4+start*.35)*Math.cos(lat*.09-start*.15));
  const moisture=.45+.55*random(5);
  if(random(6)>.12||oceanFraction(lat,lon)<.8||heat<26.5||shear>.48||moisture<.61)continue;
  const life=3+random(7)*4,west=1.6+random(8)*1.5,pole=.65+random(9)*1.6;
  const track=age=>[lat+Math.sign(lat)*(pole*age+.1*age*age),weatherWrap(lon-west*age+.29*age*age)];
  const land=[];
  for(let age=.25;age<life;age+=.25)if(oceanFraction(...track(age))<.55)land.push(age);
  storms.push({start,life,track,land,radius:40+random(10)*36,peak:110+random(11)*112});
 }
 if(cycloneBatches.size>32)cycloneBatches.delete(cycloneBatches.keys().next().value);
 cycloneBatches.set(batch,storms);
 return storms;
}
function activeCyclones(time){
 const day=time/weatherDay,batch=Math.floor(day/5),storms=[];
 for(let i=batch-2;i<=batch;i++)for(const s of cycloneSeeds(i)){
  const age=day-s.start;
  if(age<0||age>=s.life)continue;
  const [lat,lon]=s.track(age);
  const inland=s.land.filter(t=>t<=age).length*.25;
  const strength=s.peak*Math.sin(Math.PI*age/s.life)**1.2*Math.exp(-inland*.85);
  if(strength>12)storms.push({lat,lon,strength,radius:s.radius});
 }
 return storms;
}
// A continuous vector field with trades, westerlies, travelling waves and cyclones.
function surfaceWind([latitude,longitude],time,storms=activeCyclones(time)){
 const lat=latitude*weatherRad,lon=longitude*weatherRad,day=time/weatherDay,A=Math.abs(latitude);
 const wave1=3*lon+.51*day+3*lat,wave2=6*lon-.83*day-5*lat,wave3=11*lon+.38*day+9*lat;
 const belt=Math.cos(lat)**2;
 let east=24*Math.exp(-((A-44)**2)/680)-19*Math.exp(-((A-15)**2)/250)
  +belt*(13*Math.cos(wave1)+9*Math.cos(wave2)+4*Math.cos(wave3));
 let north=belt*(-11*Math.cos(wave1)+8*Math.cos(wave2)-5*Math.cos(wave3));
 let cyclone=0,lift=0;
 for(const s of storms){
  const x=weatherWrap(longitude-s.lon)*111*Math.cos((latitude+s.lat)*weatherRad/2),y=(latitude-s.lat)*111;
  const distance=Math.hypot(x,y),r=distance/s.radius;
  if(r>=10)continue;
  const flow=s.strength*(r<=1?r:Math.exp((1-r)/3))*weatherClamp((10-r)/3);
  const spin=Math.sign(s.lat),norm=Math.max(1,distance);
  east+=flow*(-spin*y-.16*x)/norm;
  north+=flow*(spin*x-.16*y)/norm;
  lift=Math.max(lift,flow);
  if(s.strength>=119&&r<5)cyclone=Math.max(cyclone,s.strength);
 }
 return {east,north,cyclone,lift};
}
function weatherAt([latitude,longitude],time){
 const lat=latitude*weatherRad,lon=longitude*weatherRad;
 const day=time/weatherDay,cycle=2*Math.PI,date=new Date(time),year=date.getUTCFullYear();
 const season=(time-Date.UTC(year,0,1))/(Date.UTC(year+1,0,1)-Date.UTC(year,0,1));
 const front=.6*Math.sin(cycle*day/4.7+3*lon+4*lat)+.4*Math.sin(cycle*day/2.8-lon+7*lat);
 const field=surfaceWind([latitude,longitude],time);
 const cloud=weatherClamp((front+1)/2+field.lift/250);
 const seasonal=16*Math.sin(lat)*Math.cos(cycle*(season-.55));
 const daylight=Math.cos(cycle*(day%1-15/24)+lon)*Math.cos(lat);
 const temperature=27-52*(1-Math.cos(lat))+seasonal+(6-3*cloud)*daylight-4*front;
 const wind=Math.round(Math.hypot(field.east,field.north));
 const direction=(Math.atan2(-field.east,-field.north)/weatherRad+360)%360;
 const rain=Math.max(0,Math.round(((front-.48)*12+field.lift*.24)*10)/10);
 return {temperature,wind,windFrom:direction,direction:['N','NE','E','SE','S','SW','W','NW'][Math.round(direction/45)%8],
  gust:Math.round(wind*(1.12+.32*cloud)),rain,pressure:Math.round(1014-17*front-field.lift*.29),
  cyclone:field.cyclone,condition:field.cyclone?'Tropical cyclone':rain>0?(temperature<1?'Snow':'Rain'):cloud>.62?'Cloudy':cloud>.33?'Partly cloudy':'Clear'};
}
function outsideTemperature(point,time,altitude){
 const surface=weatherAt(point,time).temperature;
 // Blend towards a polar or tropical tropopause as the aircraft climbs.
 const tropopause=16000-7000*Math.abs(Math.sin(point[0]*Math.PI/180));
 const fraction=Math.min(1,Math.max(0,altitude)/tropopause);
 return Math.round(surface+fraction*((-55-17*Math.cos(point[0]*Math.PI/180))-surface));
}
