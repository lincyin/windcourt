// Project the site north vector onto camera right and the horizontal
// forward axis. Right is well-defined even in a straight-down plan.
export function bearing(camera,north){
  const e=camera.matrixWorld.elements
  return Math.atan2(north[0]*e[0]+north[1]*e[2],north[0]*e[2]-north[1]*e[0])
}

// The bezel stays screen-aligned. Project the dial and raised needle in
// their own short perspective, even when the scene camera is orthographic.
export function dialProjection(heading,vertical){
  const slope=Math.acos(Math.min(1,Math.max(-1,vertical)))
  // Ease towards a readable oblique view at eye level and when looking up.
  const tilt=1.23*Math.tanh(.73*slope)
  const s=Math.sin(tilt),c=Math.cos(tilt),sn=Math.sin(heading),cs=Math.cos(heading)
  const radius=14.25,f=56,k=radius*s/f,den=1-k*k
  // Exact projected circle. Keep the optical centre fixed as the near
  // edge grows and the projected pivot moves towards the far edge.
  const rx=radius/Math.sqrt(den),ry=radius*c/den,shift=ry*k
  function point(east,north,height=0){
    const right=east*cs+north*sn,front=east*sn-north*cs
    const scale=f/(f-front*s-height*c)
    return [22+right*scale,22-shift+(front*c-height*s)*scale]
  }
  return {rx,ry,point}
}

export function makeCompass(north,onChange){
  const dial=document.getElementById('compass')
  const rim=dial.querySelector('ellipse')
  const [ticks,tip,tail,facet]=dial.querySelectorAll('path')
  const pin=dial.querySelector('circle')
  let previous,up
  onChange(()=>{
    const zh=document.documentElement.lang.startsWith('zh')
    dial.setAttribute('aria-label',zh?'指南针，红色指针指北':'Compass, red tip points north')
  })
  return camera=>{
    const angle=bearing(camera,north),v=camera.matrixWorld.elements[9]
    if(angle===previous&&up===v)return
    const {rx,ry,point}=dialProjection(angle,v)
    if(v!==up){
      rim.setAttribute('rx',rx)
      rim.setAttribute('ry',ry)
    }
    previous=angle;up=v
    const xy=(...args)=>point(...args).map(n=>n.toFixed(2)).join(' ')
    const a=xy(-3.4,0,.75),b=xy(3.4,0,.75)
    const n=xy(0,12.15,.75),s=xy(0,-11.3,.75),p=xy(0,0,1.9)
    ticks.setAttribute('d',[-1,1].map(i=>'M'+xy(i*11.7,0)+'L'+xy(i*14,0)).join(''))
    tip.setAttribute('d','M'+a+'L'+n+' '+b+'Z')
    tail.setAttribute('d','M'+a+'L'+s+' '+b+'Z')
    facet.setAttribute('d','M'+n+'L'+b+' '+s+' '+p+'Z')
    pin.setAttribute('cy',point(0,0,1)[1])
  }
}
