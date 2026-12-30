import {ShapeUtils,Vector2} from 'three'
import {readFileSync} from 'node:fs'
import {batch,edges,frame,point} from './massing.js'
import {beam,line,middle,oval,pairs,rng,span} from './fabric.mjs'
const map=JSON.parse(readFileSync(new URL('waterside.json',import.meta.url)))
const {sin,cos,PI,round,max}=Math
const {lake,islands,paths,bank,sails,bridge,jog,pi}=map

// All lake outlines use the same triangulation, including the cut-outs for
// the little tidal islands. Reflections only run on the separate near mesh.
function water(b,grade){
  const [pool,...holes]=[lake,...islands].map(r=>pairs(r).map(p=>new Vector2(...p)))
  const indices=ShapeUtils.triangulateShape(pool,holes)
  b.patch([pool,...holes].flat().map(p=>[p.x,grade+.13,p.y]),indices,50,1)
}
export function lagoon(grade){
  const b=batch()
  water(b,grade)
  return b.mesh(null,'Inner lake')
}

// Parallel offsets at a vertex meet on the angle bisector. Limit mitres
// on tight bends to keep the jogging lane out of the water.
function walk(b,path,y,width,kind,offset=0){
  const points=pairs(path)
  let left,right,u=0
  for(const [i,p] of points.entries()){
    const prev=points[i-1],next=points[i+1]
    const a=prev?line(prev,p):line(p,next),c=next?line(p,next):a
    const d=max(.57,1+a.nx*c.nx+a.nz*c.nz)
    const x=(a.nx+c.nx)/d,z=(a.nz+c.nz)/d
    const l=[p[0]+x*(offset-width/2),y,p[1]+z*(offset-width/2)]
    const r=[p[0]+x*(offset+width/2),y,p[1]+z*(offset+width/2)]
    if(i)b.quad(left,l,r,right,kind,1,a.len,width,u,0)
    left=l;right=r
    if(i)u+=a.len
  }
}
function circle(e,r,start,end,n){
  const points=[]
  for(let i=0;i<=n;i++){
    const a=start+(end-start)*i/n
    points.push(...point(e,cos(a)*r,sin(a)*r))
  }
  return points
}
function arc(b,e,r,R,a,z,y,kind,n=56){
  b.cap([...circle(e,r,a,z,n),...circle(e,R,z,a,n)],y,kind)
}
function bridges(b,g,fine){
  // Star Bridge, with paired rows of pierced warm-metal light columns.
  const e=line([1167.1,-2215.3],[1391.6,-2198.6])
  const n=e.len
  span(b,bridge,g+2.1,g+3.62,16,51,1,711)
  for(const side of [-1,1]){
    b.wall(e,1,n-1,5.48*side,g+2.94,g+3.18,6)
    if(!fine)continue
    b.box(e,.1,n-.1,side*5.57-.11,side*5.57+.11,g+3.6,g+3.87,8)
    b.box(e,.15,n-.15,side*5.57-.088,side*5.57+.088,g+4.72,g+4.85,9)
    for(let i=0;i<88;i++){
      const x=(i+.5)*n/88
      b.box(e,x-.055,x+.055,side*5.57-.05,side*5.57+.05,g+3.77,g+4.77,16)
    }
    for(let i=0;i<15;i++){
      const x=11+(n-22)*i/14,z=side*3.81
      b.identify(i+61)
      const col=oval(e,x,z,.365,.365,10)
      span(b,col,g+3.62,g+8.42,52,16,1,218+i)
      b.box(e,x-.27,x+.27,z-.39,z+.39,g+5.22,g+6.025,8)
      b.deck(e,x-3.25,x+3.25,z-1.52,z+1.52,g+3.64,53)
    }
  }
  for(let i=0;i<8;i++){
    const x=9+i*(n-18)/7
    b.box(e,x-.76,x+.76,-4.2,4.2,g,g+2.35,8)
  }
  // A curved boardwalk crosses two islands by the southern wetland.
  for(const [path,w,h] of [[pi,5.45,2.12],[map.double,6.6,1.91]]){
    walk(b,path,g+h,w,51)
    const steps=pairs(path)
    for(let i=1;i<steps.length;i++){
      const f=line(steps[i-1],steps[i])
      for(const side of [-1,1]){
        const z=side*w*.48
        b.wall(f,-.22,f.len+.22,z,g+h-.75,g+h,16)
        if(!fine)continue
        b.box(f,-.14,f.len+.14,z-.068,z+.068,g+h+.97,g+h+1.12,8)
        b.wall(f,0,f.len,z,g+h-.25,g+h-.09,6)
        const k=max(2,round(f.len/1.86))
        for(let j=0;j<k;j++)b.box(f,j*f.len/k,j*f.len/k+.08,z-.043,z+.043,g+h,g+h+1,8)
      }
      b.box(f,-.3,.3,-1.7,1.7,g,g+h,8)
    }
  }
  // Road and cycle crossings beyond the illuminated promenade.
  for(const [j,offset] of [-27,-10,10,27].entries()){
    const f=line([1120,-2330+offset],[1432,-2309+offset])
    const w=j===0||j===3?3:9.38,h=g+7
    b.box(f,0,f.len,-w,w,h-2,h,8)
    b.deck(f,0,f.len,-w+.35,w-.35,h+.12,j===0||j===3?16:10)
    for(const side of [-1,1]){
      b.box(f,0,f.len,w*side-.14,w*side+.14,h,h+.73,16)
      if(fine)b.wall(f,0,f.len,w*side,h-.45,h-.19,6)
    }
    if(!fine)continue
    for(let i=0;i<9;i++){
      const x=15+i*35
      b.box(f,x-1,x+1,-w*.68,w*.68,g,h,8)
      if(w<4)continue
      b.box(f,x-.13,x+.13,-w+.39,-w+.64,h,h+6.9,16)
      b.box(f,x-.25,x+.25,-w+.2,-w+2.7,h+6.9,h+7.1,18)
      b.deck(f,x-11,x+11,-w+.46,w-.46,h+.14,60)
    }
    if(w>4)for(const d of [-w/3,w/3])for(let x=0;x<f.len-3;x+=10)b.deck(f,x,x+3,d,d+.16,h+.15,7)
  }
}

function sailsCourt(b,g,near){
  // Triangular fabric canopies span the staggered terraces at Tide Plaza.
  const A=line([973,-1741],[1023,-1798])
  for(let i=0;i<3;i++)b.box(A,-6+i*5,A.len+8+i*2,-17+i*3,16-i*4,g,g+.52+i*.42,i===1?7:59)
  for(const [j,p] of sails.entries()){
    const corners=pairs(p).filter((_,i)=>!(i%2)).slice(0,3)
    const poles=corners.map(([x,z],i)=>[x,g+(i===j%3?8.22:4.45+.38*(i%2)),z])
    const [x,z]=middle(p)
    for(const [i,v] of poles.entries()){
      const w=poles[(i+1)%3]
      const top=[x,g+4.69,z]
      if(near){
        const base=[v[0]*1.18-.18*x,g+.54,v[2]*1.18-.18*z]
        beam(b,base,[v[0],v[1]+.61,v[2]],.31,9,6,.22)
        beam(b,v,w,.109,9)
      }
      const u=pairs(p)[2*i+1]
      const low=[u[0],(v[1]+w[1])*.50-.22,u[1]]
      b.patch([v,low,w,top],[[0,1,3],[1,2,3]],55,.8+.3*(i%2))
    }
  }
}
function promenade(b,g,near){
  const gate=frame(1204,-1722)
  b.cap(oval(gate,0,0,61,61,76),g+.28,59)
  b.cap(oval(gate,0,0,48,48,68),g+.41,54)
  arc(b,gate,57,73,.12,PI-.06,g+.32,59)
  if(!near)return
  for(let i=0;i<5;i++)arc(b,gate,58+i*3,61+i*3,.22,PI-.1,g+1.01-i*.137,51)
  arc(b,gate,68.7,69.22,.26,PI-.24,g+.91,6)
  // Raised terraces, landings and a timber quay on the town side.
  for(let i=0;i<5;i++){
    const e=line([1270+i*41,-1717+i*11],[1308+i*41,-1707+i*11])
    b.box(e,0,e.len,-19,4-i*.25,g,g+1.27,16)
    b.deck(e,0,e.len,-18.7,3.88-i*.25,g+1.29,51)
    b.wall(e,0,e.len,4.1-i*.25,g+.73,g+.94,6)
    b.box(e,1,1.32,-19,4.05-i*.25,g+1,g+1.66,16)
  }
  for(const [x,z,a] of [[1541,-1588,-.12],[1097,-1750,.08],[1604,-2104,2.26]]){
    const e=frame(x,z,cos(a),sin(a))
    b.box(e,-12,12,-31,2,g,g+1.21,51)
    b.box(e,-11,11,2,13,g,g+.86,51)
    b.wall(e,-11,11,13.04,g+.43,g+.68,6)
  }
}

function architecture(b,rows,g,near){
  for(const [j,[,height,f,p]] of rows.entries()){
    const y=g+height
    if(j===2){
      const [x,z]=middle(p),e=frame(x,z)
      span(b,p,g,y-.8,16,9,1,335)
      b.box(e,-7,7,-4,4,y-5.2,y-1.8,3)
      b.box(e,-8,8,-4.3,4.3,y-1.8,y-.91,9)
      b.box(e,-.28,.28,-.28,.28,y-1,y+.85,19)
      for(const k of [-1,1]){
        const a=[x+7*k,y-4,z],c=[x+2*k,g+4,z+3]
        b.patch([a,c,[x,y-3,z+5]],[[0,1,2]],9,.86)
        beam(b,a,c,.27,9)
      }
      continue
    }
    span(b,p,g+.18,y-.34,near?3:13,8,f,210+j,1.8)
    const [x,z]=middle(p)
    const roof=p.map((t,i)=>t+((t-(i%2?z:x))*((j===0)?.07:.04)))
    span(b,roof,y-.34,y,9,9,1,260+j)
    if(!near)continue
    for(const e of edges(p)){
      b.wall(e,0,e.len,.09,y-.78,y-.49,6)
      const n=round(e.len/4)
      for(let i=0;i<n;i++)b.box(e,i*e.len/n,i*e.len/n+.24,0,.38,g,y,16)
    }
    if(j===0||j===3)b.cap(p,y+.096,54)
  }
}
export function talent(rows,g,near){
  const b=batch()
  // The near water is independent so it can never reflect itself.
  if(!near)water(b,g)
  b.cap(bank,g+.081,54)
  for(const p of islands)b.cap(p,g+.27,54)
  walk(b,[...lake,lake[0],lake[1]],g+.225,2.74,56)
  for(const lane of jog)walk(b,lane,g+.398,3.83,57)
  bridges(b,g,near)
  sailsCourt(b,g,near)
  promenade(b,g,near)
  architecture(b,rows,g,near)
  if(near){
    for(const path of paths)walk(b,path,g+.305,2.84,59)
    for(const lane of jog)walk(b,lane,g+.43,.15,9,1.42)
    const rand=rng(57011)
    for(const p of islands){
      for(const e of edges(p)){
        if(rand()>.8)continue
        const x=rand()*e.len
        const s=1+rand()*3
        b.box(e,x-s/2,x+s/2,-s*.34,s*.23,g,g+rand()+.25,56,.64+.4*rand())
      }
    }
    for(const p of jog){
      const points=pairs(p)
      for(let i=1;i<points.length;i++){
        const e=line(points[i-1],points[i])
        for(let x=5;x<e.len;x+=20){
          b.box(e,x,x+.14,-2.68,-2.54,g,g+3.8,8)
          b.box(e,x-.2,x+.32,-2.78,-2.22,g+3.8,g+4.11,18)
        }
      }
    }
  }
  return b.mesh(null,'Shenzhen Talent Park')
}
