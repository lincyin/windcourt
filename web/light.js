import * as T from 'three'
import {motionScale,stillPattern,coverage,coverageBudget,occlusionSample} from './sampling.js'

// Detect a stair step from the cross gradient in perceptual luminance.
// Filter along the edge tangent only. Aligned lines, fine symmetrical
// strokes and low-contrast textures pass through unchanged.
const edgeResolve=`
  float edgeLuma(vec3 c){
    float v=max(0.,dot(c,vec3(.23,.68,.09)));
    return sqrt(v/(v+.48));
  }
  vec3 resolveEdge(sampler2D src,vec2 uv,vec2 px,vec3 center,
                   vec3 right,vec3 left,vec3 up,vec3 down,float strength){
    vec2 g=vec2(edgeLuma(right)-edgeLuma(left),edgeLuma(up)-edgeLuma(down));
    float m=max(abs(g.x),abs(g.y));
    float slope=min(abs(g.x),abs(g.y))/max(m,.0001);
    float weight=strength*smoothstep(.045,.19,m)*smoothstep(.085,.56,slope);
    if(weight<.004)return center;
    vec2 t=vec2(g.y,-g.x)*(.62/m)*px;
    vec3 a=textureLod(src,uv+t,0.).rgb,b=textureLod(src,uv-t,0.).rgb;
    vec3 filtered=.5*(a+b);
    if(any(isnan(filtered))||any(isinf(filtered)))return center;
    return mix(center,filtered,weight);
  }
`

// Contact shading in view space. Accumulate subpixel samples only when
// stationary. Each new view begins with a complete, independent exposure.
export function ambient(gl,small,shadowPhase,spill){
  if(!gl.extensions.has('EXT_color_buffer_float'))return (scene,cam)=>gl.render(scene,cam)
  const limits=coverage(gl)
  const limit=Math.min(gl.capabilities.maxTextureSize,gl.getContext().getParameter(gl.getContext().MAX_RENDERBUFFER_SIZE))
  const depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType)
  const buffer=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture})
  // Keep linear view depth and contact occlusion separate from colour so
  // the edge-aware filter does not soften textile, wood or thin geometry.
  const ao=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,format:T.RGFormat,depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter})
  // Stable targets avoid repeated framebuffer destruction during a drag.
  const preview=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
  const quickAO=ao.clone()
  const shape=new T.Vector2(), size=new T.Vector2()
  const pass=new T.Scene(),eye=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const material=new T.ShaderMaterial({
   depthTest:false,depthWrite:false,
   uniforms:{rotation:{value:0},radial:{value:.5},taps:{value:24},zbuf:{value:depthTexture},size:{value:size},inv:{value:new T.Matrix4()},lens:{value:1},pers:{value:1}},
   vertexShader:'varying vec2 uvv;void main(){uvv=uv;gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader:`
    varying vec2 uvv;
    uniform mat4 inv;
    uniform vec2 size;
    uniform float lens,pers,rotation,radial;
    uniform int taps;
    uniform highp sampler2D zbuf;
    // Fetch exact texel centres, even when contact lighting is sampled
    // on a coarser grid. Both perspective and plan projections are sparse.
    vec3 unproject(vec2 pixel,float depth){
      vec3 p=vec3((pixel+.5)*2./size-1.,depth*2.-1.);
      vec4 v=inv[3]+p.z*inv[2];
      v.xy+=p.xy*vec2(inv[0].x,inv[1].y);
      return v.xyz/v.w;
    }
    vec3 pointAt(ivec2 pixel){
      return unproject(vec2(pixel),texelFetch(zbuf,pixel,0).r);
    }
    void main(){
      float occ=0.;
      ivec2 pos=ivec2(uvv*size),upper=ivec2(size)-1;
      float center=texelFetch(zbuf,pos,0).r;
      vec3 p=unproject(vec2(pos),center);
      if(center<.999999){
        ivec2 dx=ivec2(1,0),dy=ivec2(0,1);
        vec3 L=p-pointAt(max(pos-dx,ivec2(0))), R=pointAt(min(pos+dx,upper))-p;
        vec3 B=p-pointAt(max(pos-dy,ivec2(0))), T=pointAt(min(pos+dy,upper))-p;
        // At silhouettes choose the same surface; elsewhere average both
        // derivatives so depth quantisation on a flat wall casts less noise.
        vec3 nx=abs(L.z)<abs(R.z)?L:R, ny=abs(B.z)<abs(T.z)?B:T;
        float depthEps=max(.00003,-p.z*.000045);
        if(abs(L.z-R.z)<depthEps)nx=L+R;
        if(abs(B.z-T.z)<depthEps)ny=B+T;
        if(pos.x==0)nx=R;
        if(pos.x==upper.x)nx=L;
        if(pos.y==0)ny=T;
        if(pos.y==upper.y)ny=B;
        vec3 n=cross(nx,ny);n*=inversesqrt(max(dot(n,n),1.e-23));
        float met=lens/mix(1.,-p.z,pers);
        float radius=clamp(met*mix(.56,.47,pers),7.,size.y*.32);
        float phase=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283185+rotation;
        vec2 v=vec2(cos(phase),sin(phase));
        float k=0.;
        int samples=taps;
        for(int i=0;i<samples;i++){
          float t=(float(i)+radial)/float(samples);
          ivec2 xy=pos+ivec2(round(v*(1.17+t*t*radius)));
          v=mat2(-.73737,.67549,-.67549,-.73737)*v;
          // Clamping an off-screen tap invents an occluder at the border.
          if(any(lessThan(xy,ivec2(0)))||any(greaterThan(xy,upper)))continue;
          vec3 delta=pointAt(xy)-p;
          float d2=dot(delta,delta);
          // Resolve millimetre contact under feet and dish rims instead
          // of applying a uniform darkening to entire walls.
          float c=max(0.,dot(delta,n)*inversesqrt(d2+.000001)-.044);
          k+=c*(1.-smoothstep(.002,.37,d2))*(1.+.58*(1.-smoothstep(.00018,.018,d2)));
        }
        occ=min(1.70,k*mix(3.45,3.68,pers)/float(samples));
      }
      gl_FragColor=vec4(occ,-p.z,0.,1.);
    }
   `})
  // A quarter-resolution bright pass and a separable diffusion kernel.
  // Neither pass needs another scene render, temporal history or depth.
  const halo=()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
  const stillGlow=[halo(),halo()],motionGlow=[halo(),halo()]
  const scatter=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{city:{value:0},source:{value:null},stepUV:{value:new T.Vector2()},extract:{value:0}},
    vertexShader:material.vertexShader,
    fragmentShader:`
      varying vec2 uvv;
      uniform sampler2D source;
      uniform vec2 stepUV;
      uniform float extract,city;
      void main(){
        vec3 c;
        if(extract>.5){
          c=vec3(0.);
          for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
            vec3 a=texture2D(source,uvv+vec2(float(i),float(j))*stepUV).rgb;
            if(any(isnan(a))||any(isinf(a)))continue;
            float v=dot(a,vec3(.23,.68,.09));
            c+=min(a,vec3(6.))*smoothstep(.79-city*.62,2.25-city*1.62,v)/9.;
          }
        }else{
          c=texture2D(source,uvv).rgb*.227027;
          c+=(texture2D(source,uvv+1.384615*stepUV).rgb+texture2D(source,uvv-1.384615*stepUV).rgb)*.316216;
          c+=(texture2D(source,uvv+3.230769*stepUV).rgb+texture2D(source,uvv-3.230769*stepUV).rgb)*.070270;
        }
        gl_FragColor=vec4(c,1.);
      }`
  })
  const history=halo()
  const display=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{source:{value:history.texture},resolveStrength:{value:.06},res:{value:shape}},
    vertexShader:material.vertexShader,
    fragmentShader:`
      varying vec2 uvv;
      uniform sampler2D source;
      uniform vec2 res;
      uniform float resolveStrength;
      ${edgeResolve}
      void main(){
        vec2 d=1./res;
        vec3 rgb=texture2D(source,uvv).rgb;
        vec3 a=texture2D(source,uvv+d.xy*vec2(1.,0.)).rgb;
        vec3 b=texture2D(source,uvv-d.xy*vec2(1.,0.)).rgb;
        vec3 c=texture2D(source,uvv+d.xy*vec2(0.,1.)).rgb;
        vec3 e=texture2D(source,uvv-d.xy*vec2(0.,1.)).rgb;
        vec3 low=min(min(a,b),min(c,e)),high=max(max(a,b),max(c,e));
        // Moderate contrast recovery on weave, leaf veins and wood grain.
        // Never overshoot local bounds at a bright edge or a luminous strip.
        float gain=.31/(1.+5.*length(high-low));
        rgb=resolveEdge(source,uvv,d,rgb,a,b,c,e,resolveStrength);
        rgb=clamp(rgb+gain*(rgb-.25*(a+b+c+e)),min(low,rgb),max(high,rgb));
        gl_FragColor=vec4(rgb,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb+=(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/280.;
      }`
  })
  const composite=new T.ShaderMaterial({
    transparent:true,blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.OneFactor,blendDstAlpha:T.ZeroFactor,
    depthTest:false,depthWrite:false,
    uniforms:{city:{value:0},motionAA:{value:0},weight:{value:1},bloom:{value:null},zbuf:material.uniforms.zbuf,inv:material.uniforms.inv,detail:{value:0},image:{value:buffer.texture},shadow:{value:ao.texture},size:{value:size}},
    vertexShader:material.vertexShader,
    fragmentShader:`
    varying vec2 uvv;
    uniform vec2 size;
    uniform sampler2D image,shadow,bloom;
    uniform highp sampler2D zbuf;
    uniform mat4 inv;
    uniform float weight,motionAA,detail,city;
    #ifdef PORTABLE_LAMPS
      uniform highp sampler3D lightField;
      uniform mat4 toWorld;
      uniform float dark;
    #endif
    ${edgeResolve}
    void main(){
      vec3 rgb=texture2D(image,uvv).rgb;
      // Geometry always supplies the reference depth. This prevents
      // reduced-resolution contact shadows leaking over thin silhouettes.
      float raw=texture2D(zbuf,uvv).r*2.-1.;
      vec2 zw=inv[2].zw*raw+inv[3].zw;
      float depth=-zw.x/zw.y;
      vec2 acc=vec2(0.);
      ivec2 dims=textureSize(shadow,0);
      vec2 at=uvv*vec2(dims)-.5;
      ivec2 centre=ivec2(round(at));
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
        ivec2 pt=clamp(centre+ivec2(x,y),ivec2(0),dims-1);
        vec2 delta=vec2(pt)-at;
        vec2 oc=texelFetch(shadow,pt,0).rg;
        float dz=(depth-oc.g)/max(.008,.006*depth);
        float w=max(0.,1.-.26*dot(delta,delta))/(1.+dz*dz);
        acc+=w*vec2(oc.r,1.);
      }
      // Isolated subpixel outliers along quantized edges: only repair a
      // pixel if all four neighbours agree, preserving actual linear lamps.
      vec3 x=texture2D(image,uvv+vec2(1./size.x,0.)).rgb;
      vec3 y=texture2D(image,uvv-vec2(1./size.x,0.)).rgb;
      vec3 z=texture2D(image,uvv+vec2(0.,1./size.y)).rgb;
      vec3 w=texture2D(image,uvv-vec2(0.,1./size.y)).rgb;
      vec3 lo=min(min(x,y),min(z,w)),hi=max(max(x,y),max(z,w));
      vec3 range=hi-lo;
      vec3 mean=(x+y+z+w)*.25;
      if(any(isnan(mean))||any(isinf(mean))){mean=vec3(.27);range=vec3(1.);}
      if(any(isnan(rgb))||any(isinf(rgb)))rgb=mean;
      float dev=length(rgb-mean)/(length(mean)+.028);
      float coherence=length(range)/(length(mean)+.028);
      // A single motion sample can contain a real, thin line. Do not
      // average away dark seams or text as if they were HDR hot pixels.
      float reject=motionAA>0.?smoothstep(.88,2.8,dev)*step(.0,dot(rgb-mean,vec3(.23,.68,.09))):smoothstep(.12,.65,dev);
      rgb=mix(rgb,mean,reject*(1.-smoothstep(.07,.49,coherence)));
      if(motionAA>0.){
        rgb=resolveEdge(image,uvv,1./size,rgb,x,y,z,w,motionAA);
        // Recover the small amount of contrast lost when resampling a
        // moving view. Local bounds prevent ringing around bright edges.
        float gain=detail/(1.+3.*length(range));
        rgb=clamp(rgb+gain*(rgb-mean),min(lo,rgb),max(hi,rgb));
      }
      #ifdef PORTABLE_LAMPS
        // Reconstruct once from the depth buffer, after opaque and glass
        // materials resolve. Don't shade the sky or a building behind it.
        if(raw<1.){
          vec4 pos=toWorld*(inv*vec4(uvv*2.-1.,raw,1.));
          vec3 q=(pos.xzy/pos.w)*vec3(1./14.4,1./13.6,1./3.)+vec3(.5,.5,0.);
          if(all(lessThan(abs(q-.5),vec3(.5)))){
            float lux=texture(lightField,q).r*2.772;
            vec3 base=max(rgb,vec3(0.));
            vec3 reflectance=base/(base+mix(.375,.078,dark));
            rgb+=lux*vec3(1.,.728,.478)*reflectance*(.57+.27*dark);
          }
        }
      #endif
      float bright=dot(rgb,vec3(.23,.68,.09));
      rgb*=exp(-acc.x/max(.12,acc.y)*vec3(.935,.986,1.035)*(1.-smoothstep(.88,2.65,bright)));
      rgb+=texture2D(bloom,uvv).rgb*(.075+.29*city);
      if(any(isnan(rgb))||any(isinf(rgb)))rgb=vec3(.18);
      gl_FragColor=vec4(clamp(rgb,vec3(0.),vec3(9.)),weight);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      // During motion this is the final 8-bit output. Keep the same
      // dither as the still resolve, never blend noise into HDR history.
      if(motionAA>0.)gl_FragColor.rgb+=(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/280.;
    }
   `})
  const plane=new T.Mesh(new T.PlaneGeometry(2,2),material)
  plane.frustumCulled=false;pass.add(plane)
  // The normal path keeps its original shader and texture layout. A
  // single optional variant adds all illuminated, relocated fixtures.
  const portable=spill&&new T.ShaderMaterial({
    vertexShader:composite.vertexShader,fragmentShader:composite.fragmentShader,
    transparent:true,blending:composite.blending,blendSrc:composite.blendSrc,blendDst:composite.blendDst,
    blendSrcAlpha:composite.blendSrcAlpha,blendDstAlpha:composite.blendDstAlpha,
    depthTest:false,depthWrite:false,defines:{PORTABLE_LAMPS:1},
    uniforms:{...composite.uniforms,toWorld:{value:new T.Matrix4()},lightField:spill.field,dark:spill.dark}
  })
  const saved=new T.Matrix4(),invSaved=new T.Matrix4()
  function draw(scene,cam,moving,index=0,quality=1){
     gl.getDrawingBufferSize(shape)
     const target=moving?preview:buffer,shadow=moving?quickAO:ao
     const samples=stillPattern(small,shape.x*shape.y)
     const dpr=gl.getPixelRatio()
     const nativeCoverage=coverageBudget(limits,small,true,shape.x*shape.y)
     const scale=moving?motionScale(quality,dpr):
       small?1:Math.max(1,Math.min(2.0/dpr,Math.sqrt(4200000/(shape.x*shape.y))))
     size.copy(shape).multiplyScalar(Math.min(scale,limit/Math.max(shape.x,shape.y))).round()
     size.x=Math.max(1,size.x);size.y=Math.max(1,size.y)
     const msaa=moving?(quality<1?0:nativeCoverage)
       :dpr>=1.55?0:coverageBudget(limits,small,false,size.x*size.y)
     if(target.samples!==msaa){
       target.dispose()
       target.samples=msaa
     }
     composite.uniforms.motionAA.value=moving?(msaa?.32:.54):0
     if(typeof DEBUG!=='undefined'&&DEBUG)draw.stats={moving,msaa,width:size.x,height:size.y}
     target.setSize(size.x,size.y)
     // Keep the colour pass sharp. Spend fewer samples on soft shadows
     // before reducing resolution, especially on high-density displays.
     const contactScale=moving&&size.x*size.y>750000?(quality<1?.50:.61):1
     shadow.setSize(Math.ceil(size.x*contactScale),Math.ceil(size.y*contactScale))
     composite.uniforms.detail.value=scale<1?.59:.28
     material.uniforms.zbuf.value=target.depthTexture
     composite.uniforms.image.value=target.texture
     composite.uniforms.shadow.value=shadow.texture
     const u=material.uniforms
     draw.samples=samples.length
     u.taps.value=moving?(quality<1?8:small?10:12):(small?16:25)
     const {angle,radial}=occlusionSample(index,samples.length)
     u.rotation.value=angle
     u.radial.value=radial
     // Offset only the projection. Leave camera pose, FOV and hit tests intact.
     if(index){
       saved.copy(cam.projectionMatrix);invSaved.copy(cam.projectionMatrixInverse)
       const [x,y]=samples[index],offset=cam.isPerspectiveCamera?8:12
       // Hardware coverage already spans part of the pixel. Avoid
       // filtering it twice with a second full-pixel footprint.
       const span=msaa?.68:1
       cam.projectionMatrix.elements[offset]+=2*x*span/size.x
       cam.projectionMatrix.elements[offset+1]+=2*y*span/size.y
       cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
     }
     u.inv.value.copy(cam.projectionMatrixInverse);u.pers.value=cam.isPerspectiveCamera?1:0
     u.lens.value=size.y*cam.projectionMatrix.elements[5]*.5
     try{
       shadowPhase.value=angle
       gl.setRenderTarget(target);gl.render(scene,cam)
     }finally{
       shadowPhase.value=0
       if(index){cam.projectionMatrix.copy(saved);cam.projectionMatrixInverse.copy(invSaved)}
     }
     gl.setRenderTarget(shadow);plane.material=material;gl.render(pass,eye)
     const [seed,blur]=moving?motionGlow:stillGlow
     composite.uniforms.bloom.value=seed.texture
     const f=small?6:4,bw=Math.max(1,Math.ceil(size.x/f)),bh=Math.max(1,Math.ceil(size.y/f))
     seed.setSize(bw,bh);blur.setSize(bw,bh)
     const S=scatter.uniforms
     S.city.value=composite.uniforms.city.value=scene.userData.skyGlow||0
     plane.material=scatter
     S.source.value=target.texture;S.extract.value=1;S.stepUV.value.set(.31/bw,.31/bh)
     gl.setRenderTarget(seed);gl.render(pass,eye)
     S.source.value=seed.texture;S.extract.value=0;S.stepUV.value.set(1.65/bw,0)
     gl.setRenderTarget(blur);gl.render(pass,eye)
     S.source.value=blur.texture;S.stepUV.value.set(0,1.65/bh)
     gl.setRenderTarget(seed);gl.render(pass,eye)
     plane.material=composite
     if(spill?.active.value){
       portable.uniforms.toWorld.value.copy(cam.matrixWorld)
       plane.material=portable
     }
     composite.uniforms.weight.value=1/(index+1)
     if(!moving){
       history.setSize(shape.x,shape.y)
       gl.setRenderTarget(history)
       // Accumulate linear radiance by blending into one half-float target.
       // No texture feedback and no previous pose survives the first sample.
       const clear=gl.autoClear
       gl.autoClear=index===0
       try{gl.render(pass,eye)}finally{gl.autoClear=clear}
       // At native resolution let subpixel coverage take over from the
       // first-frame filter so settled linework keeps its contrast.
       display.uniforms.resolveStrength.value=msaa?.12:Math.max(.06,.84/(index+1))
       plane.material=display
     }
     gl.setRenderTarget(null)
     gl.render(pass,eye)
  }
  draw.prepare=(model,camera,scene)=>{
    if(!gl.extensions.has('KHR_parallel_shader_compile'))return
    // Compile for the linear target, not the tone-mapped canvas.
    const previous=gl.getRenderTarget()
    try{
      gl.setRenderTarget(buffer)
      gl.compile(model,camera,scene)
    }finally{gl.setRenderTarget(previous)}
  }
  return draw
}
