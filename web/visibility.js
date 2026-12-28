import {Box3, Frustum, Matrix4} from 'three'

// Meshopt puts nearby triangles together. Preserve its exact index order,
// including transparent faces, and bound each consecutive run only once.
const step=256*3
const fixed=new Set(['Interior','Shell','Roof','Upper'])

function blocks(geometry,matrix){
  const index=geometry.index.array,p=geometry.attributes.position
  const stride=p.data?.stride??p.itemSize,offset=p.offset??0,a=p.array
  const scale=p.normalized?1/32767:1
  const boxes=[]
  for(let i=0;i<index.length;i+=step){
    let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity
    const end=Math.min(i+step,index.length)
    for(let j=i;j<end;j++){
      const k=index[j]*stride+offset
      const u=a[k],v=a[k+1],w=a[k+2]
      x=Math.min(x,u);y=Math.min(y,v);z=Math.min(z,w)
      X=Math.max(X,u);Y=Math.max(Y,v);Z=Math.max(Z,w)
    }
    const box=new Box3()
    box.min.set(x,y,z).multiplyScalar(scale)
    box.max.set(X,Y,Z).multiplyScalar(scale)
    if(p.normalized){box.min.clampScalar(-1,1);box.max.clampScalar(-1,1)}
    boxes.push(box.applyMatrix4(matrix).expandByScalar(.00025))
  }
  return boxes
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
    const boxes=blocks(g,mesh.matrixWorld)
    const range=(first,end)=>g.setDrawRange(first*step,Math.min(g.index.count,end*step)-first*step)
    const reset=()=>g.setDrawRange(0,Infinity)
    // Keep one draw per material. Only drop a prefix or suffix if EVERY
    // triangle in those blocks lies outside the active camera.
    mesh.onBeforeRender=()=>{
      let first=0,end=boxes.length
      while(first<end&&!view.intersectsBox(boxes[first]))first++
      while(end>first&&!view.intersectsBox(boxes[end-1]))end--
      if(first===end)g.setDrawRange(0,0)
      else range(first,end)
    }
    mesh.onAfterRender=reset

    // Ray tests can skip interior runs too. Use Three's own triangle tests
    // to keep original face IDs, sidedness, UVs and distance ordering.
    const raycast=mesh.raycast
    mesh.raycast=(caster,hits)=>{
      const ray=caster.ray
      if(!ray.intersectsBox(world))return
      let first=-1
      try{
        for(let i=0;i<=boxes.length;i++){
          if(i<boxes.length&&ray.intersectsBox(boxes[i])){
            if(first<0)first=i
          }else if(first>=0){
            range(first,i)
            raycast.call(mesh,caster,hits)
            first=-1
          }
        }
      }finally{reset()}
    }
  })
}
