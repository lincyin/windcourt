import * as T from 'three'
import {landmarks,regions} from './places.js'
import {miniature,fetchTile} from './atlas-codec.js'
import {glass,sunlightAt} from './glazing.js'
import {lakeView} from './lake.js'
import {boulevard} from './boulevards.js'
import {avenueMap} from './avenues.js'
const {hypot,min,max}=Math
export function cityUniforms(){
 return {skylineRays:{value:null},skylineOrigin:{value:new T.Vector3()},avenueBounds:{value:new T.Vector3()},avenues:{value:null},
   sunCrop:{value:new T.Vector4(0,0,0,1)},urbanDepth:{value:null}}
}

export function atlas(city,windows,u,air,compact,gl,redraw){
 const mat=glass(u,air),shade=sunlightAt(gl,u,compact)
 const vegetation=boulevard(u,air),pool=lakeView(gl,u,air,compact)
 const base=miniature(mat)
 const root=new T.Group();root.name='Nanshan'
 const proxies=new Map(base.meshes.map(m=>[m.name,m]))
 root.add(...base.meshes);city.add(root)
 u.urbanDepth.value=u.lightMap.value
 for(const id of [...landmarks.map(p=>p.key),...Object.keys(regions)]){
   const low=proxies.get(id)
   if(low){
     const m=low.clone()
     m.raycast=()=>{}
     windows.add(m)
   }
 }
 const frustum=new T.Frustum(),vp=new T.Matrix4()
 const sites=landmarks.map(p=>({...p,center:new T.Vector3(...p.xyz),box:proxies.get(p.key).geometry.boundingBox}))
 const zoneList=Object.entries(regions)
 const cache=new Map(),pending=new Map(),failures=new Map()
 let selected=null,zone=null,focus=null,visits=0,cleanup=0,away=false
 const reserved=new Set(),wanted=new Set()
 const limit=(compact?16:34)*1024*1024
 function cancelExcept(keys){
   for(const [key,token] of pending)if(!keys.has(key)){
     pending.delete(key)
     token.abort()
   }
 }
 // Keep short trips instant, then discard inactive GPU allocations.
 function idle(){
   cleanup=0
   if(!away)return
   for(const [key,t] of cache)if(!t.visible)release(key)
   shade.dispose();pool.clear()
 }
 function release(key){
   const tile=cache.get(key)
   if(key==='talent')pool.clear()
   if(tile.visible&&proxies.has(key))proxies.get(key).visible=true
   for(const m of tile.meshes){root.remove(m);m.geometry.dispose()}
   if(tile.texture){
     tile.texture.dispose()
     tile.texture.image.width=tile.texture.image.height=1
   }
   tile.reflection?.dispose()
   cache.delete(key)
 }
 function trim(){
   let bytes=0,count=0,districts=0
   const rank=([key,t])=>reserved.has(key)?3:wanted.has(key)?2:t.visible?1:0
   for(const [key,t] of Array.from(cache).sort((a,b)=>rank(b)-rank(a)||b[1].used-a[1].used)){
     if(bytes+t.bytes>limit||(regions[key]?districts>=(compact?1:2):count>=(compact?2:3))){
       release(key);continue
     }
     bytes+=t.bytes
     if(regions[key])districts++;else count++
   }
 }
 function request(key){
   if(!key||cache.has(key)||pending.has(key))return
   const failed=failures.get(key)
   if(failed&&performance.now()<failed.until)return
   const token=new AbortController(),signal=token.signal
   pending.set(key,token)
   let expired=false
   const timeout=setTimeout(()=>{expired=true;token.abort()},16000)
   ;(async()=>{
     try{
       const tile=await fetchTile(key,mat,signal)
       if(key==='talent')tile.meshes[1].material=pool.material
       if(tile.ground){
         tile.texture=await avenueMap(tile.ground,compact,signal)
         if(signal.aborted)return
         const street=vegetation(tile.ground,compact)
         tile.meshes.push(...street.groups);tile.bytes+=street.bytes
         tile.ground=null
         if(tile.texture)tile.bytes+=tile.texture.image.width**2*16/3
       }
       if(signal.aborted)return
       for(const m of tile.meshes){m.visible=false;root.add(m)}
       tile.visible=false;tile.used=++visits
       failures.delete(key);cache.set(key,tile)
       trim()
     }catch(e){
       if(!signal.aborted||expired){
         const attempt=(failed?.attempt||0)+1,wait=attempt===1?1300:20000
         failures.set(key,{attempt,until:performance.now()+wait})
         if(attempt===1)setTimeout(redraw,wait+30)
       }
     }finally{
       clearTimeout(timeout)
       if(pending.get(key)===token){pending.delete(key);redraw()}
     }
   })()
 }
 function aim(p){
   reserved.clear()
   if(!p)return
   clearTimeout(cleanup);cleanup=0;away=false
   reserved.add(p.key)
   if(p.region)reserved.add(p.region)
   cancelExcept(reserved)
   for(const id of reserved){failures.delete(id);request(id)}
 }
 function update(camera,exploring,dark,pivot,changing){
   const eye=camera.position
   if(!changing)reserved.clear()
   if(!exploring&&!changing){
     if(away)return null
     away=true
     if(cache.size&&!cleanup)cleanup=setTimeout(idle,compact?20000:45000)
   }else if(away){
     away=false;clearTimeout(cleanup);cleanup=0
   }
   if(exploring)frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
   let region=null,nearest=Infinity
   if(exploring){
     for(const [id,[x,z,d]] of zoneList){
       const dist=hypot(pivot.x-x,pivot.z-z)
       const ratio=dist/d
       if(ratio<(id===zone?.76:.65)&&ratio<nearest&&hypot(eye.x-x,eye.z-z,eye.y)<d*1.25){
         region=id;nearest=ratio
       }
     }
   }
   zone=region
   wanted.clear()
   let active=null,score=Infinity
   if(exploring){
     const lens=min(1.14,max(.29,Math.tan(camera.fov*Math.PI/360)/.342*min(1,camera.aspect*1.12)))
     for(const p of sites){
       const r=eye.distanceTo(p.center)*lens/p.range
       if(r>(cache.get(p.key)?.visible?1.23:1.)||!frustum.intersectsBox(p.box))continue
       const weight=(pivot.distanceTo(p.center)*.85+eye.distanceTo(p.center)*.15)/p.range
       if(weight<score){score=weight;active=p}
     }
     if(active){
       wanted.add(active.key)
       zone=active.region
     }
     if(zone)wanted.add(zone)
     if(!changing)for(const p of sites){
       if(wanted.size>=(compact?2:3))break
       if(p.region!==zone||!frustum.intersectsBox(p.box))continue
       if(eye.distanceTo(p.center)*lens<p.range*.73)wanted.add(p.key)
     }
   }
   // Only prefetch the chosen destination. Crossing another borough on
   // the way there never starts a second stream for that borough.
   if(!changing){
     cancelExcept(wanted)
     for(const key of wanted)request(key)
   }
   let lost=false
   for(const [key,tile] of cache){
     const on=wanted.has(key)
     if(on)tile.used=++visits
     if(tile.visible===on&&(!on||tile.dark===dark))continue
     tile.visible=on;tile.dark=dark
     for(const m of tile.meshes)m.visible=on&&(m.name!=='Streetlights'||dark)
     const proxy=proxies.get(key)
     if(proxy)proxy.visible=!on
     if(!on)lost=true
   }
   if(lost)trim()
   const streets=cache.get(zone)?.texture
   u.avenues.value=streets||null
   if(streets)u.avenueBounds.value.fromArray(regions[zone])
   else u.avenueBounds.value.z=0
   const hero=active&&cache.get(active.key)
   selected=hero?active.key:null
   u.skylineRays.value=hero?.reflection||null
   if(hero)u.skylineOrigin.value.set(active.xyz[0],active.xyz[2],max(146,active.size[0]*.57))
   else u.skylineOrigin.value.z=0
   const next=hero&&!dark&&!changing?active:null
   if(focus!==next){
     focus=next
     shade(focus,hero?.meshes)
   }
   const park=cache.get('talent')
   const lake=park?.visible&&park.meshes[1]
   pool.update(camera,lake&&frustum.intersectsBox(lake.geometry.boundingBox)?lake:null,root,dark,changing)
   return selected
 }
 function pick(ray){
   let result=null,distance=Infinity
   for(const site of sites){
     const target=cache.get(site.key)
     const m=target?.visible?target.meshes[0]:proxies.get(site.key)
     if(!ray.ray.intersectsBox(site.box))continue
     const hits=[]
     T.Mesh.prototype.raycast.call(m,ray,hits)
     if(site.key==='talent'&&target?.visible)T.Mesh.prototype.raycast.call(target.meshes[1],ray,hits)
     for(const hit of hits)if(hit.distance<distance){distance=hit.distance;result=site}
   }
   return result
 }
 return {root,update,aim,pick,report:()=>({selected,zone,focus:focus?.key||null,
    pending:Array.from(pending.keys()),failures:Array.from(failures.keys()),
    cache:Array.from(cache,([id,t])=>({id,on:t.visible,bytes:t.bytes,faces:t.faces}))})}
}
