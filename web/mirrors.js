import * as T from 'three'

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
function mirrorFaces(model){
  const groups=[], opaque=[]
  model.updateMatrixWorld(true)
  model.traverse(mesh=>{
    if(!mesh.isMesh)return
    if(mesh.material.name!=='Mirror'){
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
      if(Math.abs(n.y)>.01||t.getArea()<.003){
        if(t.getArea()<.00000015||!normal)continue
        const dir=axis(i)
        if(dir.y<.06||dir.y>.8||dir.dot(axis(i+1))<.99996||dir.dot(axis(i+2))<.99996)continue
        n.copy(dir)
      }
      const d=a.dot(n)
      let face=groups.find(f=>f.n.dot(n)>.99999&&Math.abs(f.d-f.n.dot(a))<.001)
      if(!face)groups.push(face={n,d,verts:[],area:0})
      face.verts.push(a,b,c)
      face.area+=t.getArea()
    }
  })
  return groups.filter(f=>{
    if(f.area<.021)return false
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

export function makeMirrors(gl,scene,model,touch){
  const faces=mirrorFaces(model)
  if(!faces.length)return ()=>{}
  const large=faces.filter(f=>f.area>=.06),small=faces.filter(f=>f.area<.06)
 const mirrors=[large,small].filter(group=>group.length).map(group=>makePass(gl,scene,group,touch))
 return (camera,walk,interacting)=>{
   const changed=gl.shadowMap.needsUpdate
   for(const mirror of mirrors)mirror.surface.visible=false
   for(const mirror of mirrors)mirror.run(camera,walk,interacting,changed)
   for(const mirror of mirrors)mirror.surface.visible=mirror.active
 }
}
function makePass(gl,scene,faces,touch){
 const target=new T.WebGLRenderTarget(1,1,{type:gl.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType})
  const surface=new T.Mesh(faces[0].geometry,new T.ShaderMaterial({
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
        gl_FragColor=vec4(texture2D(reflected,coord).rgb*vec3(.90,.925,.92)+vec3(.012),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  surface.visible=false
  scene.add(surface)
  const virtual=new T.PerspectiveCamera(),frustum=new T.Frustum(),matrix=new T.Matrix4(),eye=new V(),lastEye=new V()
  let lastFace=null
  const pass={surface,active:false,run:reflect}
  return pass
  function reflect(camera,walk,interacting,changed){
    pass.active=false
    if(changed)lastFace=null
    if(!walk||!camera.isPerspectiveCamera)return
    camera.getWorldPosition(eye)
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    let face,nearest=touch?2.4:3
    for(const f of faces){
      const distance=f.mid.distanceTo(eye)
      if(distance<nearest&&eye.dot(f.n)-f.d>.05&&frustum.intersectsBox(f.box)){
        face=f;nearest=distance
      }
    }
    if(!face)return
    // Because the texture is parameterized on the mirror plane, a pure
    // camera rotation always reuses it. During motion tolerate a small step.
    if(face!==lastFace||eye.distanceToSquared(lastEye)>(interacting?(touch?.0025:.0004):1e-10)){
      const {n,d,right,up,left,bottom,width,height}=face
      const scale=Math.min(gl.capabilities.maxTextureSize,face.area<.06?(touch?176:320):(touch?640:1152))/Math.max(width,height)
      target.setSize(Math.ceil(width*scale),Math.ceil(height*scale))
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
      try {
        gl.setRenderTarget(target)
        gl.render(scene,virtual)
      } finally {
        gl.setRenderTarget(previous)
      }
      lastFace=face;lastEye.copy(eye)
      surface.geometry=face.geometry
    }
    pass.active=true
  }
}
