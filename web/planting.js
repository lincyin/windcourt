import * as T from 'three'
import {nursery} from './arbor.js'
import {unitZ} from './site-frame.js'
import {paved} from './court.js'
import {daylight} from './sunmap.js'

// Keep the seeded distribution in survey space. Offset only the emitted
// meshes so that changing the selected bay never reseeds the estate.
const turn=2*Math.PI
const greens=[[.099,.195,.080],[.132,.228,.093],[.169,.252,.095],
              [.092,.202,.120],[.188,.262,.12],[.109,.179,.094]]
const bark=[.155,.118,.084]

// Index expanded bounds so each candidate need only test its own cell.
// Test the actual wall segments too, including concave building recesses.
const cell=x=>Math.floor(x/19)
const key=(a,b)=>a*65536+b
function index(grid,x1,z1,x2,z2,r,p){
  const endX=cell(x2+r),endZ=cell(z2+r)
  for(let a=cell(x1-r);a<=endX;a++) for(let b=cell(z1-r);b<=endZ;b++){
    const id=key(a,b)
    let items=grid.get(id)
    if(!items)grid.set(id,items=[])
    items.push(p)
  }
}
function intersects(x,z,p,r){
  let inside=false
  for(let j=p.length-2,i=0;i<p.length;j=i,i+=2){
    const a=p[j],b=p[j+1],u=p[i]-a,v=p[i+1]-b
    const t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)))
    if((x-a-u*t)**2+(z-b-v*t)**2<r*r)return true
    if((b>z)!==(p[i+1]>z)&&x<a+(z-b)*u/v)inside=!inside
  }
  return inside
}

export function plantings(data,dusk,cut,air,compact,lightMap){
  const base=data.site.grade
  const grove=new T.Group()
  grove.name='Street trees and gardens'
  const sites=new Map(),routes=new Map(),planted=new Map()
  let seed=179323
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const range=(min,max)=>min+rand()*(max-min)
  function exclude(p,kind){
    let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity
    for(let i=0;i<p.length;i+=2){
      a=Math.min(a,p[i]);b=Math.min(b,p[i+1])
      c=Math.max(c,p[i]);d=Math.max(d,p[i+1])
    }
    index(sites,a,b,c,d,kind===1?28:5.5,{p,kind})
  }
  for(const [,kind,p] of data.blocks)exclude(p,kind)
  if(data.home)exclude(data.home,1)
  for(const [lo,,,p] of [...data.landmark,...(data.shops||[])])if(!lo)exclude(p,0)
  for(const [kind,p] of data.land||[])if(kind===2)exclude(p,0)
  const court=data.land?.find(([kind])=>kind===3)?.[1]
  // Arc length rather than vertex count controls the spacing along bends.
  // Prioritise residential paths, then scatter distant avenues over the map.
  const queue=[]
  for(const [width,points] of data.roads){
    const half=width*.5,small=width<4.75,tint=Math.floor(rand()*greens.length)
    // The closed walk in the courtyard surrounds a paved plaza.
    if(small&&points.length>=24&&points[0]===points.at(-2)&&points[1]===points.at(-1)
      &&Math.hypot(points[0],points[1])<100)exclude(points,0)
    let next=range(1.4,5)
    const alternate=rand()<.52
    for(let i=2;i<points.length;i+=2){
      const x=points[i-2],z=points[i-1],dx=points[i]-x,dz=points[i+1]-z,len=Math.hypot(dx,dz)
      if(len<.01)continue
      const u=dx/len,v=dz/len
      index(routes,Math.min(x,x+dx),Math.min(z,z+dz),Math.max(x,x+dx),Math.max(z,z+dz),half+.45,{x,z,u,v,len,half})
      while(next<len){
        const a=x+next*u,b=z+next*v,d=Math.hypot(a,b)
        const yard=small&&d<215&&(court?intersects(a,b,court,0):
          sites.get(key(cell(a),cell(b)))?.some(s=>s.kind===1&&intersects(a,b,s.p,22)))
        const step=yard?4.2:d<130?7.9:d<325?11.7:d<580?16:23
        // Very distant, narrow footpaths contribute little to the skyline.
        if(d<1090&&(!small||d<345)){
          const priority=yard?0:d<136?1:d<320?2:3
          queue.push({a,b,u,v,half,tint,alternate,yard,priority,order:priority+rand()})
        }
        next+=step*range(.91,1.09)
      }
      next-=len
    }
  }
  // Independent groups in the gardens soften the regular avenue spacing.
  for(const [kind,polygon] of data.land||[]){
    if(kind!==1&&kind!==3)continue
    let xmin=Infinity,xmax=-Infinity,zmin=Infinity,zmax=-Infinity
    for(let i=0;i<polygon.length;i+=2){
      xmin=Math.min(xmin,polygon[i]);xmax=Math.max(xmax,polygon[i])
      zmin=Math.min(zmin,polygon[i+1]);zmax=Math.max(zmax,polygon[i+1])
    }
    const yard=kind===3,N=Math.min(yard?260:72,(xmax-xmin)*(zmax-zmin)/(yard?115:800))
    for(let i=0;i<N;i++){
      const a=range(xmin,xmax),b=range(zmin,zmax)
      if(a*a+b*b>1090*1090||!intersects(a,b,polygon,0))continue
      const d=Math.hypot(a,b),priority=yard?0:d<136?1:d<320?2:3
      const theta=rand()*turn
      queue.push({a,b,u:Math.cos(theta),v:Math.sin(theta),half:1.56,tint:i%greens.length,
        alternate:i%2,yard,priority,order:priority+(yard?.79+.21*rand():rand()),polygon})
    }
  }
  queue.sort((a,b)=>a.order-b.order)
  function open(x,z,r){
    if(x*x+z*z<(12.15+r)**2||paved(x,z-unitZ))return false
    const id=key(cell(x),cell(z))
    for(const q of planted.get(id)||[]){
      if((x-q.x)**2+(z-q.z)**2<(.82*(r+q.r))**2)return false
    }
    for(const w of sites.get(id)||[])if(intersects(x,z,w.p,r+.15))return false
    for(const s of routes.get(id)||[]){
      const a=x-s.x,b=z-s.z,t=Math.min(s.len,Math.max(0,a*s.u+b*s.v))
      if((a-s.u*t)**2+(b-s.v*t)**2<(s.half+.4)**2)return false
    }
    index(planted,x,z,x,z,r+5,{x,z,r})
    return true
  }

  const xyz=[],rgb=[],axis=[],faces=[],shade=[],corner=[],quads=[]
  function add(x,h,z,color,f,dx=0,dy=0,dz=0){
    axis.push(Math.round(127*dx),Math.round(127*dy),Math.round(127*dz))
    xyz.push(x,base+h,z-unitZ)
    rgb.push(Math.round(255*color[0]*f),Math.round(255*color[1]*f),Math.round(255*color[2]*f))
    return xyz.length/3-1
  }
  function join(a,b,n){
    for(let i=0;i<n;i++){
      const j=(i+1)%n
      faces.push(a+i,b+i,a+j,a+j,b+i,b+j)
    }
  }
  function trunk(x,z,r,h,n,lean){
    const first=xyz.length/3
    for(let j=0;j<2;j++)for(let i=0;i<n;i++){
      const t=i*turn/n,w=r*(j?.63:1)
      add(x+w*Math.cos(t)+lean*j,h*j,z+w*Math.sin(t),bark,(.5+.34*j)*(1+.24*Math.cos(t)))
    }
    join(first,first+n,n)
  }
  function crown(x,z,r,h,l,tint,n,tiers,light=1){
    const angle=rand()*turn
    const start=add(x,h-l,z,tint,.39*light,0,-1,0)
    for(let j=0;j<tiers;j++)for(let i=0;i<n;i++){
      const v=tiers===1?0:1.42*j/(tiers-1)-.71
      const a=i*turn/n+angle+.28*j
      const dx=Math.cos(a),dz=Math.sin(a),w=r*Math.sqrt(1-v*v)*range(.87,1)
      const tone=(1+.39*v+.15*dx-.17*dz)*range(.87,1.13)
      add(x+dx*w,h+l*(v+range(-.085,.085)),z+dz*w,tint,tone*light,dx*w/r,v,dz*w/r)
    }
    const end=add(x,h+l,z,tint,1.52*light,0,1,0)
    for(let i=0;i<n;i++){
      const j=(i+1)%n
      faces.push(start+1+i,start+1+j,start,end-1-i,end-1-j,end)
    }
    for(let j=1;j<tiers;j++)join(start+1+n*(j-1),start+1+n*j,n)
  }
  function shadow(x,z,r){
    const k=shade.length/3
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      shade.push(x+u*r,base+.062,z+v*r-unitZ)
      corner.push(u,v)
    }
    quads.push(k,k+2,k+1,k,k+3,k+2)
  }
  const local=nursery(air+daylight,dusk,cut,compact,base,lightMap),points=[]
  let spec=0,localWeight=0
  function specimen(x,z,r,h,type){
    const mask=Math.hypot(x,z-unitZ)<16.5
    points.push([x,z,r,h,type,spec]);local.plant(x,z-unitZ,r,h,type,spec++,mask)
    shadow(x,z,1.27*r+.45)
    shadow(x-h*.306,z+h*.19,r*1.59)
  }
  // The original end planting still shades the lower facade. Keep clear
  // of the entrance path as well as the footprint of the entire row.
  for(const [x,z,top,r] of data.site.trees){
    if(top<0||intersects(x,z,data.home,.15)||Math.abs(z+9.1)<.84&&Math.abs(x)<4)continue
    specimen(x,z,r*.973,top-base,0)
    index(planted,x,z,x,z,r+5,{x,z,r})
  }
  for(const item of queue){
    const {a,b,u,v,half,priority:p,yard,tint,alternate}=item
    const count=(faces.length+quads.length)/3+localWeight
    if(count>88600)break
    // Keep enough triangles for the outer districts even on dense maps.
    if(count>[23900,36400,56200,88600][p])continue
    for(const sign of [-1,1]){
      if(p>=2&&rand()<(p===2?.19:.31))continue
      const shrub=yard&&(sign<0?alternate:!alternate)
      const reed=yard&&!shrub&&rand()<(item.polygon?.13:.63)
      const h=shrub?range(1.06,2.25):reed?range(7.4,11.7):range(6.6,11.95)
      const r=shrub?h*.62:reed?range(2.2,2.92):Math.min(4.8,h*range(.297,.433))
      const offset=(half+(shrub?r+.25:range(1.03,2.25)))*sign,along=range(-.56,.56)
      const x=a-v*offset+u*along,z=b+u*offset+v*along
      if(item.polygon&&!intersects(x,z,item.polygon,0))continue
      if(!open(x,z,r))continue
      if(p<2){
        localWeight+=reed?64:shrub?47:yard?166:86
        specimen(x,z,r,h,reed?1:shrub?(spec%7===0?3:2):0)
      }else{
        const color=greens[rand()<.68?tint:Math.floor(rand()*greens.length)]
        const tall=h*.308
        trunk(x,z,h*.023,h*.59,3,0)
        crown(x,z,r,h-tall,tall,color,p===2?6:5,p===2?2:1)
        if(p<3)shadow(x,z,r*1.36)
      }
    }
  }
  for(let i=0,n=0;i<520&&n<55;i++){
    const z=range(-63,74),x=range(13.2+Math.max(0,-z-14)*.37,46+Math.max(0,-z)*.227)
    const shrub=n%4===2,palm=n%7===3
    const r=shrub?range(.82,1.74):palm?2.68:range(2.37,4.6)
    if(!open(x,z,r))continue
    specimen(x,z,r,shrub?1.68:range(7.12,13.9),shrub?2:palm?1:0)
    n++
  }
  // Continue the tree line past the new opening, retaining the tall
  // northern canopy and the lower view towards the courtyard.
  for(const [x,z,top,r] of data.site.trees){
    if(top<0||Math.abs(x)<8||z< -6.4||z>6.4)continue
    const Z=z+unitZ
    if(Z<8||points.some(([a,b,R,h])=>h>8&&Math.hypot(x-a,Z-b)<.67*(r+R)))continue
    specimen(x,Z,r*.973,top-base,0)
  }
  grove.add(...local.finish())

  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('color',new T.Uint8BufferAttribute(rgb,3,true))
  geometry.setAttribute('axis',new T.Int8BufferAttribute(axis,3,true))
  geometry.setIndex(faces)
  // One tiny mip chain, sampled in three different world-space directions.
  // Minification removes leaf-scale contrast before it can shimmer in motion.
  const grain=new T.DataTexture(Uint8Array.from({length:128*128},()=>256*rand()),128,128,T.RedFormat)
  grain.wrapS=grain.wrapT=T.RepeatWrapping
  grain.generateMipmaps=true
  grain.minFilter=T.LinearMipmapLinearFilter
  grain.magFilter=T.LinearFilter
  grain.needsUpdate=true
  function layer(g,contact,name){
    const aerial=!!air&&!contact
    const material=new T.ShaderMaterial({
      uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),dusk,cut,grain:{value:grain}},
      fog:!aerial,vertexColors:!contact,side:contact?T.FrontSide:T.DoubleSide,
      transparent:contact,depthWrite:!contact,
      defines:contact?{CONTACT:1}:aerial?{AERIAL:1}:{},
      vertexShader:`
        #include <fog_pars_vertex>
        varying vec3 tone;
        uniform float dusk;
        #ifdef AERIAL
          varying vec3 P;
          attribute vec3 axis;
          varying vec3 branch;
        #endif
        void main(){
          #ifdef AERIAL
            P=position;branch=axis;
          #endif
          vec4 mvPosition=modelViewMatrix*vec4(position,1.);
          #ifdef CONTACT
            tone=vec3(uv,.39-.15*dusk);
          #else
            tone=mix(color,color*vec3(.049,.076,.15)+vec3(.003,.006,.01),dusk);
          #endif
          gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader:(aerial?air:'')+`
        #include <fog_pars_fragment>
        #ifdef AERIAL
          varying vec3 branch;
          uniform sampler2D grain;
        #endif
        varying vec3 tone;
        void main(){
          #ifdef CONTACT
            float shadow=max(0.,1.-dot(tone.xy,tone.xy));
            gl_FragColor=vec4(.011,.021,.013,tone.z*shadow*shadow);
          #elif defined(AERIAL)
            vec3 c=tone;
            if(dot(branch,branch)>.02){
              vec3 toEye=cameraPosition-P;
              float rim=length(cross(branch,normalize(toEye)));
              float contrast=1.-smoothstep(48.,174.,length(toEye));
              float tuft=texture2D(grain,(P.xz+P.y*vec2(.44,.78)+.15*branch.xz)*.021).r;
              float leaf=texture2D(grain,(P.xy+P.z*vec2(.58,-.73)+.19*tuft)*.064).r;
              float fleck=texture2D(grain,(P.zy+P.x*vec2(-.61,.72)+.095*leaf)*.146).r;
              float cover=dot(vec3(tuft,leaf,fleck),vec3(.38,.36,.26));
              if(rim>.49+.98*cover+.65*(1.-contrast))discard;
              c*=.94+contrast*(2.*cover-1.29);
            }
            gl_FragColor=vec4(aerial(c),.36);
          #else
            gl_FragColor=vec4(tone,1.);
          #endif
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`
    })
    const mesh=new T.Mesh(g,material)
    mesh.name=name||(contact?'Tree shade':'Canopies')
    mesh.raycast=()=>{}
    grove.add(mesh)
  }
  if(faces.length)layer(geometry,false)
  if(shade.length){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(shade,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(corner,2))
    g.setIndex(quads)
    layer(g,true)
  }
  // A few triangles per tree carry the same height and position in the
  // skyline. Switch only when individual sprays are already subpixel.
  xyz.length=rgb.length=axis.length=faces.length=0
  for(const [x,z,r,h,type,j] of points){
    const palm=type===1||type===3
    if(h>3)trunk(x,z,h*.019,h*(palm?.87:.62),3,0)
    const v=palm?.17:h>3?.294:.5
    crown(x,z,palm?.81*r:r,h*(1-v),h*v,greens[j%6],5,h<3?1:2,.81)
  }
  const distant=new T.BufferGeometry()
  distant.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  distant.setAttribute('color',new T.Uint8BufferAttribute(rgb,3,true))
  distant.setAttribute('axis',new T.Int8BufferAttribute(axis,3,true))
  distant.setIndex(faces)
  layer(distant,false,'Remote grove')
  return grove
}
