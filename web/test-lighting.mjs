import {createNav} from './nav.js'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const read = name=>JSON.parse(fs.readFileSync(new URL('./'+name+'.json',import.meta.url)))
const nav=read('nav'),rooms=read('rooms'),zones=read('zones'),walk=createNav(nav)
const id=(x,z)=>zones.find(([i,[a,b,c,d]])=>x>=a&&x<c&&z>=b&&z<d)?.[0]?? -1
const counts=Array(rooms.length+1).fill(0)
const range=[Infinity,Infinity,-Infinity,-Infinity],hits=[]
rooms.forEach(([name,x,z],i)=>{assert(walk.can(x,z));assert.equal(id(x,z),i,name)})
for(let j=0;j<nav.h;j++)for(let i=0;i<nav.w;i++){
 const x=nav.x0+(i+.5)*nav.step,z=nav.z0+(j+.5)*nav.step
 if(!walk.can(x,z)) continue
 let r=id(x,z)
 if(r<0){range[0]=Math.min(range[0],x);range[1]=Math.min(range[1],z);range[2]=Math.max(range[2],x);range[3]=Math.max(range[3],z);r=rooms.length}
 counts[r]++
}
// The planter by the window leaves a direct route past the dining table.
assert(walk.clear(3.71,-.91,3.71,.93),'Dining window bypass')
// Probe the foyer boundary beyond the coat stand, and keep both sides passable.
assert(!walk.can(.53,-3.335),'Coat stand footprint')
assert(walk.clear(.66,-2.90,.74,-2.90),'Foyer to living room')
assert(walk.clear(1.3,-3.55,1.3,-2.85),'Living side of screen')
assert(walk.clear(-.33,-3.45,-.33,-2.95),'Island side of screen')
const crosses=[[-2.252,-3.2,'x',6,0],[-1.76,-3.705,'z',12,0],[-2.169,-1.62,'x',5,4],[-2.252,.78,'x',7,3],[-.91,1.312,'z',3,8],[.25,1.312,'z',3,9],[-.302,4.84,'x',11,9],[.08,4.43,'x',9,13],[3.275,3.61,'z',14,10],[4.21,-2.73,'x',1,2],[.7,-2.90,'x',0,1],[3.71,-.53,'z',1,3],[-1.74,.285,'z',4,3]]
for(const [x,z,dir,a,b] of crosses)for (const [delta,i] of [[-.04,a],[.04,b]]){let p=x+(dir==='x'?delta:0),q=z+(dir==='z'?delta:0);assert(walk.can(p,q)); assert.equal(id(p,q),i,JSON.stringify([p,q,i]))}
console.log(rooms.length,'stations and',crosses.length,'thresholds verified')
assert.equal(counts.at(-1),0)

// Verify the actual compressed attributes, including the association
// between a diffuser, its controlling channel and its indirect field.
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder} from 'meshoptimizer'
await MeshoptDecoder.ready
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
const root=(await io.read('house.glb')).getRoot()
const {rooms:lamps,day,coves,aliases,temperature}=read('lighting')
assert.equal(temperature.default,3500)
assert.equal(temperature.kitchen,4000)
assert(temperature.linearRGB[3500][2]<temperature.linearRGB[4000][2])
// The island shares the kitchen temperature. The adjacent corridor stays warm.
assert.deepEqual(temperature.taskCircuits,[8,9,10,57,79,...lamps[5].map(([i])=>i)].sort((a,b)=>a-b))
assert(walk.can(1.88,3.56))
assert.equal(id(1.88,3.56),14)
const paintings=['GalleryFlowers','GallerySails','GalleryOrchard']
const expectedTextures=['Packaging','Retail',...paintings]
const textured=new Set(expectedTextures)
assert.equal(new Set(paintings.map(name=>root.listMaterials().find(m=>m.getName()===name).getBaseColorTexture())).size,3)
assert.equal(root.listMaterials().find(m=>m.getName()==='FrostedWindow').getAlphaMode(),'OPAQUE')
const controls=lamps.flat().map(([code])=>code), wanted=new Set(controls)
assert.equal(lamps.length,rooms.length)
assert.equal(wanted.size,controls.length)
assert(controls.every(x=>Number.isInteger(x)&&x>=0&&x<128))
assert([...day,...coves,...Object.values(aliases)].every(x=>wanted.has(x)))
assert(Object.keys(aliases).every(x=>!wanted.has(+x)))
const roof=root.listNodes().find(n=>n.getName()==='Roof').getExtras()
assert.equal(coves.length,roof.coves.length)
const affected=new Set(),diffusers=new Set()
let vertices=0
for(const mesh of root.listMeshes())for(const primitive of mesh.listPrimitives()){
 const attr=name=>primitive.getAttribute(name)
 const material=primitive.getMaterial()
 if(expectedTextures.includes(material.getName())){
   assert(material.getBaseColorTexture())
   assert.equal(attr('TEXCOORD_0').getCount(),attr('POSITION').getCount())
   textured.delete(material.getName())
 }
 const k=attr('_CIRCUIT'),w=attr('_SHARE')
 for(const a of [k,w]){
   assert.equal(a.getCount(),attr('POSITION').getCount())
   assert.equal(a.getType(),'VEC4')
   assert.equal(a.getComponentType(),5121)
   assert(a.getNormalized())
 }
 const keys=k.getArray(),weights=w.getArray(),flux=attr('_FLUX').getArray()
 const lamp=['Light','Opal','Downlight'].includes(primitive.getMaterial().getName())
 vertices+=k.getCount()
 for(let i=0;i<keys.length;i+=4){
   const sum=weights[i]+weights[i+1]+weights[i+2]+weights[i+3]
   assert(sum===255||sum===0)
   if(lamp){assert.equal(weights[i],255);diffusers.add(keys[i])}
   if(flux[i]>0)for(let j=i;j<i+4;j++)if(weights[j])affected.add(keys[j])
 }
 if(lamp){
   const indices=primitive.getIndices().getArray()
   for(let i=0;i<indices.length;i+=3){
     const channel=keys[indices[i]*4]
     assert.equal(keys[indices[i+1]*4],channel)
     assert.equal(keys[indices[i+2]*4],channel)
   }
 }
}
assert.equal(textured.size,0)
assert.deepEqual(affected,wanted)
for(let i=0;i<roof.spots.length;i++)assert(diffusers.has(i))
for(let i of coves)assert(diffusers.has(i))
console.log(vertices,'vertices,',wanted.size,'circuits,',roof.spots.length,'recessed spots,',coves.length,'coves')
