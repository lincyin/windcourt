import * as T from 'three'

// A single indexed batch per map cell. The wider district uses filtered
// window courses instead of individual window meshes.
const {min,max,hypot}=Math
export function edges(p){
  let area=0
  for(let i=0;i<p.length;i+=2)area+=p[i]*p[(i+3)%p.length]-p[i+1]*p[(i+2)%p.length]
  const sign=area>0?1:-1
  const list=[]
  for(let i=0;i<p.length;i+=2){
    const j=(i+2)%p.length
    const x=p[i],z=p[i+1],X=p[j],Z=p[j+1]
    const len=hypot(X-x,Z-z)
    if(len<.008)continue
    const u=(X-x)/len,v=(Z-z)/len
    list.push({x,z,X,Z,len,u,v,nx:v*sign,nz:-u*sign})
  }
  return list
}
export function frame(x,z,u=1,v=0,sign=1){
  return {x,z,u,v,nx:v*sign,nz:-u*sign}
}
export function point(e,a,b=0){
  return [e.x+a*e.u+b*e.nx,e.z+a*e.v+b*e.nz]
}
export function rectangle(e,a,b,d,D){
  return [...point(e,a,d),...point(e,b,d),...point(e,b,D),...point(e,a,D)]
}
export function within(p,x,z){
  let inside=false
  for(let j=p.length-2,i=0;i<p.length;j=i,i+=2)
    if((p[j+1]>z)!==(p[i+1]>z)&&x<p[i]+(p[j]-p[i])*(z-p[i+1])/(p[j+1]-p[i+1]))inside=!inside
  return inside
}
export function light(nx,nz){
  return .412+.745*max(0,.813*nx-.583*nz)+.055*nz
}
export function batch(){
  const pos=[],uv=[],flags=[],indices=[]
  let seed=1,part=0
  function identify(id,tag=0){seed=id;part=tag}
  function vertex(x,h,z,a,b,kind,lit){
    pos.push(x,h,z);uv.push(a,b);flags.push(kind,lit,seed,part)
  }
  function quad(A,B,C,D,kind,lit,width=1,height=1,off=0,base=0){
    const i=pos.length/3
    vertex(...A,off,base,kind,lit);vertex(...B,off+width,base,kind,lit)
    vertex(...C,off+width,base+height,kind,lit);vertex(...D,off,base+height,kind,lit)
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  function wall(e,x,X,d,y,Y,kind,lit=light(e.nx,e.nz),w=1,h=1,s=0,f=0){
    const [a,b]=point(e,x,d),[c,k]=point(e,X,d)
    quad([a,y,b],[c,y,k],[c,Y,k],[a,Y,b],kind,lit,w,h,s,f)
  }
  function deck(e,x,X,d,D,y,kind,lit=1){
    const a=e.x+x*e.u+d*e.nx,b=e.z+x*e.v+d*e.nz
    const u=(X-x)*e.u,v=(X-x)*e.v,r=(D-d)*e.nx,t=(D-d)*e.nz
    quad([a,y,b],[a+u,y,b+v],[a+u+r,y,b+v+t],[a+r,y,b+t],kind,lit,X-x,D-d)
  }
  // Joined sill or freestanding box. The hidden back can be omitted when
  // attached to the wall. Return faces have independent solar exposure.
  function box(e,x,X,d,D,y,Y,kind,l=1,back=true,under=false){
    if(X<=x||D<=d||Y<=y)return
    const [a,b]=point(e,x,d),[c,k]=point(e,X,d)
    const r=e.nx*(D-d),t=e.nz*(D-d)
    wall(e,x,X,D,y,Y,kind,light(e.nx,e.nz)*l,X-x,Y-y)
    if(back)wall(e,x,X,d,y,Y,kind,light(-e.nx,-e.nz)*l,X-x,Y-y)
    quad([a,y,b],[a+r,y,b+t],[a+r,Y,b+t],[a,Y,b],kind,light(-e.u,-e.v)*l,D-d,Y-y)
    quad([c,y,k],[c+r,y,k+t],[c+r,Y,k+t],[c,Y,k],kind,light(e.u,e.v)*l,D-d,Y-y)
    deck(e,x,X,d,D,Y,kind,1.115*l)
    if(under)deck(e,x,X,d,D,y,kind,.315*l)
  }
  function cap(p,y,kind,lit=1){
    const contour=[],k=pos.length/3
    for(let i=0;i<p.length;i+=2){
      contour.push(new T.Vector2(p[i],p[i+1]))
      vertex(p[i],y,p[i+1],p[i],p[i+1],kind,lit)
    }
    for(const f of T.ShapeUtils.triangulateShape(contour,[]))indices.push(k+f[0],k+f[1],k+f[2])
  }
  function patch(points,faces,kind,lit,coords){
    const base=pos.length/3
    for(let i=0;i<points.length;i++)vertex(...points[i],...(coords?.[i]||[0,0]),kind,lit)
    for(const [i,j,k] of faces)indices.push(base+i,base+j,base+k)
  }
  function mesh(shader,name){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setAttribute('block',new T.Float32BufferAttribute(flags,4))
    g.setIndex(indices)
    g.computeBoundingBox();g.computeBoundingSphere()
    const m=new T.Mesh(g,shader)
    m.name=name
    m.intersectsFrustum=f=>f.intersectsBox(g.boundingBox)
    m.raycast=()=>{}
    return m
  }
  return {identify,wall,quad,box,deck,cap,mesh,patch}
}

export const skinVertex=`
  attribute vec4 block;
  varying vec4 detail;
  varying vec2 grid;
  varying vec3 P;
  void main(){
    grid=uv;detail=block;P=position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.);
  }`

export const skinFunctions=`
  varying vec4 detail;
  varying vec2 grid;
  float hash(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float band(float d,float halfSpan,float w){
    return 1.-smoothstep(halfSpan-.5*w,halfSpan+.5*w+.0001,abs(d));
  }
  float panes(vec2 coord,vec2 bounds,vec2 w){
    vec2 m=1.-smoothstep(bounds-w*.52,bounds+w*.52+.0001,abs(coord));
    return m.x*m.y;
  }
  vec3 lamp(float n){
    return mix(vec3(.616,.777,1.),vec3(1.,.626,.327),smoothstep(.34,.75,n));
  }`
