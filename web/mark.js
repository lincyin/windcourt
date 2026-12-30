import * as T from 'three'
import {spec,rad} from './catalogue.js'

function outline(u,v,r){
 const shape=new T.Shape()
 for(let j=0;j<4;j++){
   const x=j===0||j===3?u-r:r-u
   const y=j<2?v-r:r-v
   shape.absarc(x,y,r,j*Math.PI/2,(j+1)*Math.PI/2,false)
 }
 shape.closePath()
 return shape
}
export function placementMark(scene){
 const line=new T.MeshBasicMaterial({color:0x29644e,toneMapped:false,transparent:true,opacity:.97,depthTest:true,depthWrite:false,side:T.DoubleSide})
 const halo=line.clone(),wash=line.clone()
 halo.color.set(0xfdfcf5);halo.opacity=.86
 wash.opacity=.1
 const group=new T.Group(),parts=[]
 group.visible=false
 scene.add(group)
 let sku
 function erase(){
   for(const mesh of parts){mesh.geometry.dispose();mesh.removeFromParent()}
   parts.length=0
 }
 function layer(shape,mat,order){
   const geometry=new T.ShapeGeometry(shape,10)
   geometry.rotateX(-Math.PI/2)
   const mesh=new T.Mesh(geometry,mat)
   mesh.renderOrder=100+order
   mesh.frustumCulled=false
   parts.push(mesh);group.add(mesh)
 }
 function draw(f){
   erase()
   const u=(f.pot||f.width)*.0005,v=(f.pot||f.depth)*.0005
   const r=f.round||f.pot?Math.min(u,v)*.995:Math.min(.07,u*.47,v*.47)
   const t=Math.min(.025,.016+Math.min(u,v)*.034)
   const border=(outer,inner,m,order)=>{
     const q=outline(u+outer,v+outer,r+outer)
     q.holes.push(outline(u+inner,v+inner,r+inner))
     layer(q,m,order)
   }
   layer(outline(u+.03,v+.03,r+.03),wash,0)
   border(.026+t,.01,halo,1)
   border(.018+t,.017,line,2)
   if(f.category==='seat'||f.category==='bedside'||f.category==='bag'){
     const tri=new T.Shape(),z=v+t+.021
     tri.moveTo(-.056,z);tri.lineTo(0,z+.076);tri.lineTo(.056,z);tri.closePath()
     layer(tri,line,3)
   }
 }
 function show(p,error=false){
   group.visible=!!p
   if(!p)return
   if(sku!==p.sku){draw(spec(p));sku=p.sku}
   // The footprint sits under the furniture. Keep a rejected drop legible
   // even if it lies underneath a wall, table or an occupied spot.
   line.depthTest=halo.depthTest=wash.depthTest=!error
   line.color.set(error?0xb03222:0x276650)
   wash.color.copy(line.color)
   group.position.set(p.x,p.y+.006,p.z);group.rotation.y=p.a*rad
   group.updateMatrixWorld(true)
 }
 return {show}
}
