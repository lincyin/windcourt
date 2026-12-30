import * as T from 'three'
import {field} from './weather.js'

// Two decks of clouds at world heights. Looking down through moving gaps
// gives independent parallax at both depths, with no screen-space wipe.
function clouds(){
 const mat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,depthTest:false,
  uniforms:{field:{value:field},evening:{value:0}},
  vertexShader:`
  varying vec3 direction;
  void main(){
    vec3 ray=vec3(position.x/projectionMatrix[0].x,position.y/projectionMatrix[1].y,-1.);
    direction=ray*mat3(viewMatrix);
    gl_Position=vec4(position.xy,0.,1.);
  }`,
  fragmentShader:`
    varying vec3 direction;
    uniform sampler2D field;
    uniform float evening;
    float cloud(vec2 p){
      mat2 R=mat2(1.6,1.18,-1.18,1.6);
      float f=0.,w=.49;
      for(int k=0;k<6;k++){
        f+=w*texture2D(field,p/256.).r;
        p=R*p+11.3;
        w*=.531;
      }
      return f;
    }
    void main(){
      vec3 v=normalize(direction);
      // Fade at grazing angles. Clamping the projection alone would turn
      // the horizon into vertical streaks on portrait screens.
      float grazing=smoothstep(.014,.327,-v.y);
      vec2 slope=v.xz/max(.028,-v.y);
      vec2 a=cameraPosition.xz+slope*(cameraPosition.y-505.);
      vec2 b=cameraPosition.xz+slope*(cameraPosition.y-378.);
      float hi=smoothstep(.388,.68,cloud(a*.012+3.7))*smoothstep(505.,668.,cameraPosition.y);
      float lo=smoothstep(.473,.709,cloud(b*.018-13.))*smoothstep(378.,529.,cameraPosition.y);
      float density=(1.-(1.-hi)*(1.-lo*.79))*grazing;
      vec3 c=mix(vec3(.88,1.09,1.32),vec3(3.42,3.36,3.25),hi*.73+lo*.27);
      c=mix(c,c*vec3(.018,.027,.056),evening);
      gl_FragColor=vec4(c,density*.79);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
 })
 const mesh=new T.Mesh(new T.PlaneGeometry(2,2),mat)
 mesh.frustumCulled=false;mesh.renderOrder=1500;mesh.raycast=()=>{}
 return mesh
}
export function approach(scene,orbit,target,redraw){
 const sky=clouds(),camera=new T.PerspectiveCamera()
 scene.add(sky);sky.visible=false
 let time=null,elapsed=0,active=false
 const delta=new T.Vector3(),polar=new T.Spherical()
 function end(){
   if(!active)return
   active=sky.visible=false
   document.body.classList.remove('approach')
   redraw()
 }
 function start(){
   active=true;elapsed=0;time=null
   document.body.classList.add('approach')
   redraw()
 }
 function step(now,night){
   if(!active)return orbit
   if(time!==null)elapsed+=Math.min(100,Math.max(0,now-time))
   time=now
   const t=Math.min(1,elapsed/7450)
   if(t>=1){end();return orbit}
   const ease=t*t*(3-2*t)
   polar.setFromVector3(delta.copy(orbit.position).sub(target))
   const progress=ease
   const d=polar.radius*Math.pow(Math.max(2,1920/polar.radius),1-progress)
   camera.copy(orbit,false)
   camera.fov+=7*(1-ease)
   camera.near=Math.max(.12,(d-100)*.018)
   camera.updateProjectionMatrix()
   const tilt=polar.phi+(1.219-polar.phi)*(1-ease)+.041*Math.sin(Math.PI*ease)
   camera.position.setFromSphericalCoords(d,tilt,T.MathUtils.lerp(-.826,polar.theta,T.MathUtils.smoothstep(t,.12,.96))-.37*Math.sin(Math.PI*ease)).add(target)
   camera.lookAt(target);camera.updateMatrixWorld()
   sky.visible=camera.position.y>378
   sky.material.uniforms.evening.value=+night
   redraw()
   return camera
 }
 return {start,end,step,get active(){return active},get progress(){return elapsed/7450}}
}
