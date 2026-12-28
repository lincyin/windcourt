import {Box3, Frustum, Matrix4, Ray} from 'three'

// Meshopt puts nearby triangles together. Preserve its exact index order,
// including transparent faces, and bound each consecutive run only once.
const step=256*3,fine=16*3,gap=16
const fixed=new Set(['Interior','Shell','Roof','Upper'])

function bounds(geometry){
  const index=geometry.index.array,p=geometry.attributes.position
  const stride=p.data?.stride??p.itemSize,offset=p.offset??0,a=p.array
  const scale=p.normalized?1/32767:1
  return (box,i,size)=>{
    let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity
    const end=Math.min(i+size,index.length)
    for(let j=i;j<end;j++){
      const k=index[j]*stride+offset
      const u=a[k],v=a[k+1],w=a[k+2]
      x=Math.min(x,u);y=Math.min(y,v);z=Math.min(z,w)
      X=Math.max(X,u);Y=Math.max(Y,v);Z=Math.max(Z,w)
    }
    box.min.set(x,y,z).multiplyScalar(scale)
    box.max.set(X,Y,Z).multiplyScalar(scale)
    if(p.normalized){box.min.clampScalar(-1,1);box.max.clampScalar(-1,1)}
    return box
  }
}

export function prepareVisibility(scene,model){
  const view=new Frustum(),vp=new Matrix4()
  // Includes the off-axis mirrors and each jittered projection. Shadow maps
  // use their own frusta and never inherit a cropped camera range.
  scene.onBeforeRender=(_renderer,_scene,camera)=>{
    view.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  }
  model.traverse(mesh=>{
    if(!mesh.isMesh||!fixed.has(mesh.parent.name)||mesh.isInstancedMesh||mesh.isSkinnedMesh)return
    const g=mesh.geometry,p=g.attributes.position
    if(!g.index||g.morphAttributes.position||p.isFloat16BufferAttribute||
       (p.normalized&&!(p.array instanceof Int16Array))||
       g.drawRange.start!==0||g.drawRange.count!==Infinity)return
    if(!g.boundingBox)g.computeBoundingBox()
    const world=g.boundingBox.clone().applyMatrix4(mesh.matrixWorld).expandByScalar(.00025)
    mesh.intersectsFrustum=f=>f.intersectsBox(world)
    if(g.index.count<=step)return
    const bound=bounds(g),boxes=[]
    for(let i=0;i<g.index.count;i+=step){
      boxes.push(bound(new Box3(),i,step).applyMatrix4(mesh.matrixWorld).expandByScalar(.00025))
    }
    const range=(first,end)=>g.setDrawRange(first*step,Math.min(g.index.count,end*step)-first*step)
    const reset=()=>g.setDrawRange(0,Infinity)
    // Only split when a whole run of at least 4096 triangles misses the
    // frustum. Probe every 16th block first: every qualifying gap includes
    // one probe. A fully visible overview needs no per-block scan or copies.
    const runs=[]
    mesh.onBeforeRender=(renderer,_scene,_camera,_geo,material,group)=>{
      runs.length=0
      let first=0,end=boxes.length
      while(first<end&&!view.intersectsBox(boxes[first]))first++
      while(end>first&&!view.intersectsBox(boxes[end-1]))end--
      if(first===end){g.setDrawRange(0,0);return}
      if(end-first>=gap+2&&renderer?.renderBufferDirect&&group==null&&
         (!material.transparent||material.forceSinglePass)){
        for(let i=first+gap;i<end-1;i+=gap){
          if(view.intersectsBox(boxes[i]))continue
          let a=i,b=i+1
          while(a>first+1&&!view.intersectsBox(boxes[a-1]))a--
          while(b<end-1&&!view.intersectsBox(boxes[b]))b++
          if(b-a>=gap){
            runs.push(first,a)
            first=b
          }
          i=b
        }
      }
      if(runs.length){
        runs.push(first,end)
        range(runs[0],runs[1])
      }else range(first,end)
    }
    // Three draws the first range normally. Submit the rest in original
    // order with the same matrices and uniforms, before the next object.
    // Shadow draws bypass these callbacks. The shared floor backing always
    // sees the entire geometry, even after a failed submission.
    mesh.onAfterRender=(renderer,scene,camera,geometry,material)=>{
      if(!runs.length){reset();return}
      try{
        for(let i=2;i<runs.length;i+=2){
          range(runs[i],runs[i+1])
          renderer.renderBufferDirect(camera,scene,geometry,material,mesh,null)
        }
      }finally{runs.length=0;reset()}
    }

    // Ray tests can skip interior runs too. Use Three's own triangle tests
    // to keep original face IDs, sidedness, UVs and distance ordering.
    const raycast=mesh.raycast
    const inverse=mesh.matrixWorld.clone().invert(),local=new Ray(),box=new Box3()
    const detail=[]
    // Build the second level only for blocks the user actually points at.
    // Packed local bounds need six numbers per run, even on busy meshes.
    function refine(i){
      const start=i*step,stop=Math.min(start+step,g.index.count)
      // Quantized positions lie in [-1,1]. Their padding is larger than
      // Float32 rounding. Keep double precision for arbitrary coordinates.
      const Storage=p.normalized?Float32Array:Float64Array
      const runs=new Storage(Math.ceil((stop-start)/fine)*6)
      for(let j=start,k=0;j<stop;j+=fine,k+=6){
        bound(box,j,fine).expandByScalar(.00001)
        box.min.toArray(runs,k)
        box.max.toArray(runs,k+3)
      }
      return runs
    }
    mesh.raycast=(caster,hits)=>{
      const ray=caster.ray
      if(!ray.intersectsBox(world))return
      local.copy(ray).applyMatrix4(inverse)
      let first=-1,end=0
      function flush(){
        if(first<0)return
        g.setDrawRange(first,Math.min(g.index.count,end)-first)
        raycast.call(mesh,caster,hits)
        first=-1
      }
      try{
        for(let i=0;i<boxes.length;i++){
          if(!ray.intersectsBox(boxes[i]))continue
          const runs=detail[i]??=refine(i)
          for(let k=0,j=i*step;k<runs.length;k+=6,j+=fine){
            box.min.fromArray(runs,k)
            box.max.fromArray(runs,k+3)
            if(!local.intersectsBox(box))continue
            if(j!==end)flush()
            if(first<0)first=j
            end=j+fine
          }
        }
        flush()
      }finally{reset()}
    }
  })
}
