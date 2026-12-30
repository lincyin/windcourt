import {edges,light} from './massing.js'
import {form,beam,span,cooling,rng,pairs} from './fabric.mjs'
const {round,atan2,cos,max}=Math

function parapet(b,e,y,d=0){
 const w=e.len
 b.box(e,0,w,d-.42,d+.13,y-.17,y+.92,16,1,true,true)
 b.box(e,0,w,d-.5,d+.17,y+.92,y+1.06,9)
 if(w>4){
  for(let i=1;i<w-1;i+=3.33)b.box(e,i,i+.08,d-.48,d-.35,y+.89,y+1.48,8)
  b.box(e,.93,w-.93,d-.52,d-.36,y+1.46,y+1.54,8)
 }
}
function terrace(b,e,h,run,offset=0){
 for(let i=0;i<run;i++){
  const x=i*8+4
  b.box(e,x-3.5,x+3.5,-1.55+offset,-.14+offset,h,h+.56,7)
  b.box(e,x-3.28,x+3.28,-1.43+offset,-.30+offset,h+.56,h+1.25,41)
 }
}
// Shenzhen Bay Innovation and Technology Centre. For the two diagonal
// bridges only the exposed facets get a glass wall. Their soffits span
// the space between the two offset office towers.
export function innovation(data,grade,near){
 const {b,e,v,rect,slab,rod,wall,bed,tree}=form([-704,-1487],grade,near)
 const rand=rng(281)
 for(const [i,[lo,h,n,p]] of data.entries()){
  const y=grade+lo,Y=grade+h
  if(i>=5){
    b.identify(75+i)
    b.cap(p,Y,7,.94);b.cap(p,y,16,.49)
    const faces=i===5?[0,3]:[1,3]
    for(const [j,f] of edges(p).entries()){
      if(!faces.includes(j))continue
      const l=f.len,w=round(l/1.56)
      b.identify(170+j,atan2(f.nz,f.nx))
      b.wall(f,0,l,0,y,Y,14,light(f.nx,f.nz),w,3)
      b.wall(f,0,l,.3,y,y+.79,16,.99)
      b.wall(f,0,l,.3,Y-.51,Y,16,1.09)
      if(near){
        for(let k=1;k<w;k++){
          const x=k*l/w
          b.box(f,x-.095,x+.095,-.03,.38,y,Y,9,.96,false)
          if(k%4===0)b.box(f,x+.084,x+.17,.086,.54,y+.4,Y-.4,43)
        }
        for(let k=0;k<=3;k++){
          const c=y+(Y-y)*k/3
          b.box(f,0,l,-.05,.35,c-.12,c+.18,16,1.05,false,true)
          if(k===0||k===3)b.wall(f,0,l,.38,c-.08,c+.16,19)
        }
        for(const x of [0,l-.27])b.box(f,x,x+.27,-.03,.41,y,Y,9,1,false)
      }
    }
    continue
  }
  const ring=span(b,p,y,Y,i<2?13:15,8,n,31+21*i,i<2?1.54:1.73)
  if(i<2){
    // Recessed stripes mark the ventilation floors, with pale vertical
    // fins in the upper volumes and a cooler dark base below the bridge.
    for(const [j,f] of ring.entries()){
      const w=f.len,s=light(f.nx,f.nz),m=max(1,round(w/1.55))
      b.identify(i*23+j+4,atan2(f.nz,f.nx))
      b.wall(f,0,w,.038,Y-12,Y,13,s*.8,m,3)
      for(const h of i?[65,132,191]:[70,139,202,255]){
        for(let a=0;a<m;a+=3){
          if(rand()>.52)continue
          b.wall(f,w*a/m,w*Math.min(m,a+2.76)/m,.081,grade+h,grade+h+3.49,8,s)
          if(near)for(let t=0;t<3;t++){
            const k=grade+h+.63+t*1.02
            b.wall(f,w*a/m,w*Math.min(m,a+2.76)/m,.1,k,k+.28,10,s)
          }
        }
        if(near)b.box(f,0,w,-.02,.32,grade+h-.29,grade+h,16,.83,false)
      }
      // The satin glass returns around each corner and rises along
      // the office facade. Keep a pale strip in the distant silhouette.
      const screen=i===0&&j===5?[.52*w,w,146,260]:
        i===1&&[5,6].includes(j)?[0,w,25,158.88]:
        i===0&&j===1?[0,w,25,38]:null
      if(screen){
        const [a,c,start,end]=screen,lo=grade+start,hi=grade+end
        const bays=Math.max(1,round((c-a)/1.41))
        b.wall(f,a,c,.544,lo,hi,14,s,bays,Math.round((end-start)/4.22))
        if(near){
          for(let k=0;k<=bays;k++){
            const x=a+(c-a)*k/bays
            b.box(f,x-.083,x+.083,.51,.79,lo,hi,9,.86,false)
          }
          for(const x of [a,c])b.box(f,x-.108,x+.108,.77,.856,lo,hi,43,.86,false)
          for(const h of [lo,hi-.26])b.box(f,a-.09,c+.09,.52,.84,h,h+.26,9,.93,false,true)
        }
      }
      if(!near)continue
      parapet(b,f,Y)
      for(let a=0;a<m;a++){
        const x=w*a/m
        b.box(f,x-.059,x+.059,-.04,.235,y+10,Y-16,16,.77,false)
        b.box(f,x-.092,x+.092,.02,.47,Y-16,Y+1.33,9,1,false)
        if(a%3===0)b.box(f,x-.086,x+.086,.18,.535,grade+158.7,Y-15,9,.84,false)
        if(a%5===0&&w>17){
          const sky=grade+(i?182:190)
          for(let h=sky;h<Y-20;h+=13.2){
            b.box(f,x-.085,x+.085,.29,.594,h,h+6.77,43,.94,false)
          }
        }
      }
      if(w>9){
        b.wall(f,0,w,.298,y+.12,y+10,3,s,m,2)
        b.box(f,0,w,-.05,1.66,y+9.47,y+9.93,16,1,false,true)
        for(let x=1.2;x<w;x+=4.11)b.box(f,x-.19,x+.19,.19,.77,y,y+9.64,9)
        b.wall(f,.04,.22,.31,y+9.91,Y+1.04,19,.81)
      }
    }
    if(near){
      const [x,z]=i?[31,22.9]:[-31,-22.8]
      slab(x,z,36,34,h,h+2.8,8)
      for(const f of ring){
        const ringHeight=h-3.2
        b.box(f,0,f.len,.23,.59,grade+ringHeight,Y-2.95,16,.87,false)
        b.box(f,0,f.len,.52,.74,Y-.58,Y-.33,43,1,false)
      }
      slab(x+3,z-1,16,11,h+2.8,h+4.2,16)
      for(let j=0;j<4;j++)for(const s of [-1,1])cooling(b,e,x-10.7+j*7.24,z+s*10,Y+2.8)
      for(const q of pairs(p)){
        const [a,c]=q
        beam(b,[a,Y,c],[a,Y+2.23,c],.26,8)
        beam(b,[a,Y+2.23,c],[a,Y+2.56,c],.58,17)
      }
    }
  }else if(near){
    for(const f of ring){
      parapet(b,f,Y)
      const w=f.len
      for(let a=.04;a<w-.3;a+=3.38)b.box(f,a,a+.255,-.04,.67,y+13,Y,16,1,false)
      if(w<18)continue
      if(Math.abs(f.nx)>.6){
        for(let a=13;a<h-.7;a+=3.14)b.box(f,.4,Math.min(w-.4,8.1),-.13,1.34,y+a,y+a+.18,9,1,false,true)
      }
      b.box(f,.06,1.15,-.02,.82,y+12,Y,7,1,false)
    }
    for(let j=0;j<3;j++)cooling(b,ring[0],5.5+j*7.1,-6,Y)
  }
 }
 wall(rect(4,-97,123,51),0,10.1,3,7,2,240)
 wall(rect(61,-109,77,98),0,12.6,3,7,3,216)
 wall(rect(-37,-110,47,115),0,13.6,3,7,3,32)
 if(near){
  bed(rect(-1,0,129,107),.16,36)
  // Elevated public terrace and water court between the two lobbies.
  slab(-35,15,49,14,.08,.48,7)
  slab(-35,15,48.3,13.3,.48,.55,44)
  slab(33,-17,44,12,.14,.44,7)
  slab(33,-17,43,11,.44,.52,44)
  for(const s of [-1,1]){
    const x=s*30,z=s*1.17
    for(let i=0;i<6;i++){
      slab(x,-z-s*(4.66+i*.49),27+i*.68,.5,.16,.9-i*.126,36)
    }
    slab(x,-z,33,10,7.14,7.77,8)
    slab(x,-z-s*5,33,.13,7.3,7.64,19)
    for(let j=0;j<4;j++)rod([x-15+j*10,-z-s*3.92,.16],[x-15+j*10,-z-s*3.92,7.5],.54,9)
    for(let i=0;i<9;i++){
      tree(s*(8+i*6),s*(53.1+rand()*4.9),5.2+rand()*4)
      if(i%2===0){
        slab(s*(8+i*6),s*51.4,.36,.36,.12,1.2,8)
        slab(s*(8+i*6),s*51.4,.41,.41,1.2,1.45,18)
      }
    }
  }
  for(let i=0;i<13;i++){
    tree(60+4*rand(),41-i*7.12,6+rand()*5)
    tree(-54+i*3.76,33+2*rand(),6+rand()*3)
  }
  for(let j=0;j<5;j++){
    const s=j-2
    for(let i=0;i<4;i++)rod([s*13+4.1*i,12,.17],[s*13+4.1*i,12,.66],.3,16,6)
  }
  const runs=[[-37,-110,47,115,13.6],[61,-109,77,98,12.6],[4,-97,123,51,10.1]]
  for(const [x,z,w,d,h] of runs){
    for(const f of edges(rect(x,z,w,d))){
      b.box(f,0,f.len,-.08,1,grade+h-.51,grade+h,9,1,false,true)
      b.wall(f,0,f.len,1.01,grade+h-.34,grade+h-.22,18)
      terrace(b,f,grade+h,Math.floor(f.len/8),-.58)
    }
  }
  for(let j=0;j<6;j++)slab(12,-113-j*1.23,27,1.4,10.1,10.32+j*.21,7)
  bed(rect(5,-90,27,12),10.18,32)
  for(let j=0;j<18;j++)tree(j<9?-9:30,-78-(j%9)*5,3+rand()*4,j<9?10.1:12.6)
  for(let j=0;j<20;j++)tree(-63,47-j*10.7,5.5+rand()*4.5)
  for(let j=0;j<4;j++)rod([6+j*3,-48,.35],[15+j*3,-72,10.5],.35,9)
  for(let j=0;j<3;j++)rod([8+j*2,-86,10.5],[13+cos(j)*4,-88+j*2,22-j*1.9],1.3,23)
  bed(rect(8,3,129,106),.08,36)
 }
 return b.mesh(null,'Innovation')
}
