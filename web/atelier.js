// Product studies. Work in millimetres, then batch each rigid part by
// finish. The cached result can be shared by every copy in the apartment.
import * as T from 'three'
import {beanbags} from './beanbags.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
const V=T.Vector3, PI=Math.PI,tau=2*PI, {cos,sin,abs,pow}=Math
const radius=(a,t)=>pow(pow(abs(cos(a)),2/t)+pow(abs(sin(a)),2/t),-t*.5)
const blend=(a,b,t)=>a+(b-a)*t
const v3=a=>Array.isArray(a)?new V(...a):a
const up=new V(0,1,0)
const textures=new Map(),cache=new Map()
function noise(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}
function swatch(kind){
  if(textures.has(kind))return textures.get(kind)
  const N=256,buf=new Uint8Array(N*N*4),rnd=noise(912)
  const wave=Float32Array.from({length:N},()=>rnd())
  for(let i=0;i<N;i++)for(let j=0;j<N;j++){
    const u=j/N*tau,v=i/N*tau
    let y=246-rnd()*12
    if(kind==='oak'){
      const k=u*21+sin(u*3+.43*sin(v))+.37*sin(2*v+u)+.35*sin(5*u-v)
      y=238+8*cos(k)+4*sin(2*k+v)+9*wave[(j+Math.round(3*cos(v))+N)%N]-rnd()*13
    }else if(kind==='grain'){
      y=253-21*rnd()-8*sin(6*u+2*sin(5*v))
    }else if(kind==='weave'){
      y=246-(i%4===0?23:4)-(j%3===0?19:0)-rnd()*21+9*sin(u*64)*sin(v*64)
    }else if(kind==='rib'){
      const t=16*u+.08*sin(48*v)
      y=208+38*cos(t)-19*cos(2*t)+9*sin(52*v+t)-rnd()*13
    }else if(kind==='knit'){
      const loops=cos(u*18+.78*sin(18*v))*sin(18*v)
      y=214+29*loops-21*cos(v*36)+8*cos(u*72)-rnd()*15
    }else if(kind==='slub'){
      const x=(j+Math.round(1.1*sin(4*v+5*u))+N)%N
      const r=(i+Math.floor(32*wave[x>>1]))%N
      const k=wave[((x>>1)*97+(r>>4)*39)%N]
      y=211+42*wave[x]+20*sin(64*u)*cos(64*v)-rnd()*35
      if(k<.235)y-=128*sin(PI*(r%16)/16)
    }else if(kind==='tweed'){
      const w=sin(43*u+sin(2*v))+cos(42*v+sin(5*u))
      y=193+22*w+10*wave[i]+9*wave[j]+rnd()*35
      if((i+2*j)%11===0)y-=48
    }else if(kind==='foliage'){
      y=226+13*sin(u+sin(3*v))+13*cos(3*u+sin(v*2))+6*rnd()
    }
    const p=(i*N+j)*4
    buf[p]=buf[p+1]=buf[p+2]=Math.min(255,Math.max(0,y))
    buf[p+3]=255
  }
  const tex=new T.DataTexture(buf,N,N,T.RGBAFormat)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.generateMipmaps=true;tex.anisotropy=4
  tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.needsUpdate=true
  textures.set(kind,tex)
  return tex
}
function finish(color,roughness=.73,kind,metalness=0){
  const m=new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide})
  if(kind){
    m.map=swatch(kind);m.userData.swatch=kind
    if(['weave','grain','knit','rib','slub','tweed'].includes(kind)){
      m.bumpMap=m.map;m.bumpScale=.0006
    }
  }
  return m
}
// A periodic first coordinate avoids a shading discontinuity on cushions,
// turned components and tubes.
function patch(n,h,sample,wrap=false,flip=false){
  const cols=n+(wrap?0:1),g=new T.BufferGeometry(),pos=[],idx=[],uv=[]
  for(let i=0;i<=h;i++)for(let j=0;j<cols;j++){
    const p=sample(j/n,i/h,j,i)
    pos.push(p.x,p.y,p.z);uv.push(j/n,i/h)
    if(i<h&&j<n){
      const a=i*cols+j,b=i*cols+(j+1)%cols,c=a+cols,d=b+cols
      if(flip)idx.push(a,b,c,c,b,d)
      else idx.push(a,c,b,c,d,b)
    }
  }
  g.setIndex(idx)
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.computeVertexNormals()
  return g
}
function bake(part,geo,m){
  const pos=geo.attributes.position,uv=geo.attributes.uv
  const kind=m.userData.swatch
  if(kind&&!geo.userData.tailored){
    geo.computeBoundingBox()
    const d=geo.boundingBox.getSize(new V())
    const k={weave:225,grain:155,oak:280,foliage:140,tweed:265}[kind]
    const horizontal=d.x>d.y&&d.x>d.z
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
      if(kind==='tweed')uv.setXY(i,x/k,z/k)
      else if(kind==='oak')uv.setXY(i,(horizontal?z+y:x+z)/k,(horizontal?x+y*.15:y+x*.13)/(k*2.7))
      else uv.setXY(i,(x+.43*z)/k,(y+z*.89)/k)
    }
  }
  if(!geo.index)geo.setIndex(Array.from({length:pos.count},(_,i)=>i))
  if(!part.has(m))part.set(m,[])
  part.get(m).push(geo)
}
function build(){
  const group=new T.Group(),batch=new Map(),list=[[group,batch]]
  let active=batch
  const wood=finish(0xd6ae82,.64,'oak'),plinth=finish(0x24211f)
  const steel=finish(0xc4c2bb,.2,null,.96),cream=finish(0xf6f1e7,.55)
  function drawer(height,travel,make){
    const g=new T.Group(),bucket=new Map()
    g.userData.travel=travel*.001
    g.userData.height=height*.001
    group.add(g)
    list.push([g,bucket])
    active=bucket;make();active=batch
  }
  function done(){
    for(const [root,map] of list)for(const [m,geos] of map){
      const geo=geos.length>1?mergeGeometries(geos):geos[0]
      geo.scale(.001,.001,.001)
      geo.computeBoundingBox();geo.computeBoundingSphere()
      const mesh=new T.Mesh(geo,m)
      mesh.castShadow=mesh.receiveShadow=true
      root.add(mesh)
    }
    return group
  }
  function put(geo,m,pos,rot){
    if(rot){
      if(rot.isQuaternion)geo.applyQuaternion(rot)
      else geo.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rot)))
    }
    if(pos)geo.translate(...pos)
    bake(active,geo,m)
  }
  const box=(m,at,w,h,d,r=1.3,rot)=>put(r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),m,at,rot)
  const lathe=(m,profile,at=[0,0,0],n=56)=>put(new T.LatheGeometry(profile.map(a=>new T.Vector2(...a)),n),m,at)
  const upright=(a,b)=>{
    const p=v3(a),q=v3(b)
    return [p.clone().lerp(q,.5).toArray(),p.distanceTo(q),new T.Quaternion().setFromUnitVectors(up,q.clone().sub(p).normalize())]
  }
  function rod(m,a,b,r,R=r,n=14){
    const [pt,h,rot]=upright(a,b)
    put(new T.CylinderGeometry(R,r,h,n),m,pt,rot)
  }
  function rail(m,a,b,w,d,r=2){
    const [pt,h,rot]=upright(a,b)
    box(m,pt,w,h,d,r,rot)
  }
  function curve(m,pts,r=3,n=pts.length*3,loop=false,sides=8){
    const spline=new T.CatmullRomCurve3(pts.map(v3),loop)
    put(new T.TubeGeometry(spline,n,r,sides,loop),m)
  }
  function pad(m,pos,w,h,d,options={}){
    const {t=.32,b=.28,puff=1,rot,cord,fold,detail=52}=options
    const point=(u,v)=>{
      const a=tau*u,e=PI*(v-.5),r=radius(a,t),x=cos(a)*r,z=sin(a)*r,hull=radius(e,b),s=cos(e)*hull
      const crinkle=puff*(.012*sin(10*a+e*.9)+.006*sin(18*a-2*e))*sin(e+.35)
      const p=new V(x*s*w*.5*(1+crinkle),sin(e)*hull*h*.5,z*s*d*.5*(1+crinkle))
      if(fold)fold(p,x*s,z*s,s,e,a)
      return p
    }
    put(patch(detail,28,point,true),m,pos,rot)
    if(cord){
      for(const v of (options.lines||[.31,.69])){
        const path=Array.from({length:detail},(_,i)=>point(i/detail,v).multiplyScalar(1.0015))
        put(new T.TubeGeometry(new T.CatmullRomCurve3(path,true),detail*2,options.r||1.45,6,true),cord,pos,rot)
      }
    }
  }
  return {wood,plinth,steel,cream,rod,rail,curve,lathe,box,put,pad,drawer,done}
}
const both=[-1,1]
function grand({steel,plinth,pad,curve,rod,box}){
  const m=finish(0x2f2c2a,.47,'grain'),piping=finish(0x211f1e,.51)
  for(const i of both){
    for(const j of both){
      rod(plinth,[i*477,0,j*306],[i*477,12,j*306],11)
      rod(steel,[i*477,10,j*306],[i*477,324,j*306],9.6)
    }
    pad(m,[i*397,363,7],171,501,706,{t:.26,b:.31,puff:.8,cord:piping,lines:[.43],r:1.8,
      fold:(p,x,z,s,e)=>{p.x+=i*3*sin(e*2)*s;p.y-=5*z*z}})
    box(steel,[i*468,116,0],19,24,638,4)
    box(steel,[0,116,i*296],960,25,18,3)
    curve(steel,[[i*477,294,-306],[i*477,358,-306],[i*477,377,-298],[i*477,381,-270],
      [i*477,381,200],[i*477,381,290],[i*464,381,333],[i*428,381,345],[i*322,381,345],[0,381,345]],9.7,42)
    curve(steel,[[i*477,82,306],[i*477,117,337],[i*451,120,350],[0,120,350]],9,25)
  }
  pad(m,[0,233,-85],640,219,530,{t:.27,puff:1,cord:piping,lines:[.49]})
  pad(m,[0,366,-89],640,111,530,{t:.35,b:.53,puff:1.3,cord:piping,
    fold:(p,x,z,s,e,a)=>p.y+=Math.max(0,sin(e))*(2.2*sin(a*12)*s*s*s-9*(1-s*s))})
  pad(m,[0,371,253],650,489,202,{t:.42,b:.27,puff:1.4,rot:[.026,0,0],cord:piping,lines:[.47],
    fold:(p,x,z,s,e,a)=>{p.z+=6*Math.sin(a*13+e)*s*s*Math.cos(2*e)*z;p.y-=8*x*x}})
}
function womb({steel,plinth,pad,put,curve,rod}){
  const cloth=finish(0xb34e3b,.83,'weave'),edge=finish(0x8d4032,.85)
  const shell=(u,v,offset=0)=>{
    const a=tau*u,x=cos(a),z=sin(a),back=Math.max(z,0),side=pow(abs(x),4)
    const height=338+173*side+443*pow(back,2.35)+16*Math.max(-z,0)
    const slope=1-pow(1-v,1.54),delta=offset*sin(PI*v*.58)
    return new V(x*blend(197,411-37*back,slope)+x*delta,blend(267,height,v*v)-offset*(1-v*.84),
      -43+z*blend(155,330+59*back,slope)+z*delta)
  }
  put(patch(80,18,(u,v)=>shell(u,v,24),true),cloth)
  put(patch(80,18,(u,v)=>shell(u,v,-24),true,true),cloth)
  put(patch(80,8,(u,v)=>{const p=shell(u,1,24*cos(v*PI));p.y+=21*sin(v*PI);return p},true),cloth)
  curve(edge,Array.from({length:80},(_,i)=>shell(i/80,1,24)),1.7,120,true)
  pad(cloth,[0,281,-49],492,93,388,{b:.51,t:.57})
  pad(cloth,[0,365,-112],606,129,519,{b:.59,t:.61,rot:[.1,0,0],cord:edge,lines:[.48]})
  pad(cloth,[0,512,153],502,352,128,{t:.73,b:.45,rot:[.51,0,0],cord:edge,lines:[.41]})
  for(const i of both){
    curve(steel,[[i*343,7,-312],[i*247,242,-202],[i*247,288,-181],[i*330,353,-129],[i*381,414,-90],
      [i*402,429,-56],[i*399,413,3],[i*260,303,129],[i*245,274,154],[i*269,207,181],[i*337,8,292]],7.3,48)
    for(const j of both)rod(plinth,[i*(j>0?337:343),0,j>0?292:-312],[i*(j>0?337:343),10,j>0?292:-312],11)
  }
  for(const j of both)curve(steel,[[-245,275,j*168],[-165,246,j*132],[0,233,j*117],[165,246,j*132],[245,275,j*168]],6)
}
function bertoia({cream,plinth,curve}){
  // Intersecting bent wires continue over the waterfall nose.
  const spine=new T.CatmullRomCurve3([[327,-275],[391,-279],[431,-246],[436,-136],
    [418,5],[420,124],[455,171],[581,199],[719,244]].map(([y,z])=>new V(0,y,z)))
  function wire(x,t){
    const a=spine.getPointAt(t)
    a.x=x*(248+18*sin(PI*t)-31*Math.max(t-.42,0))
    a.y+=x*x*(23+21*sin(PI*t))*(1-t*t*1.6)
    a.z-=x*x*51*t
    return a
  }
  const line=(m,f,n,r)=>curve(m,Array.from({length:n+1},(_,i)=>f(i/n)),r,n,false,6)
  for(let i=-8;i<=8;i++)line(cream,t=>wire(i/8,t),28,abs(i)===8?4.8:2.4)
  for(let i=0;i<=24;i++)line(cream,t=>wire(2*t-1,i/24),12,i===0||i===24?4.8:2.4)
  for(const i of both){
    curve(cream,[[i*192,395,-152],[i*224,71,-205],[i*224,26,-203],[i*223,12,-179],
       [i*223,12,191],[i*221,31,213],[i*203,173,190],[i*177,402,116]],6.2,38)
    curve(cream,[[i*206,411,-157],[i*194,397,-108],[i*189,391,67],[i*181,401,151]],6,20)
    for(const j of both)curve(plinth,[[i*223,9,j*151],[i*223,9,j*175]],9,4)
  }
  for(const j of both)curve(cream,[[-198,405,j*133],[0,397,j*133],[198,405,j*133]],6)
}
function ch25({wood,rail,curve,pad,put}){
  const straw=finish(0xd5bf9d,.85,'weave'),reed=finish(0xead3b3,.74,'grain'),tan=finish(0xc6a77c,.8)
  const frame=finish(0xe1c4a1,.58,'oak')
  for(const i of both){
    rail(wood,[i*296,1,-272],[i*296,508,-215],29,33,8)
    curve(frame,[[i*287,12,351],[i*287,90,269],[i*287,189,151],[i*287,257,29],
       [i*287,312,-130],[i*287,348,-307]],20,30,false,13)
    rail(frame,[i*234,273,130],[i*234,722,342],33,43,9)
    pad(frame,[i*299,496,-36],109,34,520,{t:.63,b:.54,puff:0,rot:[.12,0,i*.028],
      fold:(p,x,z)=>{p.x*=1-.14*z;p.x+=i*7*(1-z*z);p.y+=3*p.x*x/48}})
    rail(wood,[i*295,303,-309],[i*284,239,122],24,27,6)
    rail(wood,[i*239,465,170],[i*313,465,170],25,31,5)
  }
  rail(wood,[-292,203,-239],[292,203,-239],26,26,6)
  rail(wood,[-278,241,101],[278,241,101],23,29,6)
  const seat=(u,t)=>new V((u-.5)*559,355-81*t-24*sin(u*PI)-14*sin(t*PI),-324+484*t)
  const back=(u,t)=>new V((u-.5)*472,281+436*t+6*cos(2*u*PI),129+212*t+33*sin(u*PI)-21)
  for(const f of [seat,back]){
    const vertical=f===back
    put(patch(32,22,f),straw)
    const offset=k=>vertical?new V(0,0,-k):new V(0,k,0)
    for(let i=0;i<39;i++){
      const path=[]
      for(let j=0;j<=39;j++)path.push(f(j/39,i/38).add(offset((i+j)%2?1.4:5.6)))
      curve(i%3===0?tan:reed,path,4.6,46,false,5)
    }
    for(let i=0;i<=39;i++){
      const path=[]
      for(let j=0;j<=38;j++)path.push(f(i/39,j/38).add(offset((i+j)%2?6:1.4)))
      curve(straw,path,4.3,46,false,5)
    }
    for(const t of [0,1]){
      curve(reed,[0,.25,.5,.75,1].map(u=>f(u,t)),13.8,20)
      for(let j=1;j<40;j++){
        const p=f(j/40,t),w=vertical?new V(0,7,15):new V(0,11,13)
        curve(straw,[p.clone().sub(w),p.clone().add(offset(15)),p.clone().add(w)],3.1,6,false,5)
      }
    }
  }
}
function bussan({pad,box},flat){
  const grey=finish(0x918f8d,.91,'weave'),cord=finish(0x777574,.73,'grain')
  for(const s of both){
    // The two filled compartments stay attached along the rear fold.
    const pos=flat?[0,0,461*s]:[s*3,0,0]
    pad(grey,pos,653,208,918,{t:.39,b:.47,puff:1.6,detail:80,lines:[.28,.69],cord,r:2.1,
      fold:(p,x,z,k,e,a)=>{
        const t=(p.z+459)/918,R=p.x/327,u=R*R,h=(p.y+104)/208
        const bulge=6*sin(x*9+1.8*z)+2*k*k*cos(a*13+e)
        const seam=(.46+.54*abs(z))*sin(8*a+e)*cos(e*2.3)*k*k
        const roll=pow(Math.max(0,t-.4)/.6,2)
        const b=196+54*roll+16*u+bulge+8*seam
        if(flat)p.y=h*(183+92*pow((s===1?t:1-t),2)+u*23+bulge+8*seam)
        else if(s<0)p.y=h*b
        else p.y=b*.94+h*(176+224*roll+48*u+8*seam)+bulge
        p.x+=k*sin(17*a+e*2)*4+3*sin(t*7)
        p.z+=sin(x*10+sin(9*a))*7*k
      }})
  }
  if(!flat)box(cord,[234,254,-447],28,11,6,2)
}
function cabinet({wood,plinth,box,rod,drawer},dark){
  const m=dark?finish(0x40342d,.55,'oak'):finish(0xd7aa6d,.61,'oak')
  const w=dark?540:400,d=dark?380:400,h=dark?660:670
  const side=dark?32:21,dx=w/2-side*.5-(dark?13:0),dz=d/2-side*.5-(dark?9:0)
  const inner=dx*2-side
  box(m,[0,h-10,0],w,20,d,2.5)
  for(const i of both)for(const j of both)box(m,[i*dx,(h-20)*.5,j*dz],side,h-20,side,1.6)
  const front=-dz-side/2
  if(dark){
    for(const i of both)box(m,[i*dx,375,0],22,518,d-50)
    box(m,[0,380,dz],inner,514,11)
    for(const y of [121,382,626])box(m,[0,y,0],inner,y===121?34:18,d-18)
  }else{
    for(const y of [181,370,529]){
      for(const j of both)box(m,[0,y,j*dz],inner,17,side)
      for(const i of both)box(m,[i*dx,y,0],side,17,2*dz-side)
      box(m,[0,y+2,0],inner,13,2*dz-side)
    }
    for(const i of both)box(m,[i*dx,454,0],side,134,2*dz-side)
    box(m,[0,454,dz],inner,134,side)
  }
  const face=dark?233:137
  for(const y of dark?[256,503]:[450])drawer(y,263,()=>{
    const z=front+11
    if(dark){
      box(m,[0,y,z],inner-5,face,20,1.8)
      rod(plinth,[0,y,z-9],[0,y,z-23],10,7)
      rod(plinth,[0,y,z-22],[0,y,z-31],7,15)
      rod(plinth,[0,y,z-31],[0,y,z-36],15,14)
    }else{
      box(m,[0,y-13,z],inner-4,face-26,18,1.3)
      for(const i of both)box(m,[i*(inner/4+14),y+face/2-13,z],inner/2-32,26,18,2)
    }
    box(wood,[0,y-face*.5+9,0],inner-25,13,d-58)
    for(const i of both)box(wood,[i*(inner/2-13),y-9,0],14,face-24,d-56)
    box(wood,[0,y-9,-front-31],inner-22,face-24,12)
  })
}
function lantern({rod,rail,lathe,wood,cream,plinth,put},tall){
  const m=finish(0xfff6e8,.77,'weave')
  m.userData.diffuser=true
  const ash=finish(0xc69766,.6,'oak')
  const N=tall?184:80,h=tall?1540:1510,lower=tall?294:1250
  for(let i=0;i<3;i++){
    const a=tau*i/3+.19
    const q=(r,y)=>[r*cos(a),y,r*sin(a)]
    rail(tall?wood:ash,q(tall?221:293,4),q(tall?131:55,tall?306:844),tall?22:33,tall?22:30,4)
    rod(cream,q(0,lower+40),q(tall?165:182,lower+12),2,2,7)
  }
  if(!tall){
    rod(ash,[0,831,0],[0,861,0],83,83,48)
    rod(wood,[0,442,0],[0,1271,0],18,18,32)
    for(const y of [436,473])rod(ash,[0,y,0],[0,y+14,0],44,44,32)
    for(let i=0;i<5;i++)rod(cream,[0,451+i*4,0],[0,455+i*4,0],22,22,20)
    rod(plinth,[0,1253,0],[0,1298,0],25,24)
  }else{
    rod(cream,[0,296,0],[0,1424,0],8)
    for(const y of [410,793,1310])rod(cream,[0,y,0],[0,y+84,0],42,42)
  }
  const bottom=tall?173:185,top=tall?99:185
  const shade=(u,v,j)=>{
    const r=blend(bottom,top,v)+(tall?(j%2?1:-4):0)
    return new V(cos(u*tau)*r,blend(lower,h,v),sin(u*tau)*r)
  }
  put(patch(N,tall?10:4,shade,true),m)
  for(const [r,y,s] of [[bottom,lower,1],[top,h,-1]]){
    lathe(m,[[r-7,0],[r+1,0],[r+1,s*4],[r-7,s*5]], [0,y,0],64)
    lathe(m,[[0,0],[r-3,0]], [0,y+s*13,0],64)
  }
}
function foliage({lathe,curve,put},big){
  const stone=finish(big?0xe1ddd0:0x77736b,.91,'grain'),soil=finish(0x3e2c1a,1,'grain')
  const stem=finish(big?0x63752f:0x718540,.69),vein=finish(big?0x51732a:0x9ca84d,.65)
  const leaves=(big?[0x365525,0x3d632f,0x30532c,0x4c7238,0x63934b]:[0x55712b,0x678e31,0x728c39,0x487435,0x869d38]).map(color=>finish(color,.44,'foliage'))
  const r=big?75:48,h=big?129:82,R=noise(676)
  lathe(stone,[[0,0],[r-13,0],[r-9,2],[r-7,7],[r-1,h-4],[r,h-2],[r-1,h],[r-6,h],[r-7,h-2],[r-11,h-18],[0,h-18]])
  lathe(soil,[[0,h-10],[r-8,h-12]])
  const count=big?10:22
  for(let i=0;i<count;i++){
    const a=2.4*i+.25,k=i/(count-1),sa=sin(a),ca=cos(a)
    const petiole=big?95-74*k:64-49*k
    const L=(big?143:62)*(1-k*.29)*(.84+.22*R())
    const W=L*(big?.435:.395)
    const height=big?210+k*105+R()*21:112+45*k+R()*13
    const p=new V(ca*petiole,height,sa*petiole)
    const root=new V((R()-.5)*r*.52,h-15,(R()-.5)*r*.54)
    curve(stem,[root,root.clone().lerp(p,.54).add(new V(-ca*13,big?18:6,-sa*13)),p],big?2.2:1.05,10,false,6)
    const angle=-.24+1.36*k+R()*.43
    const mid=t=>{
      const step=L*(.94*t-.12*sin(t*PI)),sweep=cos(angle)*step+18*k*t,tilt=sin(angle)*step
      return new V(ca*sweep,tilt+(big?30:14)*sin(PI*t)-(big?18:35)*(1-k)*t*t,sa*sweep).add(p)
    }
    const roll=(R()-.5)*.52
    for(const sign of both){
      const edge=(t,s)=>{
        const lip=sin(PI*pow(t,.69))
        const width=W*pow(Math.max(lip,0),.78)*(1.16-.35*t)
        const wing=width*sign*s
        const back=.38*L*pow(1-t,3.5)*s*sin(PI*t)
        const o=mid(t)
        const U=wing*cos(roll)
        const v=sin(roll)*wing+.085*L*sin(3.2*t)*sin(3.7*s)-.09*L*s*s*lip+2.5*cos(14*t+a)*s
        return o.add(new V(-sa*U-ca*back,v,ca*U-sa*back))
      }
      // Each lobe is separated by a true opening, with a fine raised vein.
      const lobes=big&&i<8?5:1
      for(let j=0;j<lobes;j++){
        const t0=j/lobes,t1=(j+1)/lobes
        const pt=(u,v)=>{
          const inset=(v>.27?(v-.27)*.026:0)
          const t=blend(t0+(j?inset:0),t1-(j<lobes-1?inset:0),u)
          return edge(t+(1-t)*.18*v*t,v)
        }
        put(patch(lobes>1?6:14,5,pt,false,sign>0),leaves[(i*7)%leaves.length])
        if(big&&j<lobes-1)curve(vein,[0,.32,.6,.88].map(v=>pt(.44,v).add(new V(0,.26,0))),.44,6,false,4)
      }
    }
    curve(vein,[0,.15,.4,.65,.88].map(t=>mid(t).add(new V(0,.34,0))),big?.76:.41,12,false,5)
  }
}
const makers={...beanbags({finish,patch}),SoftPad:softPad,Grand:grand,Womb:womb,Bertoia:bertoia,CH25:ch25,
  Bussan:b=>bussan(b,false),BussanFlat:b=>bussan(b,true),Hemnes:b=>cabinet(b,true),
  Nordkisa:b=>cabinet(b,false),Lauters:b=>lantern(b,false),
  Okensand:b=>lantern(b,true),Monstera:b=>foliage(b,true),Pothos:b=>foliage(b,false)}
export function study(item){
  if(!cache.has(item.sku)){
    const b=build()
    makers[item.sku](b)
    const g=b.done()
    const box=new T.Box3().setFromObject(g,true),size=box.getSize(new V())
    const shift=box.getCenter(new V());shift.y=box.min.y
    if(item.pot||item.bulb)shift.x=shift.z=0
    const scale=new V(item.width,item.height,item.depth).multiplyScalar(.001).divide(size)
    if(item.pot)scale.x=scale.z=1
    if(item.category==='lamp')scale.x=scale.z=Math.min(1,Math.min(scale.x,scale.z))
    g.traverse(o=>{
      if(!o.isMesh)return
      const geo=o.geometry
      geo.translate(-shift.x,-shift.y,-shift.z)
      geo.scale(scale.x,scale.y,scale.z)
      geo.computeBoundingBox();geo.computeBoundingSphere()
    })
    cache.set(item.sku,g)
  }
  return cache.get(item.sku).clone(true)
}
function softPad({steel,plinth,curve,rod,pad,box,lathe}){
  const leather=finish(0x4e3325,.44,'grain'),cord=finish(0x32231d,.56)
  lathe(steel,[[0,70],[23,70],[23,154],[26,160],[26,181],[18,188],[18,312],[31,323],[26,341],[0,341]])
  for(let i=0;i<5;i++){
    const a=i*tau/5
    const p=(r,y,x=0)=>[r*cos(a)-x*sin(a),y,r*sin(a)+x*cos(a)]
    curve(steel,[p(7,147),p(164,111),p(233,96),p(256,86),p(264,66),p(264,43)],12,24)
    rod(steel,p(262,60),p(274,33),12,14)
    rod(plinth,p(274,25,-20),p(274,25,20),25,25,24)
    rod(steel,p(274,25,-21),p(274,25,21),13,13,16)
  }
  box(plinth,[0,345,0],146,57,179,7)
  rod(plinth,[0,345,69],[157,328,100],7)
  box(plinth,[169,327,103],55,15,42,6)
  for(const i of both){
    const p=(y,z)=>[i*235,y,z]
    curve(steel,[p(427,-253),p(421,-253),p(416,-241),p(395,109),p(402,159),p(440,183),
      p(807,250),p(837,257),p(843,251)],11,48)
    curve(steel,[[i*60,340,33],p(393,100),p(411,119)],12,15)
    curve(steel,[[i*235,404,68],[i*262,425,55],[i*269,463,8],[i*269,599,-58],[i*269,637,-51],
        [i*269,654,-12],[i*262,656,155],[i*235,652,219]],10,40,false,12)
    rod(steel,p(414,92),[i*263,414,92],16)
    rod(steel,p(650,219),[i*246,650,219],13)
  }
  const base={t:.18,b:.25,puff:.34}
  pad(cord,[0,429,-38],469,50,457,{...base,rot:[.05,0,0]})
  pad(leather,[0,481,-56],462,77,430,{t:.31,b:.49,puff:.4,rot:[.06,0,0],cord,lines:[.48]})
  pad(cord,[0,631,209],461,452,38,{...base,rot:[.18,0,0]})
  for(let j=0;j<2;j++){
    pad(leather,[0,590+j*181,133+j*39],460,186,93,{t:.35,b:.46,puff:.47,rot:[.19,0,0],cord,lines:[.36]})
  }
  rod(steel,[-235,734,241],[235,734,241],12)
}
