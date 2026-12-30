import * as T from 'three'
import {field} from './weather.js'

// Two small instance streams per active region. No individual scene nodes,
// per-tree material variants or dynamic street lights.
export function boulevard(u,air){
 const leaf=new T.ShaderMaterial({
   uniforms:{...u,noiseField:{value:field}},
   vertexShader:`
    attribute vec4 stand;
    varying vec3 P;
    varying vec2 loc;
    varying float seed;
    void main(){
      vec3 world=stand.xyz;
      float size=stand.w;
      seed=fract((stand.x+stand.z)*.1746);
      loc=position.xy;
      vec3 pivot=world+vec3(0.,size*.61,0.);
      vec3 ray=pivot-cameraPosition;
      float r=length(ray);
      vec3 dx=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
      vec3 dy=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
      P=pivot+size*(dx*(.36+.125*seed)*loc.x+dy*.486*loc.y);
      gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      if(r>2260.)gl_Position=vec4(0.,0.,2.,1.);
    }`,
   fragmentShader:air+`
    uniform sampler2D noiseField;
    varying vec2 loc;
    varying float seed;
    void main(){
      vec2 q=loc*vec2(1.,1.08)-vec2(0.,.094);
      float v=texture2D(noiseField,loc*.034+seed).r;
      float h=1.-dot(q,q)+.46*(v-.57);
      if(h<.0)discard;
      float k=clamp(.39+.69*sqrt(h)+.47*q.y+.21*q.x,0.,1.35);
      vec3 tint=mix(vec3(.036,.129,.076),vec3(.144,.241,.073),seed);
      vec3 c=tint*(.36+.76*v)*k;
      c=mix(c,c*vec3(.091,.152,.226)+vec3(.002,.004,.009),dusk);
      gl_FragColor=vec4(aerial(c),.36);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
 })
 const lamp=new T.ShaderMaterial({
   uniforms:{dusk:u.dusk},transparent:true,blending:T.AdditiveBlending,depthWrite:false,
   vertexShader:`
    attribute vec4 stand;
    varying float tint,level;
    varying vec2 loc;
    uniform float dusk;
    void main(){
      float dist=distance(cameraPosition,stand.xyz);
      tint=fract(stand.x*.038+stand.z*.268);
      level=(1.-smoothstep(680.,2310.,dist))*dusk;
      loc=position.xy;
      vec4 eye=viewMatrix*vec4(stand.xyz+vec3(0.,stand.w*.66,0.),1.);
      eye.xy+=loc*(3.12+.00187*dist);
      gl_Position=projectionMatrix*eye;
      if(level==0.)gl_Position=vec4(0.,0.,2.,1.);
    }`,
   fragmentShader:`
    varying float tint,level;
    varying vec2 loc;
    void main(){
      float r=dot(loc,loc);
      float light=(exp(-r*8.3)*.16+exp(-r*86.)*.8+exp(-r*198.)*.8);
      vec3 c=mix(vec3(1.,.68,.36),vec3(1.,.902,.72),tint);
      gl_FragColor=vec4(c,level*light);
    }`
 })
 return ({trees,lamps,extent:[x,z]},compact)=>{
   let bytes=0
   const groups=[]
   for(const [sequence,type,material] of [[trees,'Avenues',leaf],[lamps,'Streetlights',lamp]]){
     const n=Math.floor(sequence.length/3*(compact?.68:1))
     if(!n)continue
     const g=new T.InstancedBufferGeometry()
     g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
     g.setIndex([0,1,2,0,2,3])
     const data=new Float32Array(n*4)
     for(let i=0,j=0;i<n;i++,j+=3){
       data[i*4]=x+sequence[j];data[i*4+1]=sequence[j+2]-12.4
       data[i*4+2]=z+sequence[j+1];data[i*4+3]=6+((i*739)%791)*.0094
     }
     g.setAttribute('stand',new T.InstancedBufferAttribute(data,4))
     g.instanceCount=n
     bytes+=data.byteLength
     const m=new T.Mesh(g,material)
     m.frustumCulled=false
     m.raycast=()=>{};m.name=type
     groups.push(m)
   }
   return {groups,bytes}
 }
}
