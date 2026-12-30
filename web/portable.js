import * as T from 'three'
import {decodeGrid} from './nav.js'

// A small, local light volume for portable lamps. Update only after a
// placement or a switch changes. One filtered read covers every lit lamp,
// irrespective of how many fixtures share a room.
const W=144,H=136,D=30,step=.1
function texture(bytes,w,h,d){
  const tex=new T.Data3DTexture(bytes,w,h,d)
  tex.format=T.RedFormat
  tex.minFilter=tex.magFilter=T.LinearFilter
  tex.needsUpdate=true
  return tex
}
export function spillLight(nav,direct=false){
 const dark={value:0}
 const field={value:texture(new Uint8Array(1),1,1,1)},active={value:false}
 let walls,bytes,previous=''
 const wall=(x,z)=>walls[Math.floor((x-nav.x0)/nav.step)+nav.w*Math.floor((z-nav.z0)/nav.step)]
 function add({x,y,z,bedside}){
   const radius=bedside?1.56:2.35
   const X=x+7.2,Z=z+6.8
   for(let ix=Math.max(0,Math.floor((X-radius)*10));ix<Math.min(W,Math.ceil((X+radius)*10));ix++){
     const dx=(ix+.5)*step-X
     for(let iz=Math.max(0,Math.floor((Z-radius)*10));iz<Math.min(H,Math.ceil((Z+radius)*10));iz++){
       const dz=(iz+.5)*step-Z,rr=dx*dx+dz*dz
       if(rr>=radius*radius)continue
       const distance=Math.sqrt(rr)
       let weight=1
       // Stop beyond the wall, leaving a little penumbra on its near face.
       for(let r=.074;r<distance-.09;r+=.032){
         if(wall(x+dx*r/distance,z+dz*r/distance)){
           weight*=Math.max(0,1-(distance-r-.095)*14)
           break
         }
       }
       if(weight<=0)continue
       for(let iy=0,off=ix+iz*W;iy<D;iy++,off+=W*H){
         const dy=(iy+.5)*step-y,d2=rr+dy*dy
         if(d2>radius*radius)continue
         const gain=Math.max(0,1-d2/(radius*radius))
         const flux=(bedside?.19:.47)*gain*gain*weight/(d2+.173)
         bytes[off]=Math.min(255,bytes[off]+Math.round(flux*92))
       }
     }
   }
 }
 function refresh(bulbs,night){
   dark.value=+night
   const key=bulbs.map(b=>[b.x,b.y,b.z,+b.bedside].join('/')).join(';')
   if(key===previous)return
   previous=key;active.value=!!bulbs.length
   if(!active.value)return
   if(!bytes){
     bytes=new Uint8Array(W*H*D)
     walls=decodeGrid(nav,nav.walls)
     field.value.dispose()
     field.value=texture(bytes,W,H,D)
   }
   bytes.fill(0)
   for(const b of bulbs)add(b)
   field.value.needsUpdate=true
 }
 function attach(shader){
   if(!direct)return
   Object.assign(shader.uniforms,{portableField:field,hasPortable:active})
   shader.fragmentShader=`
    uniform highp sampler3D portableField;
    uniform bool hasPortable;
   `+shader.fragmentShader.replace('#include <opaque_fragment>',`
    if(hasPortable){
      vec3 furniturePos=cameraPosition-vViewPosition*mat3(viewMatrix);
      vec3 uvw=furniturePos.xzy*vec3(1./14.4,1./13.6,1./3.)+vec3(.5,.5,0.);
      float power=texture(portableField,uvw).r*2.772;
      outgoingLight+=power*vec3(1.,.728,.478)*mix(diffuseColor.rgb,vec3(.052),metalnessFactor);
    }
    #include <opaque_fragment>
   `)
 }
 // Position-independent materials for relocated meshes. Their original
 // light attributes describe the previous position, including the old lamp.
 function mobile(source,room,emitter){
   const m=source.clone()
   m.onBeforeCompile=shader=>{
     attach(shader)
     shader.uniforms.roomFill=room
     shader.fragmentShader='uniform vec3 roomFill;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
       vec3 wn=inverseTransformDirection(normal,viewMatrix);
       outgoingLight+=roomFill*(.85+.20*wn.y)*mix(diffuseColor.rgb,vec3(.041),metalnessFactor);
       #include <opaque_fragment>
     `)
   }
   if(emitter)m.emissive.setRGB(1,.755,.51)
   m.customProgramCacheKey=()=>'portable'
   return m
 }
 return {attach,refresh,mobile,field,active,dark}
}
