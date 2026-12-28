// Only the binary scene contains the zone boundaries, lamp names and wiring.
export function lightingPanel({rooms,lighting,zones,t,onChange,roomName,lightName,location,openPanel,targetsLamp,redraw}){
 const get=id=>document.getElementById(id)
 const panel=get('panel'),button=get('lights'),label=get('zone'),pick=get('pick-zone'),on=get('group-on'),off=get('group-toggle'),body=get('switch-list')
 const values=new Float32Array(128), key='lighting.circuits.1.'
 const patches=[new Float32Array(128),new Float32Array(128)]
 const ids=lighting.rooms.flat().map(([k])=>k)
 let mode=0,space=1
 for(const i of [0,1]){
   const preset=patches[i]
   for(const id of i?ids:lighting.day)preset[id]=1
   try{
     const saved=localStorage.getItem(key+i)
     if(/^[01]{128}$/.test(saved))for(const id of ids)preset[id]=+saved[id]
   }catch{}
 }
 function paint(){
   const lamps=lighting.rooms[space]
   let count=0
   for(const [i,[id]] of lamps.entries()){
     body.children[i].setAttribute('aria-checked',String(!!values[id]))
     count+=values[id]
   }
   on.setAttribute('aria-disabled',String(count===lamps.length))
   off.setAttribute('aria-disabled',String(count===0))
   on.setAttribute('aria-label',t('turnOn',roomName(space)))
   off.setAttribute('aria-label',t('turnOff',roomName(space)))
   get('lit-count').textContent=count+' / '+lamps.length
 }
 function change(id,state){
   const lamps=lighting.rooms[space]
   if(id==null){
     if(lamps.every(([k])=>values[k]===state))return
     for(const [k] of lamps)patches[mode][k]=state
   }else patches[mode][id]=1-values[id]
   try{localStorage.setItem(key+mode,patches[mode].join(''))}catch{}
   redraw()
 }
 // A direct click uses the same preset, persistence and redraw as the panel.
 function toggleLight(id){
   const index=lighting.rooms.findIndex(row=>row.some(([k])=>id===k))
   if(index<0)return
   if(panel.hidden)space=index
   change(id)
 }
 function sync(night){
   mode=+night; values.set(patches[mode])
   if(!panel.hidden)paint()
 }
 function show(index){
   space=index
   label.textContent=roomName(index)
   body.replaceChildren(...lighting.rooms[index].map(([id,name])=>{
     const b=document.createElement('button')
     b.type='button';b.setAttribute('role','switch')
     b.textContent=lightName(name)
     b.append(document.createElement('i'))
     b.onclick=()=>change(id)
     return b
   }))
   body.scrollTop=0
   paint()
 }
 function close(focus=false){
   if(panel.hidden)return
   panel.hidden=true;button.setAttribute('aria-expanded','false')
   if(focus)button.focus({preventScroll:true})
 }
 function locate(x,z,room){
   return zones.find(([, [a,b,c,d]])=>x>=a&&x<c&&z>=b&&z<d)?.[0]??room
 }
 function toggle(keyboard){
   if(!panel.hidden){close(true);return}
   const {walk,x,z,room}=location()
   openPanel()
   const here=walk?locate(x,z,room):space
   pick.hidden=walk
   if(!walk)pick.value=here
   panel.hidden=false;button.setAttribute('aria-expanded','true')
   show(here)
   if(keyboard)(walk?body.firstChild:pick).focus({preventScroll:true})
 }
 rooms.forEach((_,i)=>pick.add(new Option(roomName(i),i)))
 onChange(()=>{
   rooms.forEach((_,i)=>{pick.options[i].text=roomName(i)})
   if(panel.hidden||!body.childElementCount)return
   label.textContent=roomName(space)
   // Keep focus, scroll position and switch states while relabeling.
   lighting.rooms[space].forEach(([,name],i)=>{
     body.children[i].firstChild.nodeValue=lightName(name)
   })
   paint()
 })
 pick.onchange=()=>show(+pick.value)
 button.onclick=e=>toggle(!e.detail)
 on.onclick=()=>change(null,1)
 off.onclick=()=>change(null,0)
 document.addEventListener('pointerdown',e=>{
   if(panel.hidden||panel.contains(e.target)||button.contains(e.target)||get('night').contains(e.target))return
   // Keep the active panel in sync if the user switches a visible
   // light. Let the canvas decide whether the gesture was a tap.
   if(e.target.tagName==='CANVAS'&&e.button===0&&targetsLamp(e)){e.preventDefault();return}
   close()
   if(e.target.tagName==='CANVAS'){e.stopPropagation();e.preventDefault()}
 },true)
 document.addEventListener('focusin',e=>{
   if(!panel.hidden&&!panel.contains(e.target)&&!button.contains(e.target)&&!get('night').contains(e.target))close()
 })
 return {get opened(){return !panel.hidden},values,close,toggle,toggleLight,sync,locate}
}
