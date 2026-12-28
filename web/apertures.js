import {Box3, Frustum, Matrix4, Vector3} from 'three'

// Padded plan extents of exterior openings, including the open entry and
// both operable casements. The clear opening stays put as a sash turns.
// Coordinates in metres, in the same frame as the tree survey.
const spans=[
  [-.475,.70,-5.10,-4.77,0,2.20],
  [-6.59,-6.21,-5.77,-4.59,.9,2.46],[-6.59,-6.21,-3.58,-2.74,.8,2.45],
  [-5.21,-4.92,-2.11,-.54,0,2.59],
  [-5.20,-4.17,-.38,1.42,0,2.53],
  [-4.76,-4.16,1.96,3.99,.29,2.5],[-2.45,-2.13,4.66,5.83,.78,2.55],
  [5.29,5.91,3.34,5.4,.29,2.5],[4.17,4.56,.21,1.94,.76,2.47],
  [6.34,6.71,-4.97,-.42,0,2.59],[5.31,6.65,-.60,-.27,0,2.59]
]
// Only uninterrupted floor-to-ceiling wall segments. Never use the
// bounding box of an L-shaped wall or any furniture as an occluder.
const walls=[
  ['z',1.69,.97,4.19],['z',1.365,-3.95,-1.38],['x',-.34,1.44,4.24],
  ['z',4.33,-3.95,-.51],['z',-.46,-4.97,-2.35],['x',-2.26,-1.12,.375],
  ['z',-2.74,-4.94,-2.35],['z',-3.76,-3.44,-2.35],['x',-3.54,-4.77,-3.75],
  ['z',-4.92,.69,6.57],['z',-4.92,-3.53,-.65],['x',4.30,1.94,2.61],
  ['z',-.42,4.46,5.30]
]
function blocked(eye,box){
  if(eye.y<.1||eye.y>2.65)return false
  for(const [axis,plane,l,r] of walls){
    const delta=plane-eye[axis],other=axis==='x'?'z':'x'
    if(Math.abs(delta)<.09)continue
    const a=delta/(box.min[axis]-eye[axis]),b=delta/(box.max[axis]-eye[axis])
    if(!(a>0&&a<1&&b>0&&b<1))continue
    const u=box.min[other]-eye[other],v=box.max[other]-eye[other]
    if(eye[other]+Math.min(a*u,b*u)>l&&eye[other]+Math.max(a*v,b*v)<r)return true
  }
  return false
}

// Make a small frustum for each projected window, rather than rendering
// the entire landscape behind the walls for every translation. Near-plane
// crossings fall back to the full view. Blur and jitter get a screen guard.
export function portals(){
  const windows=spans.map(([x,X,z,Z,y,Y])=>new Box3(new Vector3(x,y,z),new Vector3(X,Y,Z)))
  const views=windows.map(()=>new Frustum()),matrix=new Matrix4(),crop=new Matrix4(),frustum=new Frustum()
  const projected=new Box3(),full=new Matrix4()
  let count=0,left,right,bottom,top
  return {
    update(cam){
      count=0;left=bottom=1;right=top=-1
      matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
      frustum.setFromProjectionMatrix(matrix)
      const m=matrix.elements
      for(const box of windows){
        if(!frustum.intersectsBox(box)||blocked(cam.position,box))continue
        const w=m[15]+m[3]*(m[3]<0?box.max:box.min).x+m[7]*(m[7]<0?box.max:box.min).y+m[11]*(m[11]<0?box.max:box.min).z
        if(w<cam.near){
          views[0].copy(frustum)
          left=bottom=-1;right=top=1
          count=1
          break
        }
        projected.copy(box).applyMatrix4(matrix)
        const l=Math.max(-1,projected.min.x-.079),r=Math.min(1,projected.max.x+.079)
        const b=Math.max(-1,projected.min.y-.079),t=Math.min(1,projected.max.y+.079)
        if(l>=r||b>=t)continue
        left=Math.min(left,l);right=Math.max(right,r)
        bottom=Math.min(bottom,b);top=Math.max(top,t)
        crop.set(2/(r-l),0,0,-(r+l)/(r-l),0,2/(t-b),0,-(t+b)/(t-b),0,0,1,0,0,0,0,1)
        views[count++].setFromProjectionMatrix(full.multiplyMatrices(crop,matrix))
      }
      return count
    },
    // Leave space around the union for the distant-crown mip filter.
    // Use target pixels, independent of CSS size or the output pixel ratio.
    restrict(target){
      const {width:w,height:h}=target
      const x=Math.max(0,Math.floor((1+left)*.5*w)-12)
      const y=Math.max(0,Math.floor((1+bottom)*.5*h)-12)
      const X=Math.min(w,Math.ceil((1+right)*.5*w)+12)
      const Y=Math.min(h,Math.ceil((1+top)*.5*h)+12)
      target.scissorTest=!!count&&(x>0||X<w||y>0||Y<h)
      if(target.scissorTest)target.scissor.set(x,y,X-x,Y-y)
      return count>0
    },
    includes(box){
      for(let i=0;i<count;i++)if(views[i].intersectsBox(box))return true
      return false
    }
  }
}
