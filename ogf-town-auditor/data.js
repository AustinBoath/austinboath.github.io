const types=groups.flatMap(g=>g.types), keys=[...new Set(types.flatMap(t=>t.tags.map(x=>x.split('=')[0])).concat('public_transport'))]
const match=new Map(types.flatMap(t=>t.tags.map(tag=>[tag,t])))
const pos=p=>[p.lat,p.lon], same=(a,b)=>a[0]===b[0]&&a[1]===b[1]
function rings(e,role='outer'){
 if(e.geometry)return role==='outer'?[e.geometry.filter(Boolean).map(pos)]:[]
 const parts=(e.members||[]).filter(m=>m.geometry&&(m.role||'outer')===role).map(m=>m.geometry.filter(Boolean).map(pos)).filter(a=>a.length)
 const result=[]
 while(parts.length){
 let a=parts.pop()
 while(!same(a[0],a.at(-1))){
 const n=parts.findIndex(b=>same(b[0],a.at(-1))||same(b.at(-1),a.at(-1)))
 if(n<0)break
 const b=parts.splice(n,1)[0]
 a.push(...(same(b[0],a.at(-1))?b:b.reverse()).slice(1))
 }
 if(a.length>3&&same(a[0],a.at(-1)))result.push(a)
 }
 return result
}
function inside([y,x],ring){
 let hit=false
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
 const [a,b]=ring[i],[c,d]=ring[j]
 if((a>y)!==(c>y)&&x<(d-b)*(y-a)/(c-a)+b)hit=!hit
 }
 return hit
}
const within=(p,t)=>!t.area.length||t.area.some(r=>inside(p,r))&&!t.holes.some(r=>inside(p,r))
function inventory(elements,t){
 const unique=new Map()
 for(const e of elements){
 const tags=e.tags||{},key=e.type+'/'+e.id
 const entries=keys.filter(k=>tags[k]&&!['no','vacant','closed','disused'].includes(tags[k]))
 if(!entries.length)continue
 const kind=entries.flatMap(k=>tags[k].split(';').map(v=>match.get(k+'='+v.trim()))).find(Boolean)
 const shape=rings(e),points=shape.flat()
 const p=e.lat!=null?pos(e):e.center?pos(e.center):points.length?posLL(L.latLngBounds(points).getCenter()):null
 if(p&&!within(p,t))continue
 if(!p&&t.area.length)throw Error('Incomplete geometry. Export all referenced OGF nodes and ways.')
 const service=!!kind&&([7,10,12].includes(kind.i)||['hospital','park','playground','bus_station','station','halt','ferry_terminal','library','parking','taxi','pitch','atm','charging_station'].includes(kind.id))
 const business=!service&&(kind? !['mall','information','attraction','terminal','aerodrome','marina','warehouse','port'].includes(kind.id):entries.some(k=>['shop','office','craft','healthcare'].includes(k)&&tags[k]!=='yes'))
 const tag=entries.map(k=>k+'='+tags[k]).join(', ')
 unique.set(key,{key,p,shape,tag,id:kind?.id||tag.split(',')[0],name:tags.name||tags.brand||tags.operator||'',form:tags.shop==='mall'?'Centre':tags.shop?'Shop unit':tags.building?'Tagged building':e.type==='node'?'POI':'Facility',business,public:service})
 }
 return [...unique.values()]
}
const posLL=p=>[p.lat,p.lng]
function xmlData(raw){
 const doc=new DOMParser().parseFromString(raw,'application/xml')
 if(doc.documentElement.nodeName!=='osm'||doc.querySelector('parsererror,error'))throw Error('Choose a valid OGF .osm or XML export.')
 const nodes=new Map(),ways=new Map(),all=[]
 for(const type of ['node','way','relation'])for(const el of doc.querySelectorAll('osm > '+type)){
 const attr=k=>el.getAttribute(k),id=attr('id'),tags=Object.fromEntries([...el.querySelectorAll('tag')].map(x=>[x.getAttribute('k'),x.getAttribute('v')]))
 const e={id,type,tags}
 if(type==='node'){e.lat=+attr('lat');e.lon=+attr('lon');nodes.set(id,{lat:e.lat,lon:e.lon})}
 if(type==='way'){e.geometry=[...el.querySelectorAll('nd')].map(n=>nodes.get(n.getAttribute('ref')));ways.set(id,e.geometry)}
 if(type==='relation')e.members=[...el.querySelectorAll('member[type=way]')].map(m=>({role:m.getAttribute('role'),geometry:ways.get(m.getAttribute('ref'))}))
 if(Object.keys(tags).length)all.push(e)
 }
 return all
}
let last=0
async function query(body){
 await new Promise(r=>setTimeout(r,Math.max(0,last+2200-Date.now())))
 last=Date.now()
 const url='https://overpass.opengeofiction.net/api/interpreter?data='+encodeURIComponent('[out:json][timeout:45];'+body)
 const res=await fetch(url,{signal:AbortSignal.timeout(65000),cache:'no-store'})
 if(!res.ok)throw Error('OGF returned '+res.status+'. Try a smaller area, wait or import XML.')
 const data=await res.json()
 if(data.remark||!data.elements)throw Error(data.remark||'Invalid response')
 return data
}
const normal=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
function duplicates(rows){
 const sorted=rows.filter(x=>x.p).sort((a,b)=>a.p[0]-b.p[0]),pairs=[]
 for(let i=0;i<sorted.length;i++){
 const a=sorted[i]
 for(let j=i+1;j<sorted.length;j++){
 const b=sorted[j]
 if(b.p[0]-a.p[0]>.003)break
 if(a.id!==b.id)continue
 const d=L.latLng(a.p).distanceTo(b.p),x=normal(a.name),y=normal(b.name)
 const similar=x&&y&&(x===y||Math.min(x.length,y.length)>=4&&(x.includes(y)||y.includes(x)||x.length===y.length&&[...x].filter((c,k)=>c!==y[k]).length<=1))
 const overlap=a.shape.some(r=>inside(b.p,r))||b.shape.some(r=>inside(a.p,r))
 if(similar&&d<250||(!x||!y)&&(d<8||overlap))pairs.push({a,b,d:Math.round(d),why:overlap?'Shared footprint':similar?'Similar names':'Close markers'})
 }
 }
 return pairs
}
