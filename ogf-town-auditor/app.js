const {createApp,ref,computed,watch,onMounted,nextTick,toRaw}=Vue
const levels=['Village','Small settlement','Rural town','Large town','Small city','Major city','Metropolitan city']
const modes=['Automatic','Done manually','Not needed','Already planned']
const pages=['Overview','Business inventory','To do','Geographic coverage','Duplicate checker','Planned businesses','Reports','Settings']
function blank(){return {uid:crypto.randomUUID(),name:'',country:'',level:2,pop:null,area:[],holes:[],zones:[],rows:[],plans:[],rules:{},date:'',base:'',source:''}}
const app=createApp({setup(){
 const t=ref(blank()),saved=ref([]),page=ref(0),editing=ref(true),busy=ref(''),error=ref(''),search=ref(''),hits=ref([]),filter=ref(''),group=ref(-1),zone=ref(''),drawing=ref(false),points=ref([]),minutes=ref(0),selected=ref('pharmacy'),stored=ref(''),limit=ref(80)
 let map,layer,dbReady=false
 const date=s=>s?new Date(s).toLocaleString('en-AU'):'—'
 const stale=computed(()=>Date.now()-Date.parse(t.value.base||t.value.date)>604800000)
 async function run(label,fn){
 if(busy.value)return
 busy.value=label;error.value=''
 try{await fn()}catch(e){error.value=e.message+' • Previous saved audits are kept.'}finally{busy.value=''}
 }
 async function save(){
 const a=t.value
 if(!dbReady||!a.date)return
 stored.value='Saving…'
 try{
 await idbKeyval.set('audit:'+a.uid,structuredClone(toRaw(a)))
 saved.value=[{uid:a.uid,name:a.name},...saved.value.filter(x=>x.uid!==a.uid)]
 stored.value='Saved on this device'
 }catch{stored.value='Save failed • check browser storage'}
 }
 watch(t,save,{deep:true})
 function go(n){page.value=n;editing.value=false;filter.value='';group.value=-1;points.value=[];drawing.value=false;zoom()}
 function zoom(){nextTick(()=>{map.invalidateSize();if(t.value.area.length)map.fitBounds(t.value.area.flat(),{padding:[12,12]});else if(t.value.rows.some(r=>r.p))map.fitBounds(t.value.rows.map(r=>r.p).filter(Boolean),{maxZoom:16});paint()})}
 function open(id){
 run('Opening audit',async()=>{
 t.value=id?await idbKeyval.get('audit:'+id):blank()
 search.value='';hits.value=[];stored.value='';go(0);editing.value=!id
 })
 }
 function area(r,h=[]){t.value.area=r;t.value.holes=h;points.value=[];drawing.value=false;zoom()}
 function frame(){map.invalidateSize();const b=map.getBounds();area([[b.getSouthWest(),b.getNorthWest(),b.getNorthEast(),b.getSouthEast()].map(posLL)])}
 function find(){
 run('Searching OGF',async()=>{
 const q=search.value.trim();hits.value=[]
 const m=q.match(/#map=(\d+)\/(-?[\d.]+)\/(-?[\d.]+)/)
 if(m){map.setView([+m[2],+m[3]],+m[1],{animate:false});frame();return}
 const obj=q.match(/opengeofiction.net\/(relation|way|node)\/(\d+)/)
 if(!q)throw Error('Enter a town name or OGF link')
 const name=JSON.stringify('^'+q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$')
 hits.value=(await query(obj?obj[1]+'('+obj[2]+');out center;':'(nwr["place"]["name"~'+name+',i];rel["boundary"="administrative"]["name"~'+name+',i];);out center 50;')).elements
 if(!hits.value.length)throw Error('No exact matches. Try a map link.')
 })
 }
 function choose(e){run('Loading boundary',async()=>{
 let r=[],h=[]
 if(e.type!=='node'){
 const o=(await query(e.type+'('+e.id+');out geom;')).elements[0]
 r=rings(o);h=rings(o,'inner')
 }
 const a=t.value;a.name=e.tags?.name||a.name;a.country=e.tags?.['is_in:country']||''
 a.level=({city:4,town:2,village:0,hamlet:0})[e.tags?.place]??2
 a.pop=Number(e.tags?.population?.replace(/,/g,''))||null
 if(r.length)area(r,h)
 else{map.setView(pos(e.center||e),14,{animate:false});frame()}
 hits.value=[]
 })}
 function analyse(file){run(file?'Reading XML':'Reading OGF objects',async()=>{
 const a=t.value
 if(!a.name.trim())throw Error('Enter a town name')
 let data,base=''
 if(file)data=xmlData(await file.text())
 else{
 if(!a.area.length)throw Error('Select an area first')
 const b=L.latLngBounds(a.area.flat())
 if(!b.isValid()||b.getNorth()===b.getSouth()||b.getWest()===b.getEast())throw Error("Select a larger boundary")
 const box=[b.getSouth(),b.getWest(),b.getNorth(),b.getEast()].join(',')
 const res=await query('nwr[~"^('+keys.join('|')+')$"~"."]('+box+');out geom;')
 data=res.elements;base=res.osm3s?.timestamp_osm_base
 }
 const rows=inventory(data,a)
 Object.assign(a,{rows,date:new Date().toISOString(),source:file?'XML · '+file.name:'OGF Overpass',base})
 go(0)
 })}
 const byType=computed(()=>{const m=new Map();for(const r of t.value.rows){if(!m.has(r.id))m.set(r.id,[]);m.get(r.id).push(r)}return m})
 const list=computed(()=>types.map(k=>{
 const a=t.value,r=a.rules[k.id]||{},rows=byType.value.get(k.id)||[],n=rows.length
 const mode=r.override||(['Optional','Not applicable','Intentionally absent'].includes(r.mode)||r.target===0?'Not needed':r.mode==='Already planned'?'Already planned':'Automatic')
 const active=mode!=='Not needed',done=n>0||mode==='Done manually'
 const planned=a.plans.filter(p=>p.id===k.id&&!['Abandoned','Mapped'].includes(p.status)).length
 const status=!active?'Not needed':n?'Mapped':done?'Done manually':planned||mode==='Already planned'?'Planned':'Missing'
 return {...k,rows,n,mode,active,status,planned,done}
 }))
 const gaps=computed(()=>list.value.filter(k=>k.active&&!k.done).sort((a,b)=>a.priority-b.priority))
 const score=arr=>{const active=arr.filter(k=>k.active);return active.length?Math.round(100*active.filter(k=>k.done).length/active.length)+'%':'—'}
 const stats=computed(()=>groups.map((g,i)=>{const l=list.value.filter(k=>k.i===i);return {...g,count:l.reduce((s,k)=>s+k.n,0),score:score(l)}}))
 const service=computed(()=>t.value.rows.filter(x=>x.public).length)
 const pairs=computed(()=>duplicates(t.value.rows))
 const matches=s=>s.toLowerCase().includes(filter.value.toLowerCase())
 const visible=computed(()=>(page.value===2?gaps.value:list.value).filter(k=>(group.value<0||group.value===k.i)&&matches([k.label,...k.tags,k.status,...k.rows.map(r=>r.name+' '+r.key)].join(' '))))
 const objects=computed(()=>t.value.rows.filter(r=>(group.value<0||match.get(r.tag.split(',')[0])?.i===group.value)&&matches(r.name+' '+r.tag+' '+r.key)))
 watch([filter,group],()=>limit.value=80)
 function change(k,field,value){const r=t.value.rules[k.id]??={};if(value==='')delete r[field];else r[field]=value;r.updated=new Date().toISOString()}
 function finish(){
 if(points.value.length<3)return
 if(editing.value)area([points.value])
 else if(zone.value.trim()){t.value.zones.push({name:zone.value,ring:points.value});points.value=[];zone.value='';drawing.value=false}
 }
 const districts=computed(()=>t.value.zones.map(z=>{
 const rows=t.value.rows.filter(x=>x.p&&inside(x.p,z.ring))
 return {...z,total:rows.length,counts:list.value.map(k=>({...k,count:rows.filter(x=>x.id===k.id).length})).filter(k=>k.count||k.active&&k.priority===1)}
 }))
 function paint(){
 if(!map)return
 layer.clearLayers()
 for(const ring of t.value.area)L.polygon([ring,...t.value.holes.filter(h=>inside(h[0],ring))],{color:'#007b68',weight:2,fillOpacity:.07}).addTo(layer)
 for(const z of t.value.zones)L.polygon(z.ring,{color:'#985117'}).bindTooltip(document.createTextNode(z.name),{permanent:true}).addTo(layer)
 if(points.value.length)L.polyline(points.value,{color:'#dc582a'}).addTo(layer)
 for(const r of objects.value)if(r.p){
 if(minutes.value&&r.id===selected.value)L.circle(r.p,{radius:minutes.value*80,weight:1}).addTo(layer)
 const link=document.createElement('a');link.href='https://opengeofiction.net/'+r.key;link.target='_blank';link.textContent=r.name||r.id
 L.circleMarker(r.p,{radius:5,color:'white',weight:1,fillColor:r.id===selected.value?'#e46619':'#07594e',fillOpacity:1}).bindPopup(link).addTo(layer)
 }
 }
 watch([points,objects,minutes,selected,()=>t.value.zones],paint,{deep:true})
 onMounted(async()=>{
 await nextTick()
 map=L.map('map',{preferCanvas:true}).setView([-38.4467535,136.5231418],13)
 L.tileLayer('https://tile.opengeofiction.net/ogf-carto/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenGeofiction contributors'}).addTo(map)
 new ResizeObserver(()=>map.invalidateSize()).observe(map.getContainer())
 layer=L.layerGroup().addTo(map)
 map.on('click',e=>{if(drawing.value)points.value.push(posLL(e.latlng))})
 try{saved.value=(await idbKeyval.entries()).filter(([k])=>String(k).startsWith('audit:')).map(([,a])=>({uid:a.uid,name:a.name}));dbReady=true;if(saved.value.length)open(saved.value[0].uid)}catch{stored.value='Local storage unavailable'}
 })
 function reconcile(p){return (byType.value.get(p.id)||[]).filter(r=>p.name&&normal(p.name)===normal(r.name))}
 function csv(){
 const lines=[[t.value.name,t.value.source,t.value.date,t.value.base],['Priority','Group','Type','Mapped count','Override','Status','Plans'],...[...list.value].sort((a,b)=>a.priority-b.priority).map(k=>[k.priority,groups[k.i].title,k.label,k.n,k.mode,k.status,k.planned]),['Name','ID','Tags','Latitude','Longitude'],...t.value.rows.map(r=>[r.name,r.key,r.tag,...(r.p||[])]),['District','Type','Count'],...districts.value.flatMap(z=>z.counts.map(k=>[z.name,k.label,k.count])),['Review','Object A','Object B','Metres'],...pairs.value.map(p=>[p.why,p.a.key,p.b.key,p.d])]
 const a=document.createElement('a');a.download=t.value.name+'.csv';a.href=URL.createObjectURL(new Blob([lines.map(row=>row.map(v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 return {t,saved,page,editing,busy,error,search,hits,filter,group,zone,drawing,points,minutes,selected,stored,limit,date,stale,go,open,frame,find,choose,analyse,list,gaps,score,stats,service,pairs,visible,objects,change,finish,districts,reconcile,csv,pages,levels,modes,groups,types,print:()=>window.print(),byType}
}})
app.component('location-row',{props:['r'],template:`<a class="location" target="_blank" rel="noopener" :href="'https://opengeofiction.net/'+r.key"><b>{{r.name||r.id}}</b> {{r.form}} · {{r.key}} ↗ <small>{{r.tag}} · {{r.p?.map(v=>v.toFixed(5)).join(', ')||'Unlocated'}}</small></a>`})
app.component('checks',{props:['k'],emits:['set'],template:`<span class="checks" @click.stop.prevent>
<button v-if="k.active&&!k.done" @click="$emit('set','Done manually')">Mark done</button>
<button v-if="k.active" class="light" @click="$emit('set','Not needed')">Not needed</button>
<button v-if="k.mode!=='Automatic'" class="light" @click="$emit('set','Automatic')">Reset</button>
</span>`})
app.mount('#app')
