import {Box3, Vector3, BufferGeometry, BufferAttribute, DynamicDrawUsage, Mesh, MathUtils} from 'three'

// Only these opposing or perpendicular sweeps intersect. In particular,
// two drawers in the same stack can stay open together.
const overlaps=[
  ['Desk4','StudyTray3'], ['CookEnd','CookWall1','CookWall2'],
  ['UnderSink2','CookTray1','CookTray2','CookTray3'],
  ['Dishwasher','CookTray1','CookTray2'],
  ['SuiteDress2','SuiteJewel2','SuiteJewelTall']
]

// Combine closed parts by finish. Keep the original, spatially bounded
// geometries for picking and for the handful of parts currently extended.
// Switching representation changes one subrange of indices only at lift-off
// and at rest. It never copies vertex or light data during the swing.
function batch(model,items){
 const base=items[0].mesh,geometry=new BufferGeometry()
 let count=0,total=0
 for(const {mesh} of items){
   count+=mesh.geometry.attributes.position.count
   total+=mesh.geometry.index.count
 }
 const indices=new (count>65535?Uint32Array:Uint16Array)(total)
 const index=new BufferAttribute(indices,1).setUsage(DynamicDrawUsage)
 geometry.setIndex(index)
 for(const [key,a] of Object.entries(base.geometry.attributes)){
   const size=a.itemSize
   const array=key==='position'?new Float32Array(size*count):new a.array.constructor(size*count)
   geometry.setAttribute(key,new BufferAttribute(array,size,key!=='position'&&a.normalized))
 }
 let start=0,offset=0
 const v=new Vector3()
 for(const {mesh,d} of items){
   const g=mesh.geometry,n=g.attributes.position.count,len=g.index.count
   // Meshopt's scene quantization is a translation and a uniform positive
   // scale. Normals and every custom packed attribute retain their encoding.
   for(const [key,a] of Object.entries(g.attributes)){
     const dst=geometry.attributes[key].array
     if(key==='position'){
       for(let j=0;j<n;j++)v.fromBufferAttribute(a,j).applyMatrix4(mesh.matrixWorld).toArray(dst,(offset+j)*3)
     }else if(a.isInterleavedBufferAttribute){
       for(let i=0,j=offset*a.itemSize,k=a.offset;i<n;i++,k+=a.data.stride)
         for(let c=0;c<a.itemSize;c++)dst[j++]=a.array[k+c]
     }else dst.set(a.array,offset*a.itemSize)
   }
   for(let i=0;i<len;i++)indices[start+i]=offset+g.index.getX(i)
   d.chunks.push({mesh,index,start,len,saved:indices.slice(start,start+len)})
   mesh.visible=false
   offset+=n;start+=len
 }
 geometry.computeBoundingBox()
 geometry.computeBoundingSphere()
 const closed=new Mesh(geometry,base.material)
 closed.name='Joinery'
 // Per-part bounding spheres make the test local and return the original
 // mesh identity even if several door fronts share exactly the same finish.
 closed.raycast=(ray,hits)=>{
   if(!ray.ray.intersectsBox(geometry.boundingBox))return
   for(const {mesh} of items)if(!mesh.visible)mesh.raycast(ray,hits)
 }
 model.add(closed)
}

function detach(d,moving){
 if(d.separate===moving)return
 d.separate=moving
 for(const {mesh,index,start,len,saved} of d.chunks){
   mesh.visible=moving
   if(moving)index.array.fill(saved[0],start,start+len)
   else index.array.set(saved,start)
   index.addUpdateRange(start,len)
   index.needsUpdate=true
 }
}

export function createCabinets(model,meshToGate,gates){
 const groups=new Map(),byKey=new Map(),panels=[],blockers=new Set()
 const target=new Vector3(),v=new Vector3(),bounds=new Box3()
 for(const g of model.children){
   const f=g.userData.fixture
   if(!f)continue
   const key=g.name.slice(4)
   const box=new Box3(new Vector3().fromArray(f.front),new Vector3().fromArray(f.front,3))
   const from=g.position.clone(),travel=new Vector3(...f.travel)
   const kind=key.startsWith('Freeze')?'freezer':key.endsWith('Service')?'hatch':key==='WasherDose'?'dispenser':key==='DryerTank'?'tank':f.kind
   const d={g,f,key,kind,box,from,travel,reach:1.52,chunks:[],conflicts:[],u:0,to:0,separate:false}
   // Interaction and clearance bounds follow the visible appliance front.
   if(key==='Dishwasher'||kind==='washer'||kind==='dryer'){
     const full=bounds.setFromObject(g,true).translate(v.copy(from).negate())
     if(key==='Dishwasher'){box.min.y=full.min.y;box.max.y=full.max.y}
     else {box.min.z=full.min.z;box.max.z=full.max.z;box.min.y=full.min.y;box.max.y=full.max.y}
   }
   g.traverse(mesh=>{
     meshToGate.set(mesh,d)
     if(key==='SuiteBed'||key==='GuestBed')return
     if(!mesh.isMesh||mesh.material.transparent||mesh.material.name==='Mirror'||!mesh.geometry.index)return
     const {geometry:geo,matrixWorld:{elements:m}}=mesh
     if(geo.index.count>42000||m[0]<=0||m[0]!==m[5]||m[0]!==m[10]||m[1]||m[2]||m[4]||m[6]||m[8]||m[9])return
     const id=[mesh.material.uuid,...Object.entries(geo.attributes).map(([k,a])=>k+a.itemSize+a.array.constructor.name+a.normalized)].join('/')
     if(!groups.has(id))groups.set(id,[])
     groups.get(id).push({mesh,d})
   })
   byKey.set(key,d);panels.push(d)
 }
 for(const items of groups.values())if(items.length>1)batch(model,items)
 const bins=[]
 const controllers=new Map([...panels,...gates].map(d=>[d.g.name,d]))
 for(const group of [...model.children]){
   const {inside,owner}=group.userData
   if(!inside)continue
   const linked=inside.map(k=>controllers.get(k))
   if(owner){
     const d=controllers.get(owner)
     d.g.attach(group)
     group.traverse(mesh=>meshToGate.set(mesh,d))
   }
   group.visible=false
   bins.push({group,linked})
 }
 const sync=()=>{
   for(const bin of bins)bin.group.visible=bin.linked.some(q=>q.u>0)
 }
 for(const [a,...rest] of overlaps)for(const b of rest){
   const d=byKey.get(a),e=byKey.get(b)
   if(d&&e){d.conflicts.push(e);e.conflicts.push(d)}
 }
 function toggle(d){
   d.to=+!d.to
   if(d.to)for(const other of d.conflicts)other.to=0
 }
 function pose(d){
   const {g,f,u,from,travel}=d
   const ease=u*u*(3-2*u)
   detach(d,u>0)
   g.position.copy(from).addScaledVector(travel,ease)
   g.rotation[f.axis]=f.angle*ease
   g.updateMatrixWorld(true)
   if(!u){blockers.delete(d);return}
   // Include the length of a pulled-out carriage, not only its end cap.
   const b=d.obstacle??=new Box3()
   b.copy(d.box)
   if(f.angle&&f.axis!=='y'){
     b.applyMatrix4(g.matrixWorld).translate(target.copy(g.position).negate())
   }else if(!f.angle){
     b.expandByPoint(target.copy(b.min).addScaledVector(travel,-ease))
     b.expandByPoint(target.copy(b.max).addScaledVector(travel,-ease))
   }
   if(b.min.y+g.position.y>1.85||b.max.y+g.position.y<.08){blockers.delete(d);return}
   if(d.portable){
     const e=g.matrixWorld.elements
     d.world={x:e[12],z:e[14]}
     d.c=e[0];d.s=e[8]
   }else{d.c=Math.cos(g.rotation.y);d.s=Math.sin(g.rotation.y)}
   d.radius=Math.hypot(Math.max(-b.min.x,b.max.x)+.095,Math.max(-b.min.z,b.max.z)+.095)
   blockers.add(d)
 }
 function step(dt,reduce){
   let changed=false,settled=false,active=false
   for(const d of panels){
     if(d.dragging){changed=true;continue}
     if(d.u===d.to)continue
     if(d.to&&d.conflicts.some(q=>q.u>0)){active=true;continue}
     const speed=d.kind==='snack'?1.78:d.f.angle?2.55:2.94
     d.u=reduce?d.to:MathUtils.clamp(d.u+Math.sign(d.to-d.u)*dt*speed,0,1)
     pose(d);changed=true
     if(d.to===d.u)settled=true
     else active=true
   }
   return {changed,settled,active}
 }
 // Extra drawers use the same easing, hit targets and walking clearance.
 function addDrawer(g,source){
   const from=source?.from.clone()||new Vector3()
   const travel=source?.travel.clone()||new Vector3(0,0,-g.userData.travel)
   const box=source?.box.clone()||new Box3().setFromObject(g,true)
   const f=source?.f||{axis:'y',angle:0}
   const d={g,from,travel,f,box,kind:'drawer',reach:1.52,chunks:[],conflicts:[],u:0,to:0,portable:true}
   g.position.copy(from)
   g.traverse(o=>{
     if(o.isMesh)meshToGate.set(o,d)
     if(o.userData.inside){o.visible=false;bins.push({group:o,linked:[d]})}
   })
   panels.push(d)
   return d
 }
 function forget(d){
   panels.splice(panels.indexOf(d),1)
   blockers.delete(d)
   for(let i=bins.length-1;i>=0;i--)if(bins[i].linked[0]===d)bins.splice(i,1)
   d.g.traverse(o=>meshToGate.delete(o))
 }
 return {panels,blockers,byKey,toggle,step,pose,bins,sync,addDrawer,forget}
}

// Pull a pantry in its projected direction. Looking straight at it, that
// direction collapses to a point, so pulling down is the direct fallback.
export function pantryDrag({canvas,cabinets,camera,locked,pick,activate,motion}){
 const d=cabinets.byKey.get('Snack')
 if(!d)return
 const a=new Vector3(),b=new Vector3(),front=new Box3()
 let drag
 const take=e=>{e.stopImmediatePropagation();e.preventDefault()}
 canvas.addEventListener('pointerdown',e=>{
   if(!e.isPrimary||e.button!==0||locked()||drag)return
   const cam=camera(),w=canvas.clientWidth,h=canvas.clientHeight
   front.copy(d.box).applyMatrix4(d.g.matrixWorld).applyMatrix4(cam.matrixWorldInverse)
   if(front.min.z>=0)return
   front.applyMatrix4(cam.projectionMatrix)
   const x=e.clientX*2/w-1,y=1-e.clientY*2/h
   if(x<front.min.x-.015||x>front.max.x+.015||y<front.min.y-.015||y>front.max.y+.015||!pick(e,d))return
   a.copy(d.from).project(cam);b.copy(d.from).add(d.travel).project(cam)
   let dx=(b.x-a.x)*w*.5,dy=(a.y-b.y)*h*.5,s=Math.hypot(dx,dy)
   if(s<24){dx=0;dy=1;s=1}
   const scale=s*MathUtils.clamp(s,84,275)
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,u:d.u,px:dx/scale,py:dy/scale,moved:false}
   take(e);canvas.setPointerCapture(e.pointerId);d.dragging=true
 },true)
 canvas.addEventListener('pointermove',e=>{
   if(drag?.id!==e.pointerId)return
   take(e)
   const x=e.clientX-drag.x,y=e.clientY-drag.y
   if(!drag.moved&&Math.hypot(x,y)<6)return
   drag.moved=true
   d.u=MathUtils.clamp(drag.u+x*drag.px+y*drag.py,0,1)
   cabinets.pose(d);motion(false)
 },true)
 function finish(e){
   if(drag?.id!==e.pointerId)return
   take(e)
   const click=!drag.moved&&e.type==='pointerup'
   drag=null;d.dragging=false
   if(click)activate(d)
   else {d.to=+(d.u>=.5);motion(true)}
 }
 for(const k of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(k,finish,true)
}
