import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder,MeshoptSimplifier} from 'meshoptimizer'

// Linear averages of large texture maps in this scene. Preserve vertex
// tints on fabric and painted finishes, especially on darker pieces.
const tint={
  Board:[.633,.469,.284],BlackBoard:[.012,.012,.011],Floor:[.615,.479,.31],
  Quartz:[.972,.972,.972],Travertine:[.81,.78,.739],DarkAsh:[.766,.743,.71],
  Canvas:[.366,.405,.32],GalleryFlowers:[.412,.32,.225],GalleryOrchard:[.286,.233,.132],
  GallerySails:[.29,.38,.438],Display:[.59,.61,.53]
}

// Derive a single, small aerial mesh from the furnished storey. This runs
// on the build machine. The browser does no decimation or extra downloads.
export async function section(glb){
  await Promise.all([MeshoptDecoder.ready,MeshoptSimplifier.ready])
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder})
  const doc=await io.readBinary(glb)
  const xyz=[],tone=[],night=[],zones=[],faces=[]
  const a=[],c=[],sky=[],flux=[],channel=[]
  const color=v=>Math.round(216*Math.sqrt(Math.max(0,Math.min(1.39,v))))
  function reduce(node,prim,structural){
    const material=prim.getMaterial(),name=material.getName()
    const pos=prim.getAttribute('POSITION'),t=prim.getIndices(),albedo=prim.getAttribute('COLOR_0')
    if(!t||!pos||!albedo||['Glass','Smoke','Fur','Window','Optics','Folio','Packaging','Wrapper','Supplies','Leaf','Retail'].includes(name))return
    const matrix=node.getWorldMatrix()
    const scale=Math.hypot(matrix[0],matrix[1],matrix[2])
    const count=pos.getCount(),p=new Float32Array(count*3)
    const raw=pos.getArray()
    for(let i=0;i<p.length;i++)p[i]=raw[i]*scale/(pos.getNormalized()?32767:1)
    // Drop sub-pixel accessories, and give walls a tighter tolerance than
    // upholstery. Never project furniture triangles through the roof.
    const floor=name==='Floor'
    const offset=floor?.005:structural?.024:.064
    const map=MeshoptSimplifier.generatePositionRemap(p,3)
    const source=t.getArray()
    const tmp=new Uint32Array(source.length)
    // Planks are thinner than the furniture simplification tolerance.
    // Reduce only their top faces, leaving the board layout intact.
    const normals=prim.getAttribute('NORMAL')
    let countIndices=0
    for(let i=0;i<source.length;i+=3){
      if(floor&&normals.getElement(source[i],a)[1]<.96)continue
      for(let j=i;j<i+3;j++)tmp[countIndices++]=map[source[j]]
    }
    if(!countIndices)return
    const options=floor?['ErrorAbsolute']:['Prune','ErrorAbsolute','Permissive']
    const [coarse]=MeshoptSimplifier.simplify(tmp.subarray(0,countIndices),p,3,0,offset,options)
    if(!coarse.length)return
    const day=prim.getAttribute('_SKY')
    const power=prim.getAttribute('_FLUX'),key=prim.getAttribute('_CIRCUIT')
    const metal=material.getMetallicFactor(),diffuse=material.getBaseColorFactor()
    const glazing=name==='FrostedWindow'||name==='Shade'
    const grain=tint[name]??(material.getBaseColorTexture()?[.8,.8,.8]:[1,1,1])
    const used=new Map()
    // Position welding discards split normals. Rebuild solar incidence
    // from the surviving faces so a floor never takes on its edge colour.
    let lightKey=0
    for(let k=0;k<coarse.length;k++){
      if(k%3===0){
        const i=3*coarse[k],j=3*coarse[k+1],b=3*coarse[k+2]
        const ax=p[j]-p[i],ay=p[j+1]-p[i+1],az=p[j+2]-p[i+2]
        const bx=p[b]-p[i],by=p[b+1]-p[i+1],bz=p[b+2]-p[i+2]
        const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx
        const sun=(x*.261+y*.945-z*.18)/(Math.hypot(x,y,z)||1)
        lightKey=Math.round(4*Math.max(0,sun))
      }
      const v=coarse[k],keyId=v*5+lightKey
      let id=used.get(keyId)
      if(id===undefined){
        id=xyz.length/3
        pos.getElement(v,a);albedo.getElement(v,c)
        day.getElement(v,sky);power.getElement(v,flux);key.getElement(v,channel)
        for(let j=0;j<3;j++){
          const x=matrix[j]*a[0]+matrix[j+4]*a[1]+matrix[j+8]*a[2]+matrix[j+12]
          xyz.push(Math.round(x*1000))
        }
        const light=4*(sky[0]**2+.64*sky[1]**2+.61*sky[2]**2)
        const sun=lightKey/4
        const base=.661+.35*light/(1+.48*light)+.552*sun
        for(let j=0;j<3;j++){
          const value=floor?.85+.13*c[j]:c[j]
          const reflect=grain[j]*value*diffuse[j]*(1-.58*metal)
          const direct=reflect*base*(1-j*.024)
          tone.push(color(glazing?1.13:direct+.019))
          night.push(color(glazing?.16:.014+reflect*([.183,.163,.152][j]+2.50*flux[j]**2+.048*sun)))
        }
        zones.push(Math.min(127,Math.round(channel[0]*255)))
        used.set(keyId,id)
      }
      faces.push(id)
    }
  }
  for(const root of doc.getRoot().listScenes()[0].listChildren()){
    const name=root.getName()
    if(['Upper','Roof'].includes(name)||name.startsWith('Contents'))continue
    root.traverse(node=>{
      for(const p of node.getMesh()?.listPrimitives()||[])reduce(node,p,name==='Shell')
    })
  }
  if(!xyz.length||xyz.length/3>=65535||!faces.length||xyz.some(x=>!Number.isFinite(x)||Math.abs(x)>=32767))throw Error('Invalid aerial mesh')
  const encode=a=>Buffer.from(a.buffer).toString('base64')
  return {p:encode(new Int16Array(xyz)),d:encode(new Uint8Array(tone)),n:encode(new Uint8Array(night)),c:encode(new Uint8Array(zones)),i:encode(new Uint16Array(faces))}
}
