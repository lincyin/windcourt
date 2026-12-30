// Keep the document, rather than only the canvas, in the browser's top
// layer. Native gestures, the OS and browser shortcuts can all end a session.
export function presentation(button,{t,onChange,resize,tip}){
  const root=document.documentElement
  const modern=typeof root.requestFullscreen==='function'
  const enabled=()=>modern?document.fullscreenEnabled:
    document.webkitFullscreenEnabled&&root.webkitRequestFullscreen&&document.webkitExitFullscreen
  const active=()=>!!(document.fullscreenElement||document.webkitFullscreenElement)
  let waiting=false
  function sync(){
    const on=active()
    button.hidden=!on&&!enabled()
    button.dataset.active=String(on)
    const label=t(on?'leaveFull':'goFull')
    button.setAttribute('aria-label',label)
    button.title=label+(matchMedia('(pointer:fine)').matches?' · Shift+F':'')
  }
  function changed(){
    waiting=false
    sync()
    requestAnimationFrame(resize)
  }
  function denied(){
    if(!waiting)return
    waiting=false
    sync()
    tip('fullError')
  }
  function toggle(){
    if(waiting||button.hidden)return
    waiting=true
    // Call within the pointer/key gesture, before any asynchronous work.
    try{
      const result=active()
        ? modern?document.exitFullscreen():document.webkitExitFullscreen()
        : modern?root.requestFullscreen({navigationUI:'hide'}):root.webkitRequestFullscreen()
      result?.catch(denied)
    }catch{denied()}
  }
  onChange(sync)
  button.addEventListener('click',toggle)
  document.addEventListener(modern?'fullscreenchange':'webkitfullscreenchange',changed)
  document.addEventListener(modern?'fullscreenerror':'webkitfullscreenerror',denied)
  window.addEventListener('pageshow',sync)
  return {active,toggle}
}
