import * as T from 'three'

const {sin,cos,PI,sqrt,hypot,min,max}=Math
const tau=PI*2
function sequence(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
// Four original leaf distributions in one local, mipmapped atlas. No remote
// textures and no alpha-sorted sprites. The cards stay attached to the twigs.
function foliage(compact){
  const rand=sequence(9631)
  const canvas=document.createElement('canvas')
  const size=compact?384:512
  canvas.width=canvas.height=size*2
  const c=canvas.getContext('2d')
  c.scale(size/512,size/512)
  const tones=Array.from({length:32},(_,i)=>{
    const k=54+i*6
    return 'rgb('+k+','+k+','+k+')'
  })
  const gray=v=>tones[max(0,min(31,v|0))]
  function leaf(x,y,a,w,h,v){
    c.fillStyle=gray(v);c.beginPath()
    c.ellipse(x,y,w,h,a,0,tau);c.fill()
  }
  function twig(x,y,X,Y,r,v){
    c.strokeStyle=gray(v);c.lineWidth=r;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()
  }
  for(let tile=0;tile<3;tile++){
    c.save();c.translate((tile%2)*512,Math.floor(tile/2)*512)
    c.beginPath();c.rect(5,5,502,502);c.clip()
    const branches=tile===2?24:17
    for(let k=0;k<branches;k++){
      const a=2.4*k+rand()*.32
      const r=175+rand()*40
      const x=256+cos(a)*r,y=256+sin(a)*r
      twig(256,256,x,y,4.2,5)
      for(let j=0;j<9;j++){
        const t=.19+j*.087,dx=256+(x-256)*t,dy=256+(y-256)*t
        const turn=a+(j%2?1:-1)*(.5+rand()*.81)
        const reach=(35+rand()*39)*(1.37-.81*t)
        const u=dx+cos(turn)*reach,v=dy+sin(turn)*reach
        twig(dx,dy,u,v,1.75,9)
        const lit=rand()*12+(1-v/512)*6
        const count=tile===2?13:9
        for(let f=0;f<count;f++){
          const q=f/count
          const angle=turn+(f%2?1:-1)*(.48+rand()*1.04)
          const long=(tile===1?14:tile===2?8.5:12)*(.63+.78*rand())
          const wide=long*(tile===1?.29:tile===2?.69:.49)
          leaf(dx+(u-dx)*q+cos(angle)*long,dy+(v-dy)*q+sin(angle)*long,angle,long,wide,lit+q*6+rand()*11)
        }
      }
    }
    for(let i=0;i<420;i++){
      const a=rand()*tau,r=sqrt(rand())*139
      leaf(256+cos(a)*r,256+sin(a)*r,rand()*tau,6+rand()*10,3+rand()*5,8+rand()*21)
    }
    c.restore()
  }
  // Individually curved palm pinnae. The bottom edge of each tile is its
  // attachment point. The spine continues along a bent strip of geometry.
  c.save();c.translate(512,512)
  c.beginPath();c.rect(4,4,504,504);c.clip()
  for(let j=0;j<42;j++){
    const v=(j+.7)/43,y=473-447*v
    const width=216*(.68+.32*sin(PI*v))*(1-v**3.7)
    for(const dir of [-1,1]){
      const d=width*(.78+.22*rand())*dir,w=2.84+rand()*6.32
      const tip=y-11-(1-v)*(.225+.381*rand())*Math.abs(d)
      c.fillStyle=gray(10+rand()*19+dir*2)
      c.beginPath();c.moveTo(255,y+w)
      c.quadraticCurveTo(256+.51*d,y-7,256+d,tip)
      c.quadraticCurveTo(256+.44*d,y-12-w,256,y-w*.57)
      c.closePath();c.fill()
    }
  }
  c.fillStyle=gray(27);c.beginPath();c.moveTo(248,508);c.lineTo(255,6);c.lineTo(258,5);c.lineTo(265,508);c.closePath();c.fill();c.restore()
  const map=new T.CanvasTexture(canvas)
  map.flipY=false;map.anisotropy=2;map.premultiplyAlpha=true
  return map
}

const bark=[.185,.139,.094],palmBark=[.286,.245,.188]
const green=[[.056,.126,.041],[.077,.153,.042],[.119,.182,.051],[.049,.139,.059],[.101,.184,.076],[.076,.131,.037]]
const brown=[.139,.098,.052]
const up=new T.Vector3(0,1,0),V=T.Vector3
const along=(p,a,r,h)=>[p[0]+cos(a)*r,p[1]+h,p[2]+sin(a)*r]
const step=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t]
function buffer(){
  const xyz=[],tint=[],tex=[],indices=[],origin=[]
  let cx=0,cz=0,mask=0
  function root(x,z,near){cx=x;cz=z;mask=near?1:0}
  function vertex(p,color,lit,tile=-1,u=0,v=0){
    xyz.push(...p)
    for(let j=0;j<3;j++)tint.push(min(255,max(0,Math.round(color[j]*lit*255))))
    tex.push(tile<0?0:((tile%2)+.012+.976*u)*.5,tile<0?0:((tile>>1)+.012+.976*v)*.5,tile)
    origin.push(cx,cz,mask)
    return xyz.length/3-1
  }
  function tri(i,j,k){indices.push(i,j,k)}
  function quad(i,j,k,m){indices.push(i,j,k,i,k,m)}
  function pipe(p,q,r,R,n,color,lit=1,tile=-1){
    const d=new V(q[0]-p[0],q[1]-p[1],q[2]-p[2]).normalize()
    const v=new V().crossVectors(d,Math.abs(d.y)>.985?new V(1,0,0):up).normalize()
    const u=new V().crossVectors(v,d)
    const start=xyz.length/3
    for(let i=0;i<n;i++){
      const a=tau*i/n
      const x=v.x*cos(a)+u.x*sin(a),z=v.z*cos(a)+u.z*sin(a),y=v.y*cos(a)+u.y*sin(a)
      const l=lit*(.57+.63*max(0,.64*x-.5*z+.57*y))
      vertex([p[0]+r*x,p[1]+r*y,p[2]+r*z],color,l*.81,tile)
      vertex([q[0]+R*x,q[1]+R*y,q[2]+R*z],color,l,tile)
      const j=start+i*2,k=start+((i+1)%n)*2
      quad(j,j+1,k+1,k)
    }
  }
  function mesh(mat,name){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('color',new T.Uint8BufferAttribute(tint,3,true))
    g.setAttribute('card',new T.Float32BufferAttribute(tex,3))
    g.setAttribute('root',new T.Float32BufferAttribute(origin,3))
    g.setIndex(indices);g.computeBoundingBox()
    const m=new T.Mesh(g,mat)
    m.name=name;m.raycast=()=>{}
    return m
  }
  return {root,vertex,tri,quad,pipe,mesh}
}
function leafMaterial(air,dusk,cut,compact,lightMap){
  return new T.ShaderMaterial({
    uniforms:{dusk,cut,lightMap,atlas:{value:foliage(compact)}},side:T.DoubleSide,vertexColors:true,
    vertexShader:`
    uniform float cut;
    attribute vec3 card,root;
    varying vec3 P,atlasAt,tint;
    void main(){
      P=position;atlasAt=card;tint=color;
      if(root.z>.5&&cut>0.){
        float side=dot(root.xy,cameraPosition.xz)/max(.01,length(cameraPosition.xz)*length(root.xy));
        float front=smoothstep(.015,.79,side);
        P.y-=cut*front*max(0.,P.y+12.4)*.558;
      }
      gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.);
    }`,
    fragmentShader:air+`
    uniform sampler2D atlas;
    varying vec3 atlasAt,tint;
    void main(){
      vec3 c=tint;
      if(atlasAt.z>-.5){
        vec4 spray=texture2D(atlas,atlasAt.xy);
        float width=length(fwidth(atlasAt.xy));
        float floorAlpha=mix(.474,.284,smoothstep(.007,.058,width));
        float fade=smoothstep(122.,246.,length(cameraPosition));
        if(spray.a<floorAlpha+.719*fade)discard;
        float leaf=spray.r/max(spray.a,.23);
        c*=.23+1.41*leaf;
      }else if(atlasAt.z< -1.5){
        float line=1.-smoothstep(.023,.055+fwidth(P.y)*2.1,abs(fract(P.y*4.7)-.5));
        c*=1.-.25*line*(1.-smoothstep(.04,.18,fwidth(P.y)));
      }
      float h=smoothstep(-12.38,2.,P.y);
      float glow=(1.-h)*(.18+.82*max(0.,cos(P.x*.74+P.z*.56)));
      vec3 dark=c*(vec3(.038,.062,.11)+vec3(.26,.148,.071)*glow)+vec3(.0015,.003,.008);
      gl_FragColor=vec4(aerial(sunlight(mix(c*(.75+.31*h),dark,dusk))),.4);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  })
}

export function nursery(air,dusk,cut,compact,base,lightMap){
  const random=sequence(5839),range=(a,b)=>a+(b-a)*random()
  const trunk=buffer(),near=buffer()
  function spray(p,a,tilt,w,h,c,light,tile){
    const A=cos(a),B=sin(a),L=cos(tilt),H=sin(tilt)
    const warp=.16*h*range(-1,1)
    const k=[]
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const x=w*u,z=h*v*L
      k.push(near.vertex([p[0]+A*x-B*z,p[1]+H*h*v+u*v*warp,p[2]+B*x+A*z],c,light*(1+.25*v*H+.14*u*A),tile,u*.5+.5,.5-.5*v))
    }
    near.quad(...k)
  }
  // Each crown has an understorey mass and intersecting, non-billboarded
  // sprays. The mass preserves the canopy shape at aerial distances.
  function tuft(p,r,h,color,l,tile,detail){
    const n=detail?6:5,phase=random()*tau
    const k=trunk.vertex([p[0],p[1]-.623*h,p[2]],color,l*.39)
    for(let i=0;i<n;i++){
      const a=phase+i*tau/n,f=.621*range(.85,1.04)
      trunk.vertex(along(p,a,r*f,range(-.27,.12)*h),color,l*(.84+.28*cos(a+.73)))
    }
    const top=trunk.vertex(along(p,phase,r*.095,.612*h),color,l*1.16)
    for(let i=0;i<n;i++){
      const j=k+1+i,m=k+1+(i+1)%n
      trunk.tri(k,j,m);trunk.tri(top,m,j)
    }
    spray(along(p,phase,0,h*.516),phase,range(.09,.43),r,r*.92,color,l*1.39,tile)
    const len=detail&&!compact?5:3
    for(let j=0;j<len;j++){
      const a=phase+j*tau/len
      spray(along(p,a,r*.39,h*.024),a+PI*.5,range(.56,1.34),r*.86,h*1.047,color,l*(.92+.28*cos(a+.73)),tile)
    }
    if(detail)for(let j=0;j<3;j++){
      const a=phase+j*2.09
      spray(along(p,a,r*.675,h*range(-.03,.62)),a+.62,range(-.21,.645),r*.46,h*.52,color,l*range(.97,1.45),tile)
    }
  }
  function broad(x,z,r,h,mask,shade){
    const p=[x,base,z],type=shade%6,c=green[type],detail=mask||hypot(x,z)<93
    const crown=type===0||type===4?.61:.72,rough=type===2?1.14:.96
    const alpha=tau*random(),joint=along(p,alpha,.075*r,h*.201),fork=along(joint,alpha+.39,.036*r,h*(crown-.42))
    const stem=along(fork,alpha+2.65,r*.118,h*.327)
    const rad=h*range(.011,.019)
    trunk.pipe(p,joint,rad*1.21,rad,6,bark,.83)
    trunk.pipe(joint,fork,rad,rad*.8,6,bark,.97)
    trunk.pipe(fork,stem,rad*.77,rad*.17,4,bark,.7)
    for(let j=0;j<3;j++){
      const q=along(p,alpha+2.094*j,rad*1.93,.024)
      near.pipe(q,step(p,joint,.167),rad*.56,rad*.52,4,brown,.82)
    }
    const count=detail?8:6
    for(let i=0;i<count;i++){
      const a=alpha+2.4*i+range(-.24,.24),u=i/(count-1),d=r*range(.52,.727)*(1-.36*u)
      const node=step(fork,stem,u*.64)
      const elbow=along(node,a-.21,d*.72,h*range(.021,.083))
      const center=along(elbow,a+.15,d*.43,h*(.059+.043*u))
      trunk.pipe(node,elbow,rad*(.55-.27*u),rad*.259,4,bark,.84)
      near.pipe(elbow,center,rad*.32,rad*.135,4,bark,.73)
      const size=r*range(.405,.612)*rough
      const l=(.82+u*.395+.23*cos(a+.7))*range(.87,1.12)
      tuft(center,size,size*range(.77,1.07),c,l,type%2,detail)
      if(detail||i%2){
        const turn=a+(i%2?1.25:-1.39)
        const q=along(elbow,turn,.29*r,h*range(.017,.095))
        near.pipe(elbow,q,rad*.203,.015,3,bark,.8)
        tuft(q,size*.69,size*.625,c,l*.93,2,false)
      }
    }
    const head=min(h*.237,r*.64)
    tuft([stem[0],base+h-head,stem[2]],r*.52,head,c,1.34,0,detail)
  }
  function phoenix(x,z,r,h,short){
    const p=[x,base,z],a=random()*tau
    const q=along(p,a,r*range(.015,.12),h*(short?.34:.853)),t=step(p,q,.91)
    const ring=step(p,q,.074),dr=short?.16:range(.155,.246)
    trunk.pipe(p,ring,dr*1.63,dr*1.08,7,palmBark,.9,-2)
    trunk.pipe(ring,t,dr*1.08,dr*.73,7,palmBark,.96,-2)
    trunk.pipe(t,q,dr*.75,dr*.942,7,green[1],.74,-2)
    const k=short?13:18,steps=compact?5:7
    for(let i=0;i<k;i++){
      const angle=i*2.4+a+range(-.101,.101),lift=i/k
      const len=r*range(.83,1.1)*(1-.59*lift**3)
      const tip=(lift*1.31-.718)*r
      const arch=r*range(.35,.54)*(1-.54*lift)
      const bend=range(-.28,.28),tone=range(.72,1.19)*(.88+.376*lift+.219*cos(angle+.76))
      const color=short?green[0]:green[i%3?3:1]
      const start=trunk.vertex(q,color,tone*.58)
      const mid=along(q,angle+.5*bend,len*.51,tip*.5+arch)
      trunk.vertex(along(mid,angle+PI*.5,r*.023,-r*.035),color,tone*.84)
      trunk.vertex(along(mid,angle-PI*.5,r*.023,-r*.02),color,tone)
      trunk.vertex(along(q,angle+bend,len,tip),color,tone*.89)
      trunk.tri(start,start+1,start+2);trunk.tri(start+1,start+2,start+3)
      let prev
      for(let j=0;j<=steps;j++){
        const f=j/steps,dir=angle+bend*f,radial=along(q,dir,len*f,tip*f+4*arch*f*(1-f)),row=[]
        for(const side of [-1,0,1]){
          const v=along(radial,dir+PI*.5,side*r*.204,-Math.abs(side)*r*(.061+.076*f))
          row.push(near.vertex(v,color,tone*(side===0?1.42:.93+side*.183),3,.5+side*.5,1-f))
        }
        if(prev)for(let b=0;b<2;b++)near.quad(prev[b],prev[b+1],row[b+1],row[b])
        prev=row
      }
    }
  }
  function plant(x,z,r,h,kind,index,mask=false){
    for(const b of [trunk,near])b.root(x,z,mask)
    if(kind===0)broad(x,z,r,h,mask,index)
    if(kind===1||kind===3)phoenix(x,z,r,h,kind===3)
    if(kind===2){
      const c=green[(index*5+2)%6]
      const p=[x,base+h*.51,z]
      trunk.pipe([x,base,z],p,.072,.041,4,brown)
      tuft(p,r,h*.53,c,.91,2,false)
      for(let j=0;j<3;j++)tuft(along(p,x+j*2.09,r*.48,-h*.09),r*.64,h*.348,c,range(.83,1.09),2,false)
    }
  }
  function finish(){
    const mat=leafMaterial(air,dusk,cut,compact,lightMap)
    return [trunk.mesh(mat,'Groves'),near.mesh(mat,'Leaf sprays')]
  }
  return {plant,finish}
}
