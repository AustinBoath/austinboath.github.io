'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.resolve(__dirname,'..');
const args=process.argv.slice(2),write=args.includes('--write');
const snapshot=args.find(a=>!a.startsWith('--'))||'data/latest';
const routes=JSON.parse(fs.readFileSync(path.join(root,snapshot,'airline_routes.json'),'utf8'));
const target='aviation-index.js';

const ctx=vm.createContext({console,setTimeout,clearTimeout});
ctx.window=ctx;ctx.self=ctx;
const run=f=>vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),ctx,{filename:f});
const get=expr=>JSON.parse(vm.runInContext('JSON.stringify('+expr+')',ctx));

run('airports.js');
const base=get('airports.length');
try{run('airport-codes.js');}catch(e){console.warn('airport-codes.js not evaluated:',e.message);}
let oldPlaces={},oldExtra=[];
try{
 run(target);
 oldPlaces=get('airportPlaces');
 oldExtra=get('airports.slice('+base+')');
}catch(e){console.warn(target+' not evaluated, indices will be rebuilt from airports.js only:',e.message);}

const pts=get('airports.map(a=>a.p)');
let codes;
try{codes=get('airports.map((a,i)=>(typeof codeAt==="function"?codeAt(i):a.c)||"")');}
catch(e){console.warn('codeAt failed, using airports.js codes:',e.message);codes=get('airports.map(a=>a.c||"")');}

const index=new Map(),extra=[...oldExtra],places={},warnings=[];
for(const [i,v] of Object.entries(oldPlaces))if(v&&v[0]&&!index.has(v[0]))index.set(v[0],Number(i));
codes.forEach((c,i)=>{if(c&&!index.has(c))index.set(c,i);});

function resolve(r,side){
 const code=r[side+'_code'],lat=r[side+'_lat'],lon=r[side+'_lon'];
 const city=r[side+'_city']||'',country=r[side+'_country']||'';
 let i=index.get(code);
 if(i===undefined){
  let best=-1,limit=0.003;
  pts.forEach((p,k)=>{const d=Math.hypot(p[0]-lat,p[1]-lon);if(d<limit){limit=d;best=k;}});
  if(best>=0){
   i=best;
   warnings.push('CODE CHANGE index '+i+': '+(codes[i]||'(none)')+' -> '+code+' ('+r[side+'_name']+')');
  }else{
   extra.push({n:r[side+'_name'],c:code,i:'',p:[lat,lon],r:[],city:city});
   pts.push([lat,lon]);
   i=base+extra.length-1;
   warnings.push('NEW AIRPORT index '+i+': '+code+' '+r[side+'_name']);
  }
  index.set(code,i);
 }
 const label=city+', '+country;
 if(!places[i]||(!places[i][1].split(',')[0]&&city))places[i]=[code,label];
 return i;
}

const airlines=new Map();
for(const r of routes){
 const a=resolve(r,'origin'),b=resolve(r,'dest');
 if(a===b)continue;
 if(!airlines.has(r.airline_code))airlines.set(r.airline_code,{name:r.airline_name,pairs:new Set()});
 airlines.get(r.airline_code).pairs.add(Math.min(a,b)+','+Math.max(a,b));
}
const published=[...airlines].sort(([x],[y])=>x<y?-1:x>y?1:0).map(([code,{name,pairs}])=>[
 code,name,[...pairs].map(s=>s.split(',').map(Number)).sort((p,q)=>p[0]-q[0]||p[1]-q[1])
]);

const file=path.join(root,target);
let src=fs.readFileSync(file,'utf8');
function replaceLine(re,text){
 const m=src.match(re);
 if(!m||m.length!==1)throw new Error('Expected exactly one match for '+re+', found '+(m?m.length:0));
 src=src.replace(re,()=>text);
}
replaceLine(/^airports\.push\(.*\);[ \t]*$/gm,'airports.push(...'+JSON.stringify(extra)+');');
replaceLine(/^const airportPlaces=.*;[ \t]*$/gm,'const airportPlaces='+JSON.stringify(places)+';');
replaceLine(/^const publishedPairs=.*;[ \t]*$/gm,'const publishedPairs='+JSON.stringify(published)+';');

console.log('Routes read:',routes.length);
console.log('Airlines:',published.length,'| pairs:',published.reduce((n,a)=>n+a[2].length,0));
console.log('Airports with places:',Object.keys(places).length,'| extra airports:',extra.length);
warnings.forEach(w=>console.log(w));
if(write){fs.writeFileSync(file,src);console.log(target+' updated.');}
else console.log('Preview only. Run again with --write to update '+target+'.');
