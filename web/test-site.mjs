import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from 'three'
import {localDistrict,unitZ} from './site-frame.js'
import {paved} from './court.js'
import {portals} from './apertures.js'
import {bearing,dialProjection} from './compass.js'
import {makeGarden} from './garden.js'
import {createCasements} from './casements.js'

const {trees,north,grade}=JSON.parse(fs.readFileSync('site.json'))
const camera=new T.PerspectiveCamera()
const [u,v]=north
assert(Math.abs(Math.hypot(u,v)-1)<1e-6)
for(const pitch of [-1.47,0,.58,1.47]){
  for(const [x,z,a] of [[u,v,0],[-v,u,-Math.PI/2],[-u,-v,Math.PI],[v,-u,Math.PI/2]]){
    camera.lookAt(x,Math.tan(pitch),z)
    camera.updateMatrixWorld()
    assert(Math.abs(Math.sin(.5*(bearing(camera,north)-a)))<1e-6)
  }
}
// The inside of the compass follows pitch as well as yaw. The plan is
// circular, eye level is foreshortened and even looking up stays legible.
const plan=dialProjection(0,1),level=dialProjection(0,0),sky=dialProjection(0,-1)
assert.equal(plan.rx,plan.ry)
assert(level.ry<plan.ry&&sky.ry<level.ry&&sky.ry>4.5)
assert(level.point(5,-10)[0]>level.point(5,10)[0])
assert(dialProjection(Math.PI/2,0).point(0,12)[0]>32)
for(let i=-100;i<=100;i++){
  const {point,rx,ry}=dialProjection(i/11,i/100)
  const [x,y]=point(0,14.25)
  assert(Math.abs(((x-22)/rx)**2+((y-22)/ry)**2-1)<1e-9)
  assert(point(0,0,1)[1]<=point(0,0)[1])
}
// Trace sight lines from the actual walk stations through fixed wall
// openings. The moving sash or entrance leaf must not narrow these bounds.
const rooms=JSON.parse(fs.readFileSync('rooms.json'))
const openings=portals(),eye=new T.PerspectiveCamera(50,1.6,.04,40)
function through(room,x,y,z){
  const target=new T.Vector3(x,y,z)
  eye.position.set(rooms[room][1],1.58,rooms[room][2])
  eye.lookAt(target)
  eye.updateMatrixWorld()
  openings.update(eye)
  const behind=target.clone().sub(eye.position).normalize().multiplyScalar(5).add(target)
  return openings.includes(new T.Box3().setFromCenterAndSize(behind,new T.Vector3(.1,.1,.1)))
}
for(const aspect of [.48,1.6]){
  eye.aspect=aspect
  eye.updateProjectionMatrix()
  for(const p of [
    [0,.01,1.3,-4.925], [6,-6.43,1.4,-5.2], [6,-6.43,1.46,-3.2],
    [5,-5.08,1.37,-1.48], [8,-4.624,1.33,2.97], [11,-2.28,1.55,5.24],
    [2,6.53,1.43,-2.82], [2,5.8,1.43,-.41], [10,5.77,1.37,4.38], [3,4.387,1.64,1.16]
  ])assert(through(...p),'Lost exterior sight line through '+p)
  assert(!through(1,1.83,1.58,-4.99),'Trees behind the TV wall')
}
// Close to the entrance plane, keep the whole image rather than dividing
// by a near-zero clip W. A subsequent floor view must reset that fallback.
eye.position.set(.08,1.58,-4.8)
eye.lookAt(.08,1.58,-5.0)
eye.updateMatrixWorld()
assert.equal(openings.update(eye),1)
assert(openings.includes(new T.Box3().setFromCenterAndSize(new T.Vector3(.08,1.58,-9),new T.Vector3(.1,.1,.1))))
assert(!through(1,1.83,.8,-2.5))

const scene=new T.Scene()
scene.background=new T.Color(1,1,1)
for(const compact of [true,false]){
  const garden=makeGarden(scene,trees,compact)
  garden.update(camera,false,true,false)
  assert.equal(garden.grove.visible,false)
  assert.equal(garden.woods.visible,false)
  const far=new T.Box3().setFromObject(garden.woods)
  assert(far.max.x>27&&far.min.z< -27)
  assert(garden.woods.children.every(m=>m.geometry.boundingBox.min.x>12||m.geometry.boundingBox.max.z< -12))
  garden.update(camera,true,false,false)
  assert(garden.grove.visible&&garden.grove.children.every(tree=>tree.visible))
  assert(garden.woods.visible)
  const sides=new Set()
  for(const [i,m] of garden.grove.children.entries()){
    const [x,z,top,r]=garden.planting[i]
    const side=Math.abs(x)>Math.abs(z)?Math.sign(x):Math.sign(z)*2
    sides.add(side)
    const box=new T.Box3().setFromObject(m,true)
    assert(Math.abs(box.max.y-top)<.001)
    assert(Math.max(box.max.x-x,box.max.z-z,x-box.min.x,z-box.min.z)<=r+.001)
    assert(box.max.y< -1.0 || box.max.x< -6.95 || box.min.x>6.55 || box.min.z>5.78 || box.max.z< -5.91 || (box.max.x< -5.21&&box.min.z>4))
    if(i<trees.length&&side===-1&&x>-10.4)assert(top>2.48)
    if(side===1)assert(top<1.3)
  }
  assert.equal(sides.size,4)
  assert(garden.planting.length>trees.length*1.4)
  assert.deepEqual(garden.planting.slice(0,trees.length),trees)
  // No trunk geometry should protrude below the canopy.
  for(const geo of new Set(garden.grove.children.map(m=>m.geometry))){
    assert(geo.boundingBox.min.y>-5.5)
  }
  garden.update(camera,true,false,true)
  assert.equal(garden.grove.children[0].material.uniforms.dusk.value,1)
  // Check reuse against projection through the actual padded camera. Each
  // invalidation should take exactly one fresh exposure at the correct lens.
  const view=new T.PerspectiveCamera(64,1.6,.025,80)
  const plate=scene.children.findLast(m=>m.material?.uniforms?.warp)
  const warp=plate.material.uniforms.warp.value
  let width=1250,exposures=0,capture,active=null
  const gl={
    extensions:{has:()=>true},getDrawingBufferSize:v=>v.set(width,800),
    getRenderTarget:()=>active,setRenderTarget:t=>{active=t},
    render(_,c){exposures++;capture=c.clone()}
  }
  function frame(turn,moving,expected,night=false){
    view.rotation.y+=turn
    view.updateMatrixWorld()
    garden.update(view,true,false,night)
    garden.focus(gl,view,night,moving)
    assert.equal(active,null)
    assert.equal(exposures,expected)
    assert(plate.visible&&!garden.grove.visible)
  }
  frame(0,false,1)
  frame(0,false,1)
  frame(.01,true,2)
  assert(capture.projectionMatrix.elements[0]<view.projectionMatrix.elements[0])
  frame(.01,true,2)
  for(const x of [-1,0,1])for(const y of [-1,0,1]){
    const p=new T.Vector4(x,y,0,1)
    const q=p.clone().applyMatrix4(view.projectionMatrixInverse).applyMatrix4(view.matrixWorld)
      .applyMatrix4(capture.matrixWorldInverse).applyMatrix4(capture.projectionMatrix)
    assert(p.applyMatrix4(warp).sub(q).length()<1e-10)
  }
  frame(.8,true,3)
  frame(.01,false,4)
  assert(warp.equals(new T.Matrix4()))
  frame(0,false,4)
  view.position.z+=.05
  frame(0,true,5)
  width+=10
  frame(0,true,6)
  frame(0,true,7,true)
  view.fov=58;view.updateProjectionMatrix()
  frame(0,true,8,true)
  frame(0,false,8,true)
}
const model=new T.Group()
for(const id of ['01','02']){
  const sash=new T.Group(),lever=new T.Mesh()
  sash.name='GuestSash'+id
  lever.name='GuestHandle'+id
  lever.position.y=-1.4
  model.add(sash,lever)
}
const c=createCasements(model)
for(const w of c.windows){
  const {lever,sash}=w
  assert(c.toggle(lever))
  c.step(.2)
  assert(lever.rotation.x>0&&sash.rotation.z===0)
  c.step(.5)
  assert(lever.rotation.x===Math.PI/2&&sash.rotation.z<0)
  assert(lever.getWorldPosition(new T.Vector3()).x<0)
  assert(c.windows.every(v=>v===w||!v.progress))
  assert(through(6,-6.43,1.47,w===c.windows[0]?-5.2:-3.2))
  c.toggle(lever);c.step(.1);c.step(0,true)
  assert(w.progress===0&&lever.rotation.x===0&&sash.rotation.z===0)
}
console.log('Site bearings, canopy heights, clearances and both window sequences passed.')

const image=new T.WebGLRenderTarget(1440,944)
assert(through(3,4.387,1.64,1.16))
assert(openings.restrict(image))
assert(through(6,-6.43,1.46,-3.2))
assert(openings.restrict(image))
if(image.scissorTest){
  const {x,y,z:w,w:h}=image.scissor
  assert(x>=0&&y>=0&&x+w<=1440&&y+h<=944)
  assert(x<720&&x+w>720&&y<472&&y+h>472)
}
eye.position.set(1.8,1.58,-3.4)
eye.lookAt(1.8,0,-3.4)
eye.updateMatrixWorld()
assert.equal(openings.update(eye),0)
assert.equal(openings.restrict(image),false)
assert.equal(image.scissorTest,false)

// The district is a self-contained local mesh. No location lookups are made.
const survey=JSON.parse(fs.readFileSync('district.json'))
const district=localDistrict(survey)
const {within}=await import('./massing.js')
// The end bay faces the plaza. Home is one bay farther along the same row.
assert(unitZ>13.4&&unitZ<14.1)
assert(paved(27.29,-13.109-unitZ)&&!paved(27.29,-13.109))
for(const z of [0,-unitZ,unitZ])assert(within(district.home,0,z))
for(const k of ['roads','blocks','land','landmark','shops']){
  for(const [i,row] of district[k].entries()){
    const p=row.at(-1),original=survey[k][i].at(-1)
    assert(p.every((x,j)=>Math.abs(x+(j%2?unitZ:0)-original[j])<1e-6))
  }
}
assert.match(district.credit,/OpenStreetMap.*ODbL/)
for(const [k,list] of Object.entries({roads:district.roads,blocks:district.blocks,land:district.land})){
  assert(list.length)
  for(const feature of list){
    const poly=feature.at(-1)
    assert.equal(poly.length%2,0)
    assert(poly.length>=(k==='roads'?4:6)&&poly.every(Number.isFinite))
    assert(feature[0]>0)
  }
}
assert(district.home.length>=8&&district.home.every(Number.isFinite))
// Measure the actual exterior batches, including roof details. There
// must be no geometry above the open home even in the farthest orbit.
const {residences,sectionY}=await import('./residences.js')
const {waterfront}=await import('./landmark.js')
const {skyline}=await import('./skyline.js')
const [estate,base,wing]=residences(district,{},'',grade)
const landmark=waterfront(survey.landmark,{},'',grade)
const city=skyline(district,{},'',grade)
const triangles=m=>m.geometry.index.count/3
for(const m of [estate,base,wing,landmark,...city.children]){
  const g=m.geometry
  g.computeBoundingBox()
  assert(g.attributes.position.array.every(Number.isFinite),m.name)
  assert(g.index.array.every(i=>i<g.attributes.position.count),m.name)
}
assert(grade< -11&&grade> -14)
// No hidden fifth floor in either wing. Trace the actual indexed faces, not
// just the combined box, so a slab through the open apartment fails too.
assert(sectionY<0&&sectionY>-.2)
assert.equal(base.geometry.boundingBox.min.y,wing.geometry.boundingBox.min.y)
assert(Math.abs(wing.geometry.boundingBox.min.y-grade)<1e-5)
assert(Math.abs(wing.geometry.boundingBox.max.y-sectionY)<1e-5)
assert(!wing.material.vertexShader.includes('reveal'))
const support=(mesh,x,z)=>{
  const hits=[],ray=new T.Raycaster(new T.Vector3(x,6,z),new T.Vector3(0,-1,0))
  T.Mesh.prototype.raycast.call(mesh,ray,hits)
  return hits.length?Math.max(...hits.map(hit=>hit.point.y)):null
}
for(const z of [-unitZ,unitZ,unitZ+9]){
  assert.equal(support(base,0,z),null)
  for(const x of [-3,0,3])assert(Math.abs(support(wing,x,z)-sectionY)<1e-5)
}
for(const z of [-4,-1,2,4]){
  for(const x of [-2,0,3]){
    assert.equal(support(wing,x,z),null)
    assert(Math.abs(support(base,x,z)-sectionY)<1e-5)
  }
}
// The entrance, including its handrail, remains on the occupied bay only.
assert(Math.abs(support(base,0,-5.8)+.006)<1e-5)
assert(base.geometry.boundingBox.max.y>1&&base.geometry.boundingBox.max.y<1.1)
assert(support(wing,0,-5.8-unitZ)<-.1)
assert(landmark.geometry.boundingBox.max.y-grade>240)
const links=district.landmark.slice(3)
assert.equal(links.length,3)
for(let i=1;i<links.length;i++)assert(links[i][0]>links[i-1][1])
assert(triangles(landmark)<10000)
assert(city.children.length<=50&&city.children.reduce((n,o)=>n+triangles(o),0)<50000)
const ground=JSON.parse(fs.readFileSync('relief.json'))
assert(ground.vertices.every(Number.isFinite)&&ground.indices.length/3<5000)
assert(ground.indices.every(i=>i>=0&&i<ground.vertices.length/3))
for(const k of ['water','park','lake','bayBridge','main','avenues','channels']){
  assert(district.bay[k].length>0)
  for(const path of district.bay[k]){
    assert(path.length%2===0&&path.length>=4&&path.every(Number.isFinite))
    if(k==='water')assert(!within(path,0,0))
  }
}
const {approach}=await import('./flight.js')
const flyScene=new T.Scene(),orbit=new T.PerspectiveCamera(39,1.4,.12,28000)
const target=new T.Vector3(0,1,0)
orbit.position.set(-5,18,11)
orbit.lookAt(target)
const previousDoc=globalThis.document
try{
  globalThis.document={body:{classList:{add(){},remove(){}}}}
  const flight=approach(flyScene,orbit,target,()=>{})
  flight.start()
  let last=Infinity
  for(let i=0;i<=490;i++){
    const lens=flight.step(i*16,i>120),dist=lens.position.distanceTo(target)
    if(!i)assert(lens.position.y>450)
    assert(dist<=last+.00001)
    assert(lens.position.y>12)
    assert(lens.getWorldDirection(new T.Vector3()).dot(target.clone().sub(lens.position).normalize())>.99999)
    last=dist
  }
  assert(!flight.active)
  assert.equal(flight.step(8000,false),orbit)
  flight.start();flight.end()
  assert(!flight.active&&flyScene.children.every(o=>!o.visible))
}finally{
  if(previousDoc)globalThis.document=previousDoc
  else delete globalThis.document
}
console.log('Local district, smooth arrival, restart and skip passed.')
