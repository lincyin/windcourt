import * as T from 'three'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {gunzipSync} from 'three/addons/libs/fflate.module.js'

function binary(text){
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(text)
 const raw=atob(text),r=new Uint8Array(raw.length)
 for(let i=0;i<r.length;i++)r[i]=raw.charCodeAt(i)
 return r
}
export function unpackTile(raw,material=null){
 // The outer gzip member carries a short table and self-contained
 // Meshopt streams. Decode directly into the final WebGL attribute arrays.
 const end=4+new DataView(raw.buffer,raw.byteOffset,raw.byteLength).getUint32(0,true)
 if(end>raw.length||end>2e6)throw Error('Invalid tile table')
 const {parts,ground,probe}=JSON.parse(new TextDecoder().decode(raw.subarray(4,end)))
 let offset=end,bytes=0,faces=0
 const meshes=[]
 if(!parts.length||parts.length>80)throw Error('Empty city data')
 for(const [id,n,m,lv,li,stride,x,y,z,X,Y,Z] of parts){
   if(n<3||m%3||m<3||![2,4].includes(stride)||lv<1||li<1||offset+lv+li>raw.length||
     (bytes+=n*36+m*stride)>24*1024*1024)throw Error('Invalid city geometry')
   const vertices=new Float32Array(n*9),index=stride===2?new Uint16Array(m):new Uint32Array(m)
   MeshoptDecoder.decodeVertexBuffer(new Uint8Array(vertices.buffer),n,36,raw.subarray(offset,offset+lv))
   offset+=lv
   MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer),m,stride,raw.subarray(offset,offset+li))
   offset+=li
   const g=new T.BufferGeometry(),v=new T.InterleavedBuffer(vertices,9)
   g.setAttribute('position',new T.InterleavedBufferAttribute(v,3,0))
   g.setAttribute('uv',new T.InterleavedBufferAttribute(v,2,3))
   g.setAttribute('block',new T.InterleavedBufferAttribute(v,4,5))
   g.setIndex(new T.BufferAttribute(index,1))
   const box=g.boundingBox=new T.Box3(new T.Vector3(x,y,z),new T.Vector3(X,Y,Z))
   g.boundingSphere=box.getBoundingSphere(new T.Sphere())
   const mesh=new T.Mesh(g,material)
   mesh.name=id
   mesh.raycast=()=>{}
   mesh.intersectsFrustum=f=>f.intersectsBox(box)
   meshes.push(mesh)
   faces+=m/3
 }
 if(offset!==raw.length)throw Error('Invalid tile size')
 let reflection
 if(probe){
   const data=binary(probe)
   if(data.byteLength!==8192)throw Error('Invalid skyline profile')
   bytes+=data.byteLength
   reflection=new T.DataTexture(data,512,4)
   reflection.wrapS=T.RepeatWrapping
   reflection.needsUpdate=true
 }
 return {meshes,ground,bytes,faces,reflection}
}
export function miniature(material){
 return unpackTile(gunzipSync(binary(CITY_BASE)),material)
}
export async function fetchTile(name,material,signal){
 const source=CITY_PARTS[name]
 const file=source.endsWith('.bin')
 let data
 if(file){
   const res=await fetch(source,{signal,credentials:'omit',referrerPolicy:'no-referrer',priority:'low'})
   if(!res.ok)throw Error('Unavailable sector')
   if(res.body?.pipeThrough&&typeof DecompressionStream==='function'){
     const pipe=res.body.pipeThrough(new DecompressionStream('gzip'))
     data=new Uint8Array(await new Response(pipe).arrayBuffer())
   }else data=gunzipSync(new Uint8Array(await res.arrayBuffer()))
 }else data=gunzipSync(binary(source))
 await MeshoptDecoder.ready
 if(signal.aborted)throw Error('View changed')
 return unpackTile(data,material)
}
