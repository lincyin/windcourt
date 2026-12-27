import * as T from 'three'
// Contact shading in view space. Render only on demand; do not keep a history buffer.
export function ambient(gl,small){
  if(!gl.extensions.has('EXT_color_buffer_float'))return (scene,cam)=>gl.render(scene,cam)
  const depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType)
  const buffer=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture,samples:Math.min(gl.capabilities.maxSamples,small?2:4)})
  const shape=new T.Vector2(), size=new T.Vector2()
  const pass=new T.Scene(),eye=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const material=new T.ShaderMaterial({
   depthTest:false,depthWrite:false,
   uniforms:{image:{value:buffer.texture},zbuf:{value:depthTexture},size:{value:size},inv:{value:new T.Matrix4()},lens:{value:1},pers:{value:1}},
   vertexShader:'varying vec2 uvv;void main(){uvv=uv;gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader:`
    varying vec2 uvv;
    uniform mat4 inv;
    uniform vec2 size;
    uniform float lens, pers;
    uniform sampler2D image;
    uniform highp sampler2D zbuf;
    vec3 viewPoint(vec2 f){
     vec4 p=inv*vec4(f*2.-1.,texture2D(zbuf,f).r*2.-1.,1.);
     return p.xyz/p.w;
    }
    void main(){
      vec3 rgb=texture2D(image,uvv).rgb;
      vec3 p=viewPoint(uvv);
      if(texture2D(zbuf,uvv).r<.999999){
        vec2 texel=1./size;
        vec3 L=p-viewPoint(uvv-vec2(texel.x,0.)), R=viewPoint(uvv+vec2(texel.x,0.))-p;
        vec3 B=p-viewPoint(uvv-vec2(0.,texel.y)), T=viewPoint(uvv+vec2(0.,texel.y))-p;
        vec3 n=normalize(cross(abs(L.z)<abs(R.z)?L:R,abs(B.z)<abs(T.z)?B:T));
        float met=lens/mix(1.,-p.z,pers);
        float radius=clamp(met*mix(.56,.47,pers),7.,size.y*.32);
        float phase=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283185;
        vec2 v=vec2(cos(phase),sin(phase));
        float k=0.;
        const int samples=${small?16:28};
        for(int i=0;i<samples;i++){
          float t=(float(i)+.5)/float(samples);
          vec2 xy=(floor(gl_FragCoord.xy+v*(1.75+t*t*radius))+.5)*texel;
          vec3 delta=viewPoint(xy)-p;
          float d2=dot(delta,delta);
          float c=max(0.,dot(delta,n)*inversesqrt(d2+.000002)-.064);
          k+=c*(1.-smoothstep(.002,.39,d2));
          v=mat2(-.73737,.67549,-.67549,-.73737)*v;
        }
        rgb*=exp(-min(1.75,k*mix(3.4,3.05,pers)/float(samples))*vec3(.90,.98,1.06));
      }
      gl_FragColor=vec4(rgb,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
   `})
  const plane=new T.Mesh(new T.PlaneGeometry(2,2),material)
  plane.frustumCulled=false;pass.add(plane)
  return (scene,cam)=>{
     gl.getDrawingBufferSize(shape)
     if(!shape.equals(size)){size.copy(shape);buffer.setSize(size.x,size.y)}
     const u=material.uniforms
     u.inv.value.copy(cam.projectionMatrixInverse);u.pers.value=cam.isPerspectiveCamera?1:0
     u.lens.value=size.y*cam.projectionMatrix.elements[5]*.5
     gl.setRenderTarget(buffer);gl.render(scene,cam);gl.setRenderTarget(null)
     gl.render(pass,eye)
  }
}
