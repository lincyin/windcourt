import * as T from 'three'
import {rad,spec,products,productName,samePose,startingPiece} from './catalogue.js'
import {study} from './atelier.js'
import {footprint} from './placement.js'

const Y=new T.Vector3(0,1,0)
const isBulb=m=>m.name==='Light'||m.name==='Opal'||m.userData.diffuser
function localFrame(p){
  // The scene is quantized in world space. Keep all original transforms
  // inside the inverse of the floor pivot, including drawer travel.
  const frame=new T.Group()
  frame.position.set(-p.x,-p.y,-p.z).applyAxisAngle(Y,-p.a*rad)
  frame.rotation.y=-p.a*rad
  return frame
}
function contacts(){
  const size=96,bytes=new Uint8Array(size*size*4)
  for(let i=0;i<size;i++)for(let j=0;j<size;j++){
    const x=(i+.5)*2/size-1,z=(j+.5)*2/size-1
    const edge=Math.max(0,1-x*x-z*z)
    bytes[4*(i*size+j)+3]=Math.round(255*edge*edge)
  }
  const tex=new T.DataTexture(bytes,size,size)
  tex.magFilter=tex.minFilter=T.LinearFilter;tex.needsUpdate=true
  const geometry=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)
  const base=new T.MeshBasicMaterial({map:tex,color:0x000000,transparent:true,depthWrite:false,opacity:.22})
  return f=>{
    const width=f.pot||f.width,depth=f.pot||f.depth
    const shadow=new T.Mesh(geometry,base)
    shadow.raycast=()=>{}
    shadow.position.y=.0022
    shadow.scale.set(width*.00162,1,depth*.00162)
    shadow.renderOrder=1
    return shadow
  }
}
function emitterPoint(p){
  const f=spec(p)
  // Table accessories are intentionally off centre.
  const [x,z]=f.sku==='OakTable'?[-.18,.035]:f.sku==='GuestTable'?[-.035,.014]:[0,0]
  const c=Math.cos(p.a*rad),s=Math.sin(p.a*rad)
  return {x:p.x+c*x+s*z,z:p.z+c*z-s*x,y:p.y+f.bulb*.001,bedside:f.category==='bedside'}
}
export function fittings({model,lamps,cabinetry,actions,grid,lighting,spill}){
 const originals=new Map(),natural=new Map(),sources=new Map(),leads=new Map(),active=new Map()
 const objects=new WeakMap(),contact=contacts(),assigned=new Map()
 const fixed=lighting.rooms.map(row=>row.slice())
 const portableCodes=new Set(Array.from(products.values()).map(f=>f.circuit).filter(Boolean))
 lighting.lampBodies=lighting.lampBodies.filter(row=>!portableCodes.has(row[0]))
 const named=new Map(fixed.flat())
 for(const src of [...model.children]){
   const {piece,wire}=src.userData
   if(wire){leads.set(wire,src);continue}
   // The guest-bath fern hangs from the ceiling on fixed cords.
   if(!piece||piece==='Plant25')continue
   const p=startingPiece(src.userData),f=spec(p)
   originals.set(piece,p)
   const body=localFrame(p)
   body.add(src)
   const drawer=f.drawer&&cabinetry.byKey.get(f.drawer)
   if(drawer){drawer.portable=true;body.add(drawer.g)}
   if(!sources.has(f.sku)){
     const template=body.clone(true)
     if(drawer)template.children.at(-1).position.copy(drawer.from)
     sources.set(f.sku,{template,drawer})
   }
   const r=assemble(body,p,drawer?[drawer]:[],true)
   natural.set(piece,r)
 }
 function assemble(body,p,drawers,native){
   const root=new T.Group(),bindings=[]
   const r={root,native,drawers,p,bindings,fill:{value:new T.Color(.37,.36,.34)}}
   root.add(body)
   root.name='Placement_'+p.id
   root.userData.placement=p.id
   body.traverse(o=>{
     if(!o.isMesh)return
     objects.set(o,r)
     bindings.push({o,base:o.material})
   })
   model.add(root)
   position(r,p)
   return r
 }
 function position(r,p){
   r.root.position.set(p.x,p.y,p.z)
   r.root.rotation.y=p.a*rad
   r.root.updateMatrixWorld(true)
 }
 function build(p){
   const f=spec(p)
   let body,drawers=[]
   if(f.make){
     body=study(f)
     for(const g of body.children)if(g.userData.travel)drawers.push(cabinetry.addDrawer(g))
   }else{
     const {template,drawer}=sources.get(f.sku)
     body=template.clone(true)
     if(drawer)drawers.push(cabinetry.addDrawer(body.children.at(-1),drawer))
   }
   for(const d of drawers)actions.push(d)
   return assemble(body,p,drawers,false)
 }
 function style(r,moved){
   if(r.moved===moved)return
   r.moved=moved
   if(moved&&!r.shadow){r.shadow=contact(spec(r.p));r.root.add(r.shadow)}
   if(r.shadow)r.shadow.visible=moved
   for(const b of r.bindings){
     if(moved){
       b.mobile??=spill.mobile(b.base,r.fill,isBulb(b.base))
       b.o.material=b.mobile
       if(isBulb(b.base))b.mobile.emissiveIntensity=0
     }else b.o.material=b.base
   }
 }
 function release(r){
   if(!r)return
   r.root.visible=false
   for(const d of r.drawers){
     d.u=d.to=0;cabinetry.pose(d);d.g.visible=false
     if(!r.native){
       actions.splice(actions.indexOf(d),1)
       cabinetry.forget(d)
     }
   }
   if(!r.native){
     for(const b of r.bindings)b.mobile?.dispose()
     r.root.removeFromParent()
   }
 }
 function relight(night,walk){
   const list=[]
   for(const r of active.values()){
     if(!r.moved)continue
     const f=spec(r.p),lit=r.code!=null&&lamps.level(r.code)>0
     if(lit)list.push(emitterPoint(r.p))
     let l=0,n=0
     for(const [id] of fixed[r.space]){
       if(portableCodes.has(id))continue
       l+=lamps.values[id];n++
     }
     const fraction=l/Math.max(1,n),amount=night?(walk?.36:.29):walk?.1:.07
     const day=night?.017:walk?.38:.134
     r.fill.value.setRGB(day+fraction*amount,day*.972+fraction*amount*.766,day*.93+fraction*amount*.511)
     for(const b of r.bindings){
       b.o.receiveShadow=!night&&!b.base.transparent
       if(isBulb(b.base))b.mobile.emissiveIntensity=lit?(night?2.49:1.37):0
     }
   }
   spill.refresh(list,night)
 }
 function link(){
   const muted=new Set(portableCodes),entries=[],used=new Set(),counts=new Map()
   for(const [id,code] of assigned){
     if(!active.has(id)||!spec(active.get(id).p).bulb){assigned.delete(id);lamps.releaseExtra(code)}
     else used.add(code)
   }
   for(const r of active.values()){
     const p=r.p,f=spec(p)
     r.space=lamps.locate(p.x,p.z,1)
     r.code=null
     if(!f.bulb)continue
     const old=originals.get(p.id),c=old&&spec(old).circuit
     if(c!=null)r.code=c
     else{
       if(!assigned.has(p.id)){
         let id=128
         while(used.has(id))id++
         assigned.set(p.id,id);used.add(id)
       }
       r.code=assigned.get(p.id)
     }
     if(!r.moved){muted.delete(c);continue}
     const key=r.space+'-'+p.sku,index=(counts.get(key)||0)+1
     counts.set(key,index)
     const suffix=index>1?' · '+index:''
     const name=r.native&&f.category==='bedside'?named.get(c):{
       zh:productName(f,true)+(f.category==='bedside'?' · 台灯':'')+suffix,
       en:productName(f,false)+(f.category==='bedside'?' · Lamp':'')+suffix
     }
     entries.push({id:r.code,space:r.space,name})
   }
   lamps.arrange(muted,entries)
 }
 function sync(rows){
   const next=new Map(rows.map(p=>[p.id,p]))
   for(const [id,r] of active){
     if(r.p.sku===next.get(id)?.sku)continue
     release(r);active.delete(id)
   }
   for(const p of rows){
     let r=active.get(p.id)
     const o=originals.get(p.id)
     if(!r){
       r=o?.sku===p.sku?natural.get(p.id):build(p)
       active.set(p.id,r)
     }
     r.p=p
     r.root.visible=true
     style(r,!samePose(o,p))
     position(r,p)
     for(const d of r.drawers){
       d.g.visible=true
       if(d.u)cabinetry.pose(d)
     }
   }
   for(const [id,r] of natural)if(active.get(id)!==r&&r.root.visible)release(r)
   for(const [id,o] of leads)o.visible=samePose(originals.get(id),next.get(id))
   cabinetry.sync()
   grid.furnish(rows.map(footprint))
   link()
 }
 function circuit(hit){
   const r=objects.get(hit?.object)
   if(!r||r.code==null)return
   if(spec(r.p).category==='lamp'||isBulb(hit.object.material))return r.code
   const b=emitterPoint(r.p),q=hit.point
   if(q.y>r.p.y+spec(r.p).height*.001+.001&&(q.x-b.x)**2+(q.z-b.z)**2<.013)return r.code
 }
 // A drag uses one temporary instance. The committed layout, collisions,
 // switch list and undo history stay intact until pointer-up.
 let ghost
 function preview(p){
   if(ghost?.p.sku!==p.sku||ghost.p.id!==p.id){
     cancel()
     const source=active.get(p.id)
     if(source)source.root.visible=false
     if(leads.has(p.id))leads.get(p.id).visible=false
     const r=build(p)
     style(r,true)
     if(source?.fill&&source.moved)r.fill.value.copy(source.fill.value)
     ghost=r
   }
   position(ghost,p)
 }
 function cancel(){
   if(!ghost)return
   const id=ghost.p.id,old=active.get(id)
   if(old)old.root.visible=true
   if(leads.has(id))leads.get(id).visible=samePose(originals.get(id),old?.p)
   release(ghost);ghost=null
 }
 return {sync,preview,cancel,relight,circuit,originals,active,objects}
}
