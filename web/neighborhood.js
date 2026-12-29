import * as T from 'three'
import data from './district.json'
import {plantings} from './planting.js'

// All coordinates are local metres. Finished floor is the viewer's y=0, four
// storeys above the garden. The outside pass never changes indoor hit testing.
export const grade=-12.4
const footprint=[-6.5,-6.3,-3.36,-6.3,-3.36,-5.04,6.64,-5.04,6.64,-.26,4.53,-.26,4.53,1.9,5.36,1.9,5.36,2.64,6,2.64,6,5.32,5.35,5.32,5.35,6.3,-1.54,6.3,-1.54,5.88,-2.43,5.88,-2.43,4.48,-4.2,4.48,-4.2,4.02,-4.68,4.02,-4.68,1.88,-4.2,1.88,-4.2,1.42,-4.92,1.42,-4.92,.2,-5.2,.2,-5.2,-2.1,-6.5,-2.1]
const home=data.home
const {hypot,round,max,min,abs}=Math
function extent(a){
 let x=Infinity,z=x,X=-x,Z=X
 for(let i=0;i<a.length;i+=2){x=min(x,a[i]);z=min(z,a[i+1]);X=max(X,a[i]);Z=max(Z,a[i+1])}
 return [x,z,X,Z]
}
function sheet(compact,span,close){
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
 const blocks=[...data.blocks,[33,1,home]].filter(b=>inside(b[2]))
 for(const [kind,p] of data.land)if(inside(p)){
   c.fillStyle=['','#779c74','#6caeb0','#8fa87a'][kind];line(p);c.fill()
 }
 c.lineJoin='round';c.lineCap='round'
 for(const [,k,p] of blocks){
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
 // Garden roundel and its central petal inlay.
 for(const [w,p] of roads)if(w<3&&p[0]===p.at(-2)&&p[1]===p.at(-1)&&p.length>=24){
   const [a,b,A,B]=extent(p)
   if(A-a<14||A-a>25||Math.abs(A-a-B+b)>3)continue
   c.save();c.translate((a+A)/2,(b+B)/2)
   const r=(A-a)/2
   for(const [fraction,color] of [[1,'#b09b81'],[.95,'#ded2b9'],[.71,'#c1ac90'],[.67,'#ebe1c8']]){
     c.beginPath();c.arc(0,0,r*fraction,0,Math.PI*2);c.fillStyle=color;c.fill()
   }
   for(let i=0;i<10;i++){
     c.rotate(Math.PI/5);c.beginPath();c.ellipse(.34*r,0,.27*r,.073*r,0,0,2*Math.PI)
     c.fillStyle=i%2?'#bd937c':'#ad9f82';c.fill()
   }
   c.restore()
 }
 // Directional shade on the garden paths. A single union mask prevents
 // overlapping shadows from darkening junctions twice.
 const mask=document.createElement('canvas');mask.width=mask.height=side
 const g=mask.getContext('2d')
 g.translate(side/2,side/2);g.scale(side/span,side/span)
 for(const [h,,p] of blocks){
   const dx=-h*.48,dz=h*.30
   for(let i=0;i<p.length;i+=2){
     g.beginPath()
     const j=(i+2)%p.length
     g.moveTo(p[i],p[i+1]);g.lineTo(p[i]+dx,p[i+1]+dz)
     g.lineTo(p[j]+dx,p[j+1]+dz);g.lineTo(p[j],p[j+1]);g.closePath();g.fill()
   }
   g.beginPath()
   for(let i=0;i<p.length;i+=2)g.lineTo(p[i]+dx,p[i+1]+dz)
   g.fill()
   c.strokeStyle='rgba(42,53,57,.18)';c.lineWidth=1.7;line(p);c.closePath();c.stroke()
 }
 c.resetTransform();c.globalAlpha=.27;c.drawImage(mask,0,0);mask.width=1
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace
 tex.flipY=false;tex.anisotropy=close?4:1
 return tex
}
const air=`
 uniform float dusk;
 uniform float cut;
 varying vec3 P;
 vec3 aerial(vec3 c){
   float d=distance(cameraPosition,P);
   vec3 haze=mix(vec3(1.38,1.61,1.82),vec3(.023,.048,.10),dusk);
   float mist=1.-exp(-d*(.00032+.00039*dusk));
   float horizon=smoothstep(680.,1250.,length(P.xz));
   c=mix(c,haze,max(horizon,mist));
   return mix(c,mix(vec3(.89,.92,.9),vec3(.026,.042,.062),dusk),cut*.102);
 }
`
function pavement(u,compact){
 const mat=new T.ShaderMaterial({
   uniforms:{...u,broad:{value:sheet(compact,2400,false)},fine:{value:sheet(compact,238,true)}},
   vertexShader:`varying vec3 P;
    void main(){P=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
   fragmentShader:air+`
    uniform sampler2D broad,fine;
    void main(){
      vec2 p=P.xz;
      float farMap=smoothstep(103.,118.,max(abs(p.x),abs(p.y)));
      vec3 c=mix(texture2D(fine,p/238.+.5).rgb,texture2D(broad,p/2400.+.5).rgb,farMap);
      c*=.97+.03*cos(P.x*.76+sin(P.z*.57))*cos(P.z*.65);
      gl_FragColor=vec4(aerial(mix(c*.942,c*vec3(.039,.067,.14),dusk)),.33);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
 })
 const m=new T.Mesh(new T.PlaneGeometry(3600,3600),mat)
 m.rotation.x=-Math.PI/2;m.position.y=grade
 return m
}

// Facade coordinates count window bays and courses, not world-space pixels.
// A whole wall is two triangles. Filter the panes at distance to avoid moiré.
function facade(u){
 return new T.ShaderMaterial({
   side:T.DoubleSide,uniforms:u,
   vertexShader:`
    uniform float reveal;
    attribute vec4 block;
    varying vec4 detail;
    varying vec3 P;
    varying vec2 grid;
    void main(){
      grid=uv;detail=block;P=position;
      // Slice upper storeys away without moving the windows below the cut.
      if(block.w==2.&&position.y>=20.5){
        P.y-=34.*(1.-reveal);
        if(block.z<=1.9)grid.y=max(0.,grid.y-34.*(1.-reveal)/3.04);
      }
      if(block.w==2.&&position.y<20.5)P.y=min(P.y,21.-34.*(1.-reveal));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.);
    }`,
   fragmentShader:air+`
    varying vec4 detail;
    varying vec2 grid;
    uniform float reveal;
    float hash(vec2 p){
      vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    void main(){
      float seed=detail.x, kind=detail.y, light=detail.z;
      float part=detail.w;
      bool roof=light>1.9;
      bool local=abs(kind-1.)<.1;
      bool office=abs(kind-2.)<.1;
      bool host=part>0.;
      if(host){
        if(P.y< -12.41 || (part==2. && reveal<.001))discard;
        if(part==2. && P.y<2.81 && P.y>-.11 && P.z<6.31 && reveal<.47)discard;
      }
      // Keep the cutaway visible even while orbiting beside a neighbouring tower.
      if(!host && cut>0. && dot(cameraPosition.xz,P.xz)>0. &&
        length(P.xz)>13. && P.y>mix(320.,-4.,cut))discard;
      vec2 cell=floor(grid),uvb=fract(grid),aa=fwidth(grid);
      float f=hash(vec2(seed,4.));
      vec3 paint=mix(vec3(.58,.576,.547),vec3(.86,.802,.684),f);
      if(local)paint=vec3(.815,.678,.603);
      if(office)paint=mix(vec3(.253,.38,.44),vec3(.57,.60,.60),f);
      if(kind==3.)paint=vec3(.804,.64,.493);
      vec3 c;
      if(roof){

        c=paint*(light-2.);
        c=mix(c,c*vec3(.035,.054,.112),dusk);
      }else{
        float rnd=hash(cell+vec2(83.*seed,seed*3.));
        float column=hash(vec2(cell.x,seed));
        float ao=.55+.45*smoothstep(-12.45,2.,P.y);
        float sx=office?.456:(local?.375:.321);
        float sy=office?.405:(local?.338:.283);
        vec2 a=abs(uvb-vec2(.5,.526));
        float fade=1.-smoothstep(.4,1.55,max(aa.x,aa.y));
        vec2 sides=1.-smoothstep(vec2(sx,sy)-aa*.52,vec2(sx,sy)+aa*.52+.001,a);
        float pane=sides.x*sides.y;
        float line=1.-smoothstep(.028,.028+aa.y,abs(uvb.y-.068));
        float rails=1.-smoothstep(.018,.018+aa.x,abs(uvb.x-.5));
        rails=max(rails,1.-smoothstep(.012,.012+aa.y,abs(uvb.y-.704)));
        float lintel=1.-smoothstep(.022,.045+aa.y,abs(uvb.y-.159));
        vec3 wall=paint*(.85+.15*column);
        if(local)wall=mix(wall,vec3(.99,.945,.84),line*fade);
        wall*=1.-.20*lintel*fade;
        vec3 paneDay=mix(vec3(.042,.097,.113),vec3(.245,.37,.4),rnd)*(.62+.57*uvb.y);
        paneDay+=smoothstep(.70,.96,rnd)*vec3(.22,.165,.1);
        vec3 day=mix(wall,mix(paneDay,wall*.98,.79*rails*fade),mix(4.*sx*sy,pane,fade));
        float lit=smoothstep(.535,.59,rnd);
        float drape=step(.68,hash(cell+vec2(37.1,seed*8.)));
        float veil=mix(1.,.34+.39*smoothstep(.12,.49,uvb.x),drape);
        vec3 inside=mix(vec3(.68,.76,.92),vec3(1.,.573,.23),smoothstep(.59,.77,rnd));
        vec3 glow=inside*(.23+1.16*hash(cell+seed*49.2));
        glow*=veil*(1.-.56*rails*fade);
        float spill=.007+.033*lit*fade+.07*exp(-abs(P.y+10.)*.48);
        vec3 cool=paint*vec3(.025,.044,.094)*(.48+.58*light);
        vec3 night=cool+paint*spill*vec3(1.,.54,.26);
        night=mix(night,vec3(.006,.013,.027)+glow*lit,pane);
        night=mix(cool+vec3(.105,.069,.043),night,fade);
        c=mix(day*(light*ao*.86),night,dusk);
      }
      gl_FragColor=vec4(aerial(c),.36);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
 })
}

function blocks(u){
 const shader=facade(u), buildings=new T.Group()
 // Spatial batches let the walking camera reject most of the district.
 const parts=new Map()
 function district(x,z,part){
   const id=part?'terrace':abs(x)+abs(z)<175?'villas':Math.floor(x/390)+':'+Math.floor(z/390)
   if(!parts.has(id))parts.set(id,{pos:[],uv:[],attrs:[],idx:[]})
   return parts.get(id)
 }
 let seed=35
 function volume(coords,top,kind,part,base=grade){
   const bounds=extent(coords), [l,b,r,t]=bounds,x=(l+r)/2,z=(t+b)/2
   const {pos,uv,attrs,idx}=district(x,z,part)
   const close=hypot(x,z)<194,house=kind===1
   const floors=max(1,round((top-base)/(house?3.1:kind===2?3.86:3.08)))
   const id=++seed%508
   function quad(x0,y0,z0,x1,y1,z1,x2,y2,z2,x3,y3,z3,factor,n=1,h=1){
     const k=pos.length/3
     pos.push(x0,y0,z0,x1,y1,z1,x2,y2,z2,x3,y3,z3)
     uv.push(0,0,n,0,n,h,0,h)
     for(let j=0;j<4;j++)attrs.push(id,kind,factor,part)
     idx.push(k,k+1,k+2,k,k+2,k+3)
   }
   const points=[],area=coords.reduce((a,v,i)=>i%2?a:a+v*coords[(i+3)%coords.length]-coords[(i+2)%coords.length]*coords[i+1],0)
   const sign=area>0?1:-1
   const edges=[]
   for(let i=0;i<coords.length;i+=2){
     const j=(i+2)%coords.length
     const a=coords[i],c=coords[i+1],A=coords[j],C=coords[j+1],dx=A-a,dz=C-c,len=hypot(dx,dz)
     if(len<.05)continue
     const ex=dx/len,ez=dz/len,nx=ez*sign,nz=-ex*sign
     const lit=.5+.73*max(0,nx*.801-nz*.599)+.045*nz
     const count=max(1,round(len/(house?3.26:kind===2?2.12:3.22)))
     points.push(new T.Vector2(a,c));edges.push({a,c,A,C,len,ex,ez,nx,nz,lit,count})
     quad(a,base,c,A,base,C,A,top,C,a,top,c,lit,count,floors)
     if(!close||len<1.8)continue
     function trim(start,end,depth,bottom,head,shade,bays=1,levels=1){
       const u=a+ex*start,v=c+ez*start,U=a+ex*end,V=c+ez*end
       const X=nx*depth,Z=nz*depth
       quad(u+X,bottom,v+Z,U+X,bottom,V+Z,U+X,head,V+Z,u+X,head,v+Z,shade,bays,levels)
       quad(u,head,v,U,head,V,U+X,head,V+Z,u+X,head,v+Z,3.05)
       quad(u,bottom,v,u+X,bottom,v+Z,u+X,head,v+Z,u,head,v,2.44)
       quad(U+X,bottom,V+Z,U,bottom,V,U,head,V,U+X,head,V+Z,2.56)
     }
     trim(0,len,.21,top-.44,top+.16,2.31+lit*.4)
     if(!house)continue
     // Projecting bays, pale stacked balcony edges and narrow piers.
     const bay=len/count,step=(top-base)/floors
     for(let n=0;n<count;n++){
       const start=(n+.085)*bay,end=(n+.915)*bay
       if(n%3===1){
         trim(start,end,.47,base+.02,top-.32,lit*.96,1,floors)
       }else if(n%3===0&&bay>2.36){
         trim(start,start+.16,.67,base,top-.27,2.34+.55*lit)
         trim(end-.16,end,.67,base,top-.27,2.34+.55*lit)
       }
       for(let m=0;m<floors;m++){
         const y=base+step*m
         if(n%3===0)trim(start,end,.73,y+.03,y+.35,2.38+lit*.56)
         if(n%3===1)trim(start-.05,end+.05,.54,y+.015,y+.172,2.45+lit*.56)
       }
     }
   }
   if(points.length<3)return
   const faces=T.ShapeUtils.triangulateShape(points,[])
   let k=pos.length/3
   for(const p of points){pos.push(p.x,top,p.y);uv.push(0,0);attrs.push(id,kind,house?2.65:2.74+(id%8)*.041,part)}
   for(const f of faces)idx.push(k+f[0],k+f[1],k+f[2])
   if(part===1||!close)return
   if(kind===1)for(const {a,c,A,C,nx,nz} of edges){
     const x=nx*.18,z=nz*.18
     quad(a,top,c,A,top,C,A,top+.51,C,a,top+.51,c,2.48)
     quad(a,top+.51,c,A,top+.51,C,A+x,top+.51,C+z,a+x,top+.51,c+z,3.14)
   }
   // Place rooftop plant only over the interior of the footprint.
   function contains(x,z){
     let hit=false
     for(const {a,c,A,C} of edges)if((c>z)!==(C>z)&&x<(A-a)*(z-c)/(C-c)+a)hit=!hit
     return hit
   }
   function stair(x,z,w,h,y,d){
     const a=x-w,b=z-h,c=x+w,e=z+h
     if(![a,c].every(X=>[b,e].every(Z=>contains(X,Z))))return
     quad(a,y,b,c,y,b,c,y+d,b,a,y+d,b,2.73)
     quad(c,y,b,c,y,e,c,y+d,e,c,y+d,b,2.91)
     quad(c,y,e,a,y,e,a,y+d,e,c,y+d,e,2.46)
     quad(a,y,e,a,y,b,a,y+d,b,a,y+d,e,2.39)
     quad(a,y+d,b,c,y+d,b,c,y+d,e,a,y+d,e,3.16)
   }
   if(part===2){
     for(let off=b+6;off<t;off+=11){
       stair(-1.8,off,2,2.6,top,1.22)
       stair(-1.8,off,2.15,2.77,top+1.22,.16)
       for(let i=0;i<4;i++)stair(1.47,off+1.05*i-1.5,.56,.37,top,.55)
       for(let i=0;i<6;i++)stair(4.24,off+.61*i-1.5,1.04,.26,top+.02,.19)
     }
   }else{
     stair(x,z,2.85,2.18,top,2.02);stair(x+4,z,.76,1.45,top,.75)
     stair(x-4,z,.76,1.45,top,.75)
   }
 }
 for(const [height,kind,p] of data.blocks)volume(p,grade+height,kind,0)
 volume(footprint,-.105,1,1)
 volume(home,21,1,2)
 for(const [id,{pos,uv,attrs,idx}] of parts){
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   g.setAttribute('block',new T.Float32BufferAttribute(attrs,4))
   g.setIndex(idx);g.computeBoundingBox()
   const m=new T.Mesh(g,shader)
   m.name=id;m.intersectsFrustum=f=>f.intersectsBox(g.boundingBox)
   buildings.add(m)
 }
 return buildings
}

// Warm pools of light on the walks and smaller dots of light at lantern height.
// One additive batch with no per-light or per-shadow rendering cost.
function lamps(u){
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
       if(abs(a)<7&&c>-7&&c<41)continue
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

export function neighbourhood(scene,outside,compact){
 const u={dusk:{value:0},cut:{value:0},reveal:{value:0}}
 const city=new T.Group(),windows=new T.Group(),lights=lamps(u)
 const terrain=pavement(u,compact),towers=blocks(u),trees=plantings({...data,home},u.dusk,u.cut,air)
 const details=street(u)
 city.add(terrain,towers,trees,lights,details);scene.add(city)
 // Same geometry + shader uniforms in the smaller portal target.
 const copies=towers.clone()
 for(const block of copies.children){
   if(block.name==='terrace'){block.visible=false;continue}
   const box=block.geometry.boundingBox
   block.intersectsFrustum=f=>f.intersectsBox(box)
 }
 const paths=lights.clone()
 windows.add(terrain.clone(),copies,trees.clone(),paths,details.clone());outside.add(windows)
 city.traverse(o=>o.raycast=()=>{})
 windows.traverse(o=>o.raycast=()=>{})
 function update(eye,walk,flat,dark,distance,fit){
   city.visible=!walk&&!flat
   u.dusk.value=Number(dark);lights.visible=paths.visible=dark
   const zoom=distance/fit
   u.cut.value=walk?0:1-T.MathUtils.smoothstep(zoom,1.04,1.82)
   u.reveal.value=walk?0:T.MathUtils.smoothstep(zoom,1.36,2.78)
   return u.reveal.value
 }
 return {city,windows,update,u}
}

// A few quiet streets give the descent scale. All vehicles, posts and globes
// share a static vertex buffer. Only the lighting uniform changes at dusk.
function street(u){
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
       if(hypot(a,c)>165||abs(a)<7&&c>-7&&c<41)continue
       const ring=(r,t)=>[[a-r,grade+t,c],[a,grade+t,c-r],[a+r,grade+t,c],[a,grade+t,c+r]]
       const base=ring(.085,0),top=ring(.051,h-.16),globe=ring(w<4?.155:.25,h),cap=ring(.02,h+.16)
       for(let j=0;j<4;j++){
         const k=(j+1)%4
         quad(base[j],base[k],top[k],top[j],[.08,.074,.06],.83)
         quad(top[j],top[k],globe[k],globe[j],[1,.78,.58,4.5],.68)
         quad(globe[j],globe[k],cap[k],cap[j],[1,.82,.65,5.7],1.)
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
