const $=id=>document.getElementById(id), fields=['bus','route','dest','day','clock','notes'],key='busbook1',now=()=>new Date().toLocaleString('sv-SE',{timeZone:'Australia/Adelaide'})
let trips=JSON.parse(localStorage.getItem(key)??'null')??[], edit=-1,tab=0
const ordered=()=>trips.slice().reverse().sort((a,b)=>(b.day+b.clock).localeCompare(a.day+a.clock)),date=t=>new Date(t.day+'T12:00').toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'})+(t.clock?' · '+t.clock:'')
function check(){
let n=$('bus').value.trim(),a=ordered().filter(t=>t.bus===n&&t!==trips[edit]),r=$('result')
r.className=a.length?'yes':''
r.textContent=!n?'Enter a bus number to check your history.':a.length?'✓ Ridden '+a.length+' time'+(a.length===1?'':'s')+' · Last on '+a[0].route+' · '+date(a[0]):'New bus · No other trips logged'
}
function reset(){
edit=-1;$('entry').reset();$('day').value=now().slice(0,10);$('more').open=false;$('titleText').textContent='Log a trip';$('save').textContent='＋ Log trip';$('cancel').hidden=$('remove').hidden=true;check()
}
function render(){
$('stats').innerHTML=[trips.length,...['bus','route'].map(k=>new Set(trips.map(t=>t[k])).size)].map((n,i)=>'<div><strong>'+n+'</strong>'+['Trips','Buses','Routes'][i]+'</div>').join('')
let q=$('search').value.trim().toLowerCase(),list=ordered().filter(t=>fields.some(k=>t[k].toLowerCase().includes(q))),root=$('rows'),k=['','bus','route'][tab]
root.replaceChildren()
if(tab===3)return showStats(root)
function row(b,h,s,click){
let el=document.createElement('button');el.className='row';el.innerHTML='<b></b><span></span>›';el.firstChild.textContent=b;let sub=document.createElement('small');sub.textContent=s;el.children[1].append(h,sub);el.onclick=click;root.append(el)
}
if(!list.length)root.textContent='No trips found.'
if(tab){
let groups=new Map()
for(let t of list){if(!groups.has(t[k]))groups.set(t[k],[]);groups.get(t[k]).push(t)}
for(let [v,a] of [...groups].sort((a,b)=>b[1].length-a[1].length))row(v,a.length+(a.length===1?' trip':' trips'),'Last ridden '+date(a[0]),()=>switchTo(0,v))
}else for(let t of list)row(t.route,'Bus '+t.bus+(t.dest?' · '+t.dest:''),date(t)+(t.notes?' · '+t.notes:''),()=>{
edit=trips.indexOf(t);for(let f of fields)$(f).value=t[f];$('more').open=true;$('titleText').textContent='Edit trip';$('save').textContent='Save changes';$('cancel').hidden=$('remove').hidden=false;check();window.scrollTo(0,0)
})
}
function switchTo(i,q=''){tab=i;$("search").hidden=i===3;$("entry").hidden=i===3;document.querySelector('nav').style.marginTop=i===3?'18px':'';$('search').value=q;document.querySelectorAll('nav button').forEach((b,j)=>b.classList.toggle('active',i===j));render()}
function commit(next,message){
try{localStorage.setItem(key,JSON.stringify(next))}catch{alert('Storage unavailable. Changes were not saved.');return}
trips=next;reset();switchTo(0);$('msg').textContent=message
}
$('entry').onsubmit=e=>{
e.preventDefault();let t=Object.fromEntries(fields.map(f=>[f,$(f).value.trim()]));t.route=t.route.toUpperCase();if(!t.route)return $('route').focus()
if(edit<0&&!t.clock&&t.day===now().slice(0,10))t.clock=now().slice(11,16)
let a=trips.slice();a[edit<0?a.length:edit]=t
commit(a,'Saved · Bus '+t.bus+' · '+a.filter(x=>x.bus===t.bus).length+' total')
}
$('remove').onclick=()=>confirm('Delete this trip?')&&commit(trips.filter((_,i)=>i!==edit),'Trip deleted')
$('cancel').onclick=reset;$('bus').oninput=check;$('search').oninput=render
document.querySelectorAll('nav button').forEach((b,i)=>b.onclick=()=>switchTo(i))
$('backup').onclick=()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(trips)],{type:'application/json'}));a.download='Busbook-'+now().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
$('restore').onclick=()=>$('file').click()
$('file').onchange=async e=>{try{let a=JSON.parse(await e.target.files[0].text());if(!Array.isArray(a)||!a.every(t=>fields.every(f=>typeof t[f]==='string')&&/^\d+$/.test(t.bus)&&!isNaN(Date.parse(t.day))))throw Error();if(confirm('Replace your journal with '+a.length+' trips?'))commit(a,'Backup restored')}catch{alert('Invalid backup')}e.target.value=''}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&edit<0&&!$('more').open)$('day').value=now().slice(0,10)})
reset();render()
function showStats(root){
let all=ordered(),n=all.length
if(!n){root.textContent='Log your first ride to unlock stats.';return}
function counts(f){let m=new Map();for(let t of all){let v=f(t);m.set(v,(m.get(v)||0)+1)}return [...m].sort((a,b)=>b[1]-a[1])}
let days=counts(t=>t.day),buses=counts(t=>t.bus),streak=0,best=0,last
for(let d of days.map(a=>a[0]).sort()){let v=Date.parse(d);streak=v-last===86400000?streak+1:1;best=Math.max(best,streak);last=v}
function card(h,items){
let box=document.createElement('div');box.className='row';box.style.display='block';box.textContent=h
for(let [label,value,bar] of items){let line=document.createElement('p');line.style.cssText='display:flex;justify-content:space-between;margin:14px 0 4px;font-size:15px';line.textContent=label;let b=document.createElement('strong');b.style.cssText='font-size:15px;color:#164ea0';b.textContent=value;line.append(b);box.append(line);if(bar){let strip=document.createElement('div');strip.style.cssText='height:6px;border-radius:4px;background:#ffcc42;width:'+bar+'%';box.append(strip)}}
root.append(box)}
card('Your riding habits',[['Days travelled',days.length],['Longest streak',best+(best===1?" day":" days")],['Trips per travel day',(n/days.length).toFixed(1)],['Busiest day',date({day:days[0][0]})+' × '+days[0][1]],['Repeat rides',n-buses.length],['First-time rides',Math.round(100*buses.length/n)+'%'],['Buses ridden more than once',buses.filter(x=>x[1]>1).length]])
for(let [h,a] of [['Top buses',buses],['Top routes',counts(t=>t.route)],['Trips by weekday',counts(t=>new Date(t.day+'T12:00').toLocaleDateString('en-AU',{weekday:'long'}))],['Trips by month',counts(t=>t.day.slice(0,7)).sort().reverse()]]){
let max=Math.max(...a.map(x=>x[1]));card(h,a.slice(0,h==='Trips by month'?12:7).map(([v,c])=>[v,c,100*c/max]))}
}
let match=location.hash.match(/^#ride=(\d+),([A-Za-z0-9]+),(\d{4}-\d\d-\d\d)$/)
if(match){
let [,bus,route,day]=match
if(!trips.some(t=>t.day===day&&t.bus===bus&&t.route===route))commit([...trips,{bus,route,day,dest:'City bound',clock:'',notes:''}],'First ride saved on this device.')
history.replaceState(null,'',location.pathname)
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js')
