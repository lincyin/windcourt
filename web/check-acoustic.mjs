import {readHouse} from './scene.mjs'
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder} from 'meshoptimizer'
import assert from 'node:assert/strict'
await MeshoptDecoder.ready
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
const doc=process.argv[2]?await io.read(process.argv[2]):await io.readBinary(readHouse())
const drivers=[[],[],[],[]]
const pods=[1.76,3.46].map(center=>({center,vertices:[],keys:0,parts:0}))
for(const node of doc.getRoot().listNodes()){
 const mesh=node.getMesh()
 if(!mesh)continue
 const m=node.getWorldMatrix()
 for(const prim of mesh.listPrimitives()){
   const material=prim.getMaterial(),name=material.getName()
   if(name==='Grille'){
     // Both speakers must survive export, including the two smaller tweeters.
     const pos=prim.getAttribute('POSITION'),uv=prim.getAttribute('TEXCOORD_0')
     assert(uv && uv.getCount()===pos.getCount() && material.getBaseColorTexture())
     const point=[0,0,0]
     for(let i=0;i<pos.getCount();i++){
       const [x,y,z]=pos.getElement(i,point)
       const h=m[1]*x+m[5]*y+m[9]*z+m[13]
       const d=m[2]*x+m[6]*y+m[10]*z+m[14]
       assert(Math.abs(Math.abs(d-3)-.43)<.045)
       const side=d<3?2:0
       drivers[side+(h>.88?1:0)].push(h)
     }
   }
   if(name!=='Acoustic' && name!=='Satin') continue
   const pos=prim.getAttribute('POSITION')
   if(name==='Acoustic'){
     assert(prim.getAttribute('TEXCOORD_0') && material.getBaseColorTexture() && material.getNormalTexture())
     console.log('Knit weave maps',material.getBaseColorTexture().getSize(),material.getNormalTexture().getSize())
   }
   let p=[0,0,0]
   for(let i=0;i<pos.getCount();i++){
     const [x,y,z]=pos.getElement(i,p)
     const h=m[1]*x+m[5]*y+m[9]*z+m[13]
     if(h<.15||h>.319)continue
     const d=m[2]*x+m[6]*y+m[10]*z+m[14]
     if(Math.abs(d+4.62)>.072)continue
     const a=m[0]*x+m[4]*y+m[8]*z+m[12]
     for(const pod of pods){
       if(Math.abs(a-pod.center)>.072)continue
       if(name==='Acoustic')pod.vertices.push([a,h,d])
       if(name==='Satin' && Math.abs(h-.31669)<.00015 && Math.abs(d+4.62)<.006)pod.keys++
     }
   }
 }
}
for(const pod of pods){
 assert(pod.vertices.length>3000)
 const range=[0,1,2].map(k=>{const v=pod.vertices.map(p=>p[k]);return [Math.min(...v),Math.max(...v)]})
 for(const [k,center] of [pod.center,.23625,-4.62].entries()){
   const [min,max]=range[k]
   assert(Math.abs((min+max)/2-center)<.0004)
   assert(Math.abs(max-min-(k===1?.1635:.142))<.0006)
 }
 assert(pod.keys>=8)
 console.log('PASS',pod.center,pod.vertices.length,'mesh verts',pod.keys,'controls vertices',range.map(t=>t.map(v=>Math.round(v*1000))))
}

for(const [i,heights] of drivers.entries()){
 const lo=Math.min(...heights),hi=Math.max(...heights)
 assert(Math.abs((lo+hi)/2-(i%2?.903:.831))<.001)
 assert(Math.abs(hi-lo-(i%2?.028:.079))<.001)
}
console.log('Desktop stereo pair verified')
