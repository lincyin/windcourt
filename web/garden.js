import * as T from 'three'

// Each variety shares a single indexed mesh. Plant coordinates are specified
// in the viewer frame as [x, z, crown elevation, horizontal clearance radius].
const V=T.Vector3,up=new V(0,1,0),tau=2*Math.PI
function variety(type,compact){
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
  function wood(p,q,r,s,trunk=false){
    // Horizontal trunk sections match at every fork. Small branches
    // overlap the adjoining taper, avoiding slivers of visible sky.
    const f=trunk?up:q.clone().sub(p).normalize()
    if(!trunk){p=p.clone().addScaledVector(f,-.48*r);q=q.clone().addScaledVector(f,.53*s)}
    const v=new V().crossVectors(f,Math.abs(f.y)>.97?new V(1,0,0):up).normalize()
    const w=new V().crossVectors(f,v)
    const n=trunk?14:r>.07?8:r>.023?5:3,start=xyz.length/3
    for(let i=0;i<n;i++){
      const a=i*tau/n
      const d=v.clone().multiplyScalar(Math.cos(a)).addScaledVector(w,Math.sin(a))
      const value=.45+Math.max(.12,.7*d.y+.34*d.z+.38*d.x)*.92
      vertex(p.clone().addScaledVector(d,r),bark,value)
      vertex(q.clone().addScaledVector(d,s),bark,trunk?value:value*1.17)
      const j=start+2*i,k=start+2*((i+1)%n)
      faces.push(j,j+1,k,k,j+1,k+1)
    }
  }
  const hue=[[.242,.386,.075],[.124,.274,.092],[.238,.335,.078],[.132,.257,.058]][type]
  // A bent lanceolate blade with a raised midrib and independently lit halves.
  function blade(p,a,dip,size,light){
    const d=size*Math.cos(dip),h=size*Math.sin(dip)
    const mid=move(p,a,d*.47,h*.47+size*.073)
    const width=size*span(.146,.242)*(type===1?1.18:1)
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
    wood(p,q,.009,.002)
    const N=compact?13:16
    const phase=tau*rand(), tone=span(.72,1.31)*exposure
    for(let j=0;j<N;j++){
      const t=(j+.5)/N,dir=phase+2.4*j+span(-.27,.27)
      const start=p.clone().lerp(q,t)
      const tilt=span(-.94,.68)+.26*t
      blade(start,dir,tilt,span(.103,.198)*(compact?1.10:1),tone*(.68+.51*t))
    }
  }
  let stem=new V(0,-6.6,0),last=stem
  stem=new V(0,-1.64,0)
  wood(last,stem,.235,.164,true)
  const count=16+type
  for(let i=0;i<count;i++){
    const t=i/count,a=i*2.399+span(-.35,.35)
    const next=move(stem,a,span(.033,.13),span(.112,.238))
    const r=.153*(1-t)+.011
    wood(stem,next,r,r-.153/count,true)
    const reach=span(1.24,1.96)*Math.sqrt(1-t*t)
    const end=move(stem,a,reach*.6,span(.29,.79))
    const b=.057*(1-t)+.019
    wood(stem,end,b,b*.51)
    for(let j=0;j<5;j++){
      const base=stem.clone().lerp(end,span(.46,1))
      const dir=a+(j-2)*.62+span(-.23,.23)
      const branch=move(base,dir,span(.45,.79)*reach,span(.14,.88))
      wood(base,branch,b*.46,.009)
      const light=span(.52,1.30)*(.64+.55*t)
      for(let k=0;k<5;k++){
        const turn=dir+(k-2)*1.24+span(-.5,.5)
        const node=base.clone().lerp(branch,.46+.13*k)
        const tip=move(node,turn,span(.12,.46),span(.025,.43))
        wood(node,tip,.013,.006)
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

export function makeGarden(scene,trees,compact){
  const grove=new T.Group(), variants=Array.from({length:4},(_,i)=>variety(i,compact))
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,vertexColors:true,uniforms:{dusk:{value:0},overview:{value:0},horizon:{value:new T.Color()}},
    vertexShader:`
      uniform float dusk,overview;
      uniform vec3 horizon;
      varying vec3 leaf;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        float dist=length(cameraPosition-world.xyz);
        float haze=mix(.002+.20*smoothstep(5.,24.,dist),.32+.68*(1.-smoothstep(-2.65,-.35,world.y)),overview);
        vec3 c=mix(color*1.10,color*vec3(.021,.054,.133)+vec3(.003,.007,.015),dusk);
        vec3 air=mix(vec3(1.41,1.62,1.75),vec3(.042,.073,.13),dusk);
        float side=dot(cameraPosition.xz/max(.0001,length(cameraPosition.xz)),normalize(modelMatrix[3].xz));
        haze=mix(haze,1.,overview*smoothstep(-.24,.10,side));
        leaf=mix(c,mix(air,horizon,overview),haze);
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      varying vec3 leaf;
      void main(){
        gl_FragColor=vec4(leaf,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  for(const [i,[x,z,top,r]] of trees.entries()){
    const m=new T.Mesh(variants[(i+Math.floor(i/5))%4],material)
    m.position.set(x,top,z)
    m.scale.set(r,.92+.18*Math.sin(13.47*i),r)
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
      void main(){
        float h=normalize(direction).y;
        float high=smoothstep(-.025,.64,h);
        float low=1.-smoothstep(-.39,-.04,h);
        vec3 day=mix(vec3(3.38,3.52,3.54),vec3(1.04,1.98,3.38),high);
        vec3 night=mix(vec3(.066,.108,.19),vec3(.012,.027,.078),high);
        day=mix(day,vec3(.26,.32,.22),low);
        night=mix(night,vec3(.009,.021,.031),low);
        gl_FragColor=vec4(mix(day,night,dusk),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  sky.raycast=()=>{}
  sky.frustumCulled=false;sky.renderOrder=5
  scene.add(grove,sky)
  return {grove,update(camera,walk,flat,night){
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
      tree.visible=walk||camera.position.x*x+camera.position.z*z<=azimuthScale*Math.hypot(x,z)
    }
  }}
}
