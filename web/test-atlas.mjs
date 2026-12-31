import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {Box3,PerspectiveCamera,Vector3} from 'three'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {unitZ} from './site-frame.js'
import {atlas} from './atlas-build.mjs'
import {unpackTile} from './atlas-codec.js'
import {landmarks,regions,placeCamera} from './places.js'
import {destination,nextSite} from './destinations.js'

const grade=-12.4
const {basis,packets}=await atlas(grade)
await MeshoptDecoder.ready
function check(compressed){
  const tile=unpackTile(gunzipSync(compressed))
  assert(tile.bytes>0&&tile.bytes<12*1024*1024)
  for(const {geometry:g} of tile.meshes){
    const {position,uv,block}=g.attributes
    assert.equal(uv.count,position.count)
    assert.equal(block.count,position.count)
    assert(position.data.array.every(Number.isFinite))
    assert(g.index.array.every(i=>i<position.count))
    const actual=new Box3().setFromBufferAttribute(position)
    assert(!actual.isEmpty()&&actual.equals(g.boundingBox))
  }
  return tile
}
const base=Buffer.from(basis,'base64')
assert(base.length<230000)
const proxies=new Map(check(base).meshes.map(m=>[m.name,m.geometry]))
const keys=landmarks.map(p=>p.key)
assert.deepEqual(keys,['tencent','innovation','resources','cocoon','talent','coastal','poly','hanking'])
assert.deepEqual(new Set(Object.keys(packets)),new Set([...keys,...Object.keys(regions)]))
assert.equal(new Set(Object.values(packets).map(p=>p.file)).size,Object.keys(packets).length)
assert.equal(destination('#home'),undefined)
for(const p of landmarks){
  const view=nextSite(p,p)
  if(!view)continue
  assert.deepEqual(destination('#'+view.key),view)
  assert.equal(nextSite(p,view),p)
}
assert.equal(destination('#removed'),undefined)
const heights={tencent:251,innovation:315,resources:393,cocoon:52,talent:26,coastal:155,poly:36,hanking:359}
for(const site of landmarks){
  const {key,region,name,xyz}=site
  assert(Math.hypot(xyz[0],xyz[2])<2360,key)
  assert.deepEqual(destination('#'+key),site)
  assert.equal(name.filter(Boolean).length,2)
  assert(!region||Object.hasOwn(regions,region))
  const coarse=proxies.get(key)
  assert(coarse)
  const {meshes,ground,reflection,faces}=check(packets[key].bytes)
  assert.equal(ground,null)
  assert.equal(meshes.length,key==='talent'?2:1)
  if(key==='talent'){
    assert.equal(meshes[1].name,'Lake')
    const pos=meshes[1].geometry.attributes.position
    assert(pos.count>200)
    for(let i=0;i<pos.count;i++)assert(Math.abs(pos.getY(i)-grade-.13)<.01)
  }
  assert.equal(meshes[0].name,key)
  assert.equal(reflection.image.data.length,8192)
  assert(reflection.image.data.some(v=>v>0))
  assert(faces>15000&&faces>4*coarse.index.count/3,key)
  const {boundingBox:box,attributes:{block}}=meshes[0].geometry
  assert(Math.abs(box.max.y-grade-heights[key])<2,key)
  assert(box.containsPoint(new Vector3(xyz[0],key==='talent'?grade+4:xyz[1],xyz[2])),key)
  if(key==='tencent'){
    // The plaza boundary, its two camera targets and the map must move
    // together when the local origin changes.
    assert(Math.abs(box.max.z+315+unitZ)<.001)
    assert(Math.abs(xyz[2]+404+unitZ)<.001)
    assert(Math.abs(destination('#tencent-sign').xyz[2]+412.7+unitZ)<.001)
    const counts=new Map()
    for(let i=0;i<block.count;i++){
      const code=block.getX(i)
      counts.set(code,(counts.get(code)||0)+1)
    }
    // Raised bilingual lettering needs both a face and an edge.
    assert(counts.get(11)>200&&counts.get(12)>200)
    assert(box.containsPoint(new Vector3(...destination('#tencent-sign').xyz)))
  }
  for(const aspect of [360/875,390/844,.751,1,1.4,1440/944,2.05]){
    const fov=2*Math.atan(Math.tan((49+Math.min(16,19*Math.abs(Math.log2(aspect))))*Math.PI/360)/Math.max(1,aspect))*180/Math.PI
    const camera=new PerspectiveCamera(fov,aspect,.2,32000)
    const target=new Vector3()
    placeCamera(camera,{target,update(){camera.lookAt(target)}},site)
    const ndc=target.clone().project(camera)
    assert(Math.hypot(ndc.x,ndc.y)<1e-6&&Math.abs(ndc.z)<1)
    assert(camera.position.y>target.y)
    const zoom=Math.min(1.14,Math.max(.29,Math.tan(fov*Math.PI/360)/.342*Math.min(1,aspect*1.12)))
    assert(camera.position.distanceTo(target)*zoom<=site.range,key+' is too distant at '+aspect)

  }
}
for(const [key,extent] of Object.entries(regions)){
  const {ground,meshes,reflection}=check(packets[key].bytes)
  assert.equal(reflection,undefined)
  assert.deepEqual(ground.extent,extent)
  assert(meshes.length>1&&ground.buildings.length&&ground.streets.length)
  for(const data of [ground.trees,ground.lamps]){
    assert(data.length>0&&data.length%3===0&&data.every(Number.isFinite))
  }
}
assert.throws(()=>unpackTile(gunzipSync(base).subarray(0,-1)),/geometry|size/)
console.log('City silhouettes, close views, skyline profiles and district tiles verified.')
