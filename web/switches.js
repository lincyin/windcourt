// Each scene is a whole-home set of actual switches. The sky stays independent.
const scenes={
  // Entry and shoe shelf, indirect living-room light, island and coffee nook.
  arrive:[0,3,115,81,82,116,55,79,56,117],
  // All three table and island spots, task lighting and a dimmer perimeter.
  dine:[17,18,19,58,100,117,8,9,10,79,101,104,82,115],
  // The desk, bookcase, reading lamps, bedsides and circulation.
  read:[36,109,108,107,106,105,59,122,20,116,118,61,80,110,55,115],
  // Low indirect light between both bedrooms and their bathrooms.
  nightPath:[84,111,115,55,79,99,112]
}
export function homeLighting({day,rooms},size=128){
 const mask=ids=>{
   const values=new Float32Array(size)
   for(const id of ids)values[id]=1
   return values
 }
 const presets=Object.fromEntries(Object.entries(scenes).map(([key,ids])=>[key,mask(ids)]))
 const defaults=[mask(day),mask(rooms.flat().map(([id])=>id))]
 defaults[1].fill(1,128)
 const patches=defaults.map(d=>d.slice()),selected=[null,null],previous=[null,null]
 const isDefault=mode=>patches[mode].every((v,i)=>v===defaults[mode][i])
 function manual(mode){
   selected[mode]=previous[mode]=null
 }
 function apply(mode,key){
   if(key==null){
     if(isDefault(mode)&&!selected[mode])return false
     patches[mode].set(defaults[mode])
     manual(mode)
   }else if(selected[mode]===key){
     // Tapping the current scene again restores the last manual arrangement.
     patches[mode].set(previous[mode])
     manual(mode)
   }else{
     previous[mode]??=patches[mode].slice()
     patches[mode].set(presets[key])
     selected[mode]=key
   }
   return true
 }
 function releaseExtra(id){
   if(id<128)return
   for(let i=0;i<2;i++){
     patches[i][id]=selected[i]?presets[selected[i]][id]:defaults[i][id]
     if(previous[i])previous[i][id]=defaults[i][id]
   }
 }
 return {patches,selected,isDefault,manual,apply,releaseExtra}
}

export function lightingPanel({rooms,lighting,zones,t,onChange,roomName,lightName,location,openPanel,targetsLamp,redraw}){
 const get=id=>document.getElementById(id)
 const panel=get('panel'),button=get('lights'),label=get('zone'),pick=get('pick-zone'),on=get('group-on'),off=get('group-toggle'),body=get('switch-list')
 const values=new Float32Array(128)
 // Each page starts from the scene defaults. Day and night keep separate edits until reload.
 const original=lighting.rooms.map(row=>row.slice())
 const home=homeLighting(lighting,224),{patches}=home
 const level=id=>patches[mode][id]
 let muted=new Set()
 function arrange(hidden,extra){
   muted=hidden
   // A moved original retains its switch and its day/night setting.
   // Only the irradiance baked into the old location is disabled.
   lighting.rooms=original.map(row=>row.filter(([id])=>!hidden.has(id)))
   for(const {space,id,name} of extra)lighting.rooms[space].push([id,name])
   if(!panel.hidden)show(space)
 }
 const title=name=>typeof name==='string'?lightName(name):name[document.documentElement.lang.startsWith('zh')?'zh':'en']
 const choices=get('scene-buttons'),reset=get('scene-reset')
 for(const key of Object.keys(scenes)){
   const b=document.createElement('button')
   b.type='button';b.dataset.scene=key
   b.onclick=()=>{if(home.apply(mode,key))redraw()}
   choices.append(b)
 }
 reset.onclick=()=>{if(home.apply(mode,null))redraw()}
 let mode=0,space=1
 function paint(){
   const lamps=lighting.rooms[space]
   let count=0
   for(const [i,[id]] of lamps.entries()){
     body.children[i].setAttribute('aria-checked',String(!!level(id)))
     count+=level(id)
   }
   on.setAttribute('aria-disabled',String(count===lamps.length))
   off.setAttribute('aria-disabled',String(count===0))
   on.setAttribute('aria-label',t('turnOn',roomName(space)))
   off.setAttribute('aria-label',t('turnOff',roomName(space)))
   get('lit-count').textContent=count+' / '+lamps.length
   get('scene-title').textContent=t(mode?'scenesNight':'scenesDay')
   reset.setAttribute('aria-disabled',String(home.isDefault(mode)))
   for(const b of choices.children){
     const key=b.dataset.scene,active=home.selected[mode]===key
     b.textContent=t(key)
     b.setAttribute('aria-pressed',String(active))
     b.title=t(active?'undoScene':key+'Tip')
     b.setAttribute('aria-description',b.title)
   }
 }
 function change(id,state){
   const lamps=lighting.rooms[space]
   if(id==null){
     if(lamps.every(([k])=>level(k)===state))return
     for(const [k] of lamps)patches[mode][k]=state
   }else patches[mode][id]=1-level(id)
   home.manual(mode)
   redraw()
 }
 // A direct click uses the same preset and redraw as the panel.
 function toggleLight(id){
   const index=lighting.rooms.findIndex(row=>row.some(([k])=>id===k))
   if(index<0)return
   if(panel.hidden)space=index
   change(id)
 }
 function sync(night){
   mode=+night; values.set(patches[mode].subarray(0,128))
   for(const id of muted)values[id]=0
   if(!panel.hidden)paint()
 }
 function show(index){
   space=index
   label.textContent=roomName(index)
   body.replaceChildren(...lighting.rooms[index].map(([id,name])=>{
     const b=document.createElement('button')
     b.type='button';b.setAttribute('role','switch')
     b.textContent=title(name)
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
   if(keyboard)(walk?body.firstChild||on:pick).focus({preventScroll:true})
 }
 rooms.forEach((_,i)=>pick.add(new Option(roomName(i),i)))
 onChange(()=>{
   rooms.forEach((_,i)=>{pick.options[i].text=roomName(i)})
   if(panel.hidden||!body.childElementCount)return
   label.textContent=roomName(space)
   // Keep focus, scroll position and switch states while relabeling.
   lighting.rooms[space].forEach(([,name],i)=>{
     body.children[i].firstChild.nodeValue=title(name)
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
 return {get opened(){return !panel.hidden},values,close,toggle,toggleLight,sync,locate,arrange,level,releaseExtra:home.releaseExtra}
}
