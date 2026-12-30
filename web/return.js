import {Spherical,Vector3} from 'three'

// Keep the bearing and move the orbit pivot back to the home. Interpolating
// log radius keeps the last few metres of a cross-district return legible.
export function homeward(controls,redraw){
  const start=new Vector3(),finish=new Vector3(),delta=new Vector3()
  const from=new Spherical(),to=new Spherical()
  let duration=0,origin,active=false,run,plan,z0,z1
  function stop(){active=false}
  function begin(place,instant=false){
    const lens=controls.object
    plan=!!lens.isOrthographicCamera
    start.copy(controls.target)
    from.setFromVector3(delta.copy(lens.position).sub(start))
    z0=lens.zoom
    place(from.theta)
    finish.copy(controls.target)
    to.setFromVector3(delta.copy(lens.position).sub(finish))
    z1=lens.zoom
    const gap=start.distanceTo(finish)
    to.theta=from.theta+Math.atan2(Math.sin(to.theta-from.theta),Math.cos(to.theta-from.theta))
    const zoom=Math.abs(Math.log(from.radius*z1/(to.radius*z0)))
    if(instant||gap<.01&&zoom<.001&&Math.abs(from.phi-to.phi)+Math.abs(from.theta-to.theta)<.001){
      stop();redraw();return
    }
    // Raise the camera on long trips to pass over the roofs. Shift the
    // pivot while the view is wide, before the final descent.
    run=plan?0:Math.min(3260,gap*.69)
    duration=Math.min(1720,450+167*zoom+3.9*gap)+Math.min(1000,Math.max(0,gap-750)*.119)
    origin=null;active=true;step(null)
  }
  function step(time){
    if(!active)return
    if(origin===null)origin=time
    const t=Math.min(1,Math.max(0,(time-origin)/duration))
    const k=t*t*t*(10+t*(6*t-15)),arc=4*k*(1-k)
    const lens=controls.object
    const speed=run<22?k:to.radius<from.radius*.24?1-(1-k)**2.34:k
    controls.target.lerpVectors(start,finish,speed)
    const r=from.radius*Math.pow(to.radius/from.radius,k)+run*arc
    const phi=from.phi+(to.phi-from.phi)*k
    lens.position.setFromSphericalCoords(r,phi-Math.max(0,phi-.54)*Math.min(1,run/94)*arc,from.theta+(to.theta-from.theta)*k).add(controls.target)
    if(plan){lens.zoom=z0*(z1/z0)**k;lens.updateProjectionMatrix()}
    if(t>=1)stop()
    controls.update()
    redraw()
  }
  return {begin,step,stop,get active(){return active}}
}
