const R=6371;
function km(a,b){
  const d=Math.sin((b[0]-a[0])*rad/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin((b[1]-a[1])*rad/2)**2;
  return 2*R*Math.asin(Math.sqrt(Math.min(1,d)));
}
function bearing(a,b){
  const dl=(b[1]-a[1])*rad,y=b[0]*rad,x=a[0]*rad;
  return (Math.atan2(Math.sin(dl)*Math.cos(y),Math.cos(x)*Math.sin(y)-Math.sin(x)*Math.cos(y)*Math.cos(dl))/rad+360)%360;
}
function project(p,hd,dist){
  const t=dist/R,h=hd*rad,a=p[0]*rad;
  const b=Math.asin(Math.sin(a)*Math.cos(t)+Math.cos(a)*Math.sin(t)*Math.cos(h));
  return [b/rad,wrap(p[1]+Math.atan2(Math.sin(h)*Math.sin(t)*Math.cos(a),Math.cos(t)-Math.sin(a)*Math.sin(b))/rad)];
}
const nodes=[],edges=[],rows=43,cols=90;
const nodeId=(r,c)=>r*cols+(c%cols+cols)%cols;
const syllables=['BA','DE','FI','GO','KU','LA','ME','NO','PA','RE','SI','TO','VA','WE','YU','ZE'];
for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
  const id=nodeId(r,c),hash=(id*2029+753)%4096;
  const jitter=n=>Math.sin(id*n)*0.62;
  nodes.push({p:[-84+4*r+jitter(47),wrap(-180+4*c+2*(r%2)+jitter(83))],name:syllables[hash>>8]+syllables[(hash>>4)&15]+syllables[hash&15],links:[]});
}
function connect(a,b,name){
  const cost=km(nodes[a].p,nodes[b].p);
  nodes[a].links.push({id:b,name,cost});nodes[b].links.push({id:a,name,cost});edges.push([a,b,name]);
}
for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
  const a=nodeId(r,c);
  connect(a,nodeId(r,c+1),'J'+(100+r));
  if(r+1<rows){
    connect(a,nodeId(r+1,c+(r%2)),'V'+(200+(c-Math.floor(r/2)+90)%90));
    connect(a,nodeId(r+1,c-1+(r%2)),'Q'+(300+(c+Math.ceil(r/2))%90));
  }
}
function nearest(p){return nodes.map((n,i)=>({i,d:km(p,n.p)})).sort((a,b)=>a.d-b.d).slice(0,3);}
function airwayPath(p,q){
  // Both airport connectors participate in the shortest-path calculation.
  const start=nearest(p),end=nearest(q),cost=new Float64Array(nodes.length).fill(Infinity);
  const prev=new Int32Array(nodes.length).fill(-1),via=[],open=new Set();
  for(const {i,d} of start){cost[i]=d;open.add(i);}
  const target=new Map(end.map(x=>[x.i,x.d]));let best=Infinity,last=-1;
  while(open.size){
    let u=-1,min=Infinity;
    for(const i of open){const f=cost[i]+km(nodes[i].p,q);if(f<min){min=f;u=i;}}
    if(min>=best)break;
    open.delete(u);
    if(target.has(u)&&cost[u]+target.get(u)<best){best=cost[u]+target.get(u);last=u;}
    for(const e of nodes[u].links){const n=cost[u]+e.cost;if(n<cost[e.id]){cost[e.id]=n;prev[e.id]=u;via[e.id]=e.name;open.add(e.id);}}
  }
  const path=[];for(let u=last;u!==-1;u=prev[u])path.push({p:nodes[u].p,name:nodes[u].name,via:via[u]||'DCT',kind:'fix'});
  return path.reverse();
}
function directions(a){
  return a.r.flatMap(([u,v,ref],i)=>[[u,v],[v,u]].map(([p,q],j)=>{
    const h=bearing(p,q),num=Math.round(h/10)||36,fmt=n=>String(n).padStart(2,'0');
    const refs=String(ref).toUpperCase().match(/\b\d{1,2}[LRC]?\b/g)||[];
    const closest=refs.sort((a,b)=>Math.abs(wrap(parseInt(a)*10-h))-Math.abs(wrap(parseInt(b)*10-h)))[0];
    const label=closest&&Math.abs(wrap(parseInt(closest)*10-h))<30?closest.padStart(/\d$/.test(closest)?2:3,'0'):fmt(num);
    return {p,q,h,id:i+'-'+j,label,km:km(p,q)};
  }));
}
function choose(a,b,departure,id){
  const hd=departure?bearing(a.p,b.p):((bearing(a.p,b.p)+180)%360),opts=directions(a);
  return opts.find(o=>o.id===id)||opts.sort((x,y)=>Math.abs(wrap(x.h-hd))-Math.abs(wrap(y.h-hd))||y.km-x.km)[0];
}
function flight(a,b,depId,arrId){
  const dep=choose(a,b,true,depId),arr=choose(b,a,false,arrId),gap=Math.min(18,km(a.p,b.p)*.18);
  const out=dep?project(dep.q,bearing(dep.q,dep.p)+180,gap):a.p;
  const incoming=arr?project(arr.p,bearing(arr.p,arr.q)+180,gap):b.p;
  const steps=[],push=(p,name,via,kind)=>steps.push({p,name,via,kind});
  if(dep){push(dep.p,'RWY '+dep.label,'','runway');push(dep.q,'Runway end','RWY','runway');push(out,'Departure fix','DEP','terminal');}
  else push(a.p,a.c||a.n,'','terminal');
  if(km(out,incoming)>300)steps.push(...airwayPath(out,incoming));
  if(arr){push(incoming,'Final approach fix','DCT','terminal');push(arr.p,'RWY '+arr.label,'APP','runway');push(arr.q,'Runway end','RWY','runway');}
  else push(b.p,b.c||b.n,'DCT','terminal');
  const track=flyByTrack(steps);
  return {steps,...track,dep,arr};
}

// Trim both sides of a fix and make a tangent turn inside the corner.
function along(a,b,t){
  return project(a,bearing(a,b),km(a,b)*t);
}
function flyByTrack(steps){
  const line=[steps[0].p],chain=[0];
  let terminal=0,ground=0;
  function append(p,via){
    const last=line.at(-1),length=km(last,p);
    if(length<1e-9)return;
    line.push([p[0],last[1]+wrap(p[1]-last[1])]);
    chain.push(chain.at(-1)+length);
    if(via==='RWY')ground+=length;
    if(via==='APP'||via==='DEP')terminal+=length;
  }
  for(let i=1;i<steps.length;i++){
    const {p,via,kind}=steps[i],prev=steps[i-1].p,next=steps[i+1]?.p;
    const trim=next&&kind!=='runway'?Math.min(kind==='terminal'?3:12,km(prev,p)*.2,km(p,next)*.2):0;
    const entry=trim?project(p,bearing(p,prev),trim):p;
    const start=line.at(-1),length=km(start,entry),count=Math.max(1,Math.ceil(length/8));
    for(let j=1;j<=count;j++)append(j===count?entry:along(start,entry,j/count),via);
    if(trim){
      const exit=project(p,bearing(p,next),trim);
      for(let j=1;j<=16;j++){
        const t=j/16;
        append(along(along(entry,p,t),along(p,exit,t),t),j<=8?via:steps[i+1].via);
      }
    }
  }
  return {line,chain,distance:chain.at(-1),ground,terminal};
}
