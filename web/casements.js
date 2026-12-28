// Guest windows are two independent top-hung leaves. A single progress value
// allows an interrupted push or latch turn to reverse without snapping.
const TURN = .31, SECONDS = 1.04, OUTWARD = -18 * Math.PI / 180
function eased(x) {
  const u = Math.max(0, Math.min(x, 1))
  return u*u*(3-2*u)
}
export function createCasements(model) {
  const picked = new WeakMap()
  const windows = ['01','02'].map(id => {
    const sash = model.getObjectByName('GuestSash'+id)
    const lever = model.getObjectByName('GuestHandle'+id)
    if (!sash || !lever || sash.parent!==model || lever.parent!==model)
      throw new Error('Missing guest window pivots '+id)
    // The exporter places the separate pivots in unrotated world axes.
    // Preserve the closed spindle position when it becomes a sash child.
    sash.attach(lever)
    const w = {sash,lever,progress:0,open:false}
    sash.traverse(o=>{if(o.isMesh)picked.set(o,w)})
    return w
  })
  function pose({sash,lever,progress}) {
    // Blender +Y is Three -Z. Negative rotation about Z pushes the bottom
    // edge outward, clear of the sill. The horizontal lever turns upward first.
    lever.rotation.x = Math.PI/2 * eased(progress/TURN)
    sash.rotation.z = OUTWARD * eased((progress-TURN)/(1-TURN))
    sash.updateMatrixWorld(true)
  }
  return {
    windows,
    has:object=>picked.has(object),
    toggle(object) {
      const w = picked.get(object)
      if (!w) return false
      w.open=!w.open
      return true
    },
    step(dt,reduce=false) {
      let changed=false
      for (const w of windows) {
        const end=Number(w.open)
        if (w.progress===end) continue
        const step=Math.min(Math.abs(end-w.progress), Math.max(0,dt)/SECONDS)
        w.progress=reduce ? end : w.progress + Math.sign(end-w.progress)*step
        pose(w)
        changed=true
      }
      return changed
    }
  }
}
