import {spillLight} from './portable.js'
import {arrangement} from './arrangement.js'
import {furniturePanel} from './furniture-panel.js'
import {presentation} from './fullscreen.js'
import {destinations,nextSite,destination as fromLink} from './destinations.js'
import {placeCamera} from './places.js'
import {openDistrict,configure,lens,resizeView,bookmark} from './outdoor.js'
import {north} from './site.json'
import {homeward} from './return.js'
import {approach} from './flight.js'
import {neighbourhood} from './neighborhood.js'
import {createCabinets,pantryDrag} from './cabinets.js'
import {loadPacket} from './packet.js'
import {prepareVisibility} from './visibility.js'
import {installDesktop} from './desktop.js'
import {createCasements} from './casements.js'
import {makeCompass} from './compass.js'
import {makeGarden} from './garden.js'
import {localize} from './language.js'
import {lightingPanel} from './switches.js'
import {lampCircuit} from './lamps.js'
import {makeMirrors} from './mirrors.js'
import {motionBudget,lookActive} from './sampling.js'
import {ambient} from './light.js'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import {nearbyDoor} from './doors.js'
import {createNav} from './nav.js'
const $=s=>document.querySelector(s)
let canvas=$('canvas')
const state=$('#state'), help=$('#help'), chooser=$('#choose'), list=$('#rooms')
const {t,name:translated,onChange}=localize(window)
const V=T.Vector3, clamp=T.MathUtils.clamp, PI=Math.PI
const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches, touch=matchMedia('(pointer:coarse)').matches
const b64=s=>{
 const encoded=s.replaceAll('-','+').replaceAll('_','/')
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(encoded)
 const t=atob(encoded),arr=new Uint8Array(t.length)
 for(let i=0;i<t.length;i++)arr[i]=t.charCodeAt(i)
 return arr
}
let night=false,refreshLight=null
function setNight(value){
 night=!!value
 refreshLight?.()
}
// Reserve the last steps for a decoded scene and the first WebGL frame.
const stage=$('#stage'), percent=$('#percent'), amount=$('#amount')
let progress=0
function advance(value,label){
 if(value<=progress)return
 progress=value
 if(label){
   stage.dataset.text=label
   stage.textContent=t(label)
 }
 state.setAttribute('aria-valuenow',String(value))
 percent.textContent=value+'%'
 amount.style.transform='scaleX('+(value/100)+')'
}
const ui={}
const compass=makeCompass(north,onChange)
const book=destinations({onChange,visit:p=>ui.visit?.(p),opening:()=>ui.opening?.()})
const screenMode=presentation($('#fullscreen'),{t,onChange,tip:(...args)=>ui.tip?.(...args),resize:()=>ui.resize?.()})
function reveal(){
 advance(100)
 state.hidden=true;$('aside').hidden=false;document.body.classList.add('ready')
}
async function open(){
 // Discard the legacy access fragment so copied links stay public and short.
 if(/^#[\w-]{43}$/.test(location.hash) && location.protocol==='https:'){
   history.replaceState(null,'',location.pathname+location.search)
 }
 const link=fromLink()
 let warm
 if(link){
   advance(15,'preparing')
   const context=rendererContext()
   advance(45,'framing')
   refreshLight=()=>ui.redraw?.()
   warm=await openDistrict({place:link,canvas,context,touch,reduce,ui,compass,book,screenMode,dark:()=>night,show(){
     document.body.classList.add('city-only')
     $('#map-credit').hidden=false
     reveal()
   }})
   refreshLight=null
   document.body.classList.remove('city-only','ready')
   progress=-1;advance(0,'loading');state.hidden=false;$('aside').hidden=true
 }
 const {cfg,glb}=await loadPacket(fraction=>advance(Math.floor(fraction*94)))
 advance(95,'preparing')
 const context=warm?.gl.getContext()||rendererContext()
 const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(glb,'')
 advance(98,'framing')
 viewer(scene,cfg,context,warm)
}
function rendererContext(){
 // Only a full-screen resolve reaches the default framebuffer on the HDR
 // path. Keep multisampling and depth on the actual 3D targets instead.
 let context=canvas.getContext('webgl2',{alpha:true,antialias:false,depth:false})
 if(!context)throw 'webgl'
 if(!context.getExtension('EXT_color_buffer_float')){
   // Direct rendering still needs a depth buffer and native edge coverage.
   const direct=canvas.cloneNode(false)
   context.getExtension('WEBGL_lose_context')?.loseContext()
   canvas.replaceWith(direct);canvas=direct
   context=canvas.getContext('webgl2',{alpha:true,antialias:true,depth:true})
   if(!context)throw 'webgl'
 }
 return context
}
open().catch(e=>{
 if(DEBUG)console.error(e)
 state.hidden=false
 state.setAttribute('role','alert')
 for(const attr of ['aria-labelledby','aria-valuemin','aria-valuemax','aria-valuenow'])state.removeAttribute(attr)
 state.dataset.text=['download','webgl'].includes(e)?e:'failed'
 state.textContent=t(state.dataset.text)
 const error=document.createElement('div')
 error.style.position='relative'
 const retry=document.createElement('button')
 retry.id='retry';retry.type='button';retry.dataset.text='retry'
 retry.textContent=t('retry');retry.onclick=()=>location.reload()
 state.replaceWith(error);error.append(state,retry)
 canvas.tabIndex=-1
})
function viewer(model,{rooms,nav,lighting,zones,en,site},context,warm){
 const roomName=i=>translated(en.rooms,rooms[i][0])
 // The two bays share one lighting zone but have separate entrances.
 const closet=14
 const entries=rooms.map((_,i)=>({i,left:false}))
 entries.splice(closet,0,{i:closet,left:true})
 const entryName=(i,left)=>i===closet?t(left?'menswear':'womenswear'):roomName(i)
 let leftBay=false
 const entryIndex=()=>room===closet&&!leftBay?closet+1:room
 const grid=createNav(nav), scene=warm?.scene||new T.Scene(),gl=warm?.gl||new T.WebGLRenderer({canvas,context,alpha:true})
 if(warm)Object.assign(warm.nav,nav)
 const shadowPhase=warm?.shadowPhase||{value:0}
 const spill=warm?.spill||spillLight(nav,!gl.extensions.has('EXT_color_buffer_float'))
 const draw=warm?.draw||ambient(gl,touch,shadowPhase,spill)
 const light=new T.HemisphereLight(0xfffaff,0xffe3c5,1.15),sun=new T.DirectionalLight(0xfff1da,1.95)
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
 const casements=createCasements(model)
 const garden=makeGarden(scene,site.trees,touch)

 const group=n=>model.getObjectByName(n),roof=group('Roof'),upper=group('Upper')
 const gates=model.children.filter(g=>g.userData.openAngle||g.userData.slide).map(g=>({g,from:g.position.clone(),u:0,to:0,box:new T.Box3()}))
 const shades=model.children.filter(g=>g.name.startsWith('Roman')).map(g=>{
   const d={g,u:0,to:0,reach:3.15,box:new T.Box3(),folds:[]}
   g.traverse(o=>{
     if(!o.isMesh)return
     const geo=o.geometry,lift=geo.getAttribute('_lift'),pos=geo.attributes.position
     // Deltas use world metres, even when Meshopt stores the base mesh in a scaled node.
     const xyz=new Float32Array(pos.count*3),delta=new Float32Array(xyz.length)
     const inv=new T.Matrix3().setFromMatrix4(o.matrixWorld).invert()
     for(let i=0;i<pos.count;i++){
       new V().fromBufferAttribute(pos,i).toArray(xyz,3*i)
       new V().fromBufferAttribute(lift,i).applyMatrix3(inv).toArray(delta,3*i)
     }
     geo.setAttribute('position',new T.BufferAttribute(xyz.slice(),3).setUsage(T.DynamicDrawUsage))
     d.folds.push({geo,xyz,delta})
   })
   d.box.setFromObject(g)
   return d
 })
 function fold(d,t){
   reflectionDirty=true
   shadesOpen.value[d.g.name==='RomanEast'?'x':'y']=t
   for(const {geo,xyz,delta} of d.folds){
     const pos=geo.attributes.position
     for(let i=0;i<xyz.length;i++)pos.array[i]=xyz[i]+delta[i]*t
     pos.needsUpdate=true;geo.computeBoundingBox();geo.computeBoundingSphere()
   }
   d.box.setFromObject(d.g)
 }
 const meshToGate=new Map()
 const cabinetry=createCabinets(model,meshToGate,gates)
 const actions=gates.concat(shades,cabinetry.panels)
 const center=new T.Box3().setFromObject(model).getCenter(new V())
 const orbit=new T.PerspectiveCamera(41,1,.12,38000)
 const ortho=new T.OrthographicCamera(-9,9,9,-9,.04,100)
 const eye=new T.PerspectiveCamera(50,1,.04,40),eyeHeight=1.58
 const controls=new OrbitControls(orbit,canvas)
 const ray=new T.Raycaster(),dots=[],shell=group('Shell')
 let camera=orbit,walk=false,flat=false,dirty=false,pristine=true,room=1,yaw=0,pitch=0,prev=0,helpTimer
 let destination=null
 const pointers=new Map(),keys=new Set()
 for(const d of gates){
    d.g.traverse(o=>meshToGate.set(o,d))
    d.box.setFromObject(d.g).translate(d.from.clone().negate())
 }
 for(const d of shades)d.g.traverse(o=>meshToGate.set(o,d))
 model.traverse(o=>{
   if(!o.isMesh)return
   if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
   const m=o.material
   for(const map of [m.map,m.normalMap])if(map)map.anisotropy=Math.min(gl.capabilities.getMaxAnisotropy(),16)
   if(m.transparent){m.depthWrite=false;m.forceSinglePass=true}
   o.castShadow=!m.transparent&&m.name!=='FrostedWindow'&&o.parent!==roof&&o.parent!==upper
   o.receiveShadow=!m.transparent
   if(m.name==='Desktop')installDesktop(o)
   if(m.name==='Light')m.emissiveIntensity=2.1
   if(shell ? o.parent===shell : o.parent!==roof&&o.parent!==upper){
     // The structural shell defines the outline in both overview cameras.
     const pos=o.geometry.attributes.position
     for(let i=0;i<pos.count;i+=Math.max(1,Math.floor(pos.count/1100)))dots.push(new V().fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld))
   }
 })
 // Read the local irradiance baked from the actual fixtures, independent of
 // the key light. Switching modes doesn't recompile shaders, move doors or reset the eye.
 let furniture,editor,cityTarget=null,cityFramed=false
 const lightSwitch=hit=>furniture?.circuit(hit)??lampCircuit(hit,lighting,lenses)
 const lamps=lightingPanel({rooms,lighting,zones,t,onChange,roomName,
   lightName:raw=>translated(en.lights,raw),
   targetsLamp:e=>lightSwitch(pick(e,true))!=null,
   location:()=>({walk,room,x:eye.position.x,z:eye.position.z}),
   openPanel:()=>{book?.close();flight.end();menu(false);release();hideHelp();lastTap=null},
   redraw:()=>refreshLight()
 })
 const circuits={value:lamps.values}
 const district=warm?.district||neighbourhood(scene,garden.outside,touch,site,lamps.values,gl,redraw)
 if(warm){
   warm.bus.redraw=redraw
   district.complete(site.section,lamps.values,garden.outside)
 }
 const grade=site.grade
 delete site.section
 if(!gl.extensions.has('EXT_color_buffer_float')){
   scene.add(district.windows)
   eye.far=1550;eye.updateProjectionMatrix()
 }
 // Keep the direct source colour in sync with the offline irradiance bake.
 const temp=lighting.temperature
 const rgb=k=>new T.Color(...temp.linearRGB[k]).multiplyScalar(.78)
 const home=rgb(temp.default),kitchen=rgb(temp.kitchen)
 const task=new Float32Array(128)
 for(const index of temp.taskCircuits)task[index]=1
 const tint=index=>task[index]?kitchen:home
 const evening={value:0},lit=new Set()
 // Rotate the PCF disk independently of the pixel jitter. The same cached
 // depth map now contributes fresh shadow samples to every still pass.
 const shadowChunk='uniform float shadowPhase;\n'+T.ShaderChunk.shadowmap_pars_fragment.replaceAll(
   'interleavedGradientNoise( gl_FragCoord.xy ) * PI2',
   'interleavedGradientNoise( gl_FragCoord.xy ) * PI2 + shadowPhase'
 )
 const shadesOpen={value:new T.Vector2()}
 const interior={value:0}
 const deck=roof.userData.deck
 // The probe samples were traced against the furnished apartment. The
 // extra half of the array holds the same positions after dark.
 const pw=roof.userData.probeWidth
 const images=b64(roof.userData.radiance)
 delete roof.userData.radiance
 const probes=new T.DataArrayTexture(images,pw,pw/2,images.length/(2*pw*pw))
 probes.wrapS=T.RepeatWrapping
 probes.minFilter=T.LinearMipmapLinearFilter
 probes.magFilter=T.LinearFilter
 probes.generateMipmaps=true;probes.needsUpdate=true
 const stripTints=lighting.coves.map(tint)
 const strips=roof.userData.coves.map(a=>new T.Vector4(...a))
 model.traverse(o=>{
   if(!o.isMesh||!o.material.isMeshStandardMaterial||lit.has(o.material))return
   const m=o.material
   lit.add(m)
   if(!o.geometry.getAttribute('_circuit')||!o.geometry.getAttribute('_share')||!o.geometry.getAttribute('_sky')||!o.geometry.getAttribute('_flux'))throw new Error("Missing irradiance")
   const metal=['Alloy','Chrome','Polished','Brushed','SatinSteel','Stainless','Aluminium','BlackGlass','ApplianceGlass','Mirror'].includes(m.name)
   const bounce=['Satin','Matte','Gloss','Board','Tile'].includes(m.name)
   const cloth=['Textile','Wool','Loop','Velvet','Fur','Acoustic'].includes(m.name)
   const wood=['Floor','Table','Oak','DarkAsh','BlackBoard'].includes(m.name)
   const paneSpec=['Floor','Table','Oak','Travertine','Corian','Quartz','Glass','Earthenware','Oiva','Tile'].includes(m.name)
   const frost=m.name==='FrostedWindow'
   const ribbed=m.name==='FlutedGlass'
   const leaf=m.name==='Leaf'
   const mirror=m.name==='Mirror'
   // The silver layer also covers small vanity discs and distant mirrors.
   if(mirror){m.roughness=.205;m.metalness=.965;m.vertexColors=false;m.color.setRGB(.94,.963,.978)}
   if(m.name==='Floor')m.roughness=.51
   if(m.name==='Travertine')m.normalScale.setScalar(.71)
   m.onBeforeCompile=shader=>{
     Object.assign(shader.uniforms,{evening,shadesOpen,interior,circuits,shadowPhase,task:{value:task},homeTint:{value:home},kitchenTint:{value:kitchen}})
     shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',shadowChunk)
     if(wood){
       // Use the filtered grain already sampled for colour. No second lookup
       // or high-frequency procedural pattern at grazing angles.
       shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
         #include <roughnessmap_fragment>
         #ifdef USE_MAP
           float grain=dot(sampledDiffuseColor.rgb,vec3(.23,.68,.09));
           roughnessFactor+=clamp((.5-grain)*.15,-.04,.04);
         #endif
       `).replace('#include <normal_fragment_maps>',`
         #include <normal_fragment_maps>
         #if defined(USE_MAP) && !defined(USE_NORMALMAP)
           // Convert the slope of the filtered oak grain to a small relief
           // in metres. Suppress grazing, degenerate and subpixel detail.
           vec3 dx=-dFdx(vViewPosition),dy=-dFdy(vViewPosition);
           vec3 a=cross(dy,normal),b=cross(normal,dx);
           float det=dot(dx,a);
           vec3 grad=a*dFdx(grain)+b*dFdy(grain);
           float fade=1.-smoothstep(.000004,.000064,max(dot(dx,dx),dot(dy,dy)));
           float amount=.00048*fade*sign(det)/max(abs(det),1.e-9);
           vec3 tilt=amount*grad;
           normal=normalize(normal-tilt*min(1.,.065*inversesqrt(dot(tilt,tilt)+1.e-8)));
         #endif
       `)
     }
     if(frost){
       // Diffuse transmission only. Write depth on both panes so neither
       // tree silhouettes nor the lit interior resolve through the glass.
       shader.vertexShader='varying vec3 pane;\n'+shader.vertexShader.replace('#include <begin_vertex>',
         '#include <begin_vertex>\n pane=(modelMatrix*vec4(transformed,1.)).xyz;')
       shader.fragmentShader='varying vec3 pane;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
         float elevation=smoothstep(.12,2.48,pane.y);
         float incidence=abs(dot(normal,normalize(vViewPosition)));
         float rolloff=.72+.28*incidence;
         vec3 exterior=mix(vec3(.76,.82,.71),vec3(1.45,1.51,1.55),elevation);
         vec3 through=mix(exterior,vec3(.01,.018,.037)*(.6+elevation),evening);
         outgoingLight=outgoingLight*mix(.19,.52,evening)+through*rolloff;
         #include <opaque_fragment>
       `)
     }
     if(ribbed){
       // The exported U coordinate repeats every 12 mm. Bend specular
       // highlights at that pitch, filtering before the ridges alias.
       shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
         #include <normal_fragment_maps>
         #ifdef USE_MAP
           float band=1.-smoothstep(.12,.44,fwidth(vMapUv.x));
           vec3 axis=cross(viewMatrix[1].xyz,normal);
           normal=normalize(normal+axis*(.46*band*sin(6.2831853*vMapUv.x)));
           float fresnel=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
           diffuseColor.a=mix(diffuseColor.a,.68,fresnel*fresnel*fresnel*fresnel);
         #endif
       `)
     }
     shader.vertexShader=`
       uniform vec4 circuits[32],task[32];
       uniform vec3 homeTint,kitchenTint;
       float kitchenAt(int code){return task[code/4][code%4];}
       attribute vec4 _circuit, _share;
       varying float lampLevel;
       varying vec3 sourceTint;
       float powerAt(int code){return circuits[code/4][code%4];}
       attribute vec4 _sky;
       attribute vec4 _flux;
       varying vec4 daylight;
       varying vec3 fixtures;
     `+shader.vertexShader.replace('#include <begin_vertex>',`
       #include <begin_vertex>
       ivec4 keys=ivec4(floor(_circuit*255.+.5));
       vec4 onMask=vec4(powerAt(keys.x),powerAt(keys.y),powerAt(keys.z),powerAt(keys.w));
       lampLevel=dot(_share,onMask);
       daylight=4.*_sky*_sky;
       // With both zones on, retain the baked colour, including surface
       // bounces. Remove only the switched-off zone at shared thresholds.
       vec4 cool=vec4(kitchenAt(keys.x),kitchenAt(keys.y),kitchenAt(keys.z),kitchenAt(keys.w));
       vec3 delta=kitchenTint-homeTint;
       vec3 allTint=homeTint+delta*dot(_share,cool);
       sourceTint=homeTint*lampLevel+delta*dot(_share*onMask,cool);
       fixtures=4.*_flux.rgb*_flux.rgb*(sourceTint/allTint);
     `)
     shader.fragmentShader=`
       varying float lampLevel;
       varying vec3 sourceTint;
       uniform float evening,interior;
       uniform vec2 shadesOpen;
       varying vec4 daylight;
       varying vec3 fixtures;
     `+shader.fragmentShader.replace('#include <opaque_fragment>',`
       vec2 fabric=mix(vec2(.64,.61),vec2(1.07),shadesOpen);
       float sky=daylight.x+dot(daylight.yz,fabric);
       vec3 sunRoom=sky*vec3(1.,.972,.932)*(1.32/(1.+.48*sky));
       vec3 luminaire=fixtures*.77+sourceTint*daylight.w*.115;
       vec3 bounce=mix(sunRoom+luminaire*.86,
                       luminaire+min(sky,.92)*vec3(.024,.039,.091),evening);
       // Keep the live specular response. Only diffuse energy is precomputed.
       outgoingLight+=bounce*(diffuseColor.rgb*(1.0-metalnessFactor)+.023*metalnessFactor)*mix(.32+.4*evening,1.,interior);
       #include <opaque_fragment>
     `)
     if(['Light','Downlight','Opal'].includes(m.name)){
       shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
         '#include <emissivemap_fragment>\n totalEmissiveRadiance*=sourceTint;')
     }
     if(m.name==='Shade'){
       // Retain the optical density of the hem and the gradient across
       // each fold as the cloth gathers. The normal is camera-independent.
       shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
          vec3 nf=inverseTransformDirection(normal,viewMatrix);
          float angle=clamp(abs(nf.y)*1.43,0.,1.);
          outgoingLight*=1.-angle*.46;
          diffuseColor.a=min(.97,diffuseColor.a+angle*.18);
          #include <opaque_fragment>
       `)
     }
     if(leaf){
       // uv is local to one blade. Fade each vein with its pixel footprint.
       shader.vertexShader='varying vec2 blade;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n blade=uv;')
       shader.fragmentShader='varying vec2 blade;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 q=vec2(abs(blade.x-.5)*2.,blade.y);
          vec2 pix=fwidth(blade);
          float mid=(1.-smoothstep(.008,.048+pix.x,q.x))*(1.-smoothstep(.01,.12,pix.x));
          // Curved secondary veins and a slightly paler rolled margin.
          // The derivative fades fine detail as each blade recedes.
          float a=blade.y*9.7-q.x*(1.12+.38*q.x)+.08*sin(15.*blade.y)+.16*blade.x;
          float edge=smoothstep(.85,1.,q.x)*(1.-smoothstep(.04,.19,pix.x));
          float veins=pow(max(cos(6.28318*a),0.),8.)*(1.-smoothstep(.11,.43,fwidth(a)));
          float tissue=.83+.18*blade.y+.10*q.x+.16*veins+.28*mid;
          diffuseColor.rgb*=mix(vec3(1.),tissue*vec3(1.+.14*mid+.10*edge,1.+.044*edge,.97-.06*mid),step(0.,blade.x));
       `).replace('#include <opaque_fragment>',`
          // A thin, backlit leaf also receives the sky on its reverse face.
          float fres=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
          outgoingLight+=diffuseColor.rgb*(vec3(1.14,1.,.77)*(.103+.086*fres)*mix(1.,.19,evening)+.06*sky*(1.-evening));
          #include <opaque_fragment>
       `)
     }
     if(cloth){
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
          float nap=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
          outgoingLight+=nap*(.018+.14*sqrt(diffuseColor.rgb))*mix(1.,.42,evening);
          #include <opaque_fragment>
        `)
     }
     if(paneSpec){
       shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
         // Soft rectangle from the local aperture. The baked sky channels
         // throttle this reflection in shadow and when the shades close.
         if(interior>.5){
           vec3 Nw=inverseTransformDirection(normal,viewMatrix);
           vec3 incident=inverseTransformDirection(-normalize(vViewPosition),viewMatrix);
           vec3 hit=cameraPosition+incident*length(vViewPosition);
           vec3 R=reflect(incident,Nw);
           // plane X, centre Z, lower and upper extent; all in metres.
           vec4 opening=vec4(6.53,-2.66,.15,2.46);
           float width=2.12;
           float border=abs(hit.x+2.13);
           if(hit.x< -2.13){
             border=min(border,min(abs(hit.z+2.68),abs(hit.z-1.34)));
             border=min(border,abs(hit.z-(hit.z< -2.68?-4.02:-.47)));
             if(hit.z< -2.68){opening=vec4(-6.43,hit.z< -4.02?-5.18:-3.15,1.,2.33);width=.44;}
             else if(hit.z<1.34){opening=vec4(-5.08,hit.z<-.47?-1.34:.43,.15,2.46);width=.73;}
             else{opening=vec4(-4.62,2.97,.44,2.35);width=.89;}
           }else if(hit.z>2.54){
             border=min(border,min(abs(hit.z-2.54),abs(hit.x-.83)));
             if(hit.x<.83){opening=vec4(-2.27,5.26,.94,2.36);width=.43;}
             else{opening=vec4(5.77,4.38,.44,2.36);width=.92;}
           }else{
             border=min(border,min(abs(hit.z-.14),abs(hit.z-2.54)));
             if(hit.z>.14){opening=vec4(4.38,1.08,.92,2.31);width=.76;}
           }
           float side=sign(opening.x-hit.x);
           float incidence=max(.02,R.x*side);
           float planeDist=abs(opening.x-hit.x);
           vec2 planeHit=(hit.zy-vec2(opening.y,.5*(opening.z+opening.w)))*incidence+planeDist*R.zy;
           vec2 halfSpan=vec2(width,.5*(opening.w-opening.z))*incidence;
           float blur=.018+planeDist*roughnessFactor*roughnessFactor*1.13;
           vec2 fall=1.-smoothstep(halfSpan-blur,halfSpan+blur,abs(planeHit));
           float visibility=fall.x*fall.y*smoothstep(.018,.20,R.x*side)*smoothstep(.025,.32,sky);
           float fres=pow(1.-clamp(dot(-incident,Nw),0.,1.),5.);
           float energy=smoothstep(.0,.39,border)*visibility*(1.-evening)*(.17+.83*min(1.,sky))*(1.-.7*roughnessFactor);
           outgoingLight+=vec3(.94,.967,1.)*energy*(.106+.42*fres);
           ${m.name==='Glass'?`
             // A clear wall transmits most light head on. Show the outer
             // reflection at grazing angles without another scene pass.
             float facing=abs(dot(-incident,Nw));
             float rim=pow(1.-facing,3.);
             float clear=smoothstep(.15,.72,dot(diffuseColor.rgb,vec3(.23,.68,.09)));
             float shine=max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
             diffuseColor.a=mix(diffuseColor.a,.143+.44*rim+.24*smoothstep(.86,1.9,shine),clear);
             outgoingLight=mix(outgoingLight,outgoingLight*.61+vec3(.11,.13,.14)*rim,clear);
             outgoingLight+=vec3(1.,.99,.965)*energy*(.26+rim);
           ` : ''}
         }
         #include <opaque_fragment>
       `)
     }
     if(metal){
       shader.uniforms.probes={value:probes}
       shader.vertexShader='flat varying float probe;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n probe=floor(_flux.w*255.+.5);')
       shader.fragmentShader='flat varying float probe; uniform highp sampler2DArray probes;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
          if(interior>.5){
            vec3 wr=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
            vec2 uvProbe=vec2(atan(wr.z,wr.x)*.1591549431+.5,asin(clamp(wr.y,-1.,1.))*.318309886+.5);
            vec3 reflected=textureLod(probes,vec3(uvProbe,probe*2.+evening),.21+roughnessFactor*5.95).rgb;
            vec3 litGlass=reflected*reflected*6.25*mix(1.,.16+.84*lampLevel,evening);
            float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
            vec3 reflectance=mix(mix(vec3(.037),diffuseColor.rgb,metalnessFactor),vec3(.95),edge);
            // Local probes at the outlets supply the reflected room. Attenuate
            // the broad studio fill there to keep the curved chrome readable.
            if(probe>=14.5){
              outgoingLight*=.39;
              outgoingLight+=litGlass*reflectance*1.09;
            }else outgoingLight+=litGlass*reflectance*(.78-.39*roughnessFactor);
          }
          #include <opaque_fragment>
       `)
     }
     if(mirror){
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
          vec3 dir=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
          float strip=smoothstep(.74,.98,abs(dot(dir,normalize(vec3(.63,.31,.76)))));
          vec3 silver=mix(vec3(.61,.65,.68),vec3(1.23,1.2,1.14),smoothstep(-.55,.5,dir.y));
          outgoingLight=outgoingLight*.54+(silver+.4*strip)*mix(.59,.14,evening);
          #include <opaque_fragment>
        `)
     }
     if(bounce){
       shader.uniforms.coveLines={value:strips}
       shader.uniforms.coveTints={value:stripTints}
       shader.vertexShader='varying vec3 finishPosition;\n'+shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n finishPosition=(modelMatrix*vec4(transformed,1.)).xyz;')
       shader.fragmentShader='varying vec3 finishPosition;uniform vec4 coveLines['+strips.length+'];uniform vec3 coveTints['+strips.length+'];\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
          if(finishPosition.y>2.22){
            vec3 nw=inverseTransformDirection(normal,viewMatrix);
            vec3 falloff=vec3(0.);
            for(int i=0;i<${strips.length};i++){
              vec4 line=coveLines[i];
              vec3 v=line.xyz-finishPosition;
              float h=abs(line.w);
              if(line.w>0.)v.x-=clamp(v.x,-h,h);
              else v.z-=clamp(v.z,-h,h);
              float d2=dot(v,v);
              if(d2<.36){
                float dist=sqrt(d2+.00004);
                float facing=max(0.,dot(nw,v)/dist);
                float shield=1.-smoothstep(.007,.089,v.y);
                falloff+=coveTints[i]*shield*(.14+.86*facing)*(4.6*exp(-dist*18.)+.45*exp(-dist*5.))*(1.-smoothstep(.4,.6,dist));
              }
            }
            outgoingLight+=diffuseColor.rgb*falloff*mix(.55,1.82,evening);
          }
          #include <opaque_fragment>
       `)
     }
     spill.attach(shader)
     // Constrain half-float outliers from grazing, subpixel triangles
     // before resolving samples into the lighting buffer.
     shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
       if(any(isnan(outgoingLight))||any(isinf(outgoingLight)))outgoingLight=diffuseColor.rgb*.32;
       outgoingLight=clamp(outgoingLight,vec3(0.),vec3(12.));
       #include <opaque_fragment>
     `)
   }
   m.customProgramCacheKey=()=>(paneSpec?(m.name==='Glass'?'clear-':'aperture-'):'')+(['Light','Opal','Downlight'].includes(m.name)?'diffuser':wood?'grain':frost?'frosted-window':ribbed?'reeded':leaf?'blade':cloth?'pile':mirror?'silver':m.name==='Shade'?'linen':metal?'radiance':bounce?'recess-lines':'installed')
 })
 // Keep apertures recessed. Side views still see the baffle around the lens.
 const lenses=roof.userData.spots
 const glass=new T.InstancedMesh(new T.CircleGeometry(.013,20),new T.MeshBasicMaterial({color:new T.Color(7.2,7.2,7.2),side:T.DoubleSide}),lenses.length)

 glass.setColorAt(0,home)
 glass.frustumCulled=false
 glass.raycast=()=>{}
 scene.add(glass)
 const receivers=[]
 model.traverse(o=>{if(o.receiveShadow)receivers.push(o)})
 const dim=new T.Color(.017,.024,.042),dusk=new T.Color(.044,.079,.163)
 let reflectionDirty=true,sunDirty=true
 refreshLight=()=>{
   evening.value=night?1:0; interior.value=walk?1:0
   lamps.sync(night)
   furniture?.relight(night,walk)
   // Compact active apertures into one draw and suppress the local wall
   // wash in each disabled cove. The sun and occluders have not moved.
   glass.visible=walk;glass.count=0
   for(const [i,[x,y,z]] of lenses.entries()){
     if(!lamps.values[i])continue
     glass.setColorAt(glass.count,tint(i))
     glass.setMatrixAt(glass.count++,new T.Matrix4().makeRotationX(PI*.5).setPosition(x,y-.014,z))
   }
   glass.instanceColor.needsUpdate=true
   glass.instanceMatrix.needsUpdate=true
   strips.forEach((v,i)=>{v.y=lamps.values[lighting.coves[i]]?roof.userData.coves[i][1]:-20})
   gl.toneMappingExposure=walk&&!night?.90:.99
   // The directional light contributes no radiance after dark.
   for(const o of receivers)o.receiveShadow=!night
   sun.intensity=night?0:walk?.12:1.82
   sun.color.setHex(night?0x98bcff:0xfff1da)
   light.color.setHex(night?0xffe0c1:0xfffaff)
   light.groundColor.setHex(night?0xf3c39d:0xffe3c5)
   light.intensity=night?(walk?.109:.29):walk?.257:.94
   scene.environmentIntensity=night?(walk?.062:.082):walk?.139:.32
   scene.background=night?(walk?dusk:dim):(walk?bright:pale)
   for(const m of lit){
     if(m.name==='Shade'){m.opacity=night?.86:.82;m.emissive.setRGB(1,.97,.915);m.emissiveIntensity=night?.017:.43}
     if(m.name==='Window'){m.emissive.setRGB(1,.99,.97);m.emissiveIntensity=night?0:.14}
     if(m.name==='Light'){m.emissiveIntensity=night?5.2:1.68;m.emissive.setScalar(1)}
     if(m.name==='TouchRing'){
       m.color.setScalar(.1);m.emissive.setRGB(1,.92,.81)
       m.emissiveIntensity=lamps.values[123]?(night?1.8:2.15):(night?.285:.675)
     }
     if(m.name==='Downlight'){m.emissive.setScalar(1);m.emissiveIntensity=night?6:4.1}
     if(m.name==='Opal'){m.emissiveIntensity=night?2.86:1.65;m.emissive.setScalar(1)}
     if(m.name==='Display'){m.emissiveMap=m.map;m.emissive.setRGB(1,.89,.76);m.emissiveIntensity=night?.29:0}
   }
   reflectionDirty=true;redraw()
 }
 // Underlay shares the actual cut outline of the parquet. A subpixel
 // crack at an end grain can only reveal matching wood, never the sky.
 const backing=new T.Group()
 model.traverse(o=>{
   if(o.isMesh&&o.material.name==='Floor'){
     const layer=new T.Mesh(o.geometry,o.material)
     layer.matrix.copy(o.matrixWorld);layer.matrix.elements[13]-=.0018
     layer.matrixAutoUpdate=false;layer.raycast=()=>{}
     backing.add(layer)
   }
 })
 scene.add(backing)
 // Submit material compilation together before building the spatial index.
 // Compilers with parallel linking can work while the CPU computes bounds.
 draw.prepare?.(model,orbit,scene)
 prepareVisibility(scene,model)
 const reflect=makeMirrors(gl,scene,model,touch)
 const floorShadow=new T.Mesh(new T.PlaneGeometry(100,100),new T.ShadowMaterial({color:0x75604b,opacity:.075}))
 floorShadow.rotation.x=-PI/2;floorShadow.position.y=new T.Box3().setFromObject(model).min.y-.025
 floorShadow.receiveShadow=true;scene.add(floorShadow)
 const cityDay=new T.Color(.759,1.016,1.274),cityNight=new T.Color(.023,.048,.10)
 const pale=new T.Color(1.82,1.73,1.57),bright=new T.Color(3.45,3.38,3.1)
 configure(controls)
 const returning=homeward(controls,redraw)
 controls.addEventListener('change',()=>{
   if(!walk&&!flat){
     // Do not let a long pan or pinch take the camera below street level.
     const dy=Math.max(grade+.8-controls.target.y,grade+1.1-orbit.position.y)
     if(dy>0){controls.target.y+=dy;orbit.position.y+=dy}
   }
   if(pristine)redraw();else requestMotion()
 })
 controls.addEventListener('start',()=>{returning.stop();district.map.aim(null);cityFramed=false;pristine=false;hideHelp()})
 let refinement=0,passIndex=0,stable=false,pendingMotion=false
 // The very first drag after idle should not pay for a still exposure.
 function requestMotion(){pendingMotion=true;redraw()}
 function redraw(){
   if(refinement){cancelAnimationFrame(refinement);refinement=0}
   stable=false
   if(!dirty){dirty=true;requestAnimationFrame(frame)}
 }
 // Only settle a still picture. Input interrupts before any fresh draw,
 // so motion, door animation and a new lighting rig cannot share history.
 function refine(){
   refinement=0
   if(document.hidden||dirty)return
   draw(scene,camera,false,++passIndex)
   finish()
 }
 function finish(){
   if(passIndex+1<(draw.samples||1))refinement=requestAnimationFrame(refine)
   else stable=true
 }
 function view(){eye.lookAt(eye.position.x+Math.cos(yaw)*Math.cos(pitch),eye.position.y+Math.sin(pitch),eye.position.z+Math.sin(yaw)*Math.cos(pitch))}
 function updateDoor(d){
   const g=d.g,t=d.u*d.u*(3-2*d.u)
   if(g.userData.slide)g.position.copy(d.from).addScaledVector(new V(...g.userData.slide),t)
   else g.rotation.y=g.userData.openAngle*t
   g.updateMatrixWorld(true)
   d.c=Math.cos(g.rotation.y);d.s=Math.sin(g.rotation.y)
   d.automatic=!d.manual&&g.name!=='Entry'&&!g.name.startsWith('Fit')
   d.radius=Math.hypot(Math.max(-d.box.min.x,d.box.max.x)+.095,Math.max(-d.box.min.z,d.box.max.z)+.095)
   if(d.lastPose!==t){reflectionDirty=sunDirty=true;d.lastPose=t}
 }
 let homeDistance=23,primed=false
 const flight=approach(scene,orbit,controls.target,redraw)
 const credit=$('#map-credit')
 const quality=motionBudget()
 let settle,activeUntil=0,hadWindowMotion=false,wasMoving=false
 function frame(now){
   dirty=false
   const interval=now-prev
   const recent=prev>0&&interval<105
   const dt=Math.min(.06,Math.max(.008,(now-prev)/1000));prev=now
   const windowMotion=casements.step(dt,reduce)
   if(windowMotion){reflectionDirty=true;redraw()}
   if(hadWindowMotion&&!windowMotion)sunDirty=true
   hadWindowMotion=windowMotion
   const fittings=cabinetry.step(dt,reduce)
   if(fittings.active)redraw()
   // Reuse the sun cache through the sweep, refresh the final contact shadow.
   if(fittings.settled)reflectionDirty=sunDirty=true
   for(const d of actions)if(!d.f&&d.u!==d.to){
     d.u=reduce?d.to:clamp(d.u+Math.sign(d.to-d.u)*dt*(d.folds?1.22:2.6),0,1);if(d.folds)fold(d,d.u*d.u*(3-2*d.u));else updateDoor(d)
     if(d.u!==d.to)redraw()
   }
   cabinetry.sync()
   if(walk){
     const speed=dt*(keys.has('ShiftLeft')?2.7:1.45)
     const value=k=>+(keys.has(k))
     const a=value('KeyW')-value('KeyS')+value('ArrowUp')-value('ArrowDown'),b=value('KeyD')-value('KeyA')
     yaw+=(value('ArrowRight')-value('ArrowLeft'))*dt*1.45
     pitch=clamp(pitch+(value('KeyE')-value('KeyQ'))*dt,-1.43,1.43)
     if(a||b){destination=null;const m=speed/Math.hypot(a,b);go((a*Math.cos(yaw)-b*Math.sin(yaw))*m,(a*Math.sin(yaw)+b*Math.cos(yaw))*m)}
     if(destination)followPath(speed*1.55)
     if(destination||keys.size>1||keys.size===1&&!keys.has('ShiftLeft'))redraw()
     view()
   }
   if(dirty||recent||pendingMotion){
     pendingMotion=false
     activeUntil=now+110
     clearTimeout(settle);settle=setTimeout(redraw,130)
   }
   if(progress===98&&primed&&!reduce&&!walk&&!flat&&!cityTarget&&!warm)flight.start()
   returning.step(now)
   const lensCamera=flight.active?flight.step(now,night):camera
   const moving=returning.active||flight.active||now<activeUntil
   camera.updateMatrixWorld()
   if(destination||!waypoint.hidden)positionWaypoint()
   compass(lensCamera)
   const d=lensCamera.position.distanceTo(controls.target)
   if(lensCamera===orbit){
     const near=Math.min(42,Math.max(.12,(d-315)*.016))
     if(near!==orbit.near){orbit.near=near;orbit.updateProjectionMatrix()}
   }
   const lift=district.update(lensCamera,walk,flat,night,d,homeDistance,controls.target.distanceTo(center),controls.target,flight.active,returning.active)
   if(district.windows.parent===scene)district.windows.visible=walk
   credit.hidden=flat||walk
   model.visible=walk||flat||lift<.73
   garden.update(lensCamera,walk,flat,night)
   if(!walk&&!flat){
     garden.grove.visible=false
     floorShadow.visible=false
   }
   scene.background=flat||walk?(night?(walk?dusk:dim):(walk?bright:pale)):(night?cityNight:cityDay)
   // A night walk has no receivers for the sun. Defer its expensive
   // shadow pass until daylight or the floor shadow in the overview.
   // A 4K sun map is shared by all views. During a door sweep reuse it
   // until the leaf reaches its actual destination.
   const updateSun=(!night||!walk)&&(!moving||gates.every(d=>d.u===d.to))
   if(sunDirty&&model.visible&&(!sun.shadow.map||updateSun)){
     gl.shadowMap.needsUpdate=true
     sunDirty=false
   }
   reflect(camera,walk,moving,night,reflectionDirty)
   reflectionDirty=false
   if(walk)garden.focus(gl,camera,night,moving)
   passIndex=0
   const scale=quality(moving&&wasMoving,interval)
   wasMoving=moving
   draw(scene,lensCamera,moving,passIndex,scale)
   if(progress===98){
     // Upload the furnished rooms before the aerial move. Otherwise the
     // first near frame must allocate the full set of interior buffers.
     if(!primed&&!reduce&&!walk&&!flat&&!cityTarget&&!warm){primed=true;redraw();return}
     advance(100)
     requestAnimationFrame(reveal)
   }
   if(!moving&&!dirty)finish()
 }
 // Navigation and doors. Speculative probes never change a door's state.
 let waitingForDoor=false
 function passDoors(x,z,X,Z,action){
   for(const list of [gates,cabinetry.blockers])for(const d of list){
     const {g,c,s,radius:r}=d,b=d.obstacle||d.box
     if(action==='plan'&&d.automatic&&d.u<1)continue
     const origin=d.world||g.position
     const u=x-origin.x,v=z-origin.z,U=X-origin.x,V=Z-origin.z
     if(Math.min(u,U)>r||Math.max(u,U)<-r||Math.min(v,V)>r||Math.max(v,V)<-r)continue
     // Segment against an expanded door in its moving local coordinate system.
     const a=u*c-v*s,h=u*s+v*c,A=U*c-V*s,H=U*s+V*c
     const l=b.min.x-.095,k=b.max.x+.095,m=b.min.z-.095,n=b.max.z+.095
     if(Math.min(a,A)>=k||Math.max(a,A)<=l||Math.min(h,H)>=n||Math.max(h,H)<=m)continue
     if(a>l&&a<k&&h>m&&h<n){
       // An animated leaf may have swept into the viewer. Let them back out.
       if(Math.min(A-l,k-A,H-m,n-H)<Math.min(a-l,k-a,h-m,n-h))continue
     }else if(a!==A&&h!==H){
       const t1=(l-a)/(A-a),t2=(k-a)/(A-a),t3=(m-h)/(H-h),t4=(n-h)/(H-h)
       if(Math.max(Math.min(t1,t2),Math.min(t3,t4))>Math.min(Math.max(t1,t2),Math.max(t3,t4)))continue
     }
     if(action===true&&d.automatic&&(d.u<1||!d.to)){
       d.to=1;waitingForDoor=true;redraw();return 'wait'
     }
     return false
   }
   return true
 }
 function heightAt(x,z){
   return eyeHeight+((x>deck[0]&&x<deck[1]&&z>deck[2])? deck[4]*T.MathUtils.smoothstep(-z,-deck[3]-.10,-deck[3]+.09):0)
 }
 function go(dx,dz,slide=true){
   const p=eye.position
   if(slide)destination=null
   waitingForDoor=false
   const [x,z]=grid.move(p.x,p.z,dx,dz,passDoors,slide)
   const distance=Math.hypot(x-p.x,z-p.z)
   p.set(x,heightAt(x,z),z)
   const space=lamps.locate(x,z,room)
   const left=space===closet&&x<2.58
   if(space!==room||left!==leftBay){room=space;leftBay=left;roomLabel()}
   return distance
 }
 // Anchor the marker to the reachable endpoint, which can differ slightly
 // from the tap at the edge of a piece of furniture.
 const waypoint=$('#waypoint'),ground=new V()
 function positionWaypoint(){
   if(!destination){waypoint.hidden=true;return}
   const [x,z]=destination.path.at(-1)
   ground.set(x,heightAt(x,z)-eyeHeight,z)
   const angle=clamp((eye.position.y-ground.y)/ground.distanceTo(eye.position),.38,1)
   ground.project(eye)
   const visible=Math.abs(ground.x)<1&&Math.abs(ground.y)<1&&Math.abs(ground.z)<1
   if(!visible){if(!waypoint.hidden)waypoint.hidden=true;return}
   if(waypoint.hidden)waypoint.hidden=false
   const px=(ground.x+1)*canvas.clientWidth/2,py=(1-ground.y)*canvas.clientHeight/2
   waypoint.style.transform=`translate3d(${px-16}px,${py-16}px,0) scaleY(${angle})`
 }
 function walkTo(x,z,retries=1){
   const path=grid.route(eye.position.x,eye.position.z,x,z,passDoors)
   destination=path.length?{x,z,path,retries}:null
   if(!destination)tip('unreachable')
   redraw()
 }
 function followPath(budget){
   while(destination&&budget>1e-6){
     const {path,x,z,retries}=destination
     const dx=path[0][0]-eye.position.x,dz=path[0][1]-eye.position.z
     const dist=Math.hypot(dx,dz),step=Math.min(budget,dist)
     if(dist>1e-7){
       const moved=go(dx*step/dist,dz*step/dist,false)
       if(waitingForDoor)return
       if(moved+1e-7<step){
         destination=null
         if(retries)walkTo(x,z,retries-1)
         else tip('unreachable')
         return
       }
       budget-=step
     }
     if(dist>step)break
     path.shift()
     if(!path.length)destination=null
   }
 }
 // End navigation and doors.
 // Cap the long edge field, including ultrawides. Shorter edges are
 // derived from the actual viewport, without vertical correction or warping.
 function shape(){
    returning.stop()
    const ratio=resizeView(gl,orbit,touch)
    eye.aspect=ratio
    eye.fov=lens(73+Math.min(5,12*Math.abs(Math.log2(ratio))),ratio)
    eye.updateProjectionMatrix()
    if(!walk&&cityTarget&&cityFramed)placeCamera(orbit,controls,cityTarget)
    else if(!walk&&pristine)fit()
    else if(flat){
      const span=ortho.top-ortho.bottom
      ortho.left=-span*ratio/2;ortho.right=-ortho.left;ortho.updateProjectionMatrix()
    }
    redraw()
 }
 function fit(bearing){
   const w=canvas.clientWidth,h=canvas.clientHeight,ratio=w/h
   const tilt=flat?.0001:ratio>.98?.535:.43, az=flat?0:bearing??(ratio>.98?-.43:-.16)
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
   const centered=bearing!==undefined
   const distance=(centered?Math.max(hiX/x,-loX/x,hiY/top,-loY/btm):Math.max((hiX-loX)/(2*x),(hiY-loY)/(top+btm)))*1.012
   if(!flat)homeDistance=distance
   const offset=new V((hiX+loX)/2,(hiY+loY+(btm-top)*distance)/2,0).applyQuaternion(camera.quaternion)
   controls.target.copy(center)
   if(!centered)controls.target.add(offset)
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
 function stopMoving(){keys.clear();pointers.clear();destination=null;waypoint.hidden=true}
 function release(){
   pending=false;lockEpoch++;stopMoving()
   if(locked())document.exitPointerLock()
 }
 function grab(){
   if(!walk||touch||locked()||pending||!list.hidden||lamps.opened)return
   const epoch=++lockEpoch
   pending=true;resumeLook=false
   canvas.focus({preventScroll:true})
   const denied=()=>{
     if(!pending||epoch!==lockEpoch)return
     pending=false
     if(walk)tip('drag')
   }
   try{
     const r=canvas.requestPointerLock()
     r?.catch(denied)
   }catch{denied()}
 }
 document.addEventListener('pointerlockerror',()=>{
   if(!pending)return
   pending=false
   if(walk)tip('drag')
 })
 document.addEventListener('pointerlockchange',()=>{
   const active=locked()
   if(active&&(!pending||!walk||document.hidden)){release();return}
   pending=false
   const had=document.body.classList.contains('looking')
   document.body.classList.toggle('looking',active)
   if(active){
     resumeLook=false;canvas.focus({preventScroll:true})
     tip('locked')
   }else if(had&&walk){
     stopMoving();resumeLook=true
     if(!lamps.opened&&list.hidden)tip('paused')
   }
 })
 document.addEventListener('mousemove',e=>{
   if(!walk||!locked()||(!e.movementX&&!e.movementY))return
   yaw+=e.movementX*.00235
   pitch=clamp(pitch-e.movementY*.00235,-1.47,1.47)
   requestMotion()
 })
 // Relative device look. The optical axis in world coordinates is independent
 // of roll. Accumulate deltas so a manual pan never snaps back to the sensor.
 let anchor,permission,watching=false,ready=false
 function calibrate(){anchor=null}
 function motion(e){
   if(!walk||document.hidden||!list.hidden||lamps.opened||pointers.size){calibrate();return}
   if(![e.alpha,e.beta,e.gamma].every(Number.isFinite))return
   const rad=PI/180
   const f=new V(0,0,-1).applyEuler(new T.Euler(e.beta*rad,e.gamma*rad,e.alpha*rad,'ZXY'))
   const angle=screen.orientation?.angle??window.orientation??0
   const h=Math.atan2(f.x,f.y),v=Math.asin(clamp(f.z,-1,1))
   if(!ready){ready=true;tip('motion')}
   if(!anchor||angle!==anchor.angle){anchor={h,v,angle};return}
   const dh=Math.atan2(Math.sin(h-anchor.h),Math.cos(h-anchor.h)),dv=v-anchor.v
   if(Math.abs(dh)>.8||Math.abs(dv)>.8){anchor={h,v,angle};return}
   // Reject stationary hand tremor without losing slow turns. Compare
   // against the last applied pose, never the previous sensor event.
   const now=performance.now()
   if(!lookActive(anchor,Math.hypot(dh,dv),now))return
   const a=reduce?1:.52
   anchor.h+=dh*a;anchor.v+=dv*a
   if(Math.abs(v)<1.49)yaw+=dh*a
   pitch=clamp(pitch+dv*a,-1.47,1.47)
   requestMotion()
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
   if(document.hidden){
     release();unwatch()
     if(refinement){cancelAnimationFrame(refinement);refinement=0}
   }else{
     if(walk&&touch&&(!window.DeviceOrientationEvent?.requestPermission||permission))orient()
     redraw()
   }
 })
 function roomLabel(){
   $('#label').textContent=walk?entryName(room,leftBay):t('walk')
   $('#enter').title=t(walk?'resetRoom':'enter')
   $('#enter').setAttribute('aria-label',walk?t('resetHere',entryName(room,leftBay)):t('enter'))
 }
 function clearCity(){
   book?.close()
   if(!cityTarget)return
   cityTarget=null;book?.current(null)
   district.map.aim(null)
   if(fromLink())bookmark(null)
 }
 function mode(active,isFlat=false,retain=false){
   if(!retain)clearCity()
   returning.stop()
   flight.end()
   lamps.close()
   walk=active;flat=isFlat;stopMoving();pristine=true;resumeLook=false
   if(!walk){release();unwatch()}
   controls.enabled=!walk;controls.enableRotate=!flat
   controls.mouseButtons.LEFT=flat?T.MOUSE.PAN:T.MOUSE.ROTATE
   controls.touches.ONE=flat?T.TOUCH.PAN:T.TOUCH.ROTATE
   camera=walk?eye:flat?ortho:orbit
   controls.object=flat?ortho:orbit
   backing.visible=roof.visible=upper.visible=walk;floorShadow.visible=!walk
   refreshLight()
   for(const d of gates){
     if(d.manual)continue
     const fit=d.g.name.startsWith('Fit')
     d.to=d.u=+(fit ? walk&&room===closet&&(leftBay?['Fit09','Fit10']:['Fit11','Fit12']).includes(d.g.name) : d.g.name!=='Entry' && (walk||flat));updateDoor(d)
   }
   for(const [id,b] of [['#all',!walk&&!flat],['#plan',flat],['#enter',walk]])$(id).setAttribute('aria-pressed',String(b))
   roomLabel()
   menu(false);hideHelp();shape()
 }
 function enter(i,guide=false,left=false){
   room=i;leftBay=room===closet&&left
   const [,startX,startZ,a,tilt]=leftBay?[null,1.88,3.56,-Math.PI/2,-.22]:rooms[i]
   const [x,z]=grid.nearest(startX,startZ)
   eye.position.set(x,heightAt(x,z),z);yaw=a;pitch=tilt??-.103;view()
   mode(true)
   if(touch){if(guide)tip('swipe');orient()}
   else grab()
 }
 function menu(show){
   if(show){book?.close();flight.end()}
   lastTap=null
   hideHelp();calibrate();if(show){lamps.close();release()}else if(walk)redraw();list.hidden=!show;chooser.setAttribute('aria-expanded',String(show))
   Array.from(list.children).forEach((b,i)=>b.setAttribute('aria-current',String(walk&&entryIndex()===i)))
 }
 function hideHelp(){
   clearTimeout(helpTimer);help.classList.remove('show')
   help.setAttribute('aria-hidden','true')
 }
 function tip(key,name){
   clearTimeout(helpTimer);help.removeAttribute('aria-hidden')
   help.dataset.text=key;help.textContent=t(key,name)
   help.classList.add('show');helpTimer=setTimeout(hideHelp,name?2400:3900)
 }
 entries.forEach(({i,left})=>{
    const b=document.createElement('button');b.textContent=entryName(i,left);b.onclick=()=>{enter(i,!walk,left);canvas.focus({preventScroll:true})};list.append(b)
 })
 chooser.onclick=e=>{menu(list.hidden);if(!list.hidden&&e.detail===0)list.children[entryIndex()].focus()}
 chooser.addEventListener('keydown',e=>{
   if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return
   e.preventDefault()
   if(list.hidden)menu(true)
   list.children[entryIndex()].focus()
 })
 list.addEventListener('keydown',e=>{
   if(e.metaKey||e.ctrlKey||e.altKey||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))return
   const buttons=Array.from(list.children),i=buttons.indexOf(e.target),end=buttons.length-1
   const columns=getComputedStyle(list).gridTemplateColumns.split(' ').length
   const next={ArrowLeft:i-1,ArrowRight:i+1,ArrowUp:i-columns,ArrowDown:i+columns,Home:0,End:end}
   e.preventDefault();buttons[clamp(next[e.key],0,end)].focus()
 })
 function visit(place,instant=false){
   if(editor?.opened)editor.leave()
   if(walk||flat)mode(false,false,true)
   flight.end();lamps.close();menu(false);stopMoving();hideHelp();lastTap=null
   book.close()
   cityTarget=place;cityFramed=true
   const origin=place.parent||place.key
   book.current(origin)
   district.map.aim({...place,key:origin})
   pristine=false
   returning.begin(()=>placeCamera(orbit,controls,place),reduce||instant)
   bookmark(place)
   canvas.focus({preventScroll:true});redraw()
 }
 ui.visit=visit
 ui.opening=()=>{flight.end();lamps.close();menu(false);release();hideHelp();lastTap=null}
 function recenter(){
   clearCity()
   if(editor?.opened){editor.overview();return}
   const jump=walk||flight.active
   const wasFlat=flat
   if(jump)mode(false)
   lamps.close();menu(false);stopMoving();hideHelp();lastTap=null
   // The cube still restores the original composition. The locator keeps
   // the current compass heading with the actual pivot at the home centre.
   pristine=false
   returning.begin(bearing=>fit(wasFlat?0:bearing),reduce||jump)
   redraw()
 }
 ui.tip=tip
 ui.resize=()=>{stopMoving();calibrate();lastTap=null;shape()}
 $('#recenter').onclick=recenter
 $('#all').onclick=()=>mode(false)
 $('#plan').onclick=()=>mode(false,true)
 $('#enter').onclick=()=>enter(room,!walk,leftBay)
 // Dismissing a menu must not also start an orbit, drag a cabinet or
 // activate whatever sits underneath the pointer.
 document.addEventListener('pointerdown',e=>{
   if(list.hidden||list.contains(e.target)||chooser.contains(e.target))return
   menu(false)
   if(e.target===canvas){
     e.stopPropagation();e.preventDefault();chooser.focus({preventScroll:true})
   }
 },true)
 document.addEventListener('focusin',e=>{
   if(!list.hidden&&!list.contains(e.target)&&e.target!==chooser)menu(false)
 })
 function point(e){return new T.Vector2(e.clientX/canvas.clientWidth*2-1,1-e.clientY/canvas.clientHeight*2)}
 function pick(e,includeSmoke=false){
   ray.setFromCamera(point(e),camera)
   const hits=[]
   model.traverseVisible(o=>{
     if(o.isMesh&&o.layers.test(ray.layers)&&(casements.has(o)||meshToGate.has(o)||o.material.opacity>.25||(includeSmoke&&o.material.name==='Smoke')))o.raycast(ray,hits)
   })
   let nearest
   for(const hit of hits){
     if(nearest&&hit.distance>=nearest.distance)continue
     // The reading lamp has a translucent outer shade. Keep other tinted
     // glass click-through as before.
     if(hit.object.material.name==='Smoke'&&lightSwitch(hit)==null)continue
     nearest=hit
   }
   return nearest
 }
 let lastTap=null
 function activate(d){
   d.manual=true;d.automatic=false
   if(d.f)cabinetry.toggle(d)
   else d.to=+!d.to
   lastTap=null;destination=null;hideHelp();redraw()
 }
 onChange(()=>{
   roomLabel()
   Array.from(list.children).forEach((el,i)=>{el.textContent=entryName(entries[i].i,entries[i].left)})
   if(lastTap&&help.classList.contains('show'))help.textContent=t(help.dataset.text,entryName(lastTap.i,lastTap.left))
 })
 function tap(e){
   const t=performance.now(),hit=pick(e,true)
   if(casements.toggle(hit?.object)){lastTap=null;destination=null;hideHelp();redraw();return}
   const d=meshToGate.get(hit?.object)
   if(d){activate(d);return}
   const circuit=lightSwitch(hit)
   if(circuit!=null){
     lastTap=null;destination=null;hideHelp()
     lamps.toggleLight(circuit)
     return
   }
   if(walk&&resumeLook&&e.pointerType==='mouse'){grab();return}
   if(!hit){
     if(!walk&&!flat&&!editor?.opened&&district.city.visible&&orbit.position.distanceTo(center)>80){
       const building=nextSite(district.map.pick(ray),cityTarget)
       if(building){visit(building);return}
     }
     lastTap=null;return
   }
   if(!walk){
     const p=hit.point
     // Partition first. A closer viewpoint can be on the far side of a wall.
     let i=lamps.locate(p.x,p.z,null)
     if(i==null){
       let best=Infinity
       rooms.forEach(([,x,z],n)=>{const dist=Math.hypot(x-p.x,z-p.z);if(dist<best){best=dist;i=n}})
     }
     const left=i===closet&&p.x<2.58
     if(lastTap&&t-lastTap.t<420&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<32){
       enter(lastTap.i,true,lastTap.left);lastTap=null
     }else{
       lastTap={t,x:e.clientX,y:e.clientY,i,left}
       tip(e.pointerType==='touch'?'enterTap':'enterClick',entryName(i,left))
     }
   }else if(hit.point.y<.12){
     walkTo(hit.point.x,hit.point.z)
   }
 }
 pantryDrag({canvas,cabinets:cabinetry,camera:()=>camera,locked:()=>locked()||editor?.opened,activate,
   pick:(e,d)=>meshToGate.get(pick(e)?.object)===d,
   motion:finished=>{destination=null;hideHelp();if(finished)reflectionDirty=sunDirty=true;requestMotion()}
 })
 const distance=()=>{const [a,b]=pointers.values();return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}
 const withinTap=(p,e)=>Math.hypot(e.clientX-p.startX,e.clientY-p.startY)<(e.pointerType==='touch'?7:3)
 canvas.addEventListener('pointerdown',e=>{
   if(editor?.opened||e.button!==0)return
   hideHelp();destination=null;waypoint.hidden=true
   if(locked()){
     view();eye.updateMatrixWorld();tap({clientX:canvas.clientWidth/2,clientY:canvas.clientHeight/2})
     return
   }
   calibrate()
   canvas.setPointerCapture(e.pointerId)
   const {clientX:x,clientY:y}=e
   pointers.set(e.pointerId,{x,y,startX:x,startY:y,first:performance.now()})
   if(pointers.size>1){
     lastTap=null
     for(const p of pointers.values())p.multi=true
   }
 })
 canvas.addEventListener('pointermove',e=>{
   const p=pointers.get(e.pointerId);if(!p)return
   const pinch=pointers.size===2?distance():0
   const dx=e.clientX-p.x,dy=e.clientY-p.y
   p.x=e.clientX;p.y=e.clientY
   // Keep the last finger of a pinch from starting a fresh pan or tap.
   // OrbitControls listens on the document, so suppress jitter there too.
   const suppress=p.multi ? pointers.size!==2 : !p.dragging&&withinTap(p,e)
   if(suppress){e.stopPropagation();return}
   p.dragging=true;lastTap=null
   if(!walk)return
   if(pinch){
     const step=clamp((distance()-pinch)*.009,-.15,.15)
     if(!step)return
     go(step*Math.cos(yaw),step*Math.sin(yaw))
   }else{
     const speed=2*Math.tan(eye.fov*PI/360)/canvas.clientHeight
     yaw-=dx*speed;pitch=clamp(pitch+dy*speed,-1.47,1.47)
   }
   requestMotion()
 })
 canvas.addEventListener('pointerup',e=>{
   const p=pointers.get(e.pointerId);pointers.delete(e.pointerId)
   if(p&&!p.multi&&!p.dragging&&withinTap(p,e)&&performance.now()-p.first<520){
     tap(e)
   }
 })
 for(const k of ['pointercancel','lostpointercapture'])canvas.addEventListener(k,e=>{
   if(pointers.delete(e.pointerId))lastTap=null
 })
 canvas.addEventListener('wheel',e=>{
   if(!walk||lamps.opened||!list.hidden)return
   e.preventDefault();hideHelp()
   const step=clamp(-e.deltaY*.0026,-.16,.16);go(step*Math.cos(yaw),step*Math.sin(yaw));requestMotion()
 },{passive:false})
 window.addEventListener('keydown',e=>{
   if(editor?.opened||e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return
   if(e.code!=='Escape'&&e.target?.matches?.('select,input,textarea,[contenteditable]'))return
   if(e.code==='KeyF'&&e.shiftKey&&!$('#fullscreen').hidden&&document.body.classList.contains('ready')){
     e.preventDefault()
     if(!e.repeat)screenMode.toggle()
     return
   }
   if(e.code==='KeyL'&&!e.isComposing&&!e.shiftKey){
     e.preventDefault();if(!e.repeat)lamps.toggle(true);return
   }
   if(lamps.opened){
     if(e.code==='Escape'&&!e.repeat){e.preventDefault();lamps.close(true);redraw()}
     return
   }
   if(e.code==='Tab'&&locked()){release();return}
   if(e.code==='Escape'){
     if(e.repeat)return
     if(locked()||pending){release();return}
     if(screenMode.active())return
     if(!list.hidden){menu(false);chooser.focus()}else mode(false)
   }else if(e.code==='Home'){e.preventDefault();if(!e.repeat)recenter()}
   else if(e.code==='Digit1')mode(false)
   else if(e.code==='Digit2')mode(false,true)
   else if(e.code==='Digit3')enter(room,!walk,leftBay)
   else if(walk&&list.hidden&&e.code==='KeyF'&&!e.shiftKey&&!e.repeat&&!e.isComposing){
     view()
     const door=nearbyDoor({canvas,eye,gates:actions,meshToGate,pick})
     if(door){e.preventDefault();activate(door)}
   }
   else if(walk&&list.hidden&&/^(Key[WASDQE]|ShiftLeft|Arrow(Left|Right|Up|Down))$/.test(e.code)){e.preventDefault();hideHelp();keys.add(e.code);redraw()}
   else if(!walk&&list.hidden&&!lamps.opened){
     if(e.code.startsWith('Arrow')||e.code==='Equal'||e.code==='Minus')returning.stop()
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
 const dial=$('#compass')
 function fly(){
   if(editor?.opened)editor.leave()
   mode(false);flight.start()
 }
 onChange(()=>{
   dial.title=document.documentElement.lang.startsWith('zh')?'重播空中视角':'Replay aerial approach'
   dial.setAttribute('aria-label',dial.getAttribute('aria-label')+' · '+dial.title)
 })
 dial.onclick=()=>flight.active?flight.end():fly()
 for(const event of ['wheel','pointerdown'])canvas.addEventListener(event,e=>{
   if(!flight.active)return
   flight.end();e.stopImmediatePropagation();e.preventDefault()
 },{capture:true,passive:false})
 window.addEventListener('keydown',e=>{
   if(!flight.active||e.code!=='Escape'||screenMode.active())return
   flight.end();e.stopImmediatePropagation();e.preventDefault()
 },true)
 furniture=arrangement({model,lamps,cabinetry,actions,grid,lighting,spill,nav,gates,
   change(){reflectionDirty=sunDirty=true;refreshLight()}
 })
 let previous
 editor=furniturePanel({furniture,scene,canvas,controls,onChange,roomName,rooms,
   camera:()=>camera,redraw,requestMotion,pick,
   open(){
     const where=walk?lamps.locate(eye.position.x,eye.position.z,room)
       :!flight.active&&orbit.position.distanceTo(controls.target)<11?lamps.locate(controls.target.x,controls.target.z,1):1
     previous={walk,eye:eye.position.clone(),yaw,pitch}
     mode(false)
     pristine=false;controls.maxDistance=54;controls.maxPolarAngle=.98
     controls.screenSpacePanning=false;controls.zoomToCursor=false
     return where
   },
   switchView(plan){
     camera.clearViewOffset();mode(false,plan);pristine=false
   },
   close(){
     camera.clearViewOffset()
     controls.screenSpacePanning=true;controls.zoomToCursor=true
     controls.maxDistance=3650;controls.maxPolarAngle=PI*.473
     if(previous.walk){
       const [x,z]=grid.nearest(previous.eye.x,previous.eye.z)
       eye.position.set(x,heightAt(x,z),z);yaw=previous.yaw;pitch=previous.pitch
       view();mode(true)
       if(touch)orient()
       else resumeLook=true
     }else{
       camera.updateProjectionMatrix();redraw()
     }
   },
   invalidated(){reflectionDirty=sunDirty=true;redraw()}
 })
 if(DEBUG)globalThis.testView={furniture,editor,district,flight,returning,center,cabinetry,meshToGate,casements,garden,lamps,report:()=>({done:stable,aa:draw.stats,pass:passIndex+1,draws:gl.info.render.frame,mirror:reflect.report?.()}),model,gl,enter,mode,eye,orbit,ortho,controls,scene,gates,rooms,grid,redraw,actions,shades,passDoors,activate,go,pick}
 mode(false,false,true)
 const link=fromLink()
 if(link)visit(link,true)
 else if(warm){
   if(warm.mode==='plan')mode(false,true)
   else if(warm.mode==='enter')enter(room)
   else if(warm.mode==='compass')fly()
   else if(!reduce&&warm.mode!=='all'){
     orbit.position.copy(warm.eye)
     controls.target.copy(warm.target);controls.update()
     recenter()
   }
 }
 window.addEventListener('hashchange',()=>{
   const p=fromLink()
   if(p)visit(p)
   else if(cityTarget)recenter()
 })
}

// Day/night control. Keep the scene and the current camera independent.
{
 const button=$('#night')
 function applyNight(value){
   setNight(value)
   button.setAttribute('aria-pressed',String(night))
   nightLabel()
   document.body.classList.toggle('night',night)
   $('meta[name="theme-color"]').content=night?'#191b20':'#f2f1ed'
 }
 function nightLabel(){button.title=t(night?'toDay':'toNight')}
 onChange(nightLabel)
 applyNight(false)
 button.addEventListener('click',()=>{
   if(!list.hidden)chooser.click()
   applyNight(!night)
 })
 // N is also available while the browser has the pointer locked.
 window.addEventListener('keydown',e=>{
   if(e.defaultPrevented||e.repeat||e.isComposing||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||e.code!=='KeyN')return
   if(e.target?.matches?.('select,input,textarea,[contenteditable]'))return
   if(!document.body.classList.contains('ready'))return
   e.preventDefault()
   applyNight(!night)
 })
}
// End day/night control.
