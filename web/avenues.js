import * as T from 'three'

// One compact control texture per active neighbourhood. Colour channels
// identify lit streets, vegetation and water. Alpha stores sun visibility.
// Yield between layers so a long street list can't interrupt a gesture.
const yieldFrame=()=>new Promise(resolve=>setTimeout(resolve,0))
export async function avenueMap({extent:[x,z,d],parks,ponds,streets,buildings,coast,trees,lamps},compact,signal){
 const n=compact?1024:1536,canvas=document.createElement('canvas')
 canvas.width=canvas.height=n
 function setup(canvas){
   const c=canvas.getContext('2d')
   c.translate(n/2,n/2);c.scale(n/d,n/d);c.translate(-x,-z)
   c.lineJoin=c.lineCap='round'
   return c
 }
 const c=setup(canvas)
 function path(c,p,ox=0,oz=0){
   c.moveTo(p[0]+ox,p[1]+oz)
   for(let i=2;i<p.length;i+=2)c.lineTo(p[i]+ox,p[i+1]+oz)
 }
 function fill(polys,color){
   c.fillStyle=color
   for(const p of polys){c.beginPath();path(c,p);c.fill()}
 }
 c.fillStyle='#000000';c.fillRect(x-d,z-d,d*2,d*2)
 fill(parks,'#006c00');fill(ponds,'#0000ff')
 if(coast)fill(coast,'#0000ff')
 for(const [w,color] of [[9,'#195d00'],[3,'#6f0000'],[0,'#e70000']]){
   for(const size of [5,6,8,10,11,13]){
     c.beginPath()
     for(const [k,p] of streets)if(k===size)path(c,p)
     c.strokeStyle=color;c.lineWidth=size+w;c.stroke()
   }
 }
 await yieldFrame()
 if(signal.aborted)return
 c.strokeStyle='#570000';c.lineWidth=3.5
 c.beginPath()
 for(const [k,p] of streets)if(k<5)path(c,p)
 c.stroke()
 c.setLineDash([4,6]);c.strokeStyle='#fb0000';c.lineWidth=1.5
 c.beginPath()
 for(const [k,p] of streets)if(k>8)path(c,p)
 c.stroke();c.setLineDash([])
 // Encode pools separately from the road network. At night only the
 // neighbourhood of a lamp should be bright, never the entire street.
 const pool=document.createElement('canvas')
 pool.width=pool.height=36
 const bulb=pool.getContext('2d')
 const halo=bulb.createRadialGradient(18,18,0,18,18,18)
 for(const [r,color] of [[0,'#00ff00'],[.19,'#00bf00'],[.48,'#004b00'],[1,'#000000']])halo.addColorStop(r,color)
 bulb.fillStyle=halo;bulb.fillRect(0,0,36,36)
 c.globalCompositeOperation='lighter'
 for(let i=0;i<lamps.length;i+=3)c.drawImage(pool,x+lamps[i]-17,z+lamps[i+1]-17,34,34)
 c.globalCompositeOperation='source-over';pool.width=1
 await yieldFrame();if(signal.aborted)return
 const mask=document.createElement('canvas')
 mask.width=mask.height=n
 const g=setup(mask)
 for(const [h,p,base] of buildings){
   const dx=-h*.48,dz=h*.3,X=-base*.48,Z=base*.3
   for(let i=0;i<p.length;i+=2){
     const j=(i+2)%p.length
     g.beginPath();g.moveTo(p[i]+X,p[i+1]+Z);g.lineTo(p[j]+X,p[j+1]+Z)
     g.lineTo(p[j]+dx,p[j+1]+dz);g.lineTo(p[i]+dx,p[i+1]+dz)
     g.closePath();g.fill()
   }
   g.beginPath();path(g,p,dx,dz);g.fill()
   if(!base){
     c.strokeStyle='#180000';c.lineWidth=6
     c.beginPath();path(c,p);c.closePath();c.stroke()
   }
 }
 g.beginPath()
 for(let i=0;i<trees.length;i+=3){
   const t=6+((i/3*739)%791)*.0094,r=t*.49
   const xc=x+trees[i]-t*.32,zc=z+trees[i+1]+t*.23
   g.moveTo(xc+r,zc);g.arc(xc,zc,r,0,2*Math.PI)
 }
 g.fill()
 c.resetTransform()
 c.globalCompositeOperation='destination-out';c.globalAlpha=.405
 c.drawImage(mask,0,0);mask.width=mask.height=1
 const tex=new T.CanvasTexture(canvas)
 tex.flipY=false;tex.anisotropy=2
 return tex
}
export const avenueShader=/* glsl */`
 uniform vec3 avenueBounds;
 uniform sampler2D avenues,weather;
 vec3 localStreets(vec3 c,float d,vec3 a,vec3 sea,float field,float r){
   if(avenueBounds.z<1.)return c;
   vec2 uv=(P.xz-avenueBounds.xy)/avenueBounds.z;
   float edge=max(abs(uv.x),abs(uv.y));
   if(edge>.5)return c;
   vec4 w=texture2D(avenues,uv+.5);
   float fade=(1.-smoothstep(.405,.495,edge))*(1.-smoothstep(1800.,3550.,d))*smoothstep(791.,1130.,r);
   float road=w.r;
   float water=max(w.b,smoothstep(.47,.97,a.b));
   float park=max(smoothstep(.051,.35,w.g)*(1.-smoothstep(.13,.40,road)),a.g*.52);
   vec3 greenery=mix(vec3(.051,.161,.081),vec3(.176,.271,.095),field);
   float slope=smoothstep(1.,18.,P.y+12.4);
   float canopy=texture2D(weather,P.xz*.000354).r;
   greenery*=.71+.49*canopy;
   park=max(park,slope*.95);
   float blocks=.5+.5*cos(.064*P.x+.081*P.z)*cos(.105*P.x-.034*P.z);
   vec3 land=mix(vec3(.119,.191,.139),vec3(.243,.248,.201),field+.23*blocks);
   vec3 day=mix(land,greenery,park);
   day=mix(day,sea,water);
   day=mix(day,vec3(.373,.378,.384),smoothstep(.03,.44,road));
   day=mix(day,vec3(.124,.141,.146),smoothstep(.51,.92,road));
   day*=w.a*(.84+.27*field);
   float glow=.68+.41*field+.21*blocks;
   vec3 night=mix(vec3(.012,.021,.034),vec3(.004,.012,.021),max(park,water));
   float pool=max(0.,w.g-.41*(1.-smoothstep(.3,.57,road)));
   vec3 amber=mix(vec3(.57,.221,.072),vec3(.844,.566,.349),smoothstep(.23,.9,blocks));
   night+=amber*glow*(road*.035+pool*(.21+.30*road))*(1.-water);
   night+=sea*water*.046;
   return mix(c,mix(day,night,dusk),fade);
 }`
