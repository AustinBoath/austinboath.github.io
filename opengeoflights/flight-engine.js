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
// Junctions follow the distribution of mapped airports. Busy regions get closer
// junctions; isolated islands keep a gateway to the nearest regional network.
const nodes=[],edges=[];
const hubRank=a=>Math.max(0,...a.r.map(r=>km(r[0],r[1])))+(a.c?1:0)+Math.min(3,a.r.length)*.55;
const rankedHubs=airports.map((a,i)=>({a,i,rank:hubRank(a)})).filter(x=>x.a.r.length).sort((a,b)=>b.rank-a.rank);
const syll=['BA','DE','FI','GO','KU','LA','ME','NO','PA','RE','SI','TO','VA','WE','YU','ZE'];
for(const {a,i,rank} of rankedHubs){
  if(nodes.some(n=>km(n.p,a.p)<(rank>4.5?235:480)))continue;
  const h=nodes.length*2029%4096;
  // Put the en-route junction outside the airport's runway manoeuvring area.
  const runway=a.r.reduce((x,y)=>km(...x.slice(0,2))>km(...y.slice(0,2))?x:y);
  nodes.push({p:project(a.p,bearing(runway[0],runway[1])+40,38),name:syll[h>>8]+syll[(h>>4)&15]+syll[h&15],airport:i,links:[]});
}
function connect(i,j){
  if(i===j||nodes[i].links.some(e=>e.id===j))return;
  const cost=km(nodes[i].p,nodes[j].p),name=(cost>2200?'O':'J')+(100+edges.length);
  edges.push([i,j,name]);nodes[i].links.push({id:j,cost,name});nodes[j].links.push({id:i,cost,name});
}
const pairs=[];
for(let i=0;i<nodes.length;i++)for(let j=0;j<i;j++)pairs.push({i,j,d:km(nodes[i].p,nodes[j].p)});
pairs.sort((a,b)=>a.d-b.d);
const parent=nodes.map((_,i)=>i);
function root(i){while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i];}return i;}
for(const {i,j} of pairs){
  const a=root(i),b=root(j);if(a!==b){connect(i,j);parent[a]=b;}
}
function clearCourse(i,j){
  const n=nodes[i],course=bearing(n.p,nodes[j].p);
  return n.links.every(e=>Math.abs(wrap(course-bearing(n.p,nodes[e.id].p)))>32);
}
for(const {i,j,d} of pairs){
  if(d>6500)break;
  if(nodes[i].links.length<7&&nodes[j].links.length<7&&clearCourse(i,j)&&clearCourse(j,i))connect(i,j);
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
function choose(a,time=Date.now()){
  const concordia=a.c==='DCO';
  const directionsAtAirport=directions(a);
  const allowed=concordia?directionsAtAirport.filter(r=>r.label==='02'||r.label==='20'):directionsAtAirport;
  const sample=Math.floor(time/10800000)*10800000;
  const wind=weatherAt(a.p,sample);
  const angle=runway=>Math.abs(wrap(runway.h-wind.windFrom));
  const longest=Math.max(0,...allowed.map(r=>r.km));
  return allowed.filter(r=>r.km>=longest*.8).sort((x,y)=>angle(x)-angle(y)||y.km-x.km)[0];
}
function flight(a,b,depId,arrId,depart=Date.now(),land=depart){
  const dep=choose(a,depart),arr=choose(b,land),gap=Math.min(18,km(a.p,b.p)*.18);
  const out=dep?project(dep.q,dep.h,gap):a.p;
  const incoming=arr?project(arr.p,arr.h+180,gap):b.p;
  const steps=[],push=(p,name,via,kind)=>steps.push({p,name,via,kind});
  if(dep){push(dep.p,'RWY '+dep.label,'','runway');push(dep.q,'Runway end','RWY','runway');push(out,'Departure fix','DEP','terminal');}
  else push(a.p,a.c||a.n,'','terminal');
  const exit=dep?project(out,dep.h,Math.min(8,gap*.5)):out;
  const entry=arr?project(incoming,arr.h+180,Math.min(10,gap*.55)):incoming;
  const sharp=(x,y,z)=>Math.abs(wrap(bearing(y,z)-bearing(y,x)-180))>75;
  const fixes=km(exit,entry)>300?airwayPath(exit,entry):[];
  for(let i=fixes.length-1;i>=0;i--){
    const prev=fixes[i-1]?.p||exit,here=fixes[i].p,next=fixes[i+1]?.p||entry;
    if(sharp(prev,here,next)){fixes.splice(i,1);i=Math.min(i+2,fixes.length);}
  }
  const bridge=[exit,...fixes.map(f=>f.p),entry];
  if(dep&&km(exit,bridge[1])>.05&&sharp(out,exit,bridge[1])){
    const side=wrap(bearing(exit,bridge[1])-dep.h)<0?-1:1;
    push(project(exit,dep.h+side*55,Math.min(12,gap)), 'Departure turn','DEP','terminal');
  }
  steps.push(...fixes);
  const previous=steps.at(-1).p;
  if(arr&&km(previous,entry)>.05&&sharp(previous,entry,incoming)){
    const side=wrap(bearing(entry,previous)-arr.h-180)<0?-1:1;
    push(project(entry,arr.h+180+side*55,Math.min(12,gap)), 'Arrival turn','DCT','terminal');
  }
  if(arr){push(entry,'Arrival entry','DCT','terminal');
    if(b.c==='DCO'){
      // Two right-hand tracks: a compact racetrack, then a wider runway circuit.
      const hold=project(incoming,arr.h+180,Math.min(4,gap*.2));
      push(hold,'Concordia holding fix','DCT','terminal');
      function loop(fix,radius,length,name){
        const end=project(fix,arr.h,length);
        const far=project(end,arr.h+90,radius),near=project(fix,arr.h+90,radius);
        push(end,name,'DCT','terminal');
        for(let i=1;i<=12;i++)push(project(far,arr.h-90+i*15,radius),name,'DCT','runway');
        push(project(near,arr.h+90,radius),name,'DCT','runway');
        for(let i=1;i<=12;i++)push(project(near,arr.h+90+i*15,radius),name,'DCT','runway');
      }
      loop(hold,2.3,5,'Concordia hold');
      loop(hold,4,Math.max(5,Math.min(gap-2,16)),'Concordia circuit');
    }
    push(incoming,'Final approach fix','DCT','terminal');push(arr.p,'RWY '+arr.label,'APP','runway');push(arr.q,'Runway end','RWY','runway');}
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
  const arrivalPhases={};
  function append(p,via){
    const last=line.at(-1),length=km(last,p);
    if(length<1e-9)return;
    line.push([p[0],last[1]+wrap(p[1]-last[1])]);
    chain.push(chain.at(-1)+length);
    if(via==='RWY')ground+=length;
    if(via==='APP'||via==='DEP')terminal+=length;
  }
  for(let i=1;i<steps.length;i++){
    const {p,via,kind,name}=steps[i],prev=steps[i-1].p,next=steps[i+1]?.p;
    if((name==='Concordia hold'||name==='Concordia circuit'||name==='Final approach fix')&&arrivalPhases[name]===undefined)arrivalPhases[name]=chain.at(-1);
    const trim=next&&kind!=='runway'?Math.min(kind==='terminal'?4:22,km(prev,p)*.2,km(p,next)*.2):0;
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
  return {line,chain,distance:chain.at(-1),ground,terminal,arrivalPhases};
}
