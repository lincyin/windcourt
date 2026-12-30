import * as T from 'three'
import {pairs,at,span,line,streetTree,beam,oval,rng} from './fabric.mjs'
import letters from './lettering.json' with {type:'json'}
import {batch,edges,frame,point,light} from './massing.js'

// Heights and the six different plans are independent. The three galleries
// wrap different ends of the buildings. None is a full-height extrusion.
const {max,round,cos,sin,atan2,hypot,PI}=Math
function midpoint(e){return [(e.x+e.X)/2,(e.z+e.Z)/2]}
function plantRoom(b,ring,top,idx){
  const [front,back]=idx?[10,5]:[10,4]
  const a=midpoint(ring[front]),c=midpoint(ring[back])
  const len=hypot(c[0]-a[0],c[1]-a[1])
  const e=frame(a[0],a[1],(c[0]-a[0])/len,(c[1]-a[1])/len)
  const bank=idx?1:-1
  // Low mechanical decks, roof screens, condenser fans and stair access.
  b.box(e,4,len-4,-11,11,top+.04,top+.58,8)
  const start=bank>0?3.7:-11.3
  b.box(e,5,len-5,start,start+7.6,top+.58,top+1.42,7)
  b.box(e,len*.34,len*.62,-5,5,top+.58,top+2.77,7)
  b.box(e,len*.34-.26,len*.62+.26,-5.23,5.23,top+2.77,top+3.01,9)
  for(const j of [0,1,2]){
    const x=8+(len-22)*j*.5
    b.box(e,x,x+6,start+1.7,start+5,top+1.42,top+1.99,8)
  }
  for(const s of [-1,1]){
    const z=s===1?len-22:8
    const d=bank>0?-9.2:2
    b.box(e,z-.32,z+13.4,d-.65,d+7.24,top+.58,top+1.47,7)
    for(let i=0;i<3;i++){
      const pos=z+2.23+4.35*i
      for(const side of [1.53,4.95]){
        const r=d+side
        const disc=[]
        for(let v=0;v<10;v++)disc.push(...point(e,pos+1.4*cos(v*PI*.2),r+1.4*sin(v*PI*.2)))
        b.cap(disc,top+1.50,10)
      }
    }
  }
  for(const sign of [-1,1]){
    b.box(e,2.3,len-2.3,12*sign-.14,12*sign+.14,top,top+1.58,9)
  }
}
function tower(b,data,i,grade,near){
  const [lo,h,floors,p]=data
  const y=grade+lo,Y=grade+h
  const ring=edges(p)
  b.identify(i+1)
  b.cap(p,Y,8,.82)
  const level=h/floors
  for(const [j,e] of ring.entries()){
    const {len,nx,nz}=e,lit=light(nx,nz)
    b.identify(i*32+j+2,atan2(nz,nx))
    const n=max(1,round(len/1.63)),unit=len/n
    b.wall(e,0,len,0,y,Y,0,lit,n,floors)
    if(!near)continue
    // The projecting unitised bays are staggered across the perimeter.
    // A shallow wedge per rib gives a shifting skyline as the camera turns.
    for(let a=0;a<n;a+=2){
      const x=a*unit,X=Math.min(a+2,n)*unit
      const depth=.26+.52*((a+j)%3)/2
      const left=point(e,x,.019),right=point(e,X,depth)
      const low=y+level*2,high=Y-.45
      const A=t=>[left[0],t,left[1]],B=t=>[right[0],t,right[1]]
      b.quad(A(low),B(low),B(high),A(high),0,lit*(a%4?.94:1.075),Math.min(2,n-a),floors-2-.45/level,a,2)
      b.box(e,X-.081,X,-.015,depth+.067,low,Y+.16,9,.87,false)
      // The external sunshades project farther at selected storeys.
      for(let k=3+(a+j)%3;k<floors-1;k+=3){
        const v=y+level*k
        const t=.62+(1+sin(6.7*a+4.93*j+k))*.25
        if(t<.72)continue
        b.deck(e,x,X,0,depth+t,v,9,.82)
        b.wall(e,x,X,depth+t,v-.125,v,9,lit*.83)
      }
      b.deck(e,x,X,0,depth,Y-.42,9,.91)
    }
    b.box(e,-.04,len+.04,-.08,.24,Y-.36,Y+.32,9,.96,false)
    b.wall(e,0,len,-.06,Y+.27,Y+1.64,8,.91)
    b.deck(e,0,len,-.42,.03,Y+1.64,9,.96)
    b.box(e,0,len,-.01,.09,y+level*1.94,y+level*2,9,.67,false)
    b.box(e,0,len,-.01,.24,y+.015,y+.7,8,.88,false)
  }
  if(!near)return
  plantRoom(b,ring,Y,i)
  for(const e of ring){
    if(e.len<9)continue
    b.box(e,.31,.55,-.58,-.35,Y+.2,Y+2.72,8)
    b.box(e,.23,.63,-.66,-.27,Y+2.72,Y+3.16,17)
    if(e.len>20)for(let k=1;k<e.len;k+=1.83){
      b.box(e,k,k+.096,-.38,-.215,Y+.25,Y+1.68,9,.72)
    }
  }
  const f=ring[i?5:4]
  for(let j=0;j<3;j++){
    const s=9+j*3.92
    b.box(f,s,s+.12,-6,-5.88,Y,Y+4+j*1.47,9)
  }
}
function link(b,row,i,grade,near){
  const [lo,h,,p]=row
  const y=grade+lo,Y=grade+h
  // Only skin outward-facing edges. The others are shared with the towers.
  const rim=[[0,1,4,5],[0,1,9,10,11,12,13,21,22],[0,1,6,7,8,9,15,16],[0,1,2,3,10,11,12,13,14,15]][i]
  const glass=[[0,1,4,5],[0,12],[0,8],[1,14]][i]
  b.identify(i+77)
  if(i){
    b.cap(p,Y,7,.93)
    b.cap(p,y,i===1?4:5,.34)
  }
  for(const [j,e] of edges(p).entries()){
    if(!rim.includes(j))continue
    const {len,nx,nz}=e,s=light(nx,nz),slots=max(1,round(len/1.47))
    const front=glass.includes(j)
    b.identify(103+i*29+j,atan2(nz,nx))
    b.wall(e,0,len,0,y,Y,i===0?3:front?2:1,s,slots,i?i===2?5:4:2)
    if(!near){
      if(i)for(const t of [y,Y-.57])b.wall(e,0,len,.18,t,t+.57,4,s)
      continue
    }
    if(!i){
      b.box(e,0,len,-.06,.66,y+.24,y+.44,8,.87,false)
      b.box(e,0,len,-.06,1.27,y+6.1,y+6.66,9,.86,false,true)
      for(let k=0;k<slots;k+=3)b.box(e,k*len/slots,k*len/slots+.25,-.14,.61,y,Y,9,.84)
      continue
    }
    const w=front?1.15:.36
    b.box(e,0,len,-.04,.48,y,y+w,4,1.1,false,true)
    b.box(e,0,len,-.04,.48,Y-w,Y,4,1.1,false,true)
    b.box(e,0,len,-.12,.07,Y,Y+.57,7,.91,true)
    b.wall(e,0,len,.495,Y-.26,Y-.16,6,1.)
    b.wall(e,0,len,.51,y+.14,y+.21,6,.96)
    if(len>14&&i===1)for(let u=2;u<len;u+=4.8)b.deck(e,u-.15,u+.15,-.02,.34,y-.089,18)
    if(len>9){
      // Parapets, a planted setback, service housings and handrails
      // break the flat bridge tops without closing up the roof gardens.
      b.box(e,.25,len-.25,-.77,-.58,Y+.2,Y+1.1,9,.78)
      b.box(e,.25,len-.25,-.85,-.48,Y+1.1,Y+1.23,9)
      for(let u=1;u<len-2;u+=2.43)b.box(e,u,u+.087,-.79,-.63,Y,Y+1.13,8)
      if(!front&&len>21){
        b.box(e,2,len-2,-2.83,-1.46,Y,Y+.35,35)
        b.box(e,2.04,len-2.04,-2.72,-1.55,Y+.35,Y+.75,40)
        for(let u=4;u<len-4;u+=7.3){
          b.box(e,u-.77,u+.77,-2.72,-1.74,Y+.65,Y+1.36,42)
        }
      }
    }
    if(front){
      // Deep shadows inside the exposed ends of each link.
      for(let j=1;j<(i===2?5:4);j++){
        const cut=y+(Y-y)*j/(i===2?5:4)
        b.box(e,.81,len-.81,.05,.24,cut-.28,cut+.07,5,.72,false)
        b.wall(e,.81,len-.81,.252,cut-.24,cut-.16,6,.58)
      }
      for(let x=2;x<len-1;x+=1.53)b.box(e,x-.051,x+.051,-.065,.134,y+.75,Y-.75,5,.88,false)
      for(const a of [0,len-.93])b.box(e,a,a+.93,-.055,.44,y,Y,4,1.02,false)
    }else{
      // Real depth at the leading edge. Fine textile mesh and glazing are
      // filtered in the shader as the bridge recedes to a few pixels.
      for(let t=1;t<24;t++){
        const v=y+(Y-y)*t/24
        b.box(e,0,len,-.03,.24,v-.048,v+.046,4,.90,false,true)
      }
      for(let k=0;k<slots;k+=3){
        const x=k*len/slots
        b.box(e,x,x+.082,-.04,.27,y,Y,5,.86,false)
      }
    }
  }
}

// Freestanding letters, with the returned edges and voids of the actual
// wordmark. Positive x on the sign always reads to the viewer's right.
function sign(b,e,x,y,width,setback=0){
  const u=frame(e.x+e.u*x,e.z+e.v*x,e.nz,-e.nx,-1)
  const s=width/4320
  for(const paths of letters){
    const rings=paths.map(path=>pairs(path).map(([a,h])=>new T.Vector2((a-2160)*s,h*s)))
    const faces=T.ShapeUtils.triangulateShape(rings[0],rings.slice(1))
    const front=setback+.83,back=setback+.32
    const plane=(p,d)=>at(u,p.x,d,y+p.y)
    b.patch(rings.flat().map(p=>plane(p,front)),faces,11,1.)
    for(const path of rings){
      for(let i=0;i<path.length;i++){
        const a=path[i],c=path[(i+1)%path.length]
        b.quad(plane(a,back),plane(c,back),plane(c,front),plane(a,front),12,.76)
      }
    }
  }
}

function forecourt(b,data,y){
 const random=rng(7737)
 const plaza=[16,-339,25,-418,40,-431,67,-447,82,-465,128,-473,151,-445,174,-379,168,-357,158,-334,137,-315]
 b.cap(plaza,y+.093,36)
 const inset=[113,-362,135,-366,162,-371,171,-357,157,-338,126,-330]
 b.cap(inset,y+.115,7)
 const planting=(a,c,d,n,height)=>{
   const f=line(a,c)
   b.box(f,0,f.len,-d,d,y+.12,y+.55,7)
   b.box(f,.17,f.len-.17,-d+.21,d-.21,y+.54,y+.89,40)
   for(let i=0;i<n;i++){
     const t=f.len*(i+.5)/n
     const [x,z]=point(f,t,(random()-.5)*d)
     streetTree(b,x,z,y+.79,height*(.84+.36*random()),random)
     if(i%2){
       b.box(f,t-.17,t+.17,-d-.19,-d+.16,y+.12,y+1.16,8)
       b.box(f,t-.21,t+.21,-d-.22,-d+.19,y+1.16,y+1.43,18)
     }
   }
 }
 planting([21,-345],[24,-386],2.2,6,7.43)
 planting([27,-416],[57,-436],3.2,5,8.94)
 planting([62,-438],[95,-451],2.3,6,6.48)
 planting([28,-340],[76,-330],2.46,8,7.22)
 planting([102,-328],[132,-321],2.18,5,6.7)
 planting([144,-321],[168,-346],2.49,5,6.55)
 planting([148,-451],[158,-426],1.65,5,6.56)
 planting([171.5,-384],[167.2,-419],1.65,6,5.46)
 planting([45,-368],[58,-362],2.5,3,6.5)
 planting([115,-357],[132,-359],2.6,3,4.8)
 const gate=line([137,-370],[166,-380])
 // A shallow canopy extends over the glazed lobby and a splayed stair.
 const w=gate.len
 for(let i=0;i<5;i++){
   b.box(gate,1+i*.54,w-1-i*.54,6.3,12-i*.71,y+.127,y+.28+i*.128,36)
 }
 b.box(gate,-2,w+1,-.14,8.64,y+.16,y+.83,35)
 b.box(gate,-1.5,w+.47,-.41,7.92,y+6.19,y+6.88,8,1,true,true)
 b.box(gate,-1.62,w+.58,7.92,8.33,y+6.28,y+6.92,9)
 b.box(gate,-1.52,w+.41,8.33,8.35,y+6.44,y+6.58,18)
 for(const s of [1.62,w-1.62]){
   for(const k of [1.82,7.14]){
     beam(b,at(gate,s,k,y+.83),at(gate,s,k-.42,y+6.34),.61,9,6)
   }
 }
 for(let i=0;i<12;i++){
   const x=3.48+1.9*i
   b.wall(gate,x,x+1.9,1.96,y+.84,y+6.49,2,.84,1,1)
   b.box(gate,x,x+.073,1.83,2.11,y+.84,y+6.25,16)
   if(i>1&&i<10)b.box(gate,x+.18,x+.231,2.11,2.25,y+1.76,y+3.42,9)
 }
 // The slatted outer gallery sits over a transparent double-height lobby.
 for(const n of [0,1]){
   const [lo,h,floors,p]=data[n]
   for(const e of edges(p)){
     const w=e.len
     if(w<6)continue
     const count=Math.round(w/2.41)
     b.wall(e,0,w,.133,y+.73,y+9.5,2,.78,count,2)
     for(let k=0;k<count;k++){
       const x=w*k/count
       b.box(e,x,x+.15,.129,.47,y+.61,y+9.6,16)
       if(k%4===0)b.box(e,x,x+.42,-.1,.74,y+.47,y+9.4,9)
     }
     b.box(e,0,w,.12,.87,y+9.46,y+9.7,16,.88,false,true)
     b.wall(e,0,w,.88,y+9.52,y+9.67,18)
   }
 }
 const lens=line([112,-345],[142,-349])
 b.box(lens,0,lens.len,-1.8,1.8,y+.13,y+.49,7)
 b.deck(lens,.34,lens.len-.34,-1.57,1.57,y+.51,44)
 for(const a of [3,lens.len-4]){
   b.box(lens,a,a+1.46,2.44,2.95,y+.13,y+3.2,8)
   b.box(lens,a+.03,a+1.43,2.952,3.04,y+.8,y+3.15,43)
 }
 // Upper terraces and screened plant decks cast their own shadows.
 for(const [j,face] of [[3,0],[4,0],[5,2]]){
   const [,z,,plan]=data[j]
   const e=edges(plan)[face]
   for(let i=4;i<e.len-2;i+=6.6){
     const [x,Z]=point(e,i,-2.06)
     b.cap(oval(frame(x,Z),0,0,1.02,.97,7),y+z+.96,41)
   }
 }
}
function doors(b,p,y){
  for(const e of edges(p)){
    if(e.len<25)continue
    const m=e.len*.5,l=m-6.45,r=m+6.45
    b.box(e,l-1,r+1,-.06,4,y+4.82,y+5.23,8,1,true,true)
    b.box(e,l-1,r+1,4,4.14,y+4.88,y+5.18,9)
    for(const a of [l,r]){
      b.box(e,a-.13,a+.13,3.1,3.38,y,y+4.85,9)
      b.box(e,a-.22,a+.22,3,3.45,y,y+.36,8)
    }
    for(let a=l;a<r-.3;a+=1.61){
      b.wall(e,a,a+1.61,.57,y+.09,y+4.72,3,.77,1,1)
      b.box(e,a,a+.08,.53,.69,y+.02,y+4.8,9,.86)
      b.box(e,a+.15,a+.198,.69,.81,y+1.12,y+2.2,9)
    }
    for(const k of [1.1,2.6,3.59])b.deck(e,l+.1,r-.1,k,k+.102,y+4.797,18)
  }
}

export function waterfront(data,u,air,grade,near=false){
  const b=batch()
  for(let i=0;i<2;i++)tower(b,data[i],i,grade,near)
  for(let i=0;i<4;i++)link(b,data[i+2],i,grade,near)
  if(near){
    const rim=edges(data[3][3])
    sign(b,rim[10],12.06,grade+28.32,21.15)
    sign(b,rim[22],14.3,grade+17.24,24.3)
    forecourt(b,data,grade)
    doors(b,data[2][3],grade)
    for(const e of [rim[10],rim[11],rim[22]]){
      b.box(e,1,e.len-1,-5.1,1,grade+.04,grade+.22,7)
      for(let i=2;i<e.len-1;i+=4.5){
        b.box(e,i,i+.3,-.2,.1,grade+.22,grade+1.15,8)
        b.box(e,i-.034,i+.334,-.23,.13,grade+1.15,grade+1.29,18)
      }
    }
  }
  return b.mesh(null,'Waterfront')
}
