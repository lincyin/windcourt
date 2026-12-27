// Run with node nav/slide.test.mjs. Units are metres, matching the viewer.
import assert from 'node:assert/strict'
import { createNav } from '../web/nav.js'

// Encode an isolated 5 x 3.6 m room with the same cell size as the apartment.
function mock(solid){
 const w=500,h=360,step=.01,b=new Uint8Array(w*h),out=[]
 for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++)b[i+j*w]=+!solid((i+.5)*step,(j+.5)*step)
 let prev=0
 for(let i=w+1;i<b.length;i++)if(b[i]^b[i-1]^b[i-w]^b[i-1-w]){
  let delta=i-prev;prev=i
  while(delta>127){out.push(128+delta%128);delta>>=7}
  out.push(delta)
 }
 return createNav({x0:0,z0:0,w,h,step,mask:Buffer.from(out).toString('base64')})
}

function advance(grid,x,z,u,v,len,travel){
  for(let n=Math.round(travel/len);n>0;n--){
    const [X,Z]=grid.move(x,z,u*len,v*len)
    assert(grid.can(X,Z))
    assert(Math.hypot(X-x,Z-z)<=len+1e-8)
    assert((X-x)*u+(Z-z)*v>=-1e-8)
    x=X;z=Z
  }
  return [x,z]
}

const wall=mock(x=>x>=2)
const round=mock((x,z)=>Math.hypot(x-2.3,z-1.8)<.52)
const corner=mock((x,z)=>x>=2&&z<2||x<2&&z>=2)
assert(!corner.clear(1,1,3,3))
assert.deepEqual(corner.route(1,1,3,3),[])
const lengths=[.02,.0119,.005,.01667,.02388,.064,.125,.2]
for(const len of lengths){
  const [x,z]=advance(wall,1,1.7,1,0,len,3.5)
  assert(x<2&&Math.abs(z-1.7)<.1)
  assert(advance(round,.8,1.8,1,0,len,3.5)[0]>3)
  const [a,b]=advance(wall,1,.25,.8,.6,len,3.5)
  assert(a<2&&b>1.55)
}

// A diagonal face produces a staircase on a raster clearance map. Approaching
// it squarely must leave enough room to get around the nearest free end.
let count=0
for(let angle=-45;angle<=45;angle++){
  const t=angle*Math.PI/180,c=Math.cos(t),s=Math.sin(t)
  const grid=mock((x,z)=>Math.abs((x-2.35)*c+(z-1.8)*s)<.35&&Math.abs((x-2.35)*s-(z-1.8)*c)<.45)
  for(const len of lengths)for(const offset of [0,-.035,.035,.18,-.29]){
    const [x,z]=advance(grid,2.35-1.6*c-offset*s,1.8-1.6*s+offset*c,c,s,len,3.7)
    assert((x-2.35)*c+(z-1.8)*s>.75,`Stopped at ${angle}°, step ${len}, offset ${offset}`)
    if(offset)assert((-(x-2.35)*s+(z-1.8)*c)*offset>0)
    count++
  }
  for(const len of [.012,.02,.05])for(const k of [1,2,3,5,8,12,16,20,22,25,30,35,40,45,50,55]){
    const dir=t+k*Math.PI/180,u=Math.cos(dir),v=Math.sin(dir)
    const [x,z]=advance(grid,2.35-.35*c-.75*u,1.8-.35*s-.75*v,u,v,len,2.5)
    assert((x-2.35)*c+(z-1.8)*s>0||Math.abs(-(x-2.35)*s+(z-1.8)*c)>.49)
    count++
  }
}
console.log('Passed wall, corner, round furniture and',count,'rotated furniture cases')
