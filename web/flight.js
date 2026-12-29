import * as T from 'three'

// Two decks of clouds at world heights. Looking down through moving gaps
// gives independent parallax at both depths, with no screen-space wipe.
function clouds(){
 let seed=1944
 const pixels=new Uint8Array(256*256)
 for(let i=0;i<pixels.length;i++)pixels[i]=(seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>24
 const field=new T.DataTexture(pixels,256,256,T.RedFormat)
 field.wrapS=field.wrapT=T.RepeatWrapping
 field.magFilter=field.minFilter=T.LinearFilter;field.needsUpdate=true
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
      vec2 slope=v.xz/max(.17,-v.y);
      vec2 a=cameraPosition.xz+slope*(cameraPosition.y-270.);
      vec2 b=cameraPosition.xz+slope*(cameraPosition.y-126.);
      float hi=smoothstep(.388,.68,cloud(a*.012+3.7))*smoothstep(236.,332.,cameraPosition.y);
      float lo=smoothstep(.473,.709,cloud(b*.018-13.))*smoothstep(103.,200.,cameraPosition.y);
      float density=1.-(1.-hi)*(1.-lo*.89);
      vec3 c=mix(vec3(.88,1.09,1.32),vec3(3.42,3.36,3.25),hi*.73+lo*.27);
      c=mix(c,c*vec3(.018,.027,.056),evening);
      gl_FragColor=vec4(c,density*.77);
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
   const t=Math.min(1,elapsed/6550)
   if(t>=1){end();return orbit}
   const ease=t*t*(3-2*t)
   polar.setFromVector3(delta.copy(orbit.position).sub(target))
   const progress=ease
   const d=polar.radius*Math.pow(Math.max(2,820/polar.radius),1-progress)
   camera.copy(orbit,false)
   camera.fov+=7*(1-ease)
   camera.near=Math.max(.12,(d-100)*.018)
   camera.updateProjectionMatrix()
   const tilt=polar.phi+(.785-polar.phi)*(1-ease)+.219*Math.sin(Math.PI*ease)
   camera.position.setFromSphericalCoords(d,tilt,polar.theta-1.26*(1-T.MathUtils.smoothstep(t,.21,.98))).add(target)
   camera.lookAt(target);camera.updateMatrixWorld()
   sky.visible=camera.position.y>103
   sky.material.uniforms.evening.value=+night
   redraw()
   return camera
 }
 return {start,end,step,get active(){return active},get progress(){return elapsed/6550}}
}
