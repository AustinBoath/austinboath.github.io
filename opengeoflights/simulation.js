// Representative still-air profiles for the fictional tracker (km/h, metres, km).
const fleet={
  b789:{name:'Boeing 787-9',cruise:900,lift:280,touch:255,height:11000,climb:180,descent:220,roll:2.3},
  a320:{name:'Airbus A320neo',cruise:830,lift:255,touch:240,height:11000,climb:150,descent:200,roll:1.7},
  atr:{name:'ATR 72-600',cruise:500,lift:190,touch:170,height:7000,climb:80,descent:110,roll:1.1},
  c172:{name:'Cessna 172 Skyhawk',cruise:210,lift:100,touch:90,height:2400,climb:28,descent:38,roll:.35}
};
function performanceProfile(route,plane){
  const total=route.distance;
  const up=Math.min(route.dep?.km||plane.roll,total*.25);
  const down=Math.min(route.arr?.km||plane.roll,total*.25);
  const air=total-up-down;
  const scale=Math.min(1,air/(plane.climb+plane.descent));
  const top=plane.height*scale,peak=Math.max(plane.lift,plane.touch)+(plane.cruise-Math.max(plane.lift,plane.touch))*scale;
  const climbEnd=up+plane.climb*scale,descStart=Math.max(climbEnd,total-down-plane.descent*scale);
  const stages=[];
  let distance=0,time=0,speed=0,height=0;
  function stage(end,v,h,phase){
    const length=end-distance;
    if(length<=1e-9)return;
    const seconds=7200*length/(speed+v);
    stages.push({distance,end,time,until:time+seconds,speed,v,height,h,phase,seconds});
    distance=end;time+=seconds;speed=v;height=h;
  }
  stage(up,plane.lift,0,'Takeoff roll');
  stage(climbEnd,peak,top,'Climb');
  stage(descStart,peak,top,'Cruise');
  const approach=total-down-Math.min(15,plane.descent*scale*.2);
  stage(approach,plane.touch*1.35,top*(total-down-approach)/(plane.descent*scale),'Descent');
  stage(total-down,plane.touch,0,'Final approach');
  stage(total,0,0,'Landing roll');
  return {stages,seconds:time};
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
  return {p,heading,d,speed,alt:heightAt(profile,d),phase:s?.phase||'Arrived'};
}
function trackPosition(route,d){
  let lo=0,hi=route.chain.length-1;
  while(hi-lo>1){const m=(lo+hi)>>1;if(route.chain[m]<=d)lo=m;else hi=m;}
  const a=route.line[lo],b=route.line[hi],frac=(d-route.chain[lo])/(route.chain[hi]-route.chain[lo]||1);
  return d>=route.distance?b:along(a,b,frac);
}
