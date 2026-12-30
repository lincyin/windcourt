import {rad,spec} from './catalogue.js'
import {decodeGrid} from './nav.js'

const sq=x=>x*x
export function footprint(p){
  const f=spec(p)
  const u=(f.base||f.pot||f.width)*.0005,v=(f.base||f.pot||f.depth)*.0005
  return {x:p.x,z:p.z,y:p.y,top:p.y+f.height*.001,c:Math.cos(p.a*rad),s:Math.sin(p.a*rad),
    u,v,round:!!(f.round||f.pot),soft:f.soft,support:f.category==='bedside'&&f.make,tuck:f.tuck||0,reach:Math.hypot(u,v),id:p.id}
}
// Separating axes in the horizontal plane. A plant uses its pot, leaving
// room for overlapping fronds. A backrest can slide partly under a table.
export function restsOn(p,b){
  if(!b.support||!spec(p).pot||Math.abs(b.top-p.y)>.002)return false
  const dx=p.x-b.x,dz=p.z-b.z,r=spec(p).pot*.0005+.008
  return Math.abs(dx*b.c-dz*b.s)+r<=b.u&&Math.abs(dx*b.s+dz*b.c)+r<=b.v
}
function circleRect(a,b){
  const dx=a.x-b.x,dz=a.z-b.z
  const x=Math.abs(dx*b.c-dz*b.s)-b.u,z=Math.abs(dx*b.s+dz*b.c)-b.v
  return sq(Math.max(0,x))+sq(Math.max(0,z))<sq(a.u+.003)
}
function separated(a,b){
  const c=Math.abs(a.c*b.c+a.s*b.s),s=Math.abs(a.c*b.s-a.s*b.c)
  const dx=a.x-b.x,dz=a.z-b.z
  return Math.abs(dx*a.c-dz*a.s)>=a.u+b.u*c+b.v*s+.003 ||
         Math.abs(dx*a.s+dz*a.c)>=a.v+b.u*s+b.v*c+.003
}
export function overlaps(a,b){
  if(a.y>=b.top-.003||a.top<=b.y+.003)return false
  if(a.round&&b.round)return sq(a.x-b.x)+sq(a.z-b.z)<sq(a.u+b.u+.003)
  if(a.round)return circleRect(a,b)
  if(b.round)return circleRect(b,a)
  return !separated(a,b)&&!separated(b,a)
}
export function doorways(gates){
  const out=[]
  for(const {g,box,from} of gates){
    if(g.name.startsWith('Fit'))continue
    // Reserve the jamb and the actual sweep of each passage leaf.
    const a=box.getCenter(from.clone()),d=box.getSize(from.clone())
    const travel=g.userData.slide
    for(let i=0;i<=10;i++){
      const k=i*.1,ang=(g.userData.openAngle||0)*k,c=Math.cos(ang),s=Math.sin(ang)
      out.push({x:from.x+c*a.x+s*a.z+(travel?.[0]||0)*k,z:from.z-s*a.x+c*a.z+(travel?.[2]||0)*k,
        y:0,top:2.1,u:d.x*.5+.024,v:d.z*.5+.024,c,s})
    }
  }
  return out
}
export function makePlacement(data,doors=[]){
  let space,short,rug
  const {step,w,h,x0,z0}=data
  const at=(x,z)=>Math.floor((z-z0)/step)*w+Math.floor((x-x0)/step)
  function read(){
    if(space)return
    space=decodeGrid(data,data.space)
    short=decodeGrid(data,data.short)
    rug=decodeGrid(data,data.rug)
  }
  function elevation(x,z){
    read()
    if(x> -3.465&&x<-.955&&z> -4.81&&z< -3.749)return .08
    return rug[at(x,z)] === 1 ? .016 : 0
  }
  let shelves
  function ledge(y,x,z){
    if(!shelves){
      shelves=new Map()
      for(const [level,runs] of data.ledges){
        const rows=[]
        shelves.set(level,rows)
        for(let i=0;i<runs.length;i+=3){
          const row=Math.floor(runs[i]/w)
          ;(rows[row]??=[]).push(runs[i],runs[i]+runs[i+1],runs[i+2]*.01)
        }
      }
    }
    const a=at(x,z),row=shelves.get(y)?.[Math.floor(a/w)]
    if(row)for(let i=0;i<row.length;i+=3){
      if(a<row[i])break
      if(a<row[i+1])return row[i+2]
    }
    return 0
  }
  function supported(p){
    const {height,pot}=spec(p)
    if(!pot||pot>250||p.y+height*.001>2.43)return false
    const r=pot*.00046
    for(let i=-1;i<12;i++){
      const dx=i<0?0:Math.cos(i*Math.PI/6)*r,dz=i<0?0:Math.sin(i*Math.PI/6)*r
      if(ledge(p.y,p.x+dx,p.z+dz)<height*.001-.006)return false
    }
    return true
  }
  // Small pots may be placed on shelves and counters. Accept a support
  // only if there is space for the whole base as well as the plant above.
  function support(p,others){
    return supported(p)||others.some(b=>restsOn(p,b))
  }
  function surfaces(p,project,others){
    if(!spec(p).pot||spec(p).pot>250)return
    const levels=data.ledges.map(([y])=>y)
    for(const b of others)if(b.support)levels.push(b.top)
    levels.sort((a,b)=>b-a)
    for(const y of levels){
      const q=project(y)
      if(!q)continue
      const row={...p,...q,y}
      if(support(row,others))return row
    }
  }
  function clear(a){
    if(a.x<x0||a.z<z0||a.x>=x0+w*step||a.z>=z0+h*step)return false
    if(a.y>.1)return true // support and headroom tested by the surface picker
    read()
    const {u,v,s,c}=a
    const m=Math.ceil(2*u/.032),n=Math.ceil(2*v/.032)
    for(let i=0;i<=m;i++){
      const X=(2*i/m-1)*u
      for(let j=0;j<=n;j++){
        const Z=(2*j/n-1)*v
        if(a.round&&X*X+Z*Z>u*u+.00002)continue
        if(a.soft&&sq(Math.max(0,Math.abs(X)-u+.10))+sq(Math.max(0,Math.abs(Z)-v+.10))>.01)continue
        const x=a.x+c*X+s*Z,z=a.z-s*X+c*Z
        if(x<=x0||z<=z0||x>=x0+w*step||z>=z0+h*step)return false
        const map=a.tuck&&Z+v<a.tuck*.001+.004?short:space
        if(!map[at(x,z)])return false
        if(Math.abs(elevation(x,z)-a.y)>.03)return false
      }
    }
    return true
  }
  function reason(p,others){
    const a=footprint(p)
    if(!clear(a))return 'noSpace'
    if(p.y>.1&&!support(p,others))return 'surface'
    for(const b of others)if(a.id!==b.id&&overlaps(a,b))return 'overlap'
    for(const b of doors)if(overlaps(a,b))return 'doorSpace'
    return ''
  }
  // Sample in distance order. A small magnetic margin corrects an
  // imprecise touch without silently sending an item to another room.
  function find(p,others,limit=.18){
    if(!reason(p,others))return p
    if(p.y>.1)limit=Math.min(limit,.13)
    const step=limit>.5?.064:.021
    for(let d=step;d<=limit+.002;d+=step){
      const count=Math.min(56,Math.ceil(2*Math.PI*d/step))
      for(let j=0;j<count;j++){
        const a=j/count*2*Math.PI
        const x=+((p.x+Math.cos(a)*d).toFixed(3)),z=+((p.z+Math.sin(a)*d).toFixed(3))
        const q={...p,x,z,y:p.y>.1?p.y:elevation(x,z)}
        if(!reason(q,others))return q
      }
    }
  }
  return {elevation,reason,find,surfaces,support}
}
