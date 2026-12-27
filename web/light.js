import * as T from 'three'
// Contact shading in view space. Render only on demand; do not keep a history buffer.
export function ambient(gl,small){
  if(!gl.extensions.has('EXT_color_buffer_float'))return (scene,cam)=>gl.render(scene,cam)
  const depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType)
  const buffer=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture,samples:Math.min(gl.capabilities.maxSamples,small?2:4)})
  // Keep linear view depth and contact occlusion separate from colour so
  // the edge-aware filter does not soften textile, wood or thin geometry.
  const ao=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,format:T.RGFormat,depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter})
  const shape=new T.Vector2(), size=new T.Vector2()
  const pass=new T.Scene(),eye=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const material=new T.ShaderMaterial({
   depthTest:false,depthWrite:false,
   uniforms:{taps:{value:24},zbuf:{value:depthTexture},size:{value:size},inv:{value:new T.Matrix4()},lens:{value:1},pers:{value:1}},
   vertexShader:'varying vec2 uvv;void main(){uvv=uv;gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader:`
    varying vec2 uvv;
    uniform mat4 inv;
    uniform vec2 size;
    uniform float lens, pers;
    uniform int taps;
    uniform highp sampler2D zbuf;
    vec3 viewPoint(vec2 f){
     vec4 p=inv*vec4(f*2.-1.,texture2D(zbuf,f).r*2.-1.,1.);
     return p.xyz/p.w;
    }
    void main(){
      float occ=0.;
      vec3 p=viewPoint(uvv);
      if(texture2D(zbuf,uvv).r<.999999){
        vec2 texel=1./size;
        vec3 L=p-viewPoint(uvv-vec2(texel.x,0.)), R=viewPoint(uvv+vec2(texel.x,0.))-p;
        vec3 B=p-viewPoint(uvv-vec2(0.,texel.y)), T=viewPoint(uvv+vec2(0.,texel.y))-p;
        vec3 n=cross(abs(L.z)<abs(R.z)?L:R,abs(B.z)<abs(T.z)?B:T);n*=inversesqrt(max(dot(n,n),1.e-23));
        float met=lens/mix(1.,-p.z,pers);
        float radius=clamp(met*mix(.56,.47,pers),7.,size.y*.32);
        float phase=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283185;
        vec2 v=vec2(cos(phase),sin(phase));
        float k=0.;
        int samples=taps;
        for(int i=0;i<samples;i++){
          float t=(float(i)+.5)/float(samples);
          vec2 xy=(floor(gl_FragCoord.xy+v*(1.75+t*t*radius))+.5)*texel;
          vec3 delta=viewPoint(xy)-p;
          float d2=dot(delta,delta);
          float c=max(0.,dot(delta,n)*inversesqrt(d2+.000002)-.058);
          k+=c*(1.-smoothstep(.002,.39,d2));
          v=mat2(-.73737,.67549,-.67549,-.73737)*v;
        }
        occ=min(1.65,k*mix(3.45,3.28,pers)/float(samples));
      }
      gl_FragColor=vec4(occ,-p.z,0.,1.);
    }
   `})
  const composite=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{image:{value:buffer.texture},shadow:{value:ao.texture},size:{value:size}},
    vertexShader:material.vertexShader,
    fragmentShader:`
    varying vec2 uvv;
    uniform vec2 size;
    uniform sampler2D image,shadow;
    void main(){
      vec3 rgb=texture2D(image,uvv).rgb;
      vec2 a=texture2D(shadow,uvv).rg;
      vec2 acc=vec2(0.);
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
        vec2 delta=vec2(float(x),float(y));
        vec2 oc=texture2D(shadow,uvv+delta/size).rg;
        float dz=(a.g-oc.g)/max(.008,.006*a.g);
        float w=1./(1.+dot(delta,delta)*.55+dz*dz);
        acc+=w*vec2(oc.r,1.);
      }
      rgb*=exp(-acc.x/acc.y*vec3(.91,.98,1.06));
      gl_FragColor=vec4(rgb,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
   `})
  const plane=new T.Mesh(new T.PlaneGeometry(2,2),material)
  plane.frustumCulled=false;pass.add(plane)
  return (scene,cam,moving)=>{
     gl.getDrawingBufferSize(shape)
     if(!shape.equals(size)){size.copy(shape);buffer.setSize(size.x,size.y);ao.setSize(size.x,size.y)}
     const u=material.uniforms
     u.taps.value=moving?(small?9:15):(small?21:36)
     u.inv.value.copy(cam.projectionMatrixInverse);u.pers.value=cam.isPerspectiveCamera?1:0
     u.lens.value=size.y*cam.projectionMatrix.elements[5]*.5
     gl.setRenderTarget(buffer);gl.render(scene,cam)
     gl.setRenderTarget(ao);plane.material=material;gl.render(pass,eye)
     gl.setRenderTarget(null);plane.material=composite
     gl.render(pass,eye)
  }
}
