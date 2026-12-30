// Construction helpers used by the static build. East, north and elevation
// are in metres. No geodetic origin is needed by the client.
import {batch,edges,frame,point,light} from './massing.js'
const {sin,cos,hypot,atan2,max,round,PI}=Math
export const tau=PI*2
export function oriented([x,z],angle=0){
 const t=angle+6.97*PI/180
 return frame(x,z,-sin(t),-cos(t))
}
export function line([x,z],[X,Z],sign=1){
 const len=hypot(X-x,Z-z)||1
 return {...frame(x,z,(X-x)/len,(Z-z)/len,sign),len}
}
export function rng(initial){
 let seed=initial
 return ()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
}
export function pairs(p){
 const a=[]
 for(let i=0;i<p.length;i+=2)a.push([p[i],p[i+1]])
 return a
}
export function middle(p){
 const a=pairs(p)
 return [0,1].map(j=>a.reduce((n,v)=>n+v[j],0)/a.length)
}
export function oval(e,x,z,w,d,n,offset=0){
 return Array.from({length:n},(_,i)=>{
  const t=tau*i/n+offset
  return point(e,x+w*cos(t),z+d*sin(t))
 }).flat()
}
export function span(b,p,y,Y,skin,roof=8,floors=0,id=0,pitch=1.67,under=false){
 const ring=edges(p)
 for(const [i,e] of ring.entries()){
  b.identify(id+i,atan2(e.nz,e.nx))
  b.wall(e,0,e.len,0,y,Y,skin,light(e.nx,e.nz),max(1,round(e.len/pitch)),floors||max(1,round((Y-y)/4)))
 }
 if(roof>=0)b.cap(p,Y,roof,1.05)
 if(under)b.cap(p,y,roof<0?8:roof,.34)
 return ring
}
// Connect corresponding rings. Optional physical seams and floor courses
// share their offsets across segments instead of stretching at every tier.
export function belt(b,p,q,y,Y,kind,id=1,h=1,f=0,w=1,brightness=1){
 const n=p.length
 for(let i=0;i<n;i+=2){
  const j=(i+2)%n
  const e=line([p[i],p[i+1]],[p[j],p[j+1]],1)
  const sign=(p[0]-p[2])*(p[3]-p[5])-(p[1]-p[3])*(p[2]-p[4])<0?-1:1
  const X=sign*e.nx,Z=sign*e.nz
  b.identify(id,atan2(Z,X))
  b.quad([p[i],y,p[i+1]],[p[j],y,p[j+1]],[q[j],Y,q[j+1]],[q[i],Y,q[i+1]],kind,light(X,Z)*brightness,w,h,i*w*.5,f)
 }
}
function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]}
function unit(a){const l=hypot(...a)||1;return a.map(v=>v/l)}
// Cables, ribs and spandrels are closed strips with real thickness.
export function beam(b,a,c,width,kind,faces=4,endWidth=width,lit=1){
 const v=unit(c.map((n,i)=>n-a[i])),s=unit(cross(v,Math.abs(v[1])>.98?[1,0,0]:[0,1,0])),t=cross(v,s)
 let l,r
 for(let k=0;k<=faces;k++){
  const m=(k+.5)*tau/faces
  const d=s.map((x,i)=>(x*cos(m)+t[i]*sin(m))*.5)
  const A=a.map((x,i)=>x+width*d[i]),B=c.map((x,i)=>x+endWidth*d[i])
  if(k)b.quad(l,r,B,A,kind,lit*(.52+max(0,d[0]*.94+d[1]*1.08-d[2]*.72)))
  l=A;r=B
 }
}
export function at(e,x,z,y){
 const [a,c]=point(e,x,z)
 return [a,y,c]
}
// Asymmetric tree crowns with a lighter, sunlit upper lobe.
export function streetTree(b,x,z,y,size,rand){
 const a=rand()*tau,g=size*(.235+.114*rand())
 beam(b,[x,y,z],[x+.24,y+size-g*.64,z+.17],size*.042,5,4,size*.022)
 const leaf=40+Math.floor(3*rand())
 for(const j of [0,1]){
   const d=j?g*.75:0
   const p=frame(x+d*cos(a),z+d*sin(a))
   const r=g*(j?.64:1),h=y+size-r-j*g*1.29
   const c=oval(p,.12,.16,r,r*.92,6,a+.46)
   const lo=oval(p,0,0,r*.58,r*.49,6,a)
   const hi=oval(p,.21,.13,r*.58,r*.68,6,a+.22)
   belt(b,lo,c,h-r*.82,h,leaf,1,1,0,1,.8)
   belt(b,c,hi,h,h+r*.79,leaf,1,1,0,1,1.18)
   b.cap(hi,h+r*.79,leaf,1.23)
 }
}
export function form(o,grade,detail,angle=0){
 const b=batch(),e=oriented(o,angle),r=rng(76)
 const v=(x,z,h)=>at(e,x,z,grade+h)
 const p=(...coords)=>coords.flatMap(([x,z])=>point(e,x,z))
 const rect=(x,z,w,d)=>p([x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2])
 const circle=(x,z,w,d,n=24,a=0)=>oval(e,x,z,w,d,n,a)
 const rod=(a,c,width,kind,n=4,end=width,l=1)=>beam(b,v(...a),v(...c),width,kind,n,end,l)
 const slab=(x,z,w,d,y,Y,kind,l=1,under=false)=>b.box(e,x-w*.5,x+w*.5,z-d*.5,z+d*.5,grade+y,grade+Y,kind,l,true,under)
 const wall=(poly,y,Y,k,top,floors,seed,pitch,under)=>span(b,poly,grade+y,grade+Y,k,top,floors,seed,pitch,under)
 const bed=(P,h,k,l=1)=>b.cap(P,grade+h,k,l)
 function tree(x,z,height,base=0){
   const [X,Z]=point(e,x,z)
   streetTree(b,X,Z,grade+base,height,r)
 }
 return {b,e,v,p,rect,circle,rod,slab,wall,bed,tree,detail,grade}
}
export function cooling(b,e,x,z,y,w=5.6,d=3.3){
 b.box(e,x-w*.5,x+w*.5,z-d*.5,z+d*.5,y,y+1.4,7)
 b.box(e,x-w*.5-.1,x+w*.5+.1,z-d*.5-.1,z+d*.5+.1,y+1.4,y+1.57,9)
 for(const i of [-.24,.24]){
  const t=x+w*i
  b.cap(oval(e,t,z,1.17,1.17,12),y+1.58,10)
  b.cap(oval(e,t,z,.32,.32,8),y+1.6,7)
 }
}
