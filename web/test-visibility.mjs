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
