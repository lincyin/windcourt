import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from 'three'
import {bearing} from './compass.js'
import {makeGarden} from './garden.js'
import {createCasements} from './casements.js'

const {trees,north}=JSON.parse(fs.readFileSync('site.json'))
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
  c.toggle(lever);c.step(.1);c.step(0,true)
  assert(w.progress===0&&lever.rotation.x===0&&sash.rotation.z===0)
}
console.log('Site bearings, canopy heights, clearances and both window sequences passed.')
