// Project the site north vector onto camera right and the horizontal
// forward axis. Right is well-defined even in a straight-down plan.
export function bearing(camera,north){
  const e=camera.matrixWorld.elements
  return Math.atan2(north[0]*e[0]+north[1]*e[2],north[0]*e[2]-north[1]*e[0])
}

export function makeCompass(north,onChange){
  const dial=document.getElementById('compass'),letters=[...dial.querySelectorAll('span')]
  let previous
  onChange(()=>{
    const zh=document.documentElement.lang.startsWith('zh')
    letters.forEach((el,i)=>{el.textContent=(zh?'北东南西':'NESW')[i]})
    dial.setAttribute('aria-label',zh?'指南针，红色指针指北':'Compass, red tip points north')
  })
  return camera=>{
    const angle=bearing(camera,north)
    if(angle===previous)return
    previous=angle
    dial.style.setProperty('--heading',angle+'rad')
  }
}
