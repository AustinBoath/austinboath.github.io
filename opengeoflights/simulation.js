// Performance profiles with optional jet-stream wind correction (winds.js).
// Speeds are km/h and distances are km.
const USE_WIND = true;
const families={
 light:[100,90,28,38,.35,4,10],utility:[125,115,40,55,.55,6,14],
 prop:[190,170,80,110,1.1,15,23],regional:[225,215,125,155,1.45,27,39],
 jet:[255,240,150,200,1.7,29,39],wide:[280,255,180,220,2.3,31,41],
 heavy:[295,265,205,240,2.7,31,39]
};
const aircraftCatalogue=[
  ["b789", "Boeing 787-9", "B789", "GE GEnx-1B", 900, "wide"],
  ["a320", "Airbus A320neo", "A20N", "CFM LEAP-1A", 830, "jet"],
  ["atr", "ATR 72-600", "AT76", "Pratt & Whitney PW127", 500, "prop"],
  ["c172", "Cessna 172 Skyhawk", "C172", "Lycoming IO-360", 210, "light"],
  ["a319", "Airbus A319", "A319", "CFM56-5B", 815, "jet"],
  ["a321", "Airbus A321neo", "A21N", "CFM LEAP-1A", 840, "jet"],
  ["a220", "Airbus A220-300", "BCS3", "Pratt & Whitney PW1500G", 825, "regional"],
  ["a333", "Airbus A330-300", "A333", "Rolls-Royce Trent 700", 855, "wide"],
  ["a339", "Airbus A330-900", "A339", "Rolls-Royce Trent 7000", 865, "wide"],
  ["a359", "Airbus A350-900", "A359", "Rolls-Royce Trent XWB-84", 905, "wide"],
  ["a35k", "Airbus A350-1000", "A35K", "Rolls-Royce Trent XWB-97", 910, "wide"],
  ["a388", "Airbus A380-800", "A388", "Rolls-Royce Trent 900", 900, "heavy"],
  ["b738", "Boeing 737-800", "B738", "CFM56-7B", 830, "jet"],
  ["b38m", "Boeing 737 MAX 8", "B38M", "CFM LEAP-1B", 840, "jet"],
  ["b752", "Boeing 757-200", "B752", "Rolls-Royce RB211", 850, "jet"],
  ["b763", "Boeing 767-300ER", "B763", "GE CF6-80C2", 850, "wide"],
  ["b77w", "Boeing 777-300ER", "B77W", "GE90-115B", 905, "heavy"],
  ["b748", "Boeing 747-8", "B748", "GE GEnx-2B", 910, "heavy"],
  ["e175", "Embraer E175", "E75L", "GE CF34-8E", 805, "regional"],
  ["e190", "Embraer E190", "E190", "GE CF34-10E", 820, "regional"],
  ["e295", "Embraer E195-E2", "E295", "Pratt & Whitney PW1900G", 830, "regional"],
  ["crj9", "Bombardier CRJ900", "CRJ9", "GE CF34-8C5", 825, "regional"],
  ["dh8d", "Dash 8-400", "DH8D", "Pratt & Whitney PW150A", 640, "prop"],
  ["at46", "ATR 42-600", "AT46", "Pratt & Whitney PW127", 485, "prop"],
  ["pc12", "Pilatus PC-12 NG", "PC12", "Pratt & Whitney PT6A-67P", 485, "prop"],
  ["c208", "Cessna Grand Caravan EX", "C208", "Pratt & Whitney PT6A-140", 330, "utility"],
  ["dhc6", "DHC-6 Twin Otter", "DHC6", "Pratt & Whitney PT6A", 285, "utility"],
  ["sr22", "Cirrus SR22", "SR22", "Continental IO-550-N", 320, "light"]
];
const fleet=Object.fromEntries(aircraftCatalogue.map(([key,name,icao,engine,cruise,family])=>{
 const [lift,touch,climb,descent,roll,minLevel,maxLevel]=families[family];
 return [key,{name,icao,engine,cruise,family,lift,touch,climb,descent,roll,minLevel,maxLevel}];
}));
function seedOf(text){
 let h=2166136261;for(const c of text)h=Math.imul(h^c.charCodeAt(0),16777619);
 return h>>>0;
}
// Sparse, repeatable cruise corrections. A raised cosine starts and finishes level.
function altitudeCorrection(stage,t,seed){
 if(stage?.phase!=='Cruise'||t<0||t>=stage.seconds)return 0;
 const block=Math.floor(t/120);
 let bits=Math.imul(seed^(block+1),0x45d9f3b);
 bits=Math.imul(bits^(bits>>>16),0x45d9f3b)>>>0;
 if((bits&3)===0)return 0;
 const length=15+((bits>>>8)%35),offset=(bits>>>14)%65,x=(t%120-offset)/length;
 if(x<=0||x>=1||block*120+offset+length>stage.seconds)return 0;
 const feet=(bits&4?1:-1)*(2+((bits>>>21)%5));
 return .3048*feet*Math.sin(Math.PI*x)**2;
}
const WIND_BUCKET = 6 * 3600000;
function windRefTime(){return Math.floor(Date.now() / WIND_BUCKET) * WIND_BUCKET;}
function stageWind(route,startDist,endDist,alt,phase,refTime){
  if(phase === 'Takeoff roll' || phase === 'Landing roll' || phase === 'Final approach') return 0;
  const factor = phase === 'Cruise' ? 1 : .4;
  let sum = 0, n = 0;
  for(const t of [.25, .5, .75]){
    const d = startDist + (endDist - startDist) * t;
    const p = trackPosition(route, d);
    const hd = bearing(trackPosition(route, Math.max(0, d - 1)), trackPosition(route, d + 1));
    const [u, v] = windAt(p, alt, refTime);
    sum += factor * (u * Math.sin(hd * rad) + v * Math.cos(hd * rad)); n++;
  }
  return n ? sum / n : 0;
}
function performanceProfile(route,plane,identity="",windRef=windRefTime()){
  const total=route.distance;
  const up=Math.min(route.dep?.km||plane.roll,total*.25);
  const down=Math.min(route.arr?.km||plane.roll,total*.25);
  const air=total-up-down;
  const scale=Math.min(1,air/(plane.climb+plane.descent));
  const origin=route.line[0],dest=route.line.at(-1);
  const seed=seedOf([plane.icao,origin,dest,identity].join('|'));
  const parity=bearing(origin,dest)<180?1:0;
  const low=plane.minLevel+(plane.minLevel%2===parity?0:1);
  const high=Math.max(low,plane.maxLevel-(total<900?4:0));
  const level=low+2*(seed%(1+Math.floor((high-low)/2)));
  const top=level*304.8*scale,peak=Math.max(plane.lift,plane.touch)+(plane.cruise-Math.max(plane.lift,plane.touch))*scale;
  const climbEnd=up+plane.climb*scale,descStart=Math.max(climbEnd,total-down-plane.descent*scale);
  const stages=[];
  let distance=0,time=0,speed=0,height=0;
  function stage(end,v,h,phase){
    const length=end-distance;
    if(length<=1e-9)return;
        const wind=USE_WIND?stageWind(route,distance,end,h,phase,windRef):0;
    const seconds=7200*length/(speed+v+wind);
    stages.push({distance,end,time,until:time+seconds,speed,v,height,h,phase,seconds,wind});
    distance=end;time+=seconds;speed=v;height=h;
  }
  stage(up,plane.lift,0,'Takeoff roll');
  stage(climbEnd,peak,top,'Climb');
  stage(descStart,peak,top,'Cruise');
  const approach=total-down-Math.min(15,plane.descent*scale*.2);
  stage(approach,plane.touch*1.35,top*(total-down-approach)/(plane.descent*scale),'Descent');
  stage(total-down,plane.touch,0,'Final approach');
  stage(total,0,0,'Landing roll');
  return {stages,seconds:time,seed};
}
function heightAt(profile,d){
  const s=profile.stages.find(s=>d<=s.end);
  return s?s.height+(s.h-s.height)*Math.max(0,(d-s.distance)/(s.end-s.distance)):0;
}
function flightState(profile,route,elapsed){
  const s=profile.stages.find(s=>elapsed<s.until);
  const t=s?Math.max(0,elapsed-s.time):0;
  const speed=s?s.speed+(s.v-s.speed)*t/s.seconds:0;
  const d=s?Math.min(s.end,s.distance+(s.speed+speed)*t/7200):route.distance;
  const p=trackPosition(route,d);
  const window=Math.max(.01,speed/1800);
  const heading=bearing(trackPosition(route,Math.max(0,d-window)),trackPosition(route,Math.min(route.distance,d+window)));
  const procedure=route.arrivalPhases;
  const phase=procedure&&d<procedure['Final approach fix']?
    (d>=procedure['Concordia base']?'Concordia base':d>=procedure['Concordia downwind']?'Concordia downwind':s?.phase||'Arrived'):
    s?.phase||'Arrived';
  return {p,heading,d,speed,alt:heightAt(profile,d)+altitudeCorrection(s,t,profile.seed),phase};
}
function trackPosition(route,d){
  let lo=0,hi=route.chain.length-1;
  while(hi-lo>1){const m=(lo+hi)>>1;if(route.chain[m]<=d)lo=m;else hi=m;}
  const a=route.line[lo],b=route.line[hi],frac=(d-route.chain[lo])/(route.chain[hi]-route.chain[lo]||1);
  return d>=route.distance?b:along(a,b,frac);
}
