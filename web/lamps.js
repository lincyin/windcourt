// Only diffuser triangles carry a definitive emitter. On the walls and
// furniture the same attribute describes reflection, even at full weight.
export function lampCircuit(hit,lighting,spots){
  if(!hit?.face)return
  const {object,face,point}=hit
  const name=object.material.name
  if(name==='Light'||name==='Opal'||name==='Downlight'){
    const ids=object.geometry.attributes._circuit
    return Math.round(ids.getX(face.a)*255)
  }

  // Include actual non-emitting housings on the nearest visible surface.
  // Never raycast an invisible selection volume through furniture or walls.
  const {x,y,z}=point
  // The entire glass face is a touch target for the two narrow inlays.
  // Leave the picture, hangers and dressing table mirror alone.
  if((name==='Mirror'||name==='TouchRing'||name==='SatinSteel')&&Math.abs(x-1.375)<.002&&
      Math.abs(z-4.665)<=.276&&Math.abs(y-1.625)<=.406)return 123
  if(y>2.25){
    for(let i=0;i<spots.length;i++){
      const [cx,cy,cz]=spots[i]
      if(Math.abs(y-cy)<.03&&(x-cx)**2+(z-cz)**2<.035**2)return i
    }
  }
  // Each portable fixture can have separate foot, stem and shade sections.
  // Exclude supporting surfaces at the floor, shelf or tabletop elevation.
  for(const [id,cx,cz,bottom,top,radius] of lighting.lampBodies){
    if(y>bottom+.0004&&y<=top&&(x-cx)**2+(z-cz)**2<=radius**2)return id
  }
}
