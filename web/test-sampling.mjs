import assert from 'node:assert/strict'
import {motionScale,lookActive,coverage,coverageBudget,stillPattern,occlusionSample} from './sampling.js'

for(const [small,pixels,count] of [[true,800000,9],[false,4200000,9],[false,1900000,13]]){
  const points=stillPattern(small,pixels)
  assert.equal(points.length,count)
  const phases=points.map((_,i)=>occlusionSample(i,count))
  assert.deepEqual(phases[0],{angle:0,radial:.5})
  assert.equal(new Set(phases.map(p=>Math.round(p.angle*count/(2*Math.PI)))).size,count)
  assert.equal(new Set(phases.map(p=>Math.floor(p.radial*count))).size,count)
  assert(phases.every(p=>p.angle>=0&&p.angle<Math.PI*2&&p.radial>0&&p.radial<1))
  assert.deepEqual(points[0],[0,0])
  for(const axis of [0,1]){
    const bins=points.map(p=>Math.floor((p[axis]+.5)*count))
    assert.deepEqual(bins.sort((a,b)=>a-b),Array.from({length:count},(_,i)=>i))
  }
  for(const [x,y] of points)assert(points.some(([u,v])=>u===-y&&v===x))
}
function gpu(color,depth){
  return coverage({capabilities:{maxSamples:4},getContext:()=>({
    RGBA16F:1,DEPTH_COMPONENT24:2,
    getInternalformatParameter:(_,f)=>new Int32Array(f===1?color:depth)
  })})
}
const both=gpu([2,4],[4,2]),quad=gpu([4],[2,4])
assert.deepEqual(both,{pair:2,quad:4})
assert.deepEqual(gpu([4],[2]),{pair:0,quad:0})
assert.equal(coverageBudget(both,false,true,1000000),4)
assert.equal(coverageBudget(both,false,true,4000000),2)
assert.equal(coverageBudget(quad,false,true,4000000),0)
assert.equal(coverageBudget(quad,true,true,1200000),0)
assert.equal(coverageBudget(both,true,true,900000),2)
assert.equal(coverageBudget(both,true,false,900000),0)
console.log('Balanced subpixel samples and colour/depth coverage budgets verified')

import {motionBudget} from './sampling.js'
const budget=motionBudget()
const run=(n,time)=>Array.from({length:n},()=>budget(true,time)).at(-1)
assert.equal(run(24,16.67),1)
assert.equal(run(1,67),1)
assert.equal(run(23,16.67),1)
assert.equal(run(24,32),.84)
assert.equal(run(24,34),.70)
assert.equal(run(24,34),.70)
assert.equal(budget(false,16),1)
assert.equal(run(24,16.67),.70)
assert.equal(run(8*24,16.67),.84)
assert.equal(run(9*24,16.67),1)
for(let i=0;i<12;i++){
  assert.equal(run(9,31),1)
  assert.equal(budget(true,160),1)
}
console.log('Motion response, hysteresis and full resolution stills verified')
assert.equal(run(48,34),.70)
assert.equal(budget(false,1600),1)
assert.equal(run(12,16),1)

for(const dpr of [1,1.125,1.5,2,2.5,3]){
  assert.equal(motionScale(1,dpr),1)
  assert.equal(motionScale(.84,dpr),1)
  const scale=motionScale(.70,dpr)
  assert(scale>=.84 && scale<=1 && scale*dpr>=1)
}
const pose={}
for(let i=0;i<120;i++)assert(!lookActive(pose,.0021*Math.abs(Math.sin(.4*i)),16*i))
assert(lookActive(pose,.005,2000))
assert(lookActive(pose,.0021,2070))
assert(!lookActive(pose,.0021,2120))
assert(lookActive(pose,.005,2150))
console.log('Motion resolution and inertial input noise floor verified')
