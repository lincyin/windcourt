import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {spillLight} from './portable.js'
import {ambient} from './light.js'
import {motionBudget} from './sampling.js'
import {neighbourhood} from './neighborhood.js'
import {homeward} from './return.js'
import {destination,nextSite} from './destinations.js'
import {placeCamera} from './places.js'
import site from './site.json'

const $=s=>document.querySelector(s)
export function configure(controls){
 Object.assign(controls,{minDistance:1.5,maxDistance:3650,minPolarAngle:.0001,maxPolarAngle:Math.PI*.473,
   minZoom:.45,maxZoom:12,zoomToCursor:true,zoomSpeed:1.16,rotateSpeed:.72,panSpeed:.95,screenSpacePanning:true})
}
export function lens(long,aspect){
 const half=Math.tan(T.MathUtils.degToRad(long/2))
 return T.MathUtils.radToDeg(2*Math.atan(half/Math.max(1,aspect)))
}
export function resizeView(gl,orbit,touch){
 const canvas=gl.domElement
 const maxBufferEdge=Math.min(gl.capabilities.maxTextureSize,gl.getContext().getParameter(gl.getContext().MAX_RENDERBUFFER_SIZE))
 const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight),ratio=w/h
 const dpr=Math.min(devicePixelRatio,touch?3:2.5,Math.sqrt((touch?2800000:6400000)/(w*h)),maxBufferEdge/Math.max(w,h))
 if(gl.getPixelRatio()!==dpr||canvas.width!==Math.floor(w*dpr)||canvas.height!==Math.floor(h*dpr)){
   gl.setDrawingBufferSize(w,h,dpr)
   gl.setViewport(0,0,canvas.width/dpr,canvas.height/dpr)
 }
 orbit.aspect=ratio
 orbit.fov=lens(49+Math.min(16,19*Math.abs(Math.log2(ratio))),ratio)
 orbit.updateProjectionMatrix()
 return ratio
}
export function bookmark(place){
 const hash=place?'#'+place.key:''
 if(location.hash===hash)return
 const url=new URL(location.href)
 url.hash=hash
 try{history.replaceState(null,'',url.href)}catch{}
}

// A landmark link does not require a furnished interior. Keep the same
// WebGL context, buffers, lighting and tile cache on the way back home.
export async function openDistrict({place,canvas,context,touch,reduce,ui,compass,book,screenMode,show,dark}){
 await MeshoptDecoder.ready
 const gl=new T.WebGLRenderer({canvas,context,alpha:true})
 gl.toneMapping=T.ACESFilmicToneMapping;gl.toneMappingExposure=.99
 const scene=new T.Scene(),shadowPhase={value:0},nav={}
 const spill=spillLight(nav,!gl.extensions.has('EXT_color_buffer_float'))
 const draw=ambient(gl,touch,shadowPhase,spill)
 const bus={redraw}
 const orbit=new T.PerspectiveCamera(41,1,.12,38000)
 const controls=new OrbitControls(orbit,canvas)
 configure(controls)
 const day=new T.Color(.759,1.016,1.274),night=new T.Color(.023,.048,.10)
 const signal=new AbortController()
 const on=(obj,type,fn)=>obj.addEventListener(type,fn,{signal:signal.signal})
 let queue=0,steady=0,stable=false,alive=true,first=true,previous=0,until=0,pass=0
 let active,framed=true,resolve
 const loaded=new Promise(r=>{resolve=r})
 const district=neighbourhood(scene,new T.Scene(),touch,site,null,gl,()=>bus.redraw())
 const returning=homeward(controls,redraw)
 const quality=motionBudget()
 function redraw(){
   if(!alive)return
   stable=false;pass=0
   if(!queue)queue=requestAnimationFrame(frame)
 }
 function shape(){
   returning.stop()
   resizeView(gl,orbit,touch)
   if(framed)placeCamera(orbit,controls,active)
   redraw()
 }
 function visit(p,instant=false){
   book.close();active=p;framed=true
   const key=p.parent||p.key
   book.current(key)
   district.map.aim({...p,key})
   returning.begin(()=>placeCamera(orbit,controls,p),instant||reduce)
   bookmark(p);redraw()
 }
 function resume(mode='center'){
   if(!alive)return
   alive=false;signal.abort();controls.dispose()
   cancelAnimationFrame(queue);clearTimeout(steady)
   book.close();book.current(null);bookmark(null);district.map.aim(null)
   ui.visit=ui.resize=ui.opening=bus.redraw=()=>{}
   resolve({gl,scene,shadowPhase,spill,nav,draw,bus,district,eye:orbit.position,target:controls.target,mode})
 }
 function frame(now){
   queue=0
   if(!alive||document.hidden)return
   if(pass){
     draw(scene,orbit,false,pass)
   }else{
     returning.step(now)
     const moving=returning.active||now<until
     const d=orbit.position.distanceTo(controls.target)
     if(!returning.active&&orbit.position.length()<60&&controls.target.length()<75)return resume()
     const near=Math.min(42,Math.max(.12,(d-315)*.016))
     if(near!==orbit.near){orbit.near=near;orbit.updateProjectionMatrix()}
     orbit.updateMatrixWorld()
     compass(orbit)
     const evening=dark()
     district.update(orbit,false,false,evening,d,23,controls.target.length(),controls.target,false,returning.active)
     scene.background=evening?night:day
     draw(scene,orbit,moving,0,quality(moving,now-previous))
     previous=now
     if(first){first=false;show()}
     if(moving||queue)return
   }
   if(pass+1<(draw.samples||1)){pass++;queue=requestAnimationFrame(frame)}
   else stable=true
 }
 controls.addEventListener('start',()=>{
   returning.stop();district.map.aim(null);framed=false
 })
 controls.addEventListener('change',()=>{
   const dy=Math.max(site.grade+.8-controls.target.y,site.grade+1.1-orbit.position.y)
   if(dy>0){controls.target.y+=dy;orbit.position.y+=dy}
   if(!first){
     until=performance.now()+110
     clearTimeout(steady);steady=setTimeout(redraw,130)
   }
   redraw()
 })
 ui.visit=visit;ui.resize=shape;ui.redraw=redraw
 on(window,'resize',shape)
 on(document,'visibilitychange',redraw)
 on(window,'hashchange',()=>{const p=destination();if(p)visit(p);else resume()})
 on(window,'keydown',e=>{
   if(e.defaultPrevented||e.repeat||e.altKey||e.metaKey||e.ctrlKey||e.isComposing)return
   if(e.code==='Home'){e.preventDefault();resume()}
   if(e.shiftKey&&e.code==='KeyF'){e.preventDefault();screenMode.toggle()}
 })
 for(const id of ['all','plan','enter','recenter','compass'])on($('#'+id),'click',()=>resume(id))
 let tap=null
 on(canvas,'pointerdown',e=>{tap=e.isPrimary&&e.button===0?[e.clientX,e.clientY]:null})
 on(canvas,'pointercancel',()=>{tap=null})
 on(canvas,'pointerup',e=>{
   const down=tap;tap=null
   if(!down||!e.isPrimary||Math.hypot(e.clientX-down[0],e.clientY-down[1])>5)return
   const ray=new T.Raycaster()
   ray.setFromCamera({x:2*e.clientX/canvas.clientWidth-1,y:1-2*e.clientY/canvas.clientHeight},orbit)
   const p=nextSite(district.map.pick(ray),active)
   if(p)visit(p)
 })
 if(DEBUG)globalThis.testView={cityOnly:true,scene,gl,district,orbit,controls,redraw,returning,
   report:()=>({done:stable,aa:draw.stats,pass:pass+1,draws:gl.info.render.frame})}
 resizeView(gl,orbit,touch)
 visit(place,true)
 return loaded
}
