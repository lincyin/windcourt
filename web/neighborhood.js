import {localDistrict} from './site-frame.js'
import * as T from 'three'
import mapSurvey from './district.json'
import {terrain,shoreline,shore,sky} from './shore.js'
import {field} from './weather.js'
import {sunlight,daylight} from './sunmap.js'
import {skyline} from './skyline.js'
import {atlas,cityUniforms} from './atlas.js'
import {solar} from './glazing.js'
import {avenueShader} from './avenues.js'
import {residences,sectionY} from './residences.js'
import {cutaway} from './section.js'
import {plantings} from './planting.js'
import {court,pavers,turf} from './court.js'

// All coordinates are local metres. Finished floor is the viewer's y=0, four
// storeys above the garden. The outside pass never changes indoor hit testing.
const data=localDistrict(mapSurvey)
const home=data.home
const inRow=(x,z)=>x>home[0]&&x<home[2]&&z>home[1]&&z<home[5]
const {hypot,max,min,abs}=Math
function extent(a){
 let x=Infinity,z=x,X=-x,Z=X
 for(let i=0;i<a.length;i+=2){x=min(x,a[i]);z=min(z,a[i+1]);X=max(X,a[i]);Z=max(Z,a[i+1])}
 return [x,z,X,Z]
}
function sheet(compact,span,close,grade){
 const canvas=document.createElement('canvas')
 const side=compact?1024:2048
 canvas.width=canvas.height=side
 const c=canvas.getContext('2d',{alpha:false})
 c.fillStyle='#adbaa2';c.fillRect(0,0,side,side)
 c.translate(side/2,side/2);c.scale(side/span,side/span)
 const inside=p=>{const [x,z,X,Z]=extent(p);return x<span/2&&z<span/2&&X> -span/2&&Z> -span/2}
 function line(p){
   c.beginPath();c.moveTo(p[0],p[1])
   for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1])
 }
 const blocks=data.blocks.map(([h,k,p],i)=>[h,k,p,data.bases[i]||0])
 blocks.push([sectionY-grade,1,home,0])
 for(const [base,h,,p] of [...data.landmark,...data.shops])blocks.push([h,2,p,base])
 const visible=blocks.filter(b=>inside(b[2])||inside(b[2].map((x,i)=>x+b[0]*(i%2?.30:-.48))))
 for(const [kind,p] of data.land)if(inside(p)){
   c.fillStyle=['','#779c74','#6caeb0','#8fa87a'][kind];line(p);c.fill()
 }
 c.lineJoin='round';c.lineCap='round'
 for(const [,k,p,base] of visible){
   if(base>0)continue
   line(p);c.closePath();c.strokeStyle=k===1?'#d6c6aa':'#cac9bd';c.lineWidth=k===1?5.5:10;c.stroke()
 }
 const roads=data.roads.filter(a=>inside(a[1])).sort((a,b)=>a[0]-b[0])
 for(let rim=1;rim>=0;rim--)for(const [w,p] of roads){
   c.strokeStyle=rim?(w<4?'#c1baa5':'#d6d3c8'):w<4?'#e6d8bc':w<6?'#a2a6a4':'#889094'
   c.lineWidth=w+rim*(w<4?.56:3.4);line(p);c.stroke()
 }
 c.lineCap='butt'
 for(const [w,p] of roads)if(w>=6){
   c.lineWidth=.24;c.strokeStyle='#e9e0c5';c.setLineDash([2.7,3.8]);line(p);c.stroke()
   if(w>12){
     c.setLineDash([]);c.strokeStyle='#849f80';c.lineWidth=1.6;c.stroke()
   }
 }
 c.setLineDash([])
 if(close)pavers(c,roads)
 else turf(c)
 // Directional shade on the garden paths. A single union mask prevents
 // overlapping shadows from darkening junctions twice.
 const mask=document.createElement('canvas');mask.width=mask.height=side
 const g=mask.getContext('2d')
 g.translate(side/2,side/2);g.scale(side/span,side/span)
 for(const [h,,p,base] of visible){
   const dx=-h*.48,dz=h*.30,X=-base*.48,Z=base*.30
   for(let i=0;i<p.length;i+=2){
     g.beginPath()
     const j=(i+2)%p.length
     g.moveTo(p[i]+X,p[i+1]+Z);g.lineTo(p[i]+dx,p[i+1]+dz)
     g.lineTo(p[j]+dx,p[j+1]+dz);g.lineTo(p[j]+X,p[j+1]+Z);g.closePath();g.fill()
   }
   g.beginPath()
   for(let i=0;i<p.length;i+=2)g.lineTo(p[i]+dx,p[i+1]+dz)
   g.fill()
   if(base)continue
   c.strokeStyle='rgba(42,53,57,.18)';c.lineWidth=1.7;line(p);c.closePath();c.stroke()
 }
 c.resetTransform();c.globalAlpha=close?.089:.304;c.drawImage(mask,0,0);mask.width=1
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace
 tex.flipY=false;tex.anisotropy=close?4:1
 return tex
}
const air=`
 uniform float dusk;
 uniform float cut;
 varying vec3 P;
 // Use the same optical distance on facades and terrain. The longer
 // horizontal path through humid air scatters more than a view from above.
 vec3 atmosphere(vec3 c,float edge){
   vec3 delta=cameraPosition-P;
   float d=length(delta);
   float high=smoothstep(260.,1570.,cameraPosition.y)*smoothstep(.035,.66,delta.y/max(d,1.));
   float depth=d*mix(1.,.194,high);
   float low=(1.-smoothstep(-12.,155.,P.y))*(1.-high);
   float mist=depth*(.000038+.000117*dusk)
             +smoothstep(875.,7050.,depth)*(.85+.27*low)*mix(1.,.21,high);
   float transmittance=exp(-mist)*(1.-smoothstep(11200.,21800.,d));
   vec3 haze=mix(vec3(.759,1.016,1.274),vec3(.023,.048,.10),dusk);
   return mix(haze,c,transmittance*edge);
 }
 vec3 aerial(vec3 c){
   c=atmosphere(c,1.);
   return mix(c,mix(vec3(.89,.92,.9),vec3(.026,.042,.062),dusk),cut*.102);
 }
`
function pavement(u,compact,grade){
 const mat=new T.ShaderMaterial({
   uniforms:{...u,weather:{value:field},shoreMap:{value:shoreline(data.bay,compact)},broad:{value:sheet(compact,2400,false,grade)},fine:{value:sheet(compact,238,true,grade)}},
   vertexShader:`varying vec3 P,terrainNormal;
    varying float altitude;
    void main(){
      terrainNormal=normal;altitude=position.y;
      P=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
    }`,
   fragmentShader:air+daylight+solar+avenueShader+shore+`
    uniform sampler2D broad,fine;
    void main(){
      vec2 p=P.xz;
      float farMap=smoothstep(103.,118.,max(abs(p.x),abs(p.y)));
      vec3 c=mix(texture2D(fine,p/238.+.5).rgb,texture2D(broad,p/2400.+.5).rgb,farMap);
      c*=.97+.03*cos(P.x*.76+sin(P.z*.57))*cos(P.z*.65);
      vec3 street=sunlight(mix(c*.942,c*vec3(.039,.067,.14),dusk));
      c=direct(coast(street));
      gl_FragColor=vec4(mix(c,mix(vec3(.89,.92,.9),vec3(.026,.042,.062),dusk),cut*.102),.33);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
 })
 const m=new T.Mesh(terrain(),mat)
 m.position.y=grade;m.name='Terrain'
 return m
}

function blocks(u,grade){
 const buildings=skyline(data,u,air+daylight,grade)
 buildings.add(...residences(data,u,air+daylight,grade))
 return buildings
}

// Warm pools of light on the walks and smaller dots of light at lantern height.
// One additive batch with no per-light or per-shadow rendering cost.
function lamps(u,grade){
 const pos=[],uv=[],idx=[],attrs=[]
 function glow(x,y,z,s,power){
   const k=pos.length/3
   for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
     pos.push(x+a*s,y,z+b*s);uv.push(a,b);attrs.push(power)
   }
   idx.push(k,k+1,k+2,k,k+2,k+3)
 }
 for(const [width,p] of data.roads){
   let gap=width<4?12:23,dist=gap*.5
   for(let i=2;i<p.length;i+=2){
     const x=p[i-2],z=p[i-1],dx=p[i]-x,dz=p[i+1]-z,len=hypot(dx,dz)
     if(len<.01)continue
     for(;dist<len;dist+=gap){
       const a=x+dx*dist/len+dz*width*.47/len,c=z+dz*dist/len-dx*width*.47/len
       if(hypot(a,c)>900)continue
       if(inRow(a,c))continue
       glow(a,grade+.12,c,width<4?4.8:7.7,.265)
       glow(a,grade+(width<4?2.1:5.8),c,width<4?.29:.69,6.8)
     }
     dist-=len
   }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setAttribute('power',new T.Float32BufferAttribute(attrs,1))
 g.setIndex(idx)
 const m=new T.Mesh(g,new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,blending:T.AdditiveBlending,
   vertexShader:`varying vec2 q; varying float watt;attribute float power;
   void main(){q=uv;watt=power*(1.-smoothstep(450.,900.,distance(cameraPosition,position)));gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec2 q;varying float watt;uniform float dusk;
   void main(){
     float f=max(0.,1.-length(q));
     gl_FragColor=vec4(vec3(1.,.524,.174)*watt*f*f*dusk,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
   }`}))
 return m
}

export function neighbourhood(scene,outside,compact,site,circuits,gl,redraw){
 const {grade}=site
 const u={...cityUniforms(),dusk:{value:0},cut:{value:0},lightMap:{value:null}}
 const city=new T.Group(),windows=new T.Group(),lights=lamps(u,grade)
 const terrain=pavement(u,compact,grade),towers=blocks(u,grade)
 const trees=plantings({...mapSurvey,site},u.dusk,u.cut,air,compact,u.lightMap)
 const details=street(u,grade)
 let floor=site.section?cutaway(site.section,air,u,circuits):null
 const wing=towers.getObjectByName('Home wing'),courtBeds=court(u,air+daylight,grade)
 city.add(courtBeds,sky(u))
 city.add(terrain,towers,trees,lights,details);scene.add(city)
 if(floor)city.add(floor)
 // Same geometry + shader uniforms in the smaller portal target.
 const casters=()=>[towers.getObjectByName('Neighbourhood'),towers.getObjectByName('Garden residences'),
   towers.getObjectByName('Home base'),wing,floor,courtBeds,trees.getObjectByName('Groves')].filter(Boolean)
 const target=sunlight(gl,compact,grade,casters())
 u.lightMap.value=target.depthTexture
 function complete(section,values,garden){
   floor=cutaway(section,air,u,values);floor.raycast=()=>{}
   city.add(floor);garden.add(windows)
   sunlight(gl,compact,grade,casters(),target)
 }
 const map=atlas(city,windows,u,air,compact,gl,redraw)
 const copies=towers.clone()
 for(const block of copies.children){
   if(block.name.startsWith('Home ')){block.visible=false;continue}
   const box=block.geometry.boundingBox
   block.intersectsFrustum=f=>f.intersectsBox(box)
 }
 const paths=lights.clone(),farTrees=trees.clone(false)
 const leaves=trees.getObjectByName('Leaf sprays'),groves=trees.getObjectByName('Groves'),remote=trees.getObjectByName('Remote grove')
 for(const tree of trees.children)if(tree.name==='Canopies'||tree.name==='Tree shade')farTrees.add(tree.clone())
 windows.add(terrain.clone(),copies,farTrees,paths,details.clone());outside.add(windows)
 city.traverse(o=>o.raycast=()=>{})
 windows.traverse(o=>o.raycast=()=>{})
 function update(eye,walk,flat,dark,distance,fit,offset=0,pivot,arriving,changing){
   city.visible=!walk&&!flat
   const range=eye.position.lengthSq()
   scene.userData.skyGlow=dark&&city.visible?T.MathUtils.smoothstep(Math.max(offset*3,distance),42,173):0
   u.dusk.value=Number(dark);lights.visible=paths.visible=dark
   map.update(eye,city.visible&&!arriving&&(offset>52||distance>166),dark,pivot,changing)
   leaves.visible=city.visible&&range<246*246
   groves.visible=range<314*314
   remote.visible=!groves.visible
   courtBeds.visible=range<244*244
   const zoom=max(distance/fit,(offset-6.8)*.245)
   u.cut.value=walk?0:1-T.MathUtils.smoothstep(zoom,1.04,1.82)
   const lift=T.MathUtils.smoothstep(zoom,1.46,2.88)
   if(floor)floor.visible=!walk&&!flat&&lift>=.73
   return lift
 }
 return {city,windows,update,u,get floor(){return floor},map,complete}
}

// A few quiet streets give the descent scale. All vehicles, posts and globes
// share a static vertex buffer. Only the lighting uniform changes at dusk.
function street(u,grade){
 const xyz=[],tone=[],faces=[]
 function vert(p,c){
   xyz.push(...p);tone.push(...c);return xyz.length/3-1
 }
 function quad(a,b,c,d,m,h){
   const t=[m[0]*h,m[1]*h,m[2]*h,m[3]||0]
   const n=vert(a,t);vert(b,t);vert(c,t);vert(d,t)
   faces.push(n,n+1,n+2,n,n+2,n+3)
 }
 const colors=[[.76,.77,.75],[.23,.28,.3],[.054,.069,.085],[.57,.55,.51],[.09,.2,.28]]
 const space=[]
 let seed=0
 for(const [width,p] of data.roads){
   if(width<6||width>18)continue
   for(let i=2;i<p.length;i+=2){
     const x=p[i-2],z=p[i-1],dx=p[i]-x,dz=p[i+1]-z,len=hypot(dx,dz)
     if(len<10||hypot(x,z)>355)continue
     const a=dx/len,b=dz/len
     for(let d=6;d<len-4;d+=18){
       seed++
       if(seed%7<3)continue
       const dir=seed%2?1:-1,w=width*.25
       const X=x+d*a+dir*b*w,Z=z+d*b-dir*a*w
       if(space.some(v=>hypot(v[0]-X,v[1]-Z)<6.1))continue
       space.push([X,Z])
       const point=(t,y,r)=>[X+dir*(t*a+r*b),grade+y,Z+dir*(t*b-r*a)]
       const strip=(s,e,h,r)=>[point(s,h,-r),point(s,h,r),point(e,h,r),point(e,h,-r)]
       const paint=colors[(seed*3)%5],glass=[.041,.066,.081],rubber=[.025,.03,.032]
       function band(low,high,c){
         for(let j=0;j<4;j++){
           const k=(j+1)%4
           quad(low[j],low[k],high[k],high[j],c,[.43,.71,.87,.58][j])
         }
       }
       const shadow=strip(-2.44,2.31,.05,1.04)
       quad(...shadow,rubber,1.)
       const lower=strip(-2.16,2.17,.24,.83),rim=strip(-2.12,2.13,.86,.93)
       band(lower,rim,paint);quad(...rim,paint,1.)
       const cabin=strip(-1.41,.68,1.50,.714)
       band(strip(-1.96,1.37,.87,.88),cabin,glass)
       quad(...cabin,paint,1.05)
       for(const sign of [-1,1])for(const end of [-1,1]){
         const x=2.14*end,z=.618*sign
         quad(point(x,.70,z-.15),point(x,.70,z+.15),point(x,.855,z+.15),point(x,.855,z-.15),end>0?[.9,.9,.81,2.7]:[.8,.04,.01,1.6],.89)
       }
     }
   }
 }
 for(const [w,p] of data.roads){
   const gap=w<4?12:23,h=w<4?2.1:5.8
   let dist=gap*.5
   for(let i=2;i<p.length;i+=2){
     const x=p[i-2],z=p[i-1],dx=p[i]-x,dz=p[i+1]-z,len=hypot(dx,dz)
     if(len<.01)continue
     for(;dist<len;dist+=gap){
       const a=x+dx*dist/len+dz*w*.47/len,c=z+dz*dist/len-dx*w*.47/len
       if(hypot(a,c)>165||inRow(a,c))continue
       const twin=w<4&&hypot(a,c)<122
       const ring=(r,t,o=0)=>[[a-r+o,grade+t,c],[a+o,grade+t,c-r],[a+r+o,grade+t,c],[a+o,grade+t,c+r]]
       function join(base,top,color,l){
         for(let j=0;j<4;j++){
           const k=(j+1)%4
           quad(base[j],base[k],top[k],top[j],color,l+.09*(j%3))
         }
       }
       const post=[.058,.064,.051],opal=[1.,.89,.756,3.35]
       if(twin){
         join(ring(.11,0),ring(.088,.39),post,.84)
         join(ring(.057,.39),ring(.038,h-.013),post,.78)
         for(const side of [-1,1]){
           const k=.266*side
           join(ring(.036,h-.47),ring(.031,h-.33,k),post,.79)
           join(ring(.033,h-.33,k),ring(.05,h-.146,k),post,.86)
           join(ring(.039,h-.149,k),ring(.147,h-.069,k),opal,.48)
           join(ring(.147,h-.069,k),ring(.15,h+.054,k),opal,.75)
           join(ring(.15,h+.054,k),ring(.012,h+.154,k),opal,.96)
         }
       }else{
         const top=ring(.051,h-.16),globe=ring(w<4?.155:.25,h)
         join(ring(.085,0),top,post,.83)
         join(top,globe,opal,.68);join(globe,ring(.02,h+.16),opal,.88)
       }
     }
     dist-=len
   }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 g.setAttribute('tone',new T.Float32BufferAttribute(tone,4))
 g.setIndex(faces)
 return new T.Mesh(g,new T.ShaderMaterial({side:T.DoubleSide,uniforms:u,
   vertexShader:`attribute vec4 tone;varying vec4 tint;varying vec3 P;
   void main(){tint=tone;P=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.);}`,
   fragmentShader:air+`
     varying vec4 tint;
     void main(){
       vec3 c=mix(tint.rgb,tint.rgb*(vec3(.041,.066,.126)+tint.a),dusk);
       gl_FragColor=vec4(aerial(c),.4);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }`
 }))
}
