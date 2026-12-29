// The first sample is always the real camera. Follow it with complete
// quarter-turn orbits, so even partial convergence favours neither axis.
function pattern(n,orbits){
  const points=[[0,0]]
  for(const [a,b] of orbits){
    const x=a/n,y=b/n
    points.push([x,y],[-x,-y],[-y,x],[y,-x])
  }
  return points
}
const nine=pattern(9,[[1,3],[4,2]])
const thirteen=pattern(13,[[2,-3],[1,5],[6,4]])
export function stillPattern(small,pixels){
  return small||pixels>3600000?nine:thirteen
}

// Both still counts are odd and coprime to 2 and 5. Visit every angular
// and radial bin, starting at the centre of the moving sample's stratum.
// Advancing by the spiral tap angle would repeat the previous spokes.
export function occlusionSample(index,count){
  return {
    angle:2*Math.PI*((index*5)%count)/count,
    radial:((index*2+Math.floor(count/2))%count+.5)/count
  }
}

// The WebGL limit alone doesn't say which sample counts support both
// the half-float colour attachment and the depth buffer. Query once.
export function coverage(gl){
  const c=gl.getContext()
  const counts=format=>c.getInternalformatParameter(c.RENDERBUFFER,format,c.SAMPLES)||[]
  const depth=counts(c.DEPTH_COMPONENT24)
  const color=counts(c.RGBA16F)
  const supported=n=>color.includes(n)&&depth.includes(n)&&n<=gl.capabilities.maxSamples
  const pair=supported(2)?2:0,quad=supported(4)?4:0
  return {pair,quad}
}

export function coverageBudget({pair,quad},small,moving,pixels){
  // MSAA storage is additional to the resolved HDR and depth textures.
  // Never round up a 2x request to 4x on devices with only that mode.
  if(small)return moving&&pixels<=1250000?pair||(pixels<=850000?quad:0):0
  if(moving){
    if(pixels<=1350000)return quad||pair
    return pixels<=4400000?pair||(pixels<=2150000?quad:0):0
  }
  return pixels<=2650000?quad||pair:pair||(pixels<=4200000?quad:0)
}

// Track only consecutive motion frames. One slow shader compilation or
// a pause between swipes must not change quality. A long clean run is
// needed to promote a tier, so the preview targets rarely reallocate.
export function motionBudget(){
  const levels=[1,.84,.70]
  let tier=0,seen=0,late=0,clean=0
  return (continuous,elapsed)=>{
    // Let the next session start fresh after a long idle period.
    if(!continuous&&elapsed>1500)tier=0
    if(!continuous||elapsed<=0||elapsed>110){
      seen=late=clean=0
      return 1
    }
    if(elapsed>22)late++
    if(++seen===24){
      if(late>=7){
        tier=Math.min(levels.length-1,tier+1)
        clean=0
      }else if(late<=1){
        if(++clean===9){
          tier=Math.max(0,tier-1)
          clean=0
        }
      }else clean=0
      seen=late=0
    }
    return levels[tier]
  }
}

// The first adaptation removes coverage and some contact-shadow taps.
// Only sustained pressure can reduce the scene target. Never multiply
// that adjustment by an unrelated screen-density reduction.
export function motionScale(quality,dpr){
  if(quality>=.84)return 1
  return Math.max(.84,Math.min(1,1/dpr))
}

export function lookActive(anchor,delta,now){
  // Only deliberate movement can extend this short tracking window.
  // A stationary device should be able to converge its still samples.
  if(delta>=.0046)anchor.trackingUntil=now+95
  return delta>=(now<(anchor.trackingUntil??0) ? .0016 : .0046)
}
