import {makeMirrors} from './mirrors.js'
import {ambient} from './light.js'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import {createNav} from './nav.js'
const $=s=>document.querySelector(s), canvas=$('canvas'), state=$('#state'), help=$('#help'), chooser=$('#choose'), list=$('#rooms')
const V=T.Vector3, clamp=T.MathUtils.clamp, PI=Math.PI
const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches, touch=matchMedia('(pointer:coarse)').matches
const b64=s=>{
 const encoded=s.replaceAll('-','+').replaceAll('_','/')
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(encoded)
 const t=atob(encoded),arr=new Uint8Array(t.length)
 for(let i=0;i<t.length;i++)arr[i]=t.charCodeAt(i)
 return arr
}
async function open(){
 let k
 if(SITE){
   if(!/^#[\w-]{43}$/.test(location.hash))throw '请使用包含密钥的完整链接打开。'
   if(!crypto.subtle)throw '请在支持安全连接的浏览器中打开。'
   k=await crypto.subtle.importKey('raw',b64(location.hash.slice(1)),{name:'AES-GCM'},false,['decrypt'])
   window.onhashchange=()=>location.reload()
 }
 const local=$('#asset')
 let buf
 if(local){buf=b64(local.textContent).buffer;local.remove()}
 else{
   const r=await fetch(PACKET,{credentials:'omit',referrerPolicy:'no-referrer'})
   if(!r.ok)throw '加载失败，请刷新重试。'
   buf=await r.arrayBuffer()
 }
 if(k){
   try{buf=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(buf,0,12)},k,new Uint8Array(buf,12))}
   catch(e){throw '无法解锁，请检查链接是否完整。'}
 }
 const n=new DataView(buf).getUint32(0,true),cfg=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n)))
 if(!canvas.getContext('webgl2',{alpha:true,antialias:true}))throw '浏览器未启用 WebGL 2，请开启硬件加速后重试。'
 const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buf.slice(4+n),'')
 viewer(scene,cfg)
}
open().catch(e=>{if(DEBUG)console.error(e);state.hidden=false;state.textContent=typeof e==='string'?e:'无法加载模型，请用新版浏览器刷新重试。';state.removeAttribute('aria-label')})
function viewer(model,{rooms,nav}){
 const grid=createNav(nav), scene=new T.Scene(),gl=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
 const draw=ambient(gl,touch);const light=new T.HemisphereLight(0xfffaff,0xffe3c5,1.15),sun=new T.DirectionalLight(0xfff1da,1.95)
 sun.position.set(3.5,13,-2.5)
 sun.castShadow=true
 const size=Math.min(gl.capabilities.maxTextureSize,touch?2048:4096)
 sun.shadow.mapSize.set(size,size)
 Object.assign(sun.shadow.camera,{left:-9,right:9,bottom:-9,top:9,near:.5,far:30})
 sun.shadow.normalBias=.004;sun.shadow.bias=-.000075;sun.shadow.radius=touch?3.6:7.2
 gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFShadowMap;gl.shadowMap.autoUpdate=false
 gl.toneMapping=T.ACESFilmicToneMapping;gl.toneMappingExposure=.99
 const env=new RoomEnvironment(), gen=new T.PMREMGenerator(gl)
 scene.environment=gen.fromScene(env,.025, .1, 100,{size:touch?128:256}).texture
 gen.dispose();env.dispose()
 scene.environmentIntensity=.38
 scene.add(model,light,sun)
 model.updateMatrixWorld(true)
 const group=n=>model.getObjectByName(n),roof=group('Roof'),upper=group('Upper')
 const gates=model.children.filter(g=>g.userData.openAngle||g.userData.slide).map(g=>({g,from:g.position.clone(),u:0,to:0,box:new T.Box3()}))
 const center=new T.Box3().setFromObject(model).getCenter(new V())
 const orbit=new T.PerspectiveCamera(41,1,.12,145)
 const ortho=new T.OrthographicCamera(-9,9,9,-9,.04,100)
 const eye=new T.PerspectiveCamera(50,1,.04,40),eyeHeight=1.58
 const controls=new OrbitControls(orbit,canvas)
 const ray=new T.Raycaster(),dots=[]
 let camera=orbit,walk=false,flat=false,dirty=false,pristine=true,room=1,yaw=0,pitch=0,prev=0,helpTimer
 let destination=null
 const pointers=new Map(),keys=new Set()
 const meshToGate=new Map()
 for(const d of gates){
    d.g.traverse(o=>meshToGate.set(o,d))
    d.box.setFromObject(d.g).translate(d.from.clone().negate())
 }
 model.traverse(o=>{
   if(!o.isMesh)return
   const m=o.material
   for(const map of [m.map,m.normalMap])if(map)map.anisotropy=Math.min(gl.capabilities.getMaxAnisotropy(),16)
   if(m.transparent){m.depthWrite=false;m.forceSinglePass=true}
   o.castShadow=!m.transparent&&o.parent!==roof&&o.parent!==upper
   o.receiveShadow=!m.transparent
   if(m.name==='Desktop')o.material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,color:new T.Color(1.23,1.23,1.23)})
   if(m.name==='Light')m.emissiveIntensity=2.1
   if(o.parent!==roof&&o.parent!==upper){
     // Project a sparse set of points to fit the actual building instead of its bounding box.
     const pos=o.geometry.attributes.position
     for(let i=0;i<pos.count;i+=Math.max(1,Math.floor(pos.count/1100)))dots.push(new V().fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld))
   }
 })
 const reflect=makeMirrors(gl,scene,model,touch)
 const floorShadow=new T.Mesh(new T.PlaneGeometry(100,100),new T.ShadowMaterial({color:0x75604b,opacity:.075}))
 floorShadow.rotation.x=-PI/2;floorShadow.position.y=new T.Box3().setFromObject(model).min.y-.025
 floorShadow.receiveShadow=true;scene.add(floorShadow)
 const pale=new T.Color(1.82,1.73,1.57),bright=new T.Color(3.45,3.38,3.1)
 controls.minDistance=1.5;controls.maxDistance=66;controls.minPolarAngle=.0001;controls.maxPolarAngle=PI*.473
 controls.minZoom=.45;controls.maxZoom=12;controls.zoomToCursor=true
 controls.zoomSpeed=1.16;controls.rotateSpeed=.72;controls.panSpeed=.95
 controls.screenSpacePanning=true
 controls.addEventListener('change',redraw)
 controls.addEventListener('start',()=>{pristine=false;hideHelp()})
 function redraw(){if(!dirty){dirty=true;requestAnimationFrame(frame)}}
 function view(){eye.lookAt(eye.position.x+Math.cos(yaw)*Math.cos(pitch),eye.position.y+Math.sin(pitch),eye.position.z+Math.sin(yaw)*Math.cos(pitch))}
 function updateDoor(d){
   const g=d.g,t=d.u*d.u*(3-2*d.u)
   if(g.userData.slide)g.position.copy(d.from).addScaledVector(new V(...g.userData.slide),t)
   else g.rotation.y=g.userData.openAngle*t
   g.updateMatrixWorld(true)
   gl.shadowMap.needsUpdate=true
 }
 function frame(now){
   dirty=false
   const dt=Math.min(.06,Math.max(.008,(now-prev)/1000));prev=now
   for(const d of gates)if(d.u!==d.to){
     d.u=reduce?d.to:clamp(d.u+Math.sign(d.to-d.u)*dt*2.6,0,1);updateDoor(d)
     if(d.u!==d.to)redraw()
   }
   if(walk){
     const speed=dt*(keys.has('ShiftLeft')?2.7:1.45)
     const value=k=>+(keys.has(k))
     const a=value('KeyW')-value('KeyS')+value('ArrowUp')-value('ArrowDown'),b=value('KeyD')-value('KeyA')
     yaw+=(value('ArrowRight')-value('ArrowLeft'))*dt*1.45
     pitch=clamp(pitch+(value('KeyE')-value('KeyQ'))*dt,-1.43,1.43)
     if(a||b){destination=null;const m=speed/Math.hypot(a,b);go((a*Math.cos(yaw)-b*Math.sin(yaw))*m,(a*Math.sin(yaw)+b*Math.cos(yaw))*m)}
     if(destination){
       const x=destination.x-eye.position.x,z=destination.z-eye.position.z,dist=Math.hypot(x,z),s=Math.min(dist,speed*1.55)/dist
       if(dist<.04||!go(x*s,z*s))destination=null
     }
     if(keys.size||destination)redraw()
     view()
   }
   reflect(camera,walk,dirty)
   draw(scene,camera,dirty)
 }
 function go(dx,dz){
   const p=eye.position, count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.027))
   const startX=p.x,startZ=p.z
   for(let step=0;step<count;step++){
     const [x,z]=grid.move(p.x,p.z,dx/count,dz/count)
     let blocked=false
     for(const d of gates){
       const {g,box:b}=d, u=x-g.position.x,v=z-g.position.z
       if(u*u+v*v>2)continue
       const c=Math.cos(g.rotation.y),s=Math.sin(g.rotation.y)
       const proximity=(dx,dz)=>{
         const x=dx*c-dz*s,z=dx*s+dz*c
         return Math.hypot(Math.max(0,b.min.x-x,x-b.max.x),Math.max(0,b.min.z-z,z-b.max.z))
       }
       const distance=proximity(u,v)
       if(distance<.095&&distance<proximity(p.x-g.position.x,p.z-g.position.z)){
         if(!d.to&&g.name!=='Entry'&&!g.name.startsWith('Fit')){d.to=1;redraw()}
         blocked=true;break
       }
     }
     if(blocked)break
     p.set(x,eyeHeight,z)
   }
   return Math.hypot(p.x-startX,p.z-startZ)>.0002
 }
 // Cap the long edge field, including ultrawides. Shorter edges are
 // derived from the actual viewport, without vertical correction or warping.
 function lens(long,aspect){
    const half=Math.tan(T.MathUtils.degToRad(long/2))
    return T.MathUtils.radToDeg(2*Math.atan(half/Math.max(1,aspect)))
 }
 function shape(){
    const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight),ratio=w/h
    const dpr=Math.min(devicePixelRatio,touch?3:2.5,Math.sqrt((touch?2800000:6400000)/(w*h)),gl.capabilities.maxTextureSize/Math.max(w,h))
    if(gl.getPixelRatio()!==dpr||gl.domElement.width!==Math.floor(w*dpr)||gl.domElement.height!==Math.floor(h*dpr)){
      gl.setDrawingBufferSize(w,h,dpr)
    }
    eye.aspect=orbit.aspect=ratio
    eye.fov=lens(73+Math.min(5,12*Math.abs(Math.log2(ratio))),ratio)
    orbit.fov=lens(49+Math.min(16,19*Math.abs(Math.log2(ratio))),ratio)
    orbit.updateProjectionMatrix();eye.updateProjectionMatrix()
    if(!walk&&pristine)fit()
    else if(flat){
      const span=ortho.top-ortho.bottom
      ortho.left=-span*ratio/2;ortho.right=-ortho.left;ortho.updateProjectionMatrix()
    }
    redraw()
 }
 function fit(){
   const w=canvas.clientWidth,h=canvas.clientHeight,ratio=w/h
   const tilt=flat?.0001:ratio>.98?.535:.43, az=flat?0:ratio>.98?-.43:-.16
   camera.position.setFromSphericalCoords(30,tilt,az).add(center)
   controls.target.copy(center);camera.zoom=1;controls.update()
   camera.updateMatrixWorld(true)
   const margin=Math.min(30,w*.035,h*.042),reserve=Math.min(h*.2,100)
   const frustum=flat?1:Math.tan(orbit.fov*PI/360)
   const x=frustum*ratio*(1-2*margin/w),btm=frustum*(1-2*reserve/h),top=frustum*(1-2*margin/h)
   // Bound each point against all four planes of the perspective frustum.
   // Leave room for the small toolbar below the house.
   let hiX=-Infinity,loX=Infinity,hiY=-Infinity,loY=Infinity
   const v=new V(),inv=camera.quaternion.clone().invert()
   for(const p of dots){
     v.copy(p).sub(center).applyQuaternion(inv)
     const z=flat?0:v.z
     hiX=Math.max(hiX,v.x+x*z);loX=Math.min(loX,v.x-x*z)
     hiY=Math.max(hiY,v.y+top*z);loY=Math.min(loY,v.y-btm*z)
   }
   const distance=Math.max((hiX-loX)/(2*x),(hiY-loY)/(top+btm))*1.012
   const offset=new V((hiX+loX)/2,(hiY+loY+(btm-top)*distance)/2,0).applyQuaternion(camera.quaternion)
   controls.target.copy(center).add(offset)
   if(flat){
     ortho.left=-distance*ratio;ortho.right=-ortho.left;ortho.top=distance;ortho.bottom=-distance
     ortho.updateProjectionMatrix()
   }
   camera.position.setFromSphericalCoords(flat?30:distance,tilt,az).add(controls.target)
   controls.update();camera.updateMatrixWorld()
 }

 // Pointer lock belongs to the browser. Never reacquire it after Escape,
 // tab changes, or permission errors without another deliberate click.
 const locked=()=>document.pointerLockElement===canvas
 let resumeLook=false,pending=false,lockEpoch=0
 function stopMoving(){keys.clear();pointers.clear();destination=null}
 function release(){
   pending=false;lockEpoch++;stopMoving()
   if(locked())document.exitPointerLock()
 }
 function grab(){
   if(!walk||touch||locked()||pending||!list.hidden)return
   const epoch=++lockEpoch
   pending=true;resumeLook=false
   canvas.focus({preventScroll:true})
   const denied=()=>{
     if(!pending||epoch!==lockEpoch)return
     pending=false
     if(walk)tip('拖动环顾，点击地面或用 WASD 行走')
   }
   try{
     const r=canvas.requestPointerLock()
     r?.catch(denied)
   }catch{denied()}
 }
 document.addEventListener('pointerlockerror',()=>{
   if(!pending)return
   pending=false
   if(walk)tip('拖动环顾，点击地面或用 WASD 行走')
 })
 document.addEventListener('pointerlockchange',()=>{
   const active=locked()
   if(active&&(!pending||!walk||document.hidden)){release();return}
   pending=false
   const had=document.body.classList.contains('looking')
   document.body.classList.toggle('looking',active)
   if(active){
     resumeLook=false;canvas.focus({preventScroll:true})
     tip('移动鼠标环顾 · WASD 行走 · Esc 释放鼠标')
   }else if(had&&walk){
     stopMoving();resumeLook=true
     tip('点击画面继续漫游 · Esc 回到全屋')
   }
 })
 document.addEventListener('mousemove',e=>{
   if(!walk||!locked())return
   yaw+=e.movementX*.00235
   pitch=clamp(pitch-e.movementY*.00235,-1.47,1.47)
   redraw()
 })
 // Relative device look. The optical axis in world coordinates is independent
 // of roll. Accumulate deltas so a manual pan never snaps back to the sensor.
 let anchor,permission,watching=false,ready=false
 function calibrate(){anchor=null}
 function motion(e){
   if(!walk||document.hidden||!list.hidden||pointers.size){calibrate();return}
   if(![e.alpha,e.beta,e.gamma].every(Number.isFinite))return
   const rad=PI/180
   const f=new V(0,0,-1).applyEuler(new T.Euler(e.beta*rad,e.gamma*rad,e.alpha*rad,'ZXY'))
   const angle=screen.orientation?.angle??window.orientation??0
   const h=Math.atan2(f.x,f.y),v=Math.asin(clamp(f.z,-1,1))
   if(!ready){ready=true;tip('转动手机或拖动环顾 · 轻点地面移动')}
   if(!anchor||angle!==anchor.angle){anchor={h,v,angle};return}
   const dh=Math.atan2(Math.sin(h-anchor.h),Math.cos(h-anchor.h)),dv=v-anchor.v
   if(Math.abs(dh)>.8||Math.abs(dv)>.8){anchor={h,v,angle};return}
   if(Math.hypot(dh,dv)<.0016)return
   const a=reduce?1:.52
   anchor.h+=dh*a;anchor.v+=dv*a
   if(Math.abs(v)<1.49)yaw+=dh*a
   pitch=clamp(pitch+dv*a,-1.47,1.47)
   redraw()
 }
 function unwatch(){
   calibrate()
   if(watching)window.removeEventListener('deviceorientation',motion)
   watching=false;ready=false
 }
 async function orient(){
   calibrate()
   const sensor=window.DeviceOrientationEvent
   if(!touch||!sensor||watching||!isSecureContext)return
   try{
     if(sensor.requestPermission){
       permission??=sensor.requestPermission()
       if(await permission!=='granted')return
     }
     if(!walk||watching||document.hidden)return
     window.addEventListener('deviceorientation',motion)
     watching=true
   }catch{permission=null}
 }
 window.addEventListener('orientationchange',calibrate)
 screen.orientation?.addEventListener?.('change',calibrate)
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden){release();unwatch()}
   else if(walk&&touch&&(!window.DeviceOrientationEvent?.requestPermission||permission))orient()
 })
 function mode(active,isFlat=false){
   document.title='全屋 3D'
   walk=active;flat=isFlat;stopMoving();pristine=true;resumeLook=false
   if(!walk){release();unwatch()}
   controls.enabled=!walk;controls.enableRotate=!flat
   controls.mouseButtons.LEFT=flat?T.MOUSE.PAN:T.MOUSE.ROTATE
   controls.touches.ONE=flat?T.TOUCH.PAN:T.TOUCH.ROTATE
   camera=walk?eye:flat?ortho:orbit
   controls.object=flat?ortho:orbit
   roof.visible=upper.visible=walk;floorShadow.visible=!walk
   sun.intensity=walk?1.35:1.95;light.intensity=walk?1.17:.97;scene.environmentIntensity=walk?.355:.32
   scene.background=walk?bright:pale
   gl.shadowMap.needsUpdate=true
   for(const d of gates){
     const fit=d.g.name.startsWith('Fit')
     d.to=d.u=+(fit ? walk&&room===14&&['Fit11','Fit12'].includes(d.g.name) : d.g.name!=='Entry' && (walk||flat));updateDoor(d)
   }
   for(const [id,b] of [['#all',!walk&&!flat],['#plan',flat],['#enter',walk]])$(id).setAttribute('aria-pressed',String(b))
   $('#label').textContent=walk?rooms[room][0]:'漫游'
   $('#enter').title=walk?'回到房间初始视角':'进入室内'
   $('#enter').setAttribute('aria-label',walk?'回到'+rooms[room][0]+'初始视角':'进入室内')
   menu(false);hideHelp();shape()
 }
 function enter(i,guide=false){
   room=i;const [name,x,z,a]=rooms[i]
   eye.position.set(x,eyeHeight,z);yaw=a;pitch=rooms[i][4]??-.103;view()
   mode(true)
   if(touch){if(guide)tip('拖动环顾 · 轻点地面移动');orient()}
   else grab()
 }
 function menu(show){
   hideHelp();calibrate();if(show){release()}list.hidden=!show;chooser.setAttribute('aria-expanded',String(show))
   Array.from(list.children).forEach((b,i)=>b.setAttribute('aria-current',String(walk&&room===i)))
 }
 function hideHelp(){clearTimeout(helpTimer);help.classList.remove('show')}
 function tip(t){hideHelp();help.textContent=t;help.classList.add('show');helpTimer=setTimeout(hideHelp,3900)}
 rooms.forEach(([name],i)=>{
    const b=document.createElement('button');b.textContent=name;b.onclick=()=>{enter(i,!walk);canvas.focus({preventScroll:true})};list.append(b)
 })
 chooser.onclick=e=>{menu(list.hidden);if(!list.hidden&&e.detail===0)list.children[room].focus()}
 $('#all').onclick=()=>mode(false)
 $('#plan').onclick=()=>mode(false,true)
 $('#enter').onclick=()=>enter(room,!walk)
 document.addEventListener('pointerdown',e=>{if(!list.hidden&&!e.target.closest('aside'))menu(false)})
 function point(e){return new T.Vector2(e.clientX/canvas.clientWidth*2-1,1-e.clientY/canvas.clientHeight*2)}
 function pick(e){
   ray.setFromCamera(point(e),camera)
   let hits=[]
   model.traverseVisible(o=>{if(o.isMesh&&o.material.opacity>.25)ray.intersectObject(o,false,hits)})
   return hits[0]
 }
 let lastTap=null
 function tap(e){
   const t=performance.now(),hit=pick(e)
   if(!hit)return
   const d=meshToGate.get(hit.object)
   if(d){d.to=+!d.to;destination=null;redraw();lastTap=null;return}
   if(!walk){
     const p=hit.point
     if(lastTap&&t-lastTap.t<420&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<32){
       let n=0,best=Infinity
       rooms.forEach(([name,x,z],i)=>{let dst=Math.hypot(x-p.x,z-p.z);if(dst<best){best=dst;n=i}})
       enter(n,true);lastTap=null
     }else lastTap={t,x:e.clientX,y:e.clientY}
   }else if(hit.point.y<.12){
     destination=hit.point;redraw()
   }
 }
 const distance=()=>{const [a,b]=pointers.values();return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}
 canvas.addEventListener('pointerdown',e=>{
   if(locked()){
     if(e.button===0){hideHelp();view();eye.updateMatrixWorld();tap({clientX:canvas.clientWidth/2,clientY:canvas.clientHeight/2})}
     return
   }
   hideHelp();if(e.button!==0)return
   calibrate()
   canvas.setPointerCapture(e.pointerId)
   pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,total:0,first:performance.now()})
   if(pointers.size>1)for(const p of pointers.values())p.total=100
   destination=null
 })
 canvas.addEventListener('pointermove',e=>{
   const p=pointers.get(e.pointerId);if(!p)return
   const pinch=pointers.size===2?distance():0
   const dx=e.clientX-p.x,dy=e.clientY-p.y
   p.x=e.clientX;p.y=e.clientY;p.total+=Math.hypot(dx,dy)
   if(!walk)return
   if(pinch){
     const step=clamp((distance()-pinch)*.009,-.15,.15)
     go(step*Math.cos(yaw),step*Math.sin(yaw))
   }else{
     const speed=2*Math.tan(eye.fov*PI/360)/canvas.clientHeight
     yaw-=dx*speed;pitch=clamp(pitch+dy*speed,-1.47,1.47)
   }
   redraw()
 })
 canvas.addEventListener('pointerup',e=>{
   const p=pointers.get(e.pointerId);pointers.delete(e.pointerId)
   if(p&&p.total<7&&performance.now()-p.first<520){
     if(walk&&resumeLook&&e.pointerType==='mouse')grab()
     else tap(e)
   }
 })
 for(const k of ['pointercancel','lostpointercapture'])canvas.addEventListener(k,e=>pointers.delete(e.pointerId))
 canvas.addEventListener('wheel',e=>{
   if(!walk)return
   e.preventDefault();hideHelp()
   const step=clamp(-e.deltaY*.0026,-.16,.16);go(step*Math.cos(yaw),step*Math.sin(yaw));redraw()
 },{passive:false})
 window.addEventListener('keydown',e=>{
   if(e.metaKey||e.ctrlKey||e.altKey)return
   if(e.code==='Tab'&&locked()){release();return}
   if(e.code==='Escape'){
     if(e.repeat)return
     if(locked()||pending){release();return}
     if(!list.hidden){menu(false);chooser.focus()}else mode(false)
   }else if(e.code==='Home')mode(false)
   else if(e.code==='Digit1')mode(false)
   else if(e.code==='Digit2')mode(false,true)
   else if(e.code==='Digit3')enter(room,!walk)
   else if(walk&&list.hidden&&/^(Key[WASDQE]|ShiftLeft|Arrow(Left|Right|Up|Down))$/.test(e.code)){e.preventDefault();hideHelp();keys.add(e.code);redraw()}
   else if(!walk&&list.hidden){
     if(e.code==='Equal'||e.code==='Minus'){const factor=e.code==='Equal'?1.2:1/1.2
       if(flat){ortho.zoom=clamp(ortho.zoom*factor,controls.minZoom,controls.maxZoom);ortho.updateProjectionMatrix()}
       else orbit.position.sub(controls.target).divideScalar(factor).add(controls.target)
       pristine=false;controls.update();redraw()}
     if(e.code.startsWith('Arrow')){e.preventDefault();pristine=false
       const h=e.code==='ArrowRight'?1:e.code==='ArrowLeft'?-1:0,v=e.code==='ArrowUp'?1:e.code==='ArrowDown'?-1:0
       if(flat){const delta=new V(h*.2,0,-v*.2);controls.target.add(delta);ortho.position.add(delta)}
       else{const polar=new T.Spherical().setFromVector3(orbit.position.clone().sub(controls.target));polar.theta+=h*.08;polar.phi=clamp(polar.phi-v*.06,0,PI*.47);orbit.position.setFromSpherical(polar).add(controls.target)}
       controls.update();redraw()
     }
   }
 })
 window.addEventListener('keyup',e=>keys.delete(e.code))
 window.addEventListener('blur',()=>{calibrate();release()})
 window.addEventListener('resize',shape)
 canvas.addEventListener('webglcontextrestored',()=>location.reload())
 if(DEBUG)globalThis.testView={model,gl,enter,mode,eye,orbit,ortho,controls,scene,gates,rooms,grid,redraw}
 mode(false)
 state.hidden=true;$('aside').hidden=false;document.body.classList.add('ready')
}
