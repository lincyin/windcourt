import * as T from 'three'
import {coverage} from './sampling.js'

const V=T.Vector3

// A short, bounded ray removes hidden backs. Test each indexed triangle
// in local space and reject it on its first disjoint axis. GLB meshes may
// batch a whole floor, so a full scene raycast is costly for this query.
function covered(mesh,origin,normal){
  const geometry=mesh.geometry
  if(!geometry.boundingBox)geometry.computeBoundingBox()
  const inverse=new T.Matrix4().copy(mesh.matrixWorld).invert()
  const start=origin.clone().addScaledVector(normal,.0002).applyMatrix4(inverse)
  const end=origin.clone().addScaledVector(normal,.20).applyMatrix4(inverse)
  const box=new T.Box3().setFromPoints([start,end])
  if(!box.intersectsBox(geometry.boundingBox))return false
  const ray=new T.Ray(start,end.clone().sub(start).normalize())
  const pos=geometry.attributes.position,idx=geometry.index?.array
  const array=pos.array,stride=pos.data?.stride??pos.itemSize,offset=pos.offset??0
  const factor=pos.normalized?T.MathUtils.normalize(1,array):1
  const lo=box.min.multiplyScalar(factor).toArray(),hi=box.max.multiplyScalar(factor).toArray()
  const a=new V(),b=new V(),c=new V(),point=new V(),len2=start.distanceToSquared(end)
  loop:for(let i=0;i<(idx?.length??pos.count);i+=3){
    const u=idx?idx[i]:i,v=idx?idx[i+1]:i+1,w=idx?idx[i+2]:i+2
    for(let j=0;j<3;j++){
      const k=offset+j, x=array[u*stride+k],y=array[v*stride+k],z=array[w*stride+k]
      if((x<lo[j]&&y<lo[j]&&z<lo[j])||(x>hi[j]&&y>hi[j]&&z>hi[j]))continue loop
    }
    a.fromBufferAttribute(pos,u);b.fromBufferAttribute(pos,v);c.fromBufferAttribute(pos,w)
    if(ray.intersectTriangle(a,b,c,false,point)&&point.distanceToSquared(start)<=len2)return true
  }
  return false
}

// Include inclined tabletop discs as well as large vertical cabinet mirrors.
// Thin circular faces use the stored shading normal, since the short outer
// edges of their triangle fans are sensitive to position quantization.
// All coordinates are obtained from the loaded scene, including quantization.
function mirrorFaces(model,glazing=false){
  const groups=[], opaque=[]
  model.updateMatrixWorld(true)
  model.traverse(mesh=>{
    if(!mesh.isMesh)return
    if(glazing){
      // Interior contains the static, clear exterior glazing. The kitchen
      // slider also uses Window, but must never leave a fixed reflection.
      if(mesh.material.name!=='Window'||mesh.parent.name!=='Interior')return
    }else if(mesh.material.name!=='Mirror'){
      if(!mesh.material.transparent)opaque.push(mesh)
      return
    }
    const {index,attributes:{position,normal}}=mesh.geometry
    const worldNormal=new T.Matrix3().getNormalMatrix(mesh.matrixWorld)
    const axis=i=>new V().fromBufferAttribute(normal,index?index.getX(i):i).applyMatrix3(worldNormal).normalize()
    const point=i=>new V().fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld)
    for(let i=0;i<(index||position).count;i+=3){
      const a=point(i), b=point(i+1), c=point(i+2)
      const t=new T.Triangle(a,b,c), n=t.getNormal(new V())
      // The rounded lamp ends split the mirror into fine coplanar
      // slivers. Cull small panes by area after grouping, so those
      // fragments sample the same reflection as the rest of the glass.
      const area=t.getArea()
      if(area<(glazing?.003:.00000015))continue
      if(Math.abs(n.y)>.01){
        if(glazing||!normal)continue
        const dir=axis(i)
        if(dir.y<.06||dir.y>.8||dir.dot(axis(i+1))<.99996||dir.dot(axis(i+2))<.99996)continue
        n.copy(dir)
      }
      const d=a.dot(n)
      let face=groups.find(f=>f.n.dot(n)>.99999&&Math.abs(f.d-f.n.dot(a))<.001)
      if(!face)groups.push(face={n,d,verts:[],area:0,panels:new Set()})
      if(mesh.parent.userData.fixture)face.panels.add(mesh.parent)
      face.verts.push(a,b,c)
      face.area+=area
    }
  })
  return groups.filter(f=>{
    if(f.area<(glazing?.20:.021))return false
    const {verts,n}=f
    f.box=new T.Box3().setFromPoints(verts)
    f.mid=f.box.getCenter(new V())
    // Reject the back of a solid mirror when it faces a backing or a wall.
    if(opaque.some(mesh=>covered(mesh,f.mid,n)))return false
    const right=f.right=n.clone().cross(new V(0,1,0)).normalize()
    const up=f.up=right.clone().cross(n)
    const x=verts.map(p=>p.dot(right)), y=verts.map(p=>p.dot(up))
    f.left=Math.min(...x);f.bottom=Math.min(...y)
    f.width=Math.max(...x)-f.left;f.height=Math.max(...y)-f.bottom
    const pos=[],uv=[]
    for(let i=0;i<verts.length;i++){
      pos.push(...verts[i].toArray())
      uv.push((x[i]-f.left)/f.width,(y[i]-f.bottom)/f.height)
    }
    f.geometry=new T.BufferGeometry()
    f.geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    f.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    return true
  })
}

// Use the exact pane triangles, including gaps at mullions and angled bays.
// Roman shades are transparent in the viewer. Also mask their physical
// bounds in the glass shader so the room image never prints onto the cloth.
function glassLayer(model,faces){
  const shades=[],mirrors=[]
  model.traverse(o=>{
    if(!o.isMesh)return
    if(o.material.name==='Mirror')mirrors.push(o)
    if(o.material.name==='Shade'&&o.parent.name.startsWith('Roman')){
      const box=new T.Box3().setFromObject(o)
      shades.push({mesh:o,box})
    }
  })
  for(const f of faces)f.shade=shades.find(s=>s.box.distanceToPoint(f.mid)<.35)
  return {mirrors,uniforms:{
    blur:{value:new T.Vector2()},paneNormal:{value:new V()},
    clothMin:{value:new V()},clothMax:{value:new V()},hasCloth:{value:false}
  }}
}

function glassMaterial(texture,uniforms){
  return new T.ShaderMaterial({
    transparent:true,depthTest:true,depthWrite:false,
    uniforms:{...uniforms,reflected:{value:texture}},
    vertexShader:`
      varying vec2 coord;
      varying vec3 pane;
      void main(){
        coord=uv;
        pane=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 coord;
      varying vec3 pane;
      uniform vec2 blur;
      uniform vec3 paneNormal,clothMin,clothMax;
      uniform bool hasCloth;
      uniform sampler2D reflected;
      void main(){
        vec3 path=pane-cameraPosition;
        if(hasCloth){
          vec3 r=mix(vec3(-1.),vec3(1.),step(vec3(0.),path))/max(abs(path),vec3(.00001));
          vec3 a=(clothMin-cameraPosition)*r,b=(clothMax-cameraPosition)*r;
          vec3 lo=min(a,b),hi=max(a,b);
          if(max(max(lo.x,lo.y),max(lo.z,0.))<=min(min(hi.x,hi.y),min(hi.z,1.)))discard;
        }
        vec2 a=blur*vec2(.93,.38),b=blur*vec2(.38,-.93);
        vec3 rgb=.25*(texture2D(reflected,coord+a).rgb+texture2D(reflected,coord-a).rgb+
                      texture2D(reflected,coord+b).rgb+texture2D(reflected,coord-b).rgb);
        if(any(isnan(rgb))||any(isinf(rgb)))discard;
        rgb=clamp(rgb,vec3(0.),vec3(12.));
        float grazing=1.-clamp(dot(-normalize(path),paneNormal),0.,1.);
        float alpha=.077+.15*grazing*grazing*grazing;
        gl_FragColor=vec4(rgb*vec3(.94,.98,1.)/(1.+.38*rgb),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
}

export function makeMirrors(gl,scene,model,touch){
 const faces=mirrorFaces(model)
 // Only the dominant vanity/cabinet surface earns a virtual camera.
 // Small tabletop mirrors keep their polished, probe-lit silver surface.
 const large=faces.filter(f=>f.area>=.06)
 const mirrors=large.length?[makePass(gl,scene,large,touch)]:[]
 const panes=mirrorFaces(model,true)
 const glass=panes.length?makePass(gl,scene,panes,touch,glassLayer(model,panes)):null
 const update=(camera,walk,interacting,night=false,invalidate=false)=>{
   const changed=invalidate||gl.shadowMap.needsUpdate
   if(glass)glass.surface.visible=false
   for(const mirror of mirrors)mirror.surface.visible=false
   for(const mirror of mirrors)mirror.run(camera,walk,interacting,changed)
   if(glass){
     glass.run(camera,walk&&night,interacting,changed)
     glass.surface.visible=glass.active
   }
   for(const mirror of mirrors)mirror.surface.visible=mirror.active
 }
 if(DEBUG)update.report=()=>({visible:!!mirrors[0]?.active,real:large.length,silver:faces.length-large.length,updates:mirrors[0]?.updates})
 return update
}
function makePass(gl,scene,faces,touch,glass=null){
 // The mirror texture is cached across subpixel passes. Its reflected
 // contours need coverage at capture time. Night glass stays diffused.
 const hdr=gl.extensions.has('EXT_color_buffer_float')
 // On touch screens the long side is capped at 784 pixels. Resolve
 // at capture time here too, but never round up to four samples.
 const samples=hdr&&!glass?coverage(gl).pair:0
 const target=new T.WebGLRenderTarget(1,1,{type:hdr?T.HalfFloatType:T.UnsignedByteType,samples})
  const surface=new T.Mesh(faces[0].geometry,glass?glassMaterial(target.texture,glass.uniforms):new T.ShaderMaterial({
    uniforms:{reflected:{value:target.texture}},
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-3,
    vertexShader:`
      varying vec2 coord;
      void main(){
        coord=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D reflected;
      void main(){
        vec2 px=.34/vec2(textureSize(reflected,0));
        vec2 dx=vec2(px.x,0.),dy=vec2(0.,px.y);
        vec3 c=texture2D(reflected,coord).rgb*.40+
           (texture2D(reflected,coord+dx).rgb+texture2D(reflected,coord-dx).rgb+
            texture2D(reflected,coord+dy).rgb+texture2D(reflected,coord-dy).rgb)*.15;
        gl_FragColor=vec4(c*vec3(.90,.925,.92)+vec3(.012),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  surface.visible=false
  // Draw before translucent fabrics and glass. Opaque frames and foreground
  // objects already have depth and therefore mask the reflection naturally.
  if(glass){surface.name='Night glazing';surface.renderOrder=-1}
  scene.add(surface)
  const virtual=new T.PerspectiveCamera(),frustum=new T.Frustum(),matrix=new T.Matrix4(),eye=new V(),lastEye=new V()
  const screen=new V()
  let lastFace=null,lastTime=-Infinity,stale=false
  function chooseGlass(camera){
    let face=null,best=.014
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    for(const f of faces){
      const distance=eye.dot(f.n)-f.d
      if(distance<.055||distance>(touch?5.8:7.)||!frustum.intersectsBox(f.box))continue
      if(f.shade){
        f.shade.box.setFromObject(f.shade.mesh)
        if(f.shade.box.min.y<=f.box.min.y+.02)continue
      }
      // Clip the screen footprint to the viewport. Favour the previous pane
      // near corners so a tiny eye motion cannot alternate the two targets.
      let x=1,X=-1,y=1,Y=-1
      for(const p of f.verts){
        screen.copy(p).applyMatrix4(matrix)
        if(screen.z>1)continue
        x=Math.min(x,screen.x);X=Math.max(X,screen.x)
        y=Math.min(y,screen.y);Y=Math.max(Y,screen.y)
      }
      const area=Math.max(0,Math.min(1,X)-Math.max(-1,x))*Math.max(0,Math.min(1,Y)-Math.max(-1,y))
      const score=area*(f===lastFace?1.23:1)/(1+.14*f.mid.distanceToSquared(eye))
      if(score>best){best=score;face=f}
    }
    return face
  }
  const pass={surface,active:false,updates:0,run:reflect}
  return pass
  function reflect(camera,walk,interacting,changed){
    pass.active=false
    if(changed){if(glass)stale=true;else lastFace=null}
    if(!walk||!camera.isPerspectiveCamera)return
    camera.getWorldPosition(eye)
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    let face,nearest=touch?2.4:3
    if(glass)face=chooseGlass(camera)
    else for(const f of faces){
      // An extended cabinet uses the local silver finish until its mirror
      // doors form a single plane again. Never draw the old plane in midair.
      if(f.panels.size&&Array.from(f.panels).some(panel=>panel.rotation.y!==0))continue
      const distance=f.mid.distanceTo(eye)
      if(distance<nearest&&eye.dot(f.n)-f.d>.05&&frustum.intersectsBox(f.box)){
        face=f;nearest=distance
      }
    }
    if(!face)return
    // Because the texture is parameterized on the mirror plane, a pure
    // camera rotation always reuses it. During motion tolerate a small step.
    const now=performance.now()
    if(glass){
      const u=glass.uniforms
      u.paneNormal.value.copy(face.n)
      u.hasCloth.value=!!face.shade
      if(face.shade){
        u.clothMin.value.copy(face.shade.box.min)
        u.clothMax.value.copy(face.shade.box.max)
      }
      if(interacting&&now-lastTime<(touch?220:135)){
        pass.active=face===lastFace
        return
      }
    }
    // The stored map uses mirror-local coordinates, so it also stays
    // aligned when the camera pans. Bound parallax lag when walking.
    if(!glass&&interacting&&face===lastFace&&now-lastTime<(touch?66:32)&&eye.distanceToSquared(lastEye)<(touch?.0121:.0036)){
      pass.active=true
      return
    }
    const threshold=glass?(interacting?(touch?.0225:.0081):.000064):(interacting?(touch?.0025:.0004):1e-10)
    if(stale||face!==lastFace||eye.distanceToSquared(lastEye)>threshold){
      const {n,d,right,up,left,bottom,width,height}=face
      const scale=Math.min(gl.capabilities.maxTextureSize,glass?(touch?224:384):(touch?784:1408))/Math.max(width,height)
      target.setSize(Math.ceil(width*scale),Math.ceil(height*scale))
      if(glass)glass.uniforms.blur.value.set(1.25/target.width,1.25/target.height)
      const distance=eye.dot(n)-d
      virtual.position.copy(eye).addScaledVector(n,-2*distance)
      virtual.quaternion.setFromRotationMatrix(matrix.makeBasis(right,up,n.clone().negate()))
      virtual.updateMatrixWorld()
      // An off-axis frustum covers only the glass. Its near plane clips
      // the wall, backing and mirror itself, regardless of the view angle.
      const l=left-eye.dot(right), b=bottom-eye.dot(up)
      virtual.near=distance+.001
      virtual.far=distance+camera.far
      const s=virtual.near/distance
      virtual.projectionMatrix.makePerspective(l*s,(l+width)*s,(b+height)*s,b*s,virtual.near,virtual.far)
      virtual.projectionMatrixInverse.copy(virtual.projectionMatrix).invert()
      const previous=gl.getRenderTarget()
      const hidden=glass?glass.mirrors.filter(m=>m.visible):[]
      try {
        for(const mesh of hidden)mesh.visible=false
        gl.setRenderTarget(target)
        gl.render(scene,virtual)
      } finally {
        for(const mesh of hidden)mesh.visible=true
        gl.setRenderTarget(previous)
      }
      pass.updates++;lastFace=face;lastEye.copy(eye)
      stale=false;lastTime=now
      surface.geometry=face.geometry
    }
    pass.active=true
  }
}
