import {readHouse} from './scene.mjs'
import assert from 'node:assert/strict'
import {Box3,BoxGeometry,Group,Mesh,MeshStandardMaterial,PerspectiveCamera,Vector3} from 'three'
import {nearbyDoor} from './doors.js'
import {createCabinets} from './cabinets.js'

const glb=readHouse()
const {nodes}=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)))
const model=new Group(),material=new MeshStandardMaterial(),gates=[]
for(const n of nodes){
  const f=n.extras?.fixture,inside=n.extras?.inside
  if(!f&&!inside&&!n.extras?.openAngle&&!n.extras?.slide)continue
  const g=new Group()
  g.userData=n.extras
  g.name=n.name
  g.position.fromArray(n.translation||[0,0,0])
  assert(n.children.length)
  if(f){
    assert(f.front.every(Number.isFinite))
    assert([0,1,2].every(i=>f.front[i]<=f.front[i+3]))
    assert.notEqual(Boolean(f.angle),f.travel.some(Boolean))
    assert(['x','y','z'].includes(f.axis))
    g.add(new Mesh(new BoxGeometry(.42,.6,.018),material))
  }else if(!inside)gates.push({g,u:0})
  model.add(g)
}
model.updateMatrixWorld(true)
const controls=createCabinets(model,new Map(),gates)
const {byKey,bins,panels,blockers}=controls
assert(panels.length>=89&&panels.length===byKey.size)
assert(bins.length>40&&bins.every(b=>b.linked.every(Boolean)&&!b.group.visible))
for(const name of ['Washer','Dryer','FridgeL','FridgeR','Dishwasher','FreezeLow','Snack'])assert(byKey.has(name))
const snack=byKey.get('Snack')
assert(snack.travel.z<-.3&&!snack.f.angle)
assert(bins.some(b=>b.group.parent===snack.g))
function simulate(){
 for(let n=0;n<90;n++){
   const {active}=controls.step(1/60,false)
   for(const d of panels)if(d.u)assert(d.conflicts.every(q=>q.u===0))
   controls.sync()
   if(!active)return
 }
 assert.fail('Motion did not settle')
}
for(const d of panels){
  const home=d.g.matrixWorld.clone()
  controls.toggle(d);simulate()
  assert.equal(d.u,1)
  assert(!d.g.matrixWorld.equals(home))
  assert(d.chunks.every(c=>c.mesh.visible))
  assert(bins.every(b=>b.group.visible===b.linked.includes(d)))
  controls.toggle(d);simulate()
  assert(d.g.matrixWorld.equals(home)&&!blockers.size)
  assert(!bins.some(b=>b.group.visible))
  for(const c of d.chunks){
    assert.equal(c.mesh.visible,false)
    assert.deepEqual(c.index.array.subarray(c.start,c.start+c.len),c.saved)
  }
}
controls.toggle(byKey.get('Dishwasher'));simulate()
controls.toggle(byKey.get('CookTray2'));simulate()
assert.equal(byKey.get('Dishwasher').u,0)
controls.toggle(byKey.get('CookTray3'));simulate()
assert.equal(byKey.get('CookTray2').u,1)
controls.toggle(snack);controls.step(.05,false)
assert(snack.u>0&&snack.u<1)
controls.toggle(snack);controls.step(.05,true)
assert.equal(snack.u,0)
console.log(panels.length,'assemblies and',bins.length,'storage groups verified')

// Opposing panel pairs share only the contents of their own bay.
for(const bank of ['DiningWall','DiningBase']){
  for(const j of [1,3,5]){
    const pair=[byKey.get(bank+j),byKey.get(bank+(j+1))]
    const shared=bins.filter(b=>pair.some(p=>b.linked.includes(p)))
    assert(shared.length>0)
    assert(shared.every(b=>b.linked.length===2&&pair.every(p=>b.linked.includes(p))))
  }
}
const tall=byKey.get('DiningTall')
assert(bins.some(b=>b.linked.includes(tall)&&b.linked.length===1))

// The keyboard action uses the current sightline and a real hit, with
// no DOM state. An occluding wall and an out-of-reach leaf must both win.
{
  const eye=new PerspectiveCamera(60,1,.04,40),canvas={clientWidth:640,clientHeight:640}
  const g=new Group(),box=new Box3(new Vector3(-.4,-1,-.02),new Vector3(.4,1,.02))
  const gate={box,g},meshToGate=new Map([[g,gate]])
  let visible=true
  const pick=()=>({object:visible?g:null})
  const find=()=>nearbyDoor({canvas,eye,gates:[gate],meshToGate,pick})
  g.position.z=-1.2;g.updateMatrixWorld(true)
  assert.equal(find(),gate)
  visible=false
  assert.equal(find(),undefined)
  visible=true;g.position.z=-2.4;g.updateMatrixWorld(true)
  assert.equal(find(),undefined)
}
