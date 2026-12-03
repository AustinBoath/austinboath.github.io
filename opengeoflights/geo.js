const rad = Math.PI / 180;
const wrap = lon => ((lon + 180) % 360 + 360) % 360 - 180;
function vector([lat,lon]) {
  return [Math.cos(lat*rad)*Math.cos(lon*rad),Math.cos(lat*rad)*Math.sin(lon*rad),Math.sin(lat*rad)];
}
function cross(a,b) {return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
function greatCircle(start,end) {
  const a=vector(start), b=vector(end);
  let normal=cross(a,b);
  const length=Math.hypot(...normal), angle=Math.atan2(length,a.reduce((s,v,i)=>s+v*b[i],0));
  if(length<1e-14) normal=cross(a,Math.abs(a[2])<0.9?[0,0,1]:[1,0,0]);
  const tangent=cross(normal.map(v=>v/Math.hypot(...normal)),a);
  const points=[start], steps=Math.max(1,Math.ceil(angle/rad*2));
  for(let i=1;i<=steps;i++){
    const t=angle*i/steps;
    const [x,y,z]=a.map((v,j)=>v*Math.cos(t)+tangent[j]*Math.sin(t));
    const lat=i===steps?end[0]:Math.atan2(z,Math.hypot(x,y))/rad;
    const lon=i===steps?end[1]:Math.atan2(y,x)/rad;
    const prev=points[i-1][1];
    points.push([lat,prev+wrap(lon-prev)]);
  }
  return {km:6371*angle,points};
}
