import assert from 'node:assert/strict'
import * as T from 'three'
import {prepareVisibility} from './visibility.js'

// Index runs straddle the camera, with a gap through its centre. Use the
// same signed, interleaved representation as the exported apartment.
const scene=new T.Scene(),model=new T.Group(),fixed=new T.Group(),door=new T.Group()
scene.add(model)
model.add(fixed,door)
fixed.name='Interior'
door.name='Entry'
const vertices=[],indices=[]
for(const [block,x] of [-.8,0,.8,0,-.8].entries()){
  const i=vertices.length/4
  for(const [u,v] of [[-.04,-.07],[.04,-.07],[0,.07]]){
    vertices.push(1,Math.round((x+u)*32767),Math.round(v*32767),block*200)
  }
  for(let j=0;j<(block===4?17:256);j++)indices.push(i,i+1,i+2)
}
const g=new T.BufferGeometry()
g.setAttribute('position',new T.InterleavedBufferAttribute(new T.InterleavedBuffer(new Int16Array(vertices),4),3,1,true))
g.setIndex(indices)
const mesh=new T.Mesh(g),moving=new T.Mesh(g.clone())
mesh.scale.set(9,5,2)
mesh.position.set(1,2,-3)
fixed.add(mesh)
door.add(moving)
scene.updateMatrixWorld(true)
const ray=new T.Raycaster()
function pick(x){
  ray.set(new T.Vector3(x,2,3),new T.Vector3(0,0,-1))
  return ray.intersectObject(mesh,false).map(h=>[h.distance,h.faceIndex])
}
const positions=[1,8.2,-6.2,-2,1.28],reference=positions.map(pick)
assert.equal(reference[0].length,512)
assert.equal(reference[2].length,273)
// In one coarse block, only two separated ranges cross the local ray.
// The latter runs across the 256-triangle boundary into a short tail.
const sparse=g.clone(),ids=[]
for(let i=0;i<265;i++){
  const start=i<16||i>=240?3:6
  ids.push(start,start+1,start+2)
}
sparse.setIndex(ids)
sparse.computeBoundingBox()
sparse.computeBoundingSphere()
const rotated=new T.Mesh(sparse)
rotated.scale.set(.7,2,3)
rotated.rotation.set(.1,.6,-.2)
fixed.add(rotated)
rotated.updateMatrixWorld()
const probe=new T.Raycaster()
probe.set(new T.Vector3(0,0,2).applyMatrix4(rotated.matrixWorld),
  new T.Vector3(0,0,-1).transformDirection(rotated.matrixWorld))
const trace=()=>probe.intersectObject(rotated,false).map(h=>[h.distance,h.faceIndex,h.point])
const expected=trace(),ranges=[]
assert.equal(expected.length,41)
rotated.raycast=function(caster,hits){
  ranges.push([sparse.drawRange.start/3,sparse.drawRange.count/3])
  T.Mesh.prototype.raycast.call(this,caster,hits)
}
prepareVisibility(scene,model)
for(let i=0;i<2;i++){
  ranges.length=0
  assert.deepEqual(trace(),expected)
  assert.deepEqual(ranges,[[0,16],[240,25]])
  assert.deepEqual(sparse.drawRange,{start:0,count:Infinity})
}
const whole=()=>assert.deepEqual(g.drawRange,{start:0,count:Infinity})
assert.equal(moving.raycast,T.Mesh.prototype.raycast)
assert.equal(moving.onBeforeRender,T.Mesh.prototype.onBeforeRender)
assert.deepEqual(positions.map(pick),reference)
whole()
for(const camera of [new T.OrthographicCamera(-1,1,1,-1,.01,12),new T.PerspectiveCamera(22,1,.01,12)]){
  for(const [x,start,count] of [[1,256,768],[8.2,512,256],[4,0,0],[-6.2,0,1041]]){
    camera.position.set(x,2,3)
    camera.updateMatrixWorld()
    scene.onBeforeRender(null,scene,camera)
    mesh.onBeforeRender()
    assert.deepEqual(g.drawRange,{start:start*3,count:count*3})
    mesh.onAfterRender()
    whole()
  }
}
assert.deepEqual(positions.map(pick),reference)
console.log('Static draw ranges, untrimmed shadows, moving panels and exact hit order verified')

// Three calls object.onAfterRender immediately after its own direct draw.
// Two large offscreen gaps, a smaller one not worth a new draw and a short
// final block exercise the split path in both directions of the view.
const suite=new T.Scene(),building=new T.Group(),shell=new T.Group()
shell.name='Shell'
suite.add(building);building.add(shell)
const spans=g.clone(),order=[]
for(const [base,n] of [[6,1],[3,3],[6,16],[3,1],[6,15],[3,1],[6,32]]){
  for(let i=0;i<256*n;i++)order.push(base,base+1,base+2)
}
for(let i=0;i<7;i++)order.push(3,4,5)
spans.setIndex(order)
const part=new T.Mesh(spans),backing=new T.Mesh(spans,part.material)
part.scale.copy(mesh.scale);part.position.copy(mesh.position)
shell.add(part);suite.add(backing)
suite.updateMatrixWorld(true)
ray.set(new T.Vector3(1,2,3),new T.Vector3(0,0,-1))
const idsBefore=ray.intersectObject(part,false).map(h=>h.faceIndex)
prepareVisibility(suite,building)
const main=new T.PerspectiveCamera(22,1,.01,12)
const reflection=main.clone(),overview=new T.OrthographicCamera(-11,11,11,-11,.01,12)
main.position.set(1,2,3);reflection.position.set(8.2,2,3)
const calls=[]
let fail=false
const renderer={renderBufferDirect(camera,scene,geometry,material,object,group){
  assert.equal(camera,currentCamera)
  assert.equal(scene,suite)
  assert.equal(geometry,spans)
  assert.equal(material,part.material)
  assert.equal(object,part)
  assert.equal(group,null)
  calls.push([spans.drawRange.start/3,spans.drawRange.count/3])
  if(fail&&calls.length===2)throw new Error('draw interrupted')
}}
let currentCamera
function render(camera){
  currentCamera=camera
  calls.length=0
  camera.updateMatrixWorld()
  suite.onBeforeRender(renderer,suite,camera)
  const args=[renderer,suite,camera,spans,part.material,null]
  part.onBeforeRender(...args)
  renderer.renderBufferDirect(camera,suite,spans,part.material,part,null)
  part.onAfterRender(...args)
  assert.deepEqual(backing.geometry.drawRange,{start:0,count:Infinity})
  return calls
}
const split=[[256,3*256],[20*256,17*256],[69*256,7]]
assert.deepEqual(render(main),split)
assert.deepEqual(render(reflection),[[0,69*256]])
assert.deepEqual(render(overview),[[0,69*256+7]])
part.material.transparent=true
part.material.forceSinglePass=false
assert.deepEqual(render(main),[[256,68*256+7]])
part.material.forceSinglePass=true
assert.deepEqual(render(main),split)
fail=true
assert.throws(()=>render(main),/draw interrupted/)
assert.deepEqual(spans.drawRange,{start:0,count:Infinity})
assert.deepEqual(ray.intersectObject(part,false).map(h=>h.faceIndex),idsBefore)
assert.deepEqual([...spans.index.array],order)
console.log('Large gaps, mirror views, shared floor, transparent order and cleanup verified')
