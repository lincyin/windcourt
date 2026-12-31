import {unitZ,atHome,localGround} from './site-frame.js'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {MeshoptEncoder} from 'meshoptimizer'
import {batch,edges,light,point,within} from './massing.js'
import {waterfront} from './landmark.js'
import {innovation} from './campus.mjs'
import {cocoon} from './stadium.mjs'
import {resources} from './bamboo.mjs'
import {hanking,coastal,poly} from './nanshan.mjs'
import {talent,lagoon} from './park.mjs'
import {middle,rng,span} from './fabric.mjs'
import {landmarks} from './places.js'
const {round,abs,hypot,max,min,floor}=Math
const read=n=>JSON.parse(readFileSync(new URL(n+'.json',import.meta.url)))
const models={innovation,cocoon,resources,talent,coastal,poly,hanking}
function scenery(list,grade,fine){
 const b=batch(),rand=rng(214)
 for(const [i,[h,style,p,base]] of list.entries()){
   const y=grade+base,Y=y+h
   const kind=style===0?45+(i%3):style===1?48:49
   const ring=span(b,p,y-.72,Y,kind,7,max(1,round(h/(style===0?4.15:3.23))),17*i,style===0?2.1:3.1)
   if(!fine||h<28||!ring.length)continue
   const f=ring.reduce((a,e)=>e.len>a.len?e:a)
   const l=f.len
   if(l<8)continue
   const x=l*(.36+rand()*.18),w=min(l*.23,13),depth=5+6*rand()
   const inside=(u,z)=>within(p,...point(f,u,-z))
   const mount=(u,w,z,d)=>inside(u-w,z)&&inside(u+w,z)&&inside(u-w,d)&&inside(u+w,d)
   if(mount(x,w,3,depth+3)){
     const t=Y+min(6.1,h*.065)
     b.box(f,x-w,x+w,-depth-3,-3,Y-.12,t,8)
     if(h>70)b.box(f,x-w-.15,x+w+.15,-depth-3.2,-2.8,t,t+.34,7)
     if(h>146)b.box(f,x-w,x-w+.76,-4,-3.24,t,t+1.02,17)
   }
   if(h>95){
     for(const e of ring){
       const l=e.len
       b.wall(e,0,l,.12,Y-1.04,Y+.12,style===0?16:8,light(e.nx,e.nz))
       if(style===0&&l>23){
         if(i%3===0)b.wall(e,.1,l-.1,.29,Y-1,Y-.65,18,.47)
         if(i%3===1)b.wall(e,.13,.78,.33,y,Y,9,.86)
       }
     }
   }
 }
 return b.mesh(null,'Surroundings')
}
// Meshopt and gzip are both decoded by libraries already used by the
// interior. Store one interleaved buffer per visible cell. The browser
// never has to rebuild a facade or triangulate the city from footprints.
export function compileTile(records,ground=null,probe=null){
 const header={parts:[],ground:ground&&localGround(ground),probe},chunks=[]
 for(const [id,m] of records){
   const g=m.geometry
   const p=g.attributes.position.array,u=g.attributes.uv.array,a=g.attributes.block.array
   const n=p.length/3,iv=g.index.array
   if(!n||!iv.length||!p.every(Number.isFinite)||!u.every(Number.isFinite)||!a.every(Number.isFinite)||!iv.every(v=>v<n))throw Error('Invalid geometry: '+id)
   const data=new Float32Array(9*n)
   for(let i=0,j=0;i<n;i++){
     data[j++]=p[3*i];data[j++]=p[3*i+1];data[j++]=p[3*i+2]-unitZ
     data[j++]=u[2*i];data[j++]=u[2*i+1]
     data[j++]=a[4*i];data[j++]=a[4*i+1];data[j++]=a[4*i+2];data[j++]=a[4*i+3]
   }
   const vertices=MeshoptEncoder.encodeVertexBuffer(new Uint8Array(data.buffer),n,36)
   const index=MeshoptEncoder.encodeIndexBuffer(new Uint8Array(iv.buffer),iv.length,iv.BYTES_PER_ELEMENT)
   const {min,max}=g.boundingBox
   header.parts.push([id,n,iv.length,vertices.length,index.length,iv.BYTES_PER_ELEMENT,...atHome(min.toArray()).map(Math.fround),...atHome(max.toArray()).map(Math.fround)])
   chunks.push(vertices,index)
 }
 const meta=Buffer.from(JSON.stringify(header))
 const pre=Buffer.alloc(4);pre.writeUInt32LE(meta.length)
 return gzipSync(Buffer.concat([pre,meta,...chunks]),{level:9})
}
// Radial roof profiles of the actual neighbouring footprints, arranged
// in four depth bands. Height, distance and variation cost 8 KiB per
// close model before gzip. No cube cameras, copies or reflected draws.
function skylineProbe({xyz:[x,,localZ]},context){
 const z=localZ+unitZ
 const width=512,levels=4,pixels=Buffer.alloc(width*levels*4)
 const directions=Array.from({length:width},(_,k)=>{
   const r=((k+.5)/width-.5)*Math.PI*2
   return [Math.cos(r),Math.sin(r)]
 })
 for(const [seed,[h,,plan,base=0]] of context.entries()){
   if(h<6||!plan?.length||hypot(plan[0]-x,plan[1]-z)>2150)continue
   for(const {x:a,z:b,u,v,len} of edges(plan)){
     const dx=a-x,dz=b-z,n=dx*v-dz*u
     for(let i=0;i<width;i++){
       const [X,Z]=directions[i],cross=X*v-Z*u
       if(abs(cross)<.00001)continue
       const distance=n/cross,t=(Z*dx-X*dz)/cross
       if(distance<51||distance>1900||t<0||t>len)continue
       const band=distance<245?0:distance<494?1:distance<950?2:3
       const o=(band*width+i)*4,height=round(min(255,(h+base)/2.5))
       if(pixels[o]>height||pixels[o]===height&&pixels[o+1]*7.5<distance)continue
       pixels[o]=height;pixels[o+1]=round(distance/7.5)
       pixels[o+2]=(seed*733+31)%256
       pixels[o+3]=round(min(255,len*1.5))
     }
   }
 }
 return pixels.toString('base64')
}
export async function atlas(grade){
 await MeshoptEncoder.ready
 const {sites,regions,horizon}=read('metropolis'),local=read('district'),tencent=local.landmark
 const context=[...local.blocks.filter((_,i)=>!local.sculpted.includes(i)),...horizon,...Object.values(regions).flatMap(r=>[...r.buildings,...(r.apron||[])])]
 const packets={},base=[]
 const save=(name,bytes)=>{
   const hash=createHash('sha256').update(bytes).digest('hex').slice(0,16)
   packets[name]={file:'city-'+hash+'.bin',bytes}
 }
 for(const {key} of landmarks){
   const create=q=>key==='tencent'?waterfront(tencent,null,null,grade,q):models[key](sites[key],grade,q)
   base.push([key,create(false)])
   const adjacent=landmarks.filter(m=>m.key!==key)
     .flatMap(m=>(sites[m.key]||tencent).map(([,h,,p])=>[h,0,p]))
   const probe=skylineProbe(landmarks.find(s=>s.key===key),[...context,...adjacent])
   const parts=[[key,create(true)]]
   if(key==='talent')parts.push(['Lake',lagoon(grade)])
   save(key,compileTile(parts,null,probe))
 }
 for(const [key,r] of Object.entries(regions)){
   // Keep the skyline visible at city scale. Low-rise blocks, streets,
   // tree lines, podiums and roof decks come from the regional packet.
   const far=r.buildings.filter(([h])=>h>=108)
   if(far.length)base.push([key,scenery(far,grade,false)])
   const cells=new Map()
   for(const row of r.buildings){
     const [x,z]=middle(row[2]),id=floor(x/870)+','+floor(z/870)
     if(!cells.has(id))cells.set(id,[])
     cells.get(id).push(row)
   }
   const parts=Array.from(cells,([id,l])=>[id,scenery(l,grade,true)])
   const {apron=[],...region}=r
   for(const i of [0,1,2,3]){
     const batch=apron.filter(([, ,p])=>+(p[0]>r.extent[0])+2*(p[1]>r.extent[1])===i)
     if(batch.length)parts.push(['B'+i,scenery(batch,grade,false)])
   }
   const shadow=r.buildings.map(([h,,p])=>[h,p,0])
   for(const obj of landmarks)if(obj.region===key){
     for(const [lo,h,,p] of sites[obj.key]){
       if(h>0&&p.length>=6)shadow.push([h,p,lo])
     }
   }
   save(key,compileTile(parts,{...region,buildings:shadow}))
 }
 if(horizon.length)base.push(['sky',scenery(horizon,grade,false)])
 return {basis:compileTile(base).toString('base64'),packets}
}
