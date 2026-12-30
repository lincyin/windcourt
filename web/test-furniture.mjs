import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from 'three'
import {readHouse} from './scene.mjs'
import {study} from './atelier.js'
import {categories,collection,products,spec,startingPiece,restore,snapshot} from './catalogue.js'
import {footprint,makePlacement,overlaps,restsOn} from './placement.js'
import {journal} from './arrangement.js'
import {createNav} from './nav.js'
import {homeLighting} from './switches.js'

const read=name=>JSON.parse(fs.readFileSync(new URL(name+'.json',import.meta.url)))
const data=read('nav'),grid=createNav(data),rules=makePlacement(data)
const file=readHouse(),doc=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)))
const photos=read('thumbs')
const records=doc.nodes.filter(o=>o.extras?.piece&&o.extras.piece!=='Plant25').map(o=>startingPiece(o.extras))
const base=new Map(records.map(p=>[p.id,p]))
const shapes=records.map(footprint)
assert.equal(records.length,base.size)
assert.deepEqual([...new Set(records.map(p=>spec(p).category))].sort(),categories.slice().sort())
assert.equal(base.size,49)
assert.equal(records.filter(p=>spec(p).pot).length,32)
assert.deepEqual(new Set(doc.nodes.map(o=>o.extras?.wire).filter(Boolean)),new Set(['Hashira','Chimera','DrumTable','Evedal']))
assert.deepEqual(new Set(collection.map(f=>f.sku)),new Set(Object.keys(photos)))
const picks=collection.filter(f=>f.source==='design')
assert.equal(collection.filter(f=>f.category==='bag').length,9)
assert.equal(picks.length,5)
for(const f of picks){
  assert(f.category==='bag'&&f.soft&&f.width<=800&&f.make)
  const p={...base.get('Ocean'),sku:f.sku}
  assert(rules.find(p,shapes,.28),f.sku)
  assert.equal(restore(snapshot(records.map(r=>r.id===p.id?p:r)),base).find(r=>r.id===p.id).sku,f.sku)
}
for(const f of collection){
  assert.match(photos[f.sku],/^data:image\/webp;base64,/)
  assert(categories.includes(f.category))
  if(f.source==='selection')assert.equal(f.category,'seat')
  if(!f.make){assert(base.has(f.native||f.sku));continue}
  const g=study(f)
  assert.notEqual(study(f),g)
  const size=new T.Box3().setFromObject(g,true).getSize(new T.Vector3()).multiplyScalar(1000)
  assert(Math.abs(size.y-f.height)<.2)
  if(!f.pot&&!f.bulb)assert(Math.abs(size.x-f.width)+Math.abs(size.z-f.depth)<.4)
  let triangles=0,draws=0
  g.traverse(o=>{
    if(!o.isMesh)return
    assert(o.geometry.index.count>0)
    triangles+=o.geometry.index.count/3;draws++
    if(f.source==='design'){
      const {position,normal}=o.geometry.attributes
      const p=new T.Vector3()
      for(let i=0;i<position.count;i++){
        p.fromBufferAttribute(position,i)
        assert(p.y>=-1e-6)
        if(f.round)assert(Math.hypot(p.x,p.z)<=(f.base||f.width)*.0005)
        p.fromBufferAttribute(normal,i)
        assert(Math.abs(p.lengthSq()-1)<.005,f.sku+' cover normal')
      }
    }
    for(const attr of Object.values(o.geometry.attributes))assert(attr.array.every(Number.isFinite),f.sku)
  })
  if(f.source==='design')assert(draws<=4&&triangles<26000,f.sku)
}
assert(photos.SoftPad&&photos.Bussan&&photos.BussanFlat)
for(const p of records)assert.equal(rules.reason(p,shapes),'',p.id)
grid.furnish(shapes)
for(const [room,x,z] of read('rooms'))assert(grid.can(x,z),room)
const q=base.get('Ocean'),moved={...q,x:.87,z:-3.55}
assert(!grid.can(q.x,q.z))
assert(grid.can(moved.x,moved.z))
grid.furnish(shapes.map(b=>b.id===q.id?footprint(moved):b))
assert(grid.can(q.x,q.z))
assert(!grid.can(moved.x,moved.z))
assert(grid.can(...grid.nearest(moved.x,moved.z)))
assert.equal(rules.reason({...q,id:'add2'},shapes),'overlap')
assert.equal(rules.reason({...q,x:7},shapes),'noSpace')
assert.equal(rules.reason({...q,y:.84},shapes),'surface')
const gate=makePlacement(data,[{...footprint(q),id:'passage'}])
assert.equal(gate.reason(q,shapes),'doorSpace')
const table=footprint({...moved,sku:'Nordkisa',a:31}),pot={...moved,sku:'Pothos',id:'add8',y:.67}
assert(restsOn(pot,table))
assert(!restsOn({...pot,x:pot.x-.24},table))
assert(!overlaps(footprint(pot),table))
assert.equal(rules.reason(pot,[table]),'')
assert.equal(rules.reason(pot,[]),'surface')
assert.equal(rules.reason({...pot,x:4.25,y:.875,z:.88},[]),'')
assert.equal(rules.reason({...pot,x:4.25,y:.875,z:.88,sku:'Dracaena'},[]),'surface')
for(const f of collection){
 const row={...q,id:'add7',sku:f.sku,x:1.61,z:-3.33,a:0}
 assert(rules.find(row,shapes,1.5),f.sku)
}
const source=snapshot(records)
assert.deepEqual(restore(source,base),records)
for(const invalid of ['[',null,'null',snapshot([...records,q]),snapshot([{...q,sku:'CH25'}]),'[["add1","bad",2,0,0,0]]',
  '[["add1","Bussan",null,0,0,0]]','[["add1","Bussan",32,0,0,0]]'])assert.equal(restore(invalid,base),undefined)
const store=new Map(),storage=()=>({getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)})
let last
const book=journal(base,rows=>{last=rows},storage)
book.edit(records.map(p=>p===q?moved:p))
assert.equal(last.find(r=>r.id===q.id),moved)
assert.deepEqual(journal(base,()=>{},storage).rows,last)
assert.equal(book.undo(),'');assert(!book.dirty);assert(book.redoable);assert.equal(store.size,0)
book.redo();assert(book.dirty)
book.reset();assert(!book.dirty);assert.equal(store.size,0)
book.undo();book.edit(records);assert(!book.redoable)
const blocked=journal(base,()=>{},()=>{throw Error()})
assert.equal(blocked.edit([q]),'notSaved')
assert(blocked.undoable)
const lamps=homeLighting(read('lighting'),224)
assert(!lamps.patches[0][128]&&lamps.patches[1][128])
lamps.apply(1,'dine');assert(!lamps.patches[1][128]);lamps.apply(1,'dine');assert(lamps.patches[1][128])
lamps.patches[1][128]=0;lamps.releaseExtra(128);assert(lamps.patches[1][128])
console.log('Placement, catalogue, navigation, shelves, local undo and light states verified:',base.size,'assemblies,',collection.length,'options')
