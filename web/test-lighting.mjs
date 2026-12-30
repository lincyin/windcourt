import {readHouse} from './scene.mjs'
import {createNav} from './nav.js'
import {homeLighting} from './switches.js'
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
// The coat stand moved from the entry route to the TV wall.
assert(walk.can(.53,-3.335),'Former coat stand location is clear')
assert(!walk.can(1.298,-4.588),'Coat stand at the TV wall')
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
const root=(await io.readBinary(readHouse())).getRoot()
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
// Scene changes must use installed switches, remain independent between day
// and night and preserve the user's manual mix until the page is reloaded.
{
  const start=()=>homeLighting({day,rooms:lamps})
  const home=start()
  const lit=values=>new Set(Array.from(values.keys()).filter(i=>values[i]))
  const [sun,moon]=home.patches
  assert.deepEqual(lit(sun),new Set(day))
  assert.deepEqual(lit(moon),wanted)
  assert.equal(home.apply(0,null),false)
  sun[0]=1
  home.manual(0)
  const manual=sun.slice()
  for(const [key,required] of Object.entries({
    arrive:[0,115,81,79],dine:[17,18,19,117],read:[59,116,122,36],nightPath:[111,112,99]
  })){
    assert(home.apply(0,key))
    assert.equal(home.selected[0],key)
    assert([...lit(sun)].every(i=>wanted.has(i)))
    assert(required.every(i=>sun[i]===1))
    assert.deepEqual(lit(moon),wanted)
  }
  assert([...lit(sun)].every(i=>day.includes(i)),'Night path uses indirect lighting only')
  home.apply(1,'read')
  const reading=moon.slice()
  home.apply(0,'nightPath')
  assert.deepEqual(sun,manual)
  assert.deepEqual(moon,reading)
  moon[59]=0
  home.manual(1)
  assert.equal(home.selected[1],null)
  assert.equal(moon[116],1)
  assert.deepEqual(lit(start().patches[1]),wanted)
  home.apply(0,null)
  assert(home.isDefault(0))
  assert(!home.isDefault(1))
  home.apply(1,null)
  assert(home.isDefault(1))
  assert.deepEqual(lit(moon),wanted)
}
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
assert(diffusers.has(123),'The two integrated mirror lights must share a switch')
assert(lamps[13].some(([id])=>id===123))
const surround=root.listMaterials().find(m=>m.getName()==='SatinSteel')
assert(surround&&surround.getMetallicFactor()>.87&&surround.getRoughnessFactor()>.37)
for(let i=0;i<roof.spots.length;i++)assert(diffusers.has(i))
for(let i of coves)assert(diffusers.has(i))
console.log(vertices,'vertices,',wanted.size,'circuits,',roof.spots.length,'recessed spots,',coves.length,'coves')

// Pick visible diffuser triangles by their channel, independently of whether
// they are currently glowing. Reflected light on furniture is not a switch.
import {lampCircuit} from './lamps.js'
import {Uint8BufferAttribute} from 'three'
const config=read('lighting')
const select=(name,x,y,z,code=59)=>{
  const _circuit=new Uint8BufferAttribute([81,0,0,0,code,0,0,0],4,true)
  const object={material:{name},geometry:{attributes:{_circuit}}}
  return lampCircuit({object,point:{x,y,z},face:{a:1}},config,roof.spots)
}
for(const id of diffusers){
  assert(wanted.has(id))
  assert.equal(select('Light',0,0,0,id),id)
}
for(const [id,x,z,a,b] of config.lampBodies){
  assert(diffusers.has(id),'No wired diffuser for lamp '+id)
  assert.equal(select('Matte',x,(a+b)/2,z),id)
}
assert.equal(select('Chrome',-2.515,2.191,3.88),122)
assert.equal(select('Smoke',5.535,1.357,-3.986),116)
assert.equal(select('Oak',5.647,.92,-4.126),116)
assert.equal(select('Satin',1.77,.3,5.815),undefined)
assert.equal(select('Smoke',1.6,1.22,1.41),undefined)
assert.equal(select('Floor',-3.13,0,1.84),undefined)
assert.equal(select('Mirror',1.375,1.625,4.665),123)
assert.equal(select('TouchRing',1.375,1.45,4.65),123)
assert.equal(select('SatinSteel',1.374,1.625,4.929),123)
assert.equal(select('Canvas',1.425,1.625,4.665),undefined)
assert.equal(select('Mirror',1.097,1.025,5.38),undefined)
assert.equal(select('SatinSteel',1.388,2.26,4.92),undefined)
assert.equal(lampCircuit(null,config,roof.spots),undefined)
for(const [i,[x,y,z]] of roof.spots.entries()){
  assert.equal(select('Downlight',x,y,z,i),i)
  assert.equal(select('Matte',x+.018,y,z),i)
  assert.equal(select('Matte',x+.095,y,z),undefined)
}

// Check both packed worktops in world space. The cut-out used to leave
// triangles spanning most of the deck, interpolating light across the sink.
let deckFaces=0, longest=0
for(const node of root.listNodes()){
 const mesh=node.getMesh()
 if(!mesh)continue
 for(const prim of mesh.listPrimitives()){
   if(prim.getMaterial()?.getName()!=='Quartz')continue
   const pos=prim.getAttribute('POSITION'),tri=prim.getIndices().getArray()
   const M=node.getWorldMatrix()
   const points=Array.from({length:pos.getCount()},(_,i)=>{
     const [x,y,z]=pos.getElement(i,[])
     return [0,1,2].map(k=>M[k]*x+M[k+4]*y+M[k+8]*z+M[k+12])
   })
   for(let i=0;i<tri.length;i+=3){
     const corners=[points[tri[i]],points[tri[i+1]],points[tri[i+2]]]
     if(!corners.every(([,y])=>Math.abs(y-.85)<.0005))continue
     deckFaces++
     corners.forEach(([x,,z],j)=>{
       const [u,,w]=corners[(j+1)%3]
       longest=Math.max(longest,Math.hypot(x-u,z-w))
     })
   }
 }
}
assert(deckFaces>0&&longest<.08,'Long lighting interpolation span on quartz deck: '+longest)
console.log('Countertop light sampling spans up to',Math.round(1000*longest),'mm')

// Check both outer edges on the decoded model, after vertex packing.
// Also verify that both opal inlays share the plane of the silver.
const vanity={frame:[],left:[],right:[],stripA:[],stripB:[],glass:[],touch:[]}
for(const node of root.listNodes())for(const primitive of node.getMesh()?.listPrimitives()||[]){
  const material=primitive.getMaterial().getName()
  if(!['SatinSteel','Light','Mirror','TouchRing'].includes(material))continue
  const M=node.getWorldMatrix(),pos=primitive.getAttribute('POSITION')
  const channels=primitive.getAttribute('_CIRCUIT').getArray()
  for(let i=0;i<pos.getCount();i++){
    if(material==='Light'&&channels[4*i]!==123)continue
    const [a,b,c]=pos.getElement(i,[])
    const [x,y,z]=[0,1,2].map(k=>1000*(M[k]*a+M[k+4]*b+M[k+8]*c+M[k+12]))
    if(Math.abs(x-1400)>35||Math.abs(z-4665)>285)continue
    const left=z<4665
    const part=material==='Light'?(left?'stripA':'stripB'):
      material==='Mirror'?'glass':material==='TouchRing'?'touch':y>2031?(left?'left':'right'):'frame'
    vanity[part].push([x,y,z])
  }
}
const edge=(k,axis,fn)=>fn(...vanity[k].map(p=>p[axis]))
for(const [side,fn] of [['left',Math.min],['right',Math.max]]){
  assert(Math.abs(edge(side,2,fn)-edge('frame',2,fn))<.15)
}
// Both full-height rectangular inlays terminate at the inner rails. An
// extent test alone would also pass rounded or chamfered ends.
for(const [k,z0,z1] of [['stripA',4408,4422],['stripB',4908,4922]]){
  for(const [fn,h] of [[Math.min,1238],[Math.max,2012]]){
    assert(Math.abs(edge(k,0,fn)-edge('glass',0,fn))<.15)
    assert(Math.abs(edge(k,1,fn)-h)<.15 && Math.abs(edge('glass',1,fn)-h)<.15)
    for(const side of [z0,z1]){
      assert(vanity[k].some(([,y,z])=>Math.abs(y-h)<.15&&Math.abs(z-side)<.15),
        k+' must meet the frame at a square corner')
    }
  }
  assert(Math.abs(edge(k,2,Math.min)-z0)<.15&&Math.abs(edge(k,2,Math.max)-z1)<.15)
}
assert(Math.abs(edge('glass',2,Math.min)-4422)<.15&&Math.abs(edge('glass',2,Math.max)-4908)<.15)
for(const [axis,mid] of [[1,1450],[2,4665]]){
  assert(Math.abs(edge('touch',axis,Math.min)-mid+15)<.15)
  assert(Math.abs(edge('touch',axis,Math.max)-mid-15)<.15)
}
for(const [x,y,z] of vanity.touch){
  const r=Math.hypot(y-1450,z-4665)
  assert(Math.abs(x-1375)<.15&&Math.min(Math.abs(r-13),Math.abs(r-15))<.15)
}
