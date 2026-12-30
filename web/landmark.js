import * as T from 'three'
import {batch,edges,frame,point,light,skinVertex,skinFunctions} from './massing.js'

// Heights and the six different plans are independent. The three galleries
// wrap different ends of the buildings. None is a full-height extrusion.
const {max,round,cos,sin,atan2,hypot,PI}=Math
function midpoint(e){return [(e.x+e.X)/2,(e.z+e.Z)/2]}
function plantRoom(b,ring,top,idx){
  const [front,back]=idx?[10,5]:[10,4]
  const a=midpoint(ring[front]),c=midpoint(ring[back])
  const len=hypot(c[0]-a[0],c[1]-a[1])
  const e=frame(a[0],a[1],(c[0]-a[0])/len,(c[1]-a[1])/len)
  const bank=idx?1:-1
  // Low mechanical decks, roof screens, condenser fans and stair access.
  b.box(e,4,len-4,-11,11,top+.04,top+.58,8)
  const start=bank>0?3.7:-11.3
  b.box(e,5,len-5,start,start+7.6,top+.58,top+1.42,7)
  b.box(e,len*.34,len*.62,-5,5,top+.58,top+2.77,7)
  b.box(e,len*.34-.26,len*.62+.26,-5.23,5.23,top+2.77,top+3.01,9)
  for(const j of [0,1,2]){
    const x=8+(len-22)*j*.5
    b.box(e,x,x+6,start+1.7,start+5,top+1.42,top+1.99,8)
  }
  for(const s of [-1,1]){
    const z=s===1?len-22:8
    const d=bank>0?-9.2:2
    b.box(e,z-.32,z+13.4,d-.65,d+7.24,top+.58,top+1.47,7)
    for(let i=0;i<3;i++){
      const pos=z+2.23+4.35*i
      for(const side of [1.53,4.95]){
        const r=d+side
        const disc=[]
        for(let v=0;v<10;v++)disc.push(...point(e,pos+1.4*cos(v*PI*.2),r+1.4*sin(v*PI*.2)))
        b.cap(disc,top+1.50,10)
      }
    }
  }
  for(const sign of [-1,1]){
    b.box(e,2.3,len-2.3,12*sign-.14,12*sign+.14,top,top+1.58,9)
  }
}
function tower(b,data,i,grade){
  const [lo,h,floors,p]=data
  const y=grade+lo,Y=grade+h
  const ring=edges(p)
  b.identify(i+1)
  b.cap(p,Y,8,.82)
  const level=h/floors
  for(const [j,e] of ring.entries()){
    const {len,nx,nz}=e,lit=light(nx,nz)
    b.identify(i*32+j+2,atan2(nz,nx))
    const n=max(1,round(len/1.63)),unit=len/n
    b.wall(e,0,len,0,y,Y,0,lit,n,floors)
    // The projecting unitised bays are staggered across the perimeter.
    // A shallow wedge per rib gives a shifting skyline as the camera turns.
    for(let a=0;a<n;a+=2){
      const x=a*unit,X=Math.min(a+2,n)*unit
      const depth=.24+.4*((a+j)%3)/2
      const left=point(e,x,.019),right=point(e,X,depth)
      const low=y+level*2,high=Y-.45
      const A=t=>[left[0],t,left[1]],B=t=>[right[0],t,right[1]]
      b.quad(A(low),B(low),B(high),A(high),0,lit*(a%4?.94:1.075),Math.min(2,n-a),floors-2-.45/level,a,2)
      b.box(e,X-.092,X,-.02,depth+.07,low,Y+.16,9,.98,false)
      b.deck(e,x,X,0,depth,Y-.42,9,.91)
    }
    b.box(e,-.04,len+.04,-.08,.24,Y-.36,Y+.32,9,.96,false)
    b.wall(e,0,len,-.06,Y+.27,Y+1.64,8,.91)
    b.deck(e,0,len,-.42,.03,Y+1.64,9,.96)
    b.box(e,0,len,-.01,.09,y+level*1.94,y+level*2,9,.67,false)
    b.box(e,0,len,-.01,.24,y+.015,y+.7,8,.88,false)
  }
  plantRoom(b,ring,Y,i)
}
function link(b,row,i,grade){
  const [lo,h,,p]=row
  const y=grade+lo,Y=grade+h
  // Only skin outward-facing edges. The others are shared with the towers.
  const rim=[[0,1,4,5],[0,1,9,10,11,12,13,21,22],[0,1,6,7,8,9,15,16],[0,1,2,3,10,11,12,13,14,15]][i]
  const glass=[[0,1,4,5],[0,12],[0,8],[1,14]][i]
  b.identify(i+77)
  if(i){
    b.cap(p,Y,7,.93)
    b.cap(p,y,i===1?4:5,.75)
  }
  for(const [j,e] of edges(p).entries()){
    if(!rim.includes(j))continue
    const {len,nx,nz}=e,s=light(nx,nz),slots=max(1,round(len/1.47))
    const front=glass.includes(j)
    b.identify(103+i*29+j,atan2(nz,nx))
    b.wall(e,0,len,0,y,Y,i===0?3:front?2:1,s,slots,i?i===2?5:4:2)
    if(!i){
      b.box(e,0,len,-.06,.66,y+.24,y+.44,8,.87,false)
      b.box(e,0,len,-.06,1.27,y+6.1,y+6.66,9,.86,false,true)
      for(let k=0;k<slots;k+=3)b.box(e,k*len/slots,k*len/slots+.25,-.14,.61,y,Y,9,.84)
      continue
    }
    const w=front?1.15:.36
    b.box(e,0,len,-.04,.48,y,y+w,4,1.1,false,true)
    b.box(e,0,len,-.04,.48,Y-w,Y,4,1.1,false,true)
    b.box(e,0,len,-.12,.07,Y,Y+.57,7,.91,true)
    b.wall(e,0,len,.495,Y-.26,Y-.16,6,1.)
    if(front){
      for(const a of [0,len-.93])b.box(e,a,a+.93,-.055,.44,y,Y,4,1.02,false)
    }else{
      // Real depth at the leading edge. Fine textile mesh and glazing are
      // filtered in the shader as the bridge recedes to a few pixels.
      for(let t=1;t<14;t++){
        const v=y+(Y-y)*t/14
        b.box(e,0,len,-.03,.24,v-.072,v+.072,4,.90,false,true)
      }
      for(let k=0;k<slots;k+=6){
        const x=k*len/slots
        b.box(e,x,x+.082,-.04,.27,y,Y,5,.86,false)
      }
    }
  }
}
function curtain(u,air){
  return new T.ShaderMaterial({side:T.DoubleSide,uniforms:u,vertexShader:skinVertex,
    fragmentShader:air+skinFunctions+`
    void main(){
      float k=detail.x,lit=detail.y,seed=detail.z;
      vec3 c;
      if(k<=3.){
        vec2 n=vec2(cos(detail.w),sin(detail.w));
        vec3 eye=normalize(cameraPosition-P);
        vec2 cell=floor(grid),q=fract(grid),w=fwidth(grid);
        float fade=1.-smoothstep(.32,1.13,max(w.x,w.y));
        float f=hash(cell+seed),stack=hash(vec2(cell.x,seed));
        float course=hash(vec2(floor(cell.x*.17)+seed,cell.y));
        float film=smoothstep(2.,167.,P.y);
        float turn=dot(eye.xz,vec2(n.y,-n.x));
        float fresnel=pow(max(0.,1.-abs(dot(eye.xz,n))),2.);
        float vertical=band(q.x-.046,.046,w.x);
        float bar=max(band(q.y-.03,.026,w.y),band(q.y-.69,.012,w.y));
        float frame=max(vertical,bar);
        float reflectY=smoothstep(-.3,.35,-eye.y+.28*film-.19);
        float city=sin(turn*26.+.47*seed)*.095+.055*cos(turn*57.+.8)+.04*sin(turn*108.);
        float edge=smoothstep(.02,.12,reflectY+city);
        vec3 tint=mix(vec3(.019,.052,.087),vec3(.21,.363,.51),.13+.52*film+.29*reflectY+.06*edge);
        tint*=.61+.20*stack+.19*course+.21*f+.15*city;
        tint+=vec3(.29,.35,.42)*fresnel;
        if(k==0.){
          float notch=step(.66,stack)*band(mod(grid.y,9.)-1.5,1.,w.y);
          tint*=1.-.47*notch;
          tint*=1.-.26*fade*band(q.y-.19,.135,w.y);
          frame=max(frame,.61*band(q.x-.16,.075,w.x)*step(.48,stack));
        }
        if(k==2.||k==3.)tint*=vec3(1.26,1.14,1.01);
        vec3 edgeColor=k<.5?vec3(.80,.862,.882):vec3(.345,.382,.399);
        vec3 day=mix(tint,edgeColor,mix(.135,frame,fade))*(.73*lit+.298);
        float row=hash(vec2(seed*16.3,cell.y+7.32));
        float power=smoothstep(.39,.79,course*.55+row*.37+.08*f)*(.17+.54*course);
        vec3 inside=mix(vec3(.843,.922,.989),lamp(course),.38)*power;
        inside*=(.83+.24*f)*(.527+.67*q.y+.41*band(q.y-.72,.045,w.y));
        vec3 dark=mix(vec3(.007,.018,.034),inside+vec3(.012,.025,.042),.903-.682*frame*fade);
        dark+=vec3(.042,.071,.116)*fresnel;
        dark+=vec3(.081,.127,.168)*band(q.y-.034,.022,w.y)*fade;
        if(k==1.){
          float flute=band(fract(grid.y*8.)-.43,.195,w.y*8.);
          float screen=mix(.61,.50+flute*.34,1.-smoothstep(.32,1.22,w.y*8.));
          vec3 copper=vec3(.399,.148,.062)*(.51+.71*lit)*(.75+.37*course);
          day=mix(day*.58,copper,screen);
          dark=vec3(.087,.033,.017)+vec3(1.,.486,.173)*(.12+power)*(.59-.27*flute*fade);
        }
        if(k==2.)dark+=vec3(.37,.187,.092)*(.95-.55*frame);
        c=mix(day,dark,dusk);
      }else{
        vec3 mat=vec3(.448,.169,.066);
        if(k==5.)mat=vec3(.151,.064,.034);
        if(k==6.)mat=vec3(.675,.331,.149);
        if(k==7.)mat=vec3(.43,.442,.439);
        if(k==8.)mat=vec3(.113,.153,.179);
        if(k==9.)mat=vec3(.695,.742,.793);
        if(k==10.)mat=vec3(.047,.054,.062);
        vec3 night=mat*(k==6.?vec3(3.3,2.,1.):k==4.?vec3(.41,.35,.24):vec3(.05,.082,.153));
        c=mix(mat*lit,night,dusk);
      }
      gl_FragColor=vec4(aerial(c),.36);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`})
}
export function waterfront(data,u,air,grade){
  const b=batch()
  for(let i=0;i<2;i++)tower(b,data[i],i,grade)
  for(let i=0;i<4;i++)link(b,data[i+2],i,grade)
  return b.mesh(curtain(u,air),'Waterfront')
}
