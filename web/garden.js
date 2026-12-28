import * as T from 'three'
import {portals} from './apertures.js'

// Each variety shares a single indexed mesh. Plant coordinates are specified
// in the viewer frame as [x, z, crown elevation, horizontal clearance radius].
const V=T.Vector3,up=new V(0,1,0),tau=2*Math.PI
function variety(type,compact,low=false){
  let seed=612+type*2371
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const span=(lo,hi)=>lo+(hi-lo)*rand()
  const xyz=[],rgb=[],faces=[]
  function vertex(p,c,v){
    xyz.push(p.x,p.y,p.z)
    rgb.push(c[0]*v,c[1]*v,c[2]*v)
    return xyz.length/3-1
  }
  function move(p,a,d,h){
    return new V(p.x+Math.cos(a)*d,p.y+h,p.z+Math.sin(a)*d)
  }
  const bark=[.15,.111,.073]
  function twig(p,q,r,s){
    const f=q.clone().sub(p).normalize()
    p=p.clone().addScaledVector(f,-.44*r)
    q=q.clone().addScaledVector(f,.4*s)
    const v=new V().crossVectors(f,Math.abs(f.y)>.97?new V(1,0,0):up).normalize()
    const w=new V().crossVectors(f,v)
    const n=3,start=xyz.length/3
    for(let i=0;i<n;i++){
      const a=i*tau/n
      const d=v.clone().multiplyScalar(Math.cos(a)).addScaledVector(w,Math.sin(a))
      const value=.45+Math.max(.12,.7*d.y+.34*d.z+.38*d.x)*.92
      vertex(p.clone().addScaledVector(d,r),bark,value)
      vertex(q.clone().addScaledVector(d,s),bark,value*1.17)
      const j=start+2*i,k=start+2*((i+1)%n)
      faces.push(j,j+1,k,k,j+1,k+1)
    }
  }
  const hue=[[.242,.386,.075],[.124,.274,.092],[.238,.335,.078],[.132,.257,.058]][type]
  // A bent lanceolate blade with a raised midrib and independently lit halves.
  function blade(p,a,dip,size,light){
    const d=size*Math.cos(dip),h=size*Math.sin(dip)
    const mid=move(p,a,d*.47,h*.47+size*.073)
    const width=size*span(.18,.274)*(type===1?1.18:1)
    const roll=width*span(-.82,.82)
    const tone=light*span(.4,1.58), k=vertex(p,hue,tone*.53)
    vertex(move(mid,a+Math.PI*.5,width,roll),hue,tone*.73)
    vertex(move(mid,a,0,size*.052),hue,tone*1.18)
    vertex(move(mid,a-Math.PI*.5,width,-roll),hue,tone*.96)
    vertex(move(p,a,d,h),hue,tone*1.13)
    faces.push(k,k+1,k+2,k+2,k+1,k+4,k,k+2,k+3,k+3,k+2,k+4)
  }
  // Staggered sprays leave openings between the branches. Tips receive
  // more skylight than leaves growing inside the crown.
  function spray(p,a,exposure){
    const q=move(p,a,span(.24,.53),span(-.27,.42))
    twig(p,q,.004,.001)
    const N=low?8:compact?13:16
    const phase=tau*rand(), tone=span(.72,1.31)*exposure
    for(let j=0;j<N;j++){
      const t=(j+.5)/N,dir=phase+2.4*j+span(-.27,.27)
      const start=p.clone().lerp(q,t)
      const tilt=span(-.94,.68)+.26*t
      blade(start,dir,tilt,span(.112,.208)*(low?1.63:compact?1.10:1),tone*(.68+.51*t))
    }
  }
  // Fifth-floor crop. Only terminal twigs and leafy shoots are within
  // the visible crown. The guiding axis and main limbs are never meshed.
  let stem=new V(0,-1.64,0)
  const count=low?12:16+type
  for(let i=0;i<count;i++){
    const t=i/count,a=i*2.399+span(-.35,.35)
    const next=move(stem,a,span(.033,.13),span(.112,.238))
    const reach=span(1.24,1.96)*Math.sqrt(1-t*t)
    const end=move(stem,a,reach*.6,span(.29,.79))
    for(let j=0;j<5;j++){
      const base=stem.clone().lerp(end,span(.46,1))
      const dir=a+(j-2)*.62+span(-.23,.23)
      const branch=move(base,dir,span(.45,.79)*reach,span(.14,.88))
      const light=span(.52,1.30)*(.64+.55*t)
      for(let k=0;k<5;k++){
        const turn=dir+(k-2)*1.24+span(-.5,.5)
        const node=base.clone().lerp(branch,.46+.13*k)
        const tip=move(node,turn,span(.12,.46),span(.025,.43))
        twig(node,tip,.006,.003)
        spray(tip,turn+span(-.65,.65),light)
        if(k===1||k===4)spray(tip,turn+2.17,light*.88)
      }
    }
    stem=next
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.setIndex(faces);g.computeBoundingBox()
  let radius=0
  for(let i=0;i<xyz.length;i+=3)radius=Math.max(radius,Math.hypot(xyz[i],xyz[i+2]))
  g.translate(0,-g.boundingBox.max.y,0)
  g.scale(1/radius,1,1/radius)
  g.computeBoundingSphere()
  return g
}

// At balcony distance the silhouette of each group of leaves is more
// important than individual blades. Each patch shares one draw, with
// stable world-space texture and a depth-dependent atmospheric veil.
function distantCrowns(compact,dusk){
  const woods=new T.Group()
  let seed=4291
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const material=new T.ShaderMaterial({
    uniforms:{dusk},vertexColors:true,
    vertexShader:`
      varying vec3 tone;
      varying vec3 point;
      attribute vec3 cluster;
      varying vec3 branch;
      void main(){
        branch=cluster;
        tone=color;
        point=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 point;
      varying vec3 tone;
      varying vec3 branch;
      uniform float dusk;
      float noiseAt(vec2 uv){
        vec2 p=floor(uv),f=fract(uv);
        f=f*f*(3.-2.*f);
        vec4 a=vec4(p.x,p.x+1.,p.x,p.x+1.)+vec4(p.y,p.y,p.y+1.,p.y+1.)*133.73;
        a=fract(a*.1031);
        a*=a+33.33;
        a=fract(a*(a+a));
        vec2 b=mix(a.xz,a.yw,f.x);
        return mix(b.x,b.y,f.y);
      }
      void main(){
        float distanceToEye=length(cameraPosition-point);
        vec2 uv=vec2(point.x+point.z,point.y+point.x*.18-point.z*.12);
        float detail=noiseAt(uv*19.7);
        float tuft=noiseAt(uv*6.48);
        float fleck=.32*tuft+.31*detail+.37*noiseAt(uv*43.3);
        float screenRim=length(cross(branch,normalize(cameraPosition-point)));
        // Break up the outline, keeping the same branch silhouettes
        // during camera movement and in the cached background.
        if(screenRim>.49+.59*tuft+.25*detail)discard;
        vec3 leaves=tone*(.12+fleck*1.58)*(.64+.50*max(0.,branch.y+.27*branch.x));
        vec3 air=mix(vec3(1.41,1.62,1.75),vec3(.042,.073,.13),dusk);
        float haze=.076+.387*smoothstep(6.,32.,distanceToEye);
        leaves=mix(leaves,leaves*vec3(.021,.054,.133)+vec3(.003,.007,.015),dusk);
        gl_FragColor=vec4(mix(leaves,air,haze),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const unit=new T.IcosahedronGeometry(1,0)
  const positions=unit.getAttribute('position')
  for(let tier=0;tier<3;tier++)for(let side=0;side<2;side++){
    const xyz=[],rgb=[],clusters=[]
    const distance=16.7+5.2*tier
    // Interlock the rows at the corner so the view from the piano
    // continues around the return window, even at oblique angles.
    for(let i=0;i<11+tier;i++){
      const across=-distance+3.6*i+random()*1.3
      const depth=distance+random()*1.9
      const x=side?across:depth,z=side?-depth:across
      const y=.61+tier*.38+.44*Math.sin(1.55*i+side*2+tier)+random()*.95
      const hue=[.10+random()*.093,.218+random()*.136,.057+random()*.036]
      const lobes=compact?37:57
      for(let j=0;j<lobes;j++){
        const angle=j*2.4,radius=Math.sqrt(j/lobes)
        const dx=x+Math.cos(angle)*radius*2.45,dz=z+Math.sin(angle)*radius*2.38
        const dy=y-2.15*radius*radius+random()*.74
        const size=(compact?.71:.57)+random()*.61,light=.64+random()*.66
        for(let k=0;k<positions.count;k++){
          const a=positions.getX(k),b=positions.getY(k),c=positions.getZ(k)
          const irregular=size*(1+.14*Math.sin(a*30+b*84+c*57+angle))
          clusters.push(a,b,c)
          xyz.push(dx+a*irregular,dy+b*irregular*(b<0&&j>lobes*.61?7.:1.24),dz+c*irregular)
          const value=light*(1+.28*b+.16*a-.08*c)
          rgb.push(hue[0]*value,hue[1]*value,hue[2]*value)
        }
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    g.setAttribute('cluster',new T.Float32BufferAttribute(clusters,3))
    g.computeBoundingBox()
    const m=new T.Mesh(g,material)
    m.raycast=()=>{}
    woods.add(m)
  }
  unit.dispose()
  return woods
}

export function makeGarden(scene,trees,compact){
  const grove=new T.Group(), variants=Array.from({length:4},(_,i)=>variety(i,compact))
  const planting=trees.map(row=>row.slice())
  // Weave a lower crown between neighbours and another tier further out.
  // Keep the original peaks, so windows still look over the lower side.
  for(const [i,[x,z,h,r]] of trees.entries()){
    const d=Math.hypot(x,z), u=x/d,v=z/d
    if(d>12.25||(h<=1.25&&d>10.65))continue
    const lateral=1.36+.41*Math.sin(1.84*i)
    const low=h>2.48?1.63+.63*Math.sin(i*1.39):h-.50
    planting.push([x+.93*u-v*lateral,z+.93*v+u*lateral,low,1.14*r])
  }
  // Looking steeply down past the sill exposes lower tiers of foliage.
  // Broader, less detailed leaves are enough below the fifth-floor sightline.
  const boundary=planting.length,understory=[variety(1,compact,true),variety(3,compact,true)]
  for(let i=0;i<19;i++){
    const a=tau*i/19,d=7.84+.55*Math.cos(13.73*i)
    const x=d*Math.cos(a),z=d*Math.sin(a)
    planting.push([x,z,-1.85+.58*Math.sin(4.1*i),2.70+.42*Math.cos(2.68*i)])
  }
  for(let i=0;i<22;i++){
    const a=tau*(i+.5)/22
    planting.push([11.24*Math.cos(a),11.24*Math.sin(a),-2.92+.43*Math.cos(3.18*i),3.42])
  }
  for(let i=0;i<11;i++){
    const a=tau*(i+.39)/11
    planting.push([5.8*Math.cos(a),5.8*Math.sin(a),-5.74+.59*Math.cos(8.15*i),3.78])
  }
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,vertexColors:true,uniforms:{capture:{value:0},dusk:{value:0},overview:{value:0},horizon:{value:new T.Color()}},
    vertexShader:`
      uniform float dusk,overview;
      uniform vec3 horizon;
      varying vec3 leaf;
      varying float focus;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        float dist=length(cameraPosition-world.xyz);
        focus=smoothstep(2.4,12.6,dist);
        float haze=mix(.005+.25*smoothstep(4.2,22.,dist),.32+.68*(1.-smoothstep(-2.65,-.35,world.y)),overview);
        float elevation=clamp(1.+position.y*.22,.24,1.);
        vec3 c=mix(color*mix(.64,1.36,elevation),color*vec3(.021,.054,.133)+vec3(.003,.007,.015),dusk);
        c*=mix(.31,1.,smoothstep(-7.,-.3,world.y));
        vec3 air=mix(vec3(1.41,1.62,1.75),vec3(.042,.073,.13),dusk);
        float side=dot(cameraPosition.xz/max(.0001,length(cameraPosition.xz)),normalize(modelMatrix[3].xz));
        haze=mix(haze,1.,overview*smoothstep(-.24,.10,side));
        leaf=mix(c,mix(air,horizon,overview),haze);
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      uniform float capture;
      varying vec3 leaf;
      varying float focus;
      void main(){
        gl_FragColor=vec4(leaf,mix(1.,focus,capture));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  for(const [i,[x,z,top,r]] of planting.entries()){
    const lower=i>=boundary
    const m=new T.Mesh(lower?understory[i%2]:variants[(i+Math.floor(i/5))%4],material)
    m.userData.lower=lower
    m.position.set(x,top,z)
    m.scale.set(r,(lower?1.43:1.04)+.13*Math.sin(13.47*i),r)
    m.rotation.y=i*2.4
    m.matrixAutoUpdate=false;m.updateMatrix()
    m.raycast=()=>{}
    grove.add(m)
  }
  // A continuous sky gradient behind the branches. It receives no shadows
  // and never participates in picking, room lighting or contact shading.
  const sky=new T.Mesh(new T.SphereGeometry(29,32,20),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{dusk:material.uniforms.dusk},
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 direction;
      uniform float dusk;
      float hash(vec2 q){
        vec3 h=fract(q.xyx*vec3(.1031,.1030,.0973));
        h+=dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
      }
      float foliage(vec2 p){
        vec2 i=floor(p),t=fract(p);
        t=t*t*(3.-2.*t);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),t.x),
                   mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),t.x),t.y);
      }
      void main(){
        float h=normalize(direction).y;
        float high=smoothstep(-.025,.64,h);
        float low=1.-smoothstep(-.39,-.04,h);
        vec3 day=mix(vec3(3.38,3.52,3.54),vec3(1.04,1.98,3.38),high);
        vec3 night=mix(vec3(.066,.108,.19),vec3(.012,.027,.078),high);
        if(low>0.){
          // The distant ground cover stays registered with the building
          // as the eye moves. A canopy below the sill hides most of it.
          vec2 p=cameraPosition.xz-direction.xz*(cameraPosition.y+13.)/direction.y;
          float cover=.36*foliage(p*.84)+.26*foliage(p*2.3)+.23*foliage(p*7.9)+.15*foliage(p*19.4);
          vec3 green=mix(vec3(.028,.056,.033),vec3(.264,.343,.146),smoothstep(.31,.83,cover));
          day=mix(day,green,low);
          night=mix(night,.004+green*vec3(.023,.045,.081),low);
        }
        gl_FragColor=vec4(mix(day,night,dusk),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  sky.raycast=()=>{}
  sky.frustumCulled=false;sky.renderOrder=5
  // Render the exterior alone. Store a continuous blur factor in alpha,
  // so window edges, glass reflections and room plants always stay sharp.
  // Reuse this view for every subpixel pass and for stationary interactions.
  const woods=distantCrowns(compact,material.uniforms.dusk)
  const outside=new T.Scene(),canopy=grove.clone(),skyCopy=sky.clone()
  const distant=woods.clone(),openings=portals()
  outside.add(canopy,skyCopy,distant)
  for(const tree of [...woods.children,...distant.children]){
    tree.intersectsFrustum=tree.parent===distant?()=>openings.includes(tree.geometry.boundingBox):f=>f.intersectsBox(tree.geometry.boundingBox)
  }
  // The default spheres include a great deal of empty sky, especially
  // around the low, wide crowns. Neither group moves after planting.
  for(const [i,tree] of grove.children.entries()){
    const bounds=tree.geometry.boundingBox.clone().applyMatrix4(tree.matrix).expandByScalar(.001)
    tree.intersectsFrustum=f=>f.intersectsBox(bounds)
    canopy.children[i].intersectsFrustum=()=>openings.includes(bounds)
  }
  const target=new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  })
  const plate=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    depthWrite:false,
    uniforms:{warp:{value:new T.Matrix4()},layer:{value:target.texture},stepUV:{value:new T.Vector2()},size:{value:1}},
    vertexShader:`
      uniform mat4 warp;
      varying vec3 source;
      void main(){
        source=(warp*vec4(position.xy,0.,1.)).xyw;
        gl_Position=vec4(position.xy,1.,1.);
      }
    `,
    fragmentShader:`
      uniform sampler2D layer;
      uniform vec2 stepUV;
      uniform float size;
      varying vec3 source;
      void main(){
        vec2 pos=.5+.5*source.xy/source.z;
        float depth=textureLod(layer,pos,1.).a;
        float spread=(.37+2.02*depth)*size;
        float level=clamp(log2(spread*1.36),0.,3.5);
        vec2 d=stepUV*spread;
        vec3 c=textureLod(layer,pos,level).rgb*.32;
        c+=textureLod(layer,pos+vec2(.91,.31)*d,level).rgb*.17;
        c+=textureLod(layer,pos-vec2(.91,.31)*d,level).rgb*.17;
        c+=textureLod(layer,pos+vec2(-.31,.91)*d,level).rgb*.17;
        c+=textureLod(layer,pos-vec2(-.31,.91)*d,level).rgb*.17;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  plate.frustumCulled=false;plate.visible=false;plate.renderOrder=5;plate.raycast=()=>{}
  scene.add(grove,sky,plate,woods)
  const size=new T.Vector2(),capture=new T.PerspectiveCamera(),lens=new T.Matrix4()
  const uniforms=plate.material.uniforms,warp=uniforms.warp.value
  let evening=null,padded=false,exposed=false
  // The exterior is static. With the same optical centre the new view is
  // an exact projective transform of the previous one, at every depth.
  // Keep a margin for the blur kernel and reject corners behind the eye.
  const corner=new T.Vector4()
  function enclosed(){
    for(let y=-1;y<=1;y+=2)for(let x=-1;x<=1;x+=2){
      corner.set(x,y,0,1).applyMatrix4(warp)
      if(Math.max(Math.abs(corner.x),Math.abs(corner.y))>=corner.w*.975)return false
    }
    return true
  }
  function reproject(camera){
    warp.multiplyMatrices(capture.projectionMatrix,capture.matrixWorldInverse)
      .multiply(camera.matrixWorld).multiply(camera.projectionMatrixInverse)
  }
  function focus(gl,camera,night,moving=false){
    if(!gl.extensions.has('EXT_color_buffer_float'))return
    gl.getDrawingBufferSize(size)
    const ratio=Math.min(1,(compact?1410:1930)/Math.max(size.x,size.y))
    const w=Math.max(1,Math.round(size.x*ratio)),h=Math.max(1,Math.round(size.y*ratio))
    const sameEye=capture.position.equals(camera.position)
    const valid=evening===night&&sameEye&&lens.equals(camera.projectionMatrix)&&target.width===w&&target.height===h
    let reuse=valid&&!padded&&capture.matrixWorld.equals(camera.matrixWorld)
    if(valid&&moving&&padded){
      reproject(camera)
      reuse=enclosed()
    }
    if(!reuse){
      target.setSize(w,h)
      capture.copy(camera,false)
      lens.copy(camera.projectionMatrix)
      // Only widen the view while turning. Take a fresh full-resolution
      // exposure on translation, relighting, resize and at rest.
      padded=moving&&valid
      if(padded){
        const m=capture.projectionMatrix.elements
        m[0]/=1.24;m[5]/=1.20
        capture.projectionMatrixInverse.copy(capture.projectionMatrix).invert()
        reproject(camera)
      }else warp.identity()
      uniforms.stepUV.value.set(1/w,1/h)
      uniforms.size.value=Math.max(w,h)/(padded?1560:1280)
      skyCopy.position.copy(camera.position)
      openings.update(capture)
      exposed=openings.restrict(target)
      if(exposed){
        const saved=gl.getRenderTarget()
        material.uniforms.capture.value=1
        try{
          gl.setRenderTarget(target)
          gl.render(outside,capture)
        }finally{
          material.uniforms.capture.value=0
          gl.setRenderTarget(saved)
        }
      }
      evening=night
    }
    grove.visible=sky.visible=woods.visible=false
    plate.visible=exposed
  }
  return {grove,woods,planting,focus,update(camera,walk,flat,night){
    plate.visible=false
    woods.visible=walk&&!flat
    sky.visible=walk
    sky.position.copy(camera.position)
    grove.visible=!flat
    if(flat)return
    material.uniforms.dusk.value=Number(night)
    material.uniforms.overview.value=Number(!walk)
    material.uniforms.horizon.value.copy(scene.background)
    const azimuthScale=.10*Math.hypot(camera.position.x,camera.position.z)
    for(const tree of grove.children){
      // Keep near crowns out of the sight line to the cutaway.
      const {x,z}=tree.position
      tree.visible=walk||(!tree.userData.lower&&camera.position.x*x+camera.position.z*z<=azimuthScale*Math.hypot(x,z))
    }
  }}
}
