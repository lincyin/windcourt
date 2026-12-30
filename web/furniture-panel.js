import * as T from 'three'
import {categories,collection,productName,measure,spec,rad} from './catalogue.js'
import photos from './thumbs.json'
import {placementMark} from './mark.js'
const words={
 library:['家具库','Furniture'],done:['完成','Done'],room:['定位到房间','Focus room'],allRooms:['全屋','All rooms'],
 seat:['椅子','Chairs'],bag:['豆袋','Beanbags'],bedside:['床头柜','Bedside'],lamp:['落地灯','Lights'],plant:['盆栽','Plants'],
 source:['选品来源','Collection'],all:['全部','All'],selection:['Apple 选品','Apple picks'],design:['设计精选','Design picks'],ikea:['IKEA','IKEA'],home:['现有家具','At home'],
 undo:['撤销','Undo'],redo:['重做','Redo'],reset:['恢复原布局','Reset layout'],restore:['恢复','Reset'],confirm:['恢复原始布置？','Reset layout?'],
 turn:['顺时针旋转 15°','Rotate right 15°'],left:['逆时针旋转 15°','Rotate left 15°'],
 replace:['替换','Replace'],move:['移动','Move'],duplicate:['复制','Duplicate'],remove:['移除','Remove'],dismiss:['取消选择','Deselect'],
 cancel:['取消','Cancel'],plan:['平面俯视','Floor plan'],angled:['立体视图','3D view'],lighting:['切换日夜','Switch day and night'],
 guide:['拖入家具，或点选屋内的家具进行调整','Drag in a piece or select one in the room.'],
 phone:['向上拖入家具，或轻点选款后再点落位','Drag up, or tap an item and then a spot.'],
 place:['在房间里点选落点','Choose a spot in the room'],
 changed:['已替换','Replaced'],removed:['已移除，可撤销','Removed · Undo available'],
 resetDone:['已恢复原布局','Original layout restored'],notSaved:['此浏览器无法保存，刷新后将重置','Storage unavailable. Reloading will reset the layout.'],
 limit:['已达到新增上限，请先移除一件','Limit reached. Remove a new piece first.'],
 noSpace:['这里空间不足，换个位置试试','Not enough room here. Try another spot.'],
 doorSpace:['请留出开门空间','Leave room for the door.'],overlap:['这里已有家具','Another piece is in the way.'],
 surface:['这里放不稳，请选更宽的台面或地面','Choose a wider surface or the floor.'],
 clearTop:['请先移开柜上的盆栽','Move the plant on top first.'],
 howReplace:['点选下方款式来替换','Choose a replacement below.'],
 swapTitle:['替换家具','Replace'],moveTip:['拖动可移动，方向键可微调','Drag to move or nudge with arrow keys.'],
 changeRoom:['也可以切换房间再放下','Switch rooms to place it elsewhere.'],
 next:['选择下一件家具','Select next item'],dragHelp:['按 Tab 或点选商品，按回车放置。按方向键移动，按 R 旋转，Delete 移除。','Select a product, press Enter to place, then use arrow keys to move, R to turn and Delete to remove.'],
 local:['布局仅保存在当前浏览器','Layout saved in this browser only']
}
const path={
 seat:'M5 10V6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4M6 18v3m12-3v3M7 13h10v-2a2.4 2.4 0 0 1 4.8 0v4a3 3 0 0 1-3 3H5.2a3 3 0 0 1-3-3v-4A2.4 2.4 0 0 1 7 11Z',
 bag:'M3 15c1-3 5-3 7-5s3-6 6-6c4 0 6 9 5 12-.8 3-5 4-10 4s-9-2-8-5Zm3-3c4 .5 7 3 7 7m3-15c-1 4-1 8 3 14',
 bedside:'M4 5h16v13H4ZM3 5h18M6 18v3m12-3v3M4 12h16M11 8.5h2M11 15h2',
 lamp:'m8 3-3 8h14l-3-8ZM12 11v10m-4 0h8m0-10v4',
 plant:'M8 15h9l-1 6H9ZM12.5 15C12 9 8 7 4 7c0 4 3 6 8 6M13 10c0-5 3-7 8-7 0 5-3 8-8 8',
 down:'m5 9 7 7 7-7',undo:'M4 11h10a6 6 0 0 1 6 6v1M10 5l-6 6 6 6',
 redo:'M20 11H10a6 6 0 0 0-6 6v1M14 5l6 6-6 6',
 reset:'M4 10a8.2 8.2 0 1 1 .7 6m-.9-11V10h5M12 8v5l3 1',
 plan:'M3 14V3h18v18h-7m-5 0H3v-3m0-8h7v4m0 4v4m5-18v4',
 angled:'m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10',
 turn:'M20 9A8.4 8.4 0 1 0 20 15M20 4v5h-5',
 left:'M4 9A8.4 8.4 0 1 1 4 15M4 4v5h5',
 move:'M2 12h20M12 2v20M5 9l-3 3 3 3m4 4 3 3 3-3M9 5l3-3 3 3m4 4 3 3-3 3',
 replace:'M3 8h17l-4-4M21 16H4l4 4',
 duplicate:'M9 9h12v12H9ZM6 15H3V3h12v3m0 6v6m-3-3h6',
 remove:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
 dismiss:'m6 6 12 12M18 6 6 18'
}
const icon=key=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+path[key]+'"/></svg>'
const btn=(key,glyph=true,label=false)=>'<button type="button" id="f-'+key+'" data-tool="'+key+'">'+(glyph?icon(key):'')+(label?'<span class="caption"></span>':'')+'</button>'
const rule='<span aria-hidden="true" class="f-divider"></span>'
const modes=['all','ikea','selection','design','home']
const frame={
  1:[2.15,-2.29,4.7,4.05,-.26],2:[5.4,-2.58,3.6,4.8,.28],3:[1.83,.22,5.18,3.48,-.25],
  4:[-.98,-1.48,3.8,3.8,-.2],5:[-3.67,-1.63,3.54,3.19,.19],6:[-4.36,-4.55,4.52,4.15,.31],
  7:[-3.67,.47,3.48,2.68,.04],8:[-2.52,2.83,4.72,3.65,.27],10:[3.39,4.83,5.62,3.86,2.98],
  11:[-1.32,5.19,2.98,2.67,.1],12:[-2.22,-4.43,3.1,2.49,.12],14:[2.56,2.57,3.88,2.49,.15],
  0:[-.59,-3.96,3.86,2.71,.22],9:[.25,3.4,3.31,4.68,.23],13:[.8,5.01,2.55,2.32,.16],
  '-1':[.11,0,16,14.6,-.27]
}
export function furniturePanel({furniture:f,scene,canvas,controls,onChange,roomName,rooms,camera,open,close,switchView,redraw,requestMotion,invalidated,pick}){
 const id=key=>document.getElementById('f-'+key)
 const panel=document.createElement('section'),button=document.getElementById('furnish')
 panel.id='arrange';panel.hidden=true
 panel.innerHTML=`
   <div class="f-pane" id="library">
     <header><h2 id="f-title"></h2>
        <label id="f-source"><span></span>${icon('down')}<select id="f-filter"></select></label>
        <button id="f-done" class="primary"></button>
     </header>
     <div id="f-types" role="group">${categories.map(key=>btn(key,true,true)).join('')}</div>
     <div id="f-list" role="group"></div>
     <div id="f-note"><span></span></div>
   </div>
   <div id="f-over"><div id="f-location" class="f-pane">
     <label><span id="f-place-label"></span>${icon('down')}<select id="f-where"></select></label>
     ${btn('plan')}${btn('lighting',false)}${rule}${btn('undo')}${btn('redo')}${btn('reset')}
   </div></div>
   <div id="f-bounds">
     <div class="f-pane" id="f-tools">
       <div id="f-selected"><span><b></b><small></small></span></div>
       ${btn('move')}${btn('left')}${btn('turn')}${rule}${btn('replace',true,true)}${btn('duplicate')}${btn('remove')}${rule}${btn('dismiss')}
     </div>
     <div class="f-pane" id="f-confirm" hidden><strong></strong><button id="f-cancel"></button><button id="f-restore" class="primary"></button></div>
     <div id="f-message" hidden role="status"></div>
   </div><span class="sr" id="f-keyboard"></span>`
 document.body.append(panel)
 const types=id('types'),list=id('list'),tools=id('tools'),notice=id('message'),note=id('note'),confirmation=id('confirm')
 const filter=id('filter'),where=id('where'),bounds=id('bounds')
 const ray=new T.Raycaster(),coord=new T.Vector2(),marker=placementMark(scene)
 let selected=null,pending=null,drag=null,room=1,category='seat',source='all',replace=false,plan=false,toastTimer
 let chinese=false
 const text=key=>words[key][chinese?0:1],name=item=>productName(item,chinese)
 const current=()=>f.get(selected)
 const home=new Set([...f.originals.values()].map(p=>p.sku))
 const included=(item,scope)=>scope==='all'||(scope==='home'?home.has(item.sku):item.source===scope)
 const compact=()=>matchMedia('(max-width:720px)').matches
 const cards=()=>collection.filter(item=>item.category===category&&included(item,source))
 const empty=()=>!current()&&!pending&&!replace
 const valid=key=>!key||key==='notSaved'
 function message(key,warning=false,timeout=2200){
   clearTimeout(toastTimer)
   notice.hidden=!key
   notice.classList.toggle('error',warning)
   if(!key)return
   notice.textContent=text(key)
   if(timeout)toastTimer=setTimeout(()=>{notice.hidden=true},timeout)
 }
 function controlsState(){
   const row=current(),info=row&&spec(row)
   id('undo').disabled=!f.history.undoable
   id('redo').disabled=!f.history.redoable
   id('reset').disabled=!f.history.dirty
   tools.hidden=(!row&&!pending)||!confirmation.hidden
   for(const child of tools.children)child.hidden=!!pending&&child!==id('dismiss')
   if(row&&!pending){
     const box=id('selected')
     box.querySelector('b').textContent=name(info)
     box.querySelector('small').textContent=measure(info)
     box.title=info.brand+' · '+name(info)
   }
   id('replace').setAttribute('aria-pressed',String(replace))
   for(const card of list.children)card.setAttribute('aria-pressed',String(card.dataset.sku===(pending?.sku||row?.sku)))
   for(const b of types.children)b.setAttribute('aria-pressed',String(b.dataset.tool===category))
   note.firstElementChild.textContent=text(pending?'place':replace?'howReplace':row?'moveTip':'guide')
   id('title').textContent=text(replace?'swapTitle':'library')
   id('done').textContent=text('done')
   document.body.classList.toggle('placing',!!pending)
   if(!drag)marker.show(row)
   redraw()
 }
 function setText(b,key){
   b.setAttribute('aria-label',text(key));b.title=text(key)
   const span=b.querySelector('.caption')
   if(span)span.textContent=text(key)
 }
 function drawList(){
   const choices=modes.filter(k=>collection.some(item=>item.category===category&&included(item,k)))
   if(!choices.includes(source))source='all'
   filter.replaceChildren(...choices.map(k=>new Option(text(k),k)))
   filter.value=source
   filter.previousElementSibling.previousElementSibling.textContent=text(source)
   const rows=cards()
   list.setAttribute('aria-label',text(category))
   list.replaceChildren(...rows.map(item=>{
     const card=document.createElement('button'),image=new Image()
     card.type='button'
     card.dataset.sku=item.sku
     image.alt='';image.draggable=false;image.src=photos[item.sku]
     card.append(image)
     for(const [css,value] of [['brand',item.brand],['name',name(item)],['size',measure(item)]]){
       const span=document.createElement('span')
       span.className='f-'+css;span.textContent=value;card.append(span)
     }
     card.title=[item.brand,item.model||name(item),measure(item)].join(' · ')
     card.setAttribute('aria-label',card.title)
     return card
   }))
   list.scrollTop=list.scrollLeft=0
   controlsState()
 }
 function roomText(){
   where.value=room
   id('place-label').textContent=room<0?text('allRooms'):roomName(room)
   id('plan').innerHTML=icon(plan?'angled':'plan')
   setText(id('plan'),plan?'angled':'plan')
 }
 onChange(()=>{
   chinese=document.documentElement.lang.startsWith('zh')
   panel.setAttribute('aria-label',text('library'))
   types.setAttribute('aria-label',text('library'))
   filter.setAttribute('aria-label',text('source'))
   where.setAttribute('aria-label',text('room'))
   id('keyboard').textContent=text('dragHelp')
   id('confirm').querySelector('strong').textContent=text('confirm')
   note.title=text('local')
   id('cancel').textContent=text('cancel');id('restore').textContent=text('restore')
   where.replaceChildren(new Option(text('allRooms'),-1),...rooms.map((_,i)=>new Option(roomName(i),i)))
   for(const b of panel.querySelectorAll('[data-tool]'))setText(b,b.dataset.tool)
   roomText()
   if(!panel.hidden)drawList()
 })
 function focus(next=room){
   room=next
   const [x,z,width,depth,bearing]=frame[room]
   const cam=camera(),w=canvas.clientWidth,h=canvas.clientHeight,b=bounds.getBoundingClientRect()
   const span=Math.max(width*w/Math.max(b.width-16,140)/(w/h),depth*h/Math.max(b.height-45,120))
   const offsetX=(w-b.left-b.right)/2,offsetY=(h-b.top-b.bottom)/2-6
   controls.target.set(x,.37,z)
   if(plan){
     cam.left=-span*w/h/2;cam.right=-cam.left;cam.top=span/2;cam.bottom=-cam.top
   }
   const range=plan?29:span*.5/Math.tan(cam.fov*Math.PI/360)
   cam.position.setFromSphericalCoords(range,plan?.0001:room===-1?.26:.415,plan?0:bearing).add(controls.target)
   cam.zoom=1;cam.setViewOffset(w,h,offsetX,offsetY,w,h)
   cam.updateProjectionMatrix()
   controls.update();cam.updateMatrixWorld(true)
   roomText();redraw()
 }
 function endDrag(){
   if(!drag)return
   const saved=drag
   drag=null
   document.body.classList.remove('holding')
   if(saved.element.hasPointerCapture(saved.id))saved.element.releasePointerCapture(saved.id)
   f.cancel()
   marker.show(current())
   if(saved.moving)invalidated()
   else redraw()
 }
 function clear(){
   endDrag()
   selected=pending=null;replace=false
   confirmation.hidden=true;message(null)
   controlsState()
 }
 function select(value,change=false){
   clear()
   selected=value;replace=change
   const row=current()
   if(!row)return
   const item=spec(row)
   if(category!==item.category||!included(item,source)||change){
     category=item.category
     if(!included(item,source))source='all'
     drawList()
   }else controlsState()
   if(change&&compact())message('howReplace')
   if(!change){
     const active=list.querySelector('[aria-pressed=true]')
     active?.scrollIntoView({block:'nearest',inline:'nearest'})
   }
 }
 function choose(which){
   if(drag)endDrag()
   if(category!==which){
     if(replace||pending)clear()
     category=which
   }
   drawList()
 }
 function enter(){
   if(!panel.hidden)return
   room=open()
   panel.hidden=false
   document.body.classList.add('arranging')
   button.setAttribute('aria-expanded','true')
   canvas.setAttribute('aria-describedby','f-keyboard')
   plan=false;clear();drawList();focus()
   if(compact())message('phone',false,3400)
 }
 function leave(){
   if(panel.hidden)return
   clear()
   button.setAttribute('aria-expanded','false')
   panel.hidden=true
   canvas.removeAttribute('aria-describedby')
   document.body.classList.remove('arranging')
   close()
   button.focus({preventScroll:true})
 }
 function togglePlan(){
   endDrag()
   plan=!plan
   // Use the same target and viewing scale across projection changes.
   const target=controls.target.clone(),cam=camera(),zoom=cam.zoom
   const d=plan?cam.position.distanceTo(target)*2*Math.tan(cam.fov*Math.PI/360):(cam.top-cam.bottom)/zoom
   const view={...cam.view}
   switchView(plan)
   const next=camera()
   controls.target.copy(target)
   if(plan){
     next.left=-d*(canvas.clientWidth/canvas.clientHeight)/2;next.right=-next.left
     next.top=d/2;next.bottom=-next.top
   }
   const r=plan?29:d*.5/Math.tan(next.fov*Math.PI/360)
   next.position.setFromSphericalCoords(r,plan?.0001:.415,plan?0:frame[room][4]).add(target)
   next.setViewOffset(view.fullWidth,view.fullHeight,view.offsetX,view.offsetY,view.width,view.height)
   next.zoom=1;next.updateProjectionMatrix()
   controls.update();roomText();redraw()
 }
 function finish(result,who,feedback){
   if(!valid(result)){message(result,true);return false}
   if(who&&f.get(who))select(who)
   else clear()
   if(result||feedback)message(result||feedback,!!result)
   return true
 }
 function arm(row){
   if(!row){message('limit',true);return}
   endDrag();clear()
   pending=row
   controlsState()
   message('place',false,0)
 }
 function angle(){
   if(plan)return 0
   return Math.round(controls.getAzimuthalAngle()/rad/15)*15+180
 }
 function pickCard(sku){
   if(replace&&current()){
     finish(f.replace(selected,sku),selected,'changed')
     return
   }
   if(pending?.sku===sku&&!f.get(pending.id)){clear();return}
   arm(f.item(sku,angle()))
 }
 function rotate(delta){
   if(current())finish(f.rotate(selected,delta),selected)
 }
 function remove(){
   if(current())finish(f.remove(selected),null,'removed')
 }
 function undo(redo){
   endDrag()
   const result=redo?f.history.redo():f.history.undo()
   finish(result,selected)
 }
 function openReset(){
   clear();confirmation.hidden=false;controlsState();id('cancel').focus({preventScroll:true})
 }
 id('done').onclick=leave;button.onclick=enter
 id('dismiss').onclick=clear
 id('plan').onclick=togglePlan
 const night=document.getElementById('night')
 id('lighting').innerHTML=night.innerHTML
 id('lighting').onclick=()=>night.click()
 id('undo').onclick=()=>undo(false);id('redo').onclick=()=>undo(true)
 id('reset').onclick=openReset
 id('cancel').onclick=clear
 id('restore').onclick=()=>finish(f.history.reset(),null,'resetDone')
 id('move').onclick=()=>arm(current())
 id('left').onclick=()=>rotate(15);id('turn').onclick=()=>rotate(-15)
 id('duplicate').onclick=()=>{const p=current();if(p)arm(f.item(p.sku,p.a))}
 id('replace').onclick=()=>select(selected,!replace)
 id('remove').onclick=remove
 types.onclick=e=>{const b=e.target.closest('button');if(b)choose(b.dataset.tool)}
 filter.onchange=()=>{source=filter.value;drawList()}
 where.onchange=()=>{
   const next=+where.value
   if(current()&&!replace)arm(current())
   focus(next)
 }
 function aim(e){
   coord.set(e.clientX*2/canvas.clientWidth-1,1-e.clientY*2/canvas.clientHeight)
   camera().updateMatrixWorld()
   ray.setFromCamera(coord,camera())
 }
 function pieceAt(e){
   // Share the walkthrough's ray test. A shelf, wall or closed door in
   // front must also block selection in arrangement mode.
   return f.objects.get(pick(e,true)?.object)?.p
 }
 function intersect(y,offset){
   const {origin:a,direction:b}=ray.ray
   if(b.y>=-.0001)return
   const t=(y-a.y)/b.y
   if(t<0)return
   return {x:a.x+b.x*t+(offset?.x||0),z:a.z+b.z*t+(offset?.z||0)}
 }
 function drop(e,row,offset,tolerance){
   aim(e)
   return f.drop(row,y=>intersect(y,offset),tolerance)
 }
 function start(e,row,card){
   if(drag||!row||!e.isPrimary||e.button!==0)return
   let offset
   if(!card&&!pending){
     aim(e)
     const p=intersect(row.y)
     if(p)offset={x:row.x-p.x,z:row.z-p.z}
   }
   const element=card||canvas
   drag={element,id:e.pointerId,row,card:!!card,offset,startX:e.clientX,startY:e.clientY,moving:false}
   element.setPointerCapture(e.pointerId)
   if(!card){e.preventDefault();canvas.focus({preventScroll:true})}
   e.stopImmediatePropagation()
 }
 const overCanvas=e=>document.elementFromPoint(e.clientX,e.clientY)===canvas
 let blank=null,raf=0,suppressClick=false
 function track(e){
   if(!drag||!drag.moving)return
   if(!overCanvas(e)){
     f.cancel();marker.show(current());redraw()
     return
   }
   const hit=drop(e,drag.row,drag.offset)
   if(hit.p){
     f.preview(hit.p)
     marker.show(hit.p,!!hit.error)
   }else{f.cancel();marker.show(null)}
   requestMotion()
 }
 function move(e){
   if(!drag||e.pointerId!==drag.id)return
   if(!drag.moving){
     const dx=Math.abs(e.clientX-drag.startX),dy=Math.abs(e.clientY-drag.startY)
     if(dx+dy<(e.pointerType==='touch'?9:4))return
     if(drag.card&&e.pointerType==='touch'&&(compact()?dy<dx:dx<dy))return
     drag.moving=true
     document.body.classList.add('holding')
     message(null)
   }
   e.stopImmediatePropagation()
   if(e.cancelable)e.preventDefault()
   cancelAnimationFrame(raf)
   raf=requestAnimationFrame(()=>track(e))
 }
 function finishDrag(e){
   if(!drag||e.pointerId!==drag.id)return
   e.stopImmediatePropagation()
   cancelAnimationFrame(raf)
   const {moving,row,offset,card}=drag
   const outside=!overCanvas(e)
   endDrag()
   if(card){
     suppressClick=true
     setTimeout(()=>{suppressClick=false},100)
   }
   if(!moving){
     if(card)pickCard(row.sku)
     else if(!pending)select(row.id)
     else if(!outside)place(e,row)
     return
   }
   if(outside){controlsState();return}
   place(e,row,offset)
 }
 function place(e,row,offset,limit=.14){
   const hit=drop(e,row,offset,limit)
   if(!hit.error&&hit.p)finish(f.update(hit.p,0),hit.p.id)
   else message(hit.error||'noSpace',true)
 }
 list.addEventListener('click',e=>{
   const b=e.target.closest('[data-sku]')
   if(!b||suppressClick&&e.detail)return
   pickCard(b.dataset.sku)
   if(!e.detail&&pending)canvas.focus({preventScroll:true})
 })
 list.addEventListener('pointerdown',e=>{
   const b=e.target.closest('[data-sku]')
   if(!b||e.button!==0||!e.isPrimary)return
   const sku=b.dataset.sku
   const p=replace&&current()?{...current(),sku}:f.item(sku,angle())
   if(!p){message('limit',true);return}
   start(e,p,b)
 })
 canvas.addEventListener('pointerdown',e=>{
   if(panel.hidden||e.button!==0)return
   if(!e.isPrimary){blank=null;endDrag();return}
   if(!confirmation.hidden){clear();e.stopImmediatePropagation();return}
   const p=pending||pieceAt(e)
   if(p){start(e,p);return}
   blank={x:e.clientX,y:e.clientY,id:e.pointerId}
 },true)
 window.addEventListener('pointermove',move,{capture:true,passive:false})
 window.addEventListener('pointerup',e=>{
   if(panel.hidden)return
   finishDrag(e)
   if(blank?.id===e.pointerId){
     if(Math.hypot(e.clientX-blank.x,e.clientY-blank.y)<5)clear()
     blank=null
   }
 },true)
 for(const type of ['pointercancel','lostpointercapture'])window.addEventListener(type,e=>{
   if(drag?.id===e.pointerId)endDrag()
   if(e.pointerId===blank?.id)blank=null
 },true)
 window.addEventListener('blur',endDrag)
 window.addEventListener('resize',()=>{if(!panel.hidden){endDrag();focus()}})
 function centerPlace(){
   const b=bounds.getBoundingClientRect()
   place({clientX:b.x+b.width/2,clientY:b.y+b.height/2},pending,null,1.8)
 }
 function cycle(step){
   const candidates=[]
   for(const row of f.history.rows){
     const v=new T.Vector3(row.x,row.y+spec(row).height*.0004,row.z).project(camera())
     const b=bounds.getBoundingClientRect(),x=(v.x+1)*canvas.clientWidth/2,y=(1-v.y)*canvas.clientHeight/2
     if(v.z<1&&x>b.left&&x<b.right&&y>b.top&&y<b.bottom)candidates.push(row)
   }
   if(!candidates.length)return
   const i=candidates.indexOf(current())
   select(candidates[(i+step+candidates.length)%candidates.length].id)
   message('moveTip')
 }
 window.addEventListener('keydown',e=>{
   if(e.defaultPrevented||e.altKey||e.isComposing||e.target.matches?.('input,textarea,[contenteditable]'))return
   const ctrl=e.metaKey||e.ctrlKey
   if(panel.hidden){
     if(e.code==='KeyB'&&!ctrl&&!e.repeat&&!document.pointerLockElement&&document.body.classList.contains('ready')&&!e.target.matches?.('select')){
       e.preventDefault();enter();id('done').focus({preventScroll:true})
     }
     return
   }
   if(e.target.matches?.('select')&&e.code!=='Escape')return
   const arrows={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}
   if(e.code==='Escape'&&!e.repeat){
     if(!empty()||drag||!confirmation.hidden)clear()
     else leave()
   }else if(ctrl&&e.code==='KeyZ')undo(e.shiftKey)
   else if(ctrl&&e.code==='KeyY')undo(true)
   else if(ctrl)return
   else if(e.code==='Enter'&&pending&&e.target===canvas)centerPlace()
   else if(e.code==='Home')focus(-1)
   else if(e.code==='BracketRight'||e.code==='BracketLeft')cycle(e.code==='BracketRight'?1:-1)
   else if(!current())return
   else if(e.code==='KeyR')rotate(e.shiftKey?15:-15)
   else if(e.code==='Delete'||e.code==='Backspace')remove()
   else if(arrows[e.code]){
     const [x,z]=arrows[e.code],d=e.shiftKey?.1:.025,a=controls.getAzimuthalAngle()
     finish(f.nudge(selected,d*(x*Math.cos(a)+z*Math.sin(a)),d*(z*Math.cos(a)-x*Math.sin(a))),selected)
   }else return
   e.preventDefault();e.stopImmediatePropagation()
 },true)
 return {get opened(){return !panel.hidden},get selected(){return selected},get pending(){return pending},
   enter,leave,select,focus,overview:()=>focus(-1),pieceAt,drop}
}
