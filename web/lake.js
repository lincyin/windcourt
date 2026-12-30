import * as T from 'three'
import {field} from './weather.js'

// An oblique view across the water needs the actual skyline. Use one
// reduced target for the visible lake, never a cube map or the interior.
export function lakeView(gl,u,air,compact){
 const frame={value:null},mirror=new T.Camera(),scratch=new T.Scene()
 const image=new T.Matrix4(),invert=new T.Matrix4(),projector=new T.Matrix4()
 const source={value:projector}
 const size=compact?448:832
 const sky=new T.Color()
 scratch.background=sky
 mirror.matrixAutoUpdate=mirror.matrixWorldAutoUpdate=false
 const material=new T.ShaderMaterial({
   side:T.DoubleSide,uniforms:{dusk:u.dusk,cut:u.cut,reflected:frame,projector:source,wind:{value:field}},
   vertexShader:`
     varying vec3 P;
     varying vec4 reflectedClip;
     uniform mat4 projector;
     void main(){
       P=position;reflectedClip=projector*vec4(P,1.);
       gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.);
     }`,
   fragmentShader:air+/* glsl */`
    varying vec4 reflectedClip;
    uniform sampler2D reflected,wind;
    void main(){
      vec3 view=normalize(cameraPosition-P);
      float angle=abs(view.y);
      vec2 q=mat2(.967,-.255,.255,.967)*P.xz;
      vec2 uv=reflectedClip.xy/reflectedClip.w*.5+.5;
      float swell=texture2D(wind,q*.000033).r;
      float farWave=texture2D(wind,q*vec2(.000032,.00036)+swell*.043).r;
      float fine=texture2D(wind,q*vec2(.00035,.00158)+.036*farWave).r;
      float slope=(farWave-.52)*.84+(fine-.5)*.52;
      float foam=texture2D(wind,q*vec2(.0013,.004)+farWave*.03).r;
      float taper=1.-smoothstep(.027,.82,angle);
      float r=.41+.59*taper;
      vec2 d=vec2(.005*(fine-.5),.021*slope+.008*(foam-.5))*r;
      vec2 trail=vec2(.00034,.002+r*.0039);
      vec3 a=texture2D(reflected,uv+d).rgb;
      vec3 b=texture2D(reflected,uv+d+trail).rgb+texture2D(reflected,uv+d-trail).rgb;
      vec3 echo=a*.61+.195*b;
      float fresnel=.316+.48*pow(1.-min(1.,angle),3.);
      float grain=.4*swell+.29*farWave+.2*fine+.11*foam;
      vec3 water=mix(vec3(.011,.088,.097),vec3(.063,.236,.251),grain);
      vec3 day=mix(water,echo*vec3(.615,.773,.827),fresnel);
      float glint=pow(max(0.,dot(view,normalize(vec3(-.48,1.,.30)))),32.);
      day+=glint*(.033+.16*smoothstep(.47,.87,foam))*vec3(.935,.915,.728);
      day+=vec3(.052,.056,.061)*max(0.,slope+.39)*(.52+glint);
      vec3 lights=texture2D(reflected,uv+d+trail*3.1).rgb+texture2D(reflected,uv+d-trail*3.1).rgb;
      vec3 night=(.73*echo+.112*lights)*(.35+.48*taper+.26*grain)+vec3(.002,.007,.012)*grain;
      gl_FragColor=vec4(aerial(mix(day,night,dusk)),.36);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
 })
 let rt,signature='',ever=0
 function clear(){
   frame.value=null
   rt?.dispose();rt=null
   signature='';ever=0
 }
 function update(camera,lake,group,dark,changing){
   if(!lake){clear();return}
   const now=performance.now()
   // Reproject the last capture during flight. Stable multisample passes
   // reuse the exact same target, even on high pixel density displays.
   if(changing&&rt&&now-ever<65)return
   image.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
   const visible=group.children.filter(m=>m.visible&&m!==lake)
   const sig=dark+'|'+visible.map(m=>m.id).join('.')
   if(rt&&signature===sig&&image.equals(projector))return
   signature=sig;ever=now
   const h=lake.geometry.boundingBox.min.y
   invert.makeScale(1,-1,1);invert.elements[13]=2*h
   mirror.matrixWorld.multiplyMatrices(invert,camera.matrixWorld)
   mirror.matrixWorldInverse.copy(mirror.matrixWorld).invert()
   mirror.projectionMatrix.copy(camera.projectionMatrix)
   mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
   projector.copy(image)
   if(!rt)rt=new T.WebGLRenderTarget(size,Math.round(size*.72),{depthBuffer:true})
   frame.value=rt.texture
   if(dark)sky.setRGB(.016,.032,.063)
   else sky.setRGB(.31,.537,.733)
   const before=gl.getRenderTarget()
   try{
     // Share only the current visible tiles for this draw, without reparenting.
     scratch.children=visible
     gl.setRenderTarget(rt)
     gl.render(scratch,mirror)
   }finally{
     gl.setRenderTarget(before)
     scratch.children=[]
   }
 }
 return {material,update,clear}
}
