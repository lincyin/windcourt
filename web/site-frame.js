// Survey drawings, saved furniture and walk targets use apartment metres.
// The map was drawn about the end bay. Centre it on the first full bay
// beyond the recessed link, without changing the compass or street spacing.
export const linkEnd=8.68,rowEnd=40.21
const bayWidth=(rowEnd-linkEnd)/3
export const unitZ=linkEnd+bayWidth/2
export const atHome=([x,y,z])=>[x,y,z-unitZ]
export const localExtent=([x,z,d])=>[x,z-unitZ,d]
// Keep the compact decimal precision of the source survey when re-encoding tiles.
const plan=p=>p.map((v,i)=>i%2?Math.round((v-unitZ)*1e6)/1e6:v)
const feature=row=>[...row.slice(0,-1),plan(row.at(-1))]

export function localDistrict(data){
  return {...data,home:plan(data.home),blocks:data.blocks.map(feature),
    roads:data.roads.map(feature),land:data.land.map(feature),
    landmark:data.landmark.map(feature),shops:data.shops.map(feature)}
}

// Regional lamps and trees use offsets relative to the tile centre.
// Only absolute coordinates in each ground layer need conversion.
export function localGround(g){
  return {...g,extent:localExtent(g.extent),parks:g.parks.map(plan),ponds:g.ponds.map(plan),
    coast:g.coast?.map(plan),streets:g.streets.map(feature),
    buildings:g.buildings.map(([h,p,base])=>[h,plan(p),base])}
}
