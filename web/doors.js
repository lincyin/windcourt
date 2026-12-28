import {Vector3, Matrix4, Ray, MathUtils} from 'three'

// Project the moving panel itself, not a fixed doorway. A scene hit test
// prevents a neighbouring room's prompt from leaking through a wall.
export function createDoorPrompt({canvas,eye,gates,meshToGate,pick,activate,label}){
 const button=document.querySelector('#doorAction'),text=button.querySelector('span')
 const inv=new Matrix4(),forward=new Vector3(),probe=new Vector3(),local=new Vector3()
 const sight=new Ray(),ray=new Ray(),center=new Vector3(),ext=new Vector3()
 let focus=null,checked=-Infinity,timer
 const hide=()=>{
   if(!focus)return
   if(document.activeElement===button)canvas.focus({preventScroll:true})
   button.hidden=true;focus=null
 }
 function clear(){
   clearTimeout(timer);timer=undefined;checked=-Infinity;hide()
 }
 // Measure on label changes only. Keep longer prompts inside the viewport.
 function relabel(){
   if(!focus)return
   text.textContent=label(focus)
   button.style.setProperty('--edge',(Math.ceil(button.offsetWidth/2)+8)+'px')
 }
 function trigger(){
   if(!focus||button.hidden)return false
   activate(focus)
   relabel()
   checked=-Infinity
   return true
 }
 button.addEventListener('click',trigger)

 function check(){
   timer=undefined
   if(document.hidden){clear();return}
   checked=performance.now()
   eye.updateMatrixWorld()
   eye.getWorldDirection(forward)
   sight.set(eye.position,forward)
   const w=canvas.clientWidth,h=canvas.clientHeight
   const candidates=[]
   for(const d of gates){
     const {box,g}=d
     if(!g.visible||box.isEmpty())continue
     inv.copy(g.matrixWorld).invert()
     local.copy(eye.position).applyMatrix4(inv)
     box.clampPoint(local,probe).applyMatrix4(g.matrixWorld)
     const distance=eye.position.distanceTo(probe)
     if(distance>(d.reach??1.7)+(d===focus ? .12 : 0))continue
     // A centred hit always wins, including very close and edge-on views.
     if(ray.copy(sight).applyMatrix4(inv).intersectBox(box,probe)){
       candidates.push({d,x:0,y:0,score:-1+distance*.1})
       continue
     }
     box.getCenter(center);box.getSize(ext)
     const axis=ext.x>=ext.z?'x':'z'
     let best=null
     for(const offset of [0,-.38,.38]){
       probe.copy(center);probe[axis]+=ext[axis]*offset
       probe.applyMatrix4(g.matrixWorld)
       const depth=Math.hypot(probe.x-eye.position.x,probe.z-eye.position.z)
       probe.y=eye.position.y+depth*forward.y/Math.max(.08,Math.hypot(forward.x,forward.z))
       probe.applyMatrix4(inv)
       probe.y=MathUtils.clamp(probe.y,box.min.y+ext.y*.05,box.max.y-ext.y*.05)
       probe.applyMatrix4(g.matrixWorld).project(eye)
       const {x,y,z}=probe
       if(z< -1||z>1||Math.abs(x)>.97||Math.abs(y)>.95)continue
       const score=Math.hypot(x,y)+distance*.16-(d===focus ? .12 : 0)
       if(!best||score<best.score)best={d,x,y,score}
     }
     if(best)candidates.push(best)
   }
   candidates.sort((a,b)=>a.score-b.score)
   for(const {d,x,y} of candidates.slice(0,3)){
     const clientX=(1+x)*w/2,clientY=(1-y)*h/2
     const hit=pick({clientX,clientY})
     if(meshToGate.get(hit?.object)!==d)continue
     const next=label(d)
     if(focus!==d||text.textContent!==next){
       focus=d
       button.hidden=false
       relabel()
     }
     // Offset the button from the reticle. Keep the user's aim visible.
     button.style.left='clamp(var(--edge),'+Math.round(clientX)+'px,calc(100% - var(--edge)))'
     button.style.top='clamp(48px,'+Math.round(clientY+Math.min(58,h*.105))+'px,calc(100% - var(--base) - 92px))'
     button.hidden=false
     return
   }
   hide()
 }
 function update(now,enabled){
   if(!enabled){clear();return}
   // Cap visibility tests while moving and also check the final resting view.
   const remain=72-(now-checked)
   if(remain<=0){clearTimeout(timer);check()}
   else timer??=setTimeout(check,remain)
 }
 return {update,clear,trigger,relabel}
}
