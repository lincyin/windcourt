import {fittings} from './fittings.js'
import {layoutKey,maxExtra,spec,samePose,restore,snapshot,rad,products} from './catalogue.js'
import {footprint,doorways,makePlacement,restsOn} from './placement.js'

const mm=x=>Math.round(x*1000)/1000
const heading=a=>Math.round(((a%360)+360)%360*1000)/1000
export function journal(originals,apply,storage){
 const initial=[...originals.values()],base=snapshot(initial),back=[],forward=[]
 let rows
 try{rows=restore(storage()?.getItem(layoutKey),originals)}catch{}
 rows??=initial
 apply(rows)
 function save(){
   const key=snapshot(rows)
   try{
     if(key===base)storage().removeItem(layoutKey)
     else storage().setItem(layoutKey,key)
     return true
   }catch{return false}
 }
 function commit(next,from,into){
   if(!next||snapshot(next)===snapshot(rows))return
   from.push(rows)
   if(from.length>60)from.shift()
   if(!into)forward.length=0
   rows=next;apply(rows)
   return save()?'':'notSaved'
 }
 return {get rows(){return rows},get undoable(){return back.length>0},get redoable(){return forward.length>0},
   get dirty(){return snapshot(rows)!==base},
   undo:()=>commit(back.pop(),forward,true),redo:()=>commit(forward.pop(),back,true),
   reset:()=>commit(initial,back),edit:next=>commit(next,back)}
}
export function arrangement(options){
 const models=fittings(options)
 const {active,originals}=models
 const space=makePlacement(options.nav,doorways(options.gates))
 let obstacles=[],initialized=false
 const history=journal(originals,rows=>{
   models.cancel()
   models.sync(rows)
   obstacles=rows.map(footprint)
   if(initialized)options.change()
 },()=>window.localStorage)
 initialized=true
 const get=id=>active.get(id)?.p
 const one=(p,arr)=>arr.map(q=>q.id===p.id?p:q)
 function item(sku,angle=0){
   const f=products.get(sku)
   if(!f)return
   let n=1
   while(active.has('add'+n))n++
   if(n>maxExtra)return
   return {sku,id:'add'+n,x:0,z:0,y:0,a:heading(angle)}
 }
 function dependents(p){
   const old=p&&get(p.id)
   if(!old||spec(old).category!=='bedside'||!spec(old).make)return []
   const box=footprint(old)
   return history.rows.filter(q=>restsOn(q,box))
 }
 function travel(p){
   const pots=dependents(p)
   if(!pots.length)return []
   const old=get(p.id),a=rad*(p.a-old.a),c=Math.cos(a),s=Math.sin(a)
   return pots.map(q=>({...q,x:mm(p.x+c*(q.x-old.x)+s*(q.z-old.z)),
     z:mm(p.z-s*(q.x-old.x)+c*(q.z-old.z)),
     y:mm(p.y+spec(p).height*.001),a:heading(q.a+p.a-old.a)}))
 }
 function checked(p,limit=.11){
   if(!p)return {error:'noSpace'}
   const old=get(p.id)
   if(samePose(p,old))return {p}
   const others=dependents(p)
   const rest=others.length?obstacles.filter(b=>!others.some(o=>o.id===b.id)):obstacles
   const result=space.find(p,rest,limit)
   if(!result)return {p,error:space.reason(p,rest)}
   if(others.length){
     const next=footprint(result)
     const moved=travel(result)
     if(moved.some(q=>!restsOn(q,next)))return {p,error:'clearTop'}
     const obstacles=rest.filter(o=>o.id!==result.id).concat(next)
     if(moved.some(q=>space.reason(q,obstacles)))return {p,error:'noSpace'}
   }
   return {p:result}
 }
 function update(p,limit){
   if(!p)return 'limit'
   const row=checked(p,limit)
   if(row.error)return row.error
   const q=row.p
   if(!get(q.id))return history.edit([...history.rows,q])
   let next=one(q,history.rows)
   for(const child of travel(q))next=one(child,next)
   return history.edit(next)
 }
 function remove(id){
   const old=get(id)
   if(!old)return
   if(dependents(old).length)return 'clearTop'
   return history.edit(history.rows.filter(x=>x.id!==id))
 }
 function rotate(id,delta){
   const p=get(id)
   if(!p)return
   return update({...p,a:heading(p.a+delta)},.15)
 }
 function replace(id,sku){
   const p=get(id)
   if(!p||spec(p).category!==products.get(sku)?.category)return 'noSpace'
   if(p.sku===sku)return
   return update({...p,sku},.28)
 }
 function nudge(id,x,z){
   const p=get(id)
   if(!p)return
   const q={...p,x:mm(p.x+x),z:mm(p.z+z)}
   if(p.y<=.1)q.y=space.elevation(q.x,q.z)
   return update(q,0)
 }
 function drop(p,project,limit=.095){
   const top=space.surfaces(p,project,obstacles)
   if(top)return checked(top,limit)
   let point=project(0)
   if(!point)return {error:'noSpace'}
   const y=space.elevation(point.x,point.z)
   if(y)point=project(y)||point
   return checked({...p,x:mm(point.x),z:mm(point.z),y},limit)
 }
 let carried=[]
 function preview(p){
   models.preview(p)
   for(const child of travel(p)){
     const entry=active.get(child.id)
     if(!carried.includes(entry))carried.push(entry)
     entry.root.position.set(child.x,child.y,child.z)
     entry.root.rotation.y=child.a*rad
     entry.root.updateMatrixWorld(true)
   }
 }
 function cancel(){
   models.cancel()
   for(const {p,root} of carried){
     root.position.set(p.x,p.y,p.z)
     root.rotation.y=p.a*rad
     root.updateMatrixWorld(true)
   }
   carried=[]
 }
 return {...models,space,preview,cancel,drop,get,item,nudge,update,checked,remove,replace,rotate,history}
}
