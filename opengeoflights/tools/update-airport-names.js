#!/usr/bin/env node
'use strict';
const fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..');
const write=process.argv.includes('--write');
const dir=process.argv.slice(2).find(a=>!a.startsWith('--'))||'data/latest';
const file=path.join(root,'airports.js');
const jsonFile=path.join(root,dir,'airports.json');
const maxKm=5;

const text=fs.readFileSync(file,'utf8');
const head=text.indexOf('const airports=');
if(head<0){console.error('const airports= not found');process.exit(1);}
const start=text.indexOf('[',head);
let depth=0,inStr=false,esc=false,end=-1;
for(let i=start;i<text.length;i++){
 const c=text[i];
 if(inStr){if(esc)esc=false;else if(c==='\\')esc=true;else if(c==='"')inStr=false;continue;}
 if(c==='"')inStr=true;
 else if(c==='[')depth++;
 else if(c===']'&&--depth===0){end=i+1;break;}
}
if(end<0){console.error('airports array is not closed');process.exit(1);}
const list=JSON.parse(text.slice(start,end));

const src=JSON.parse(fs.readFileSync(jsonFile,'utf8'))
 .filter(a=>a&&typeof a.name==='string'&&a.name.trim()&&Number.isFinite(+a.lat)&&Number.isFinite(+a.lon));

const cell=.05,key=(la,lo)=>Math.floor(la/cell)+','+Math.floor(lo/cell);
const grid=new Map();
src.forEach((a,j)=>{const k=key(+a.lat,+a.lon);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(j);});
const km=(la1,lo1,la2,lo2)=>{
 const dy=(la1-la2)*111.19,dx=(lo1-lo2)*111.19*Math.cos((la1+la2)/2*Math.PI/180);
 return Math.hypot(dx,dy);
};

const pairs=[];
list.forEach((e,i)=>{
 if(!e.p||!Number.isFinite(e.p[0]))return;
 const [la,lo]=e.p,cy=Math.floor(la/cell),cx=Math.floor(lo/cell);
 for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
  for(const j of grid.get((cy+dy)+','+(cx+dx))||[]){
   const a=src[j],d=km(la,lo,+a.lat,+a.lon);
   if(d>maxKm)continue;
   const sameCode=e.c&&a.ref&&String(e.c).toUpperCase()===String(a.ref).toUpperCase();
   pairs.push([d-(sameCode?3:0),i,j]);
  }
 }
});
pairs.sort((x,y)=>x[0]-y[0]);
const usedList=new Set(),usedSrc=new Set();
let renamed=0,same=0;const samples=[];
for(const [,i,j] of pairs){
 if(usedList.has(i)||usedSrc.has(j))continue;
 usedList.add(i);usedSrc.add(j);
 const name=src[j].name.trim();
 if(list[i].n===name){same++;continue;}
 if(samples.length<15)samples.push(list[i].n+'  ->  '+name);
 list[i].n=name;renamed++;
}
console.log('airports.js entries: '+list.length+' | source airports: '+src.length);
console.log('Matched: '+usedList.size+' | renamed: '+renamed+' | already correct: '+same+' | not matched: '+(list.length-usedList.size));
samples.forEach(s=>console.log('  '+s));
if(write&&renamed){
 fs.writeFileSync(file,text.slice(0,start)+JSON.stringify(list)+text.slice(end));
 console.log('airports.js updated');
}else console.log(write?'No changes.':'Dry run: nothing written.');
