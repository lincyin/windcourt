// Soft seating studies, in millimetres. Each cover is cut around a set
// of profiles from the underside to the centre of the compressed seat.
// Angle zero faces the user. No geometry is built until a design is used.
import {Vector3,Float32BufferAttribute} from 'three'
const {sin,cos,PI,exp,abs,pow}=Math,tau=2*PI
const sq=x=>x*x,bell=(x,c,w)=>exp(-sq((x-c)/w))
function spline(rows,t){
  const i=Math.min(Math.floor(t),rows.length-2),v=t-i
  const a=rows[Math.max(i-1,0)],b=rows[i],c=rows[i+1],d=rows[Math.min(i+2,rows.length-1)]
  return b.map((q,k)=>q+.5*v*(c[k]-a[k]+v*(2*a[k]-5*q+4*c[k]-d[k]+v*(3*(q-c[k])+d[k]-a[k]))))
}
function skin(rows,form,exponent=2){
  return (a,t)=>{
    const u=sin(a),v=cos(a),k=pow(pow(abs(u),exponent)+pow(abs(v),exponent),-1/exponent)
    const [w,d,y,z,h=0]=spline(rows,t)
    const p=new Vector3(w*u*k,y,z-d*v*k)
    if(w||d)form(p,a,t,u,v,h)
    return p
  }
}
const line=(count,pt)=>Array.from({length:count+1},(_,j)=>pt(j/count))
export function beanbags({finish,patch}){
  function fabric(b,m,point,start,end,around=96,steps=4,cap=end,shade=()=>1){
    // Follow the sewn cover. Projecting the whole chair through a single
    // plane pinches the yarn into concentric arcs at the sides. Instead,
    // unwrap the perimeter and measure length along each vertical strip.
    const columns=around+1,size={rib:151,knit:177,tweed:265,grain:156,slub:200,weave:225}[m.userData.swatch]
    const repeat=m.userData.swatch==='rib'?12:Math.round(2210/size)
    const last=new Vector3(),cur=new Vector3()
    const seam=[]
    function panel(from,to,flat){
      const count=(to-from)*steps
      if(!count)return
      const g=patch(around,count,(u,v)=>point(PI+u*tau,from+(to-from)*v))
      const {position:pos,normal,uv}=g.attributes,color=[]
      const span=new Float32Array(columns)
      for(let i=0;i<=count;i++){
        const row=i*columns,t=from+i/steps
        last.fromBufferAttribute(normal,row).add(cur.fromBufferAttribute(normal,row+around)).normalize()
        for(const j of [row,row+around])normal.setXYZ(j,last.x,last.y,last.z)
        for(let j=0;j<=around;j++){
          const a=row+j
          cur.fromBufferAttribute(pos,a)
          if(flat)uv.setXY(a,cur.x/size,cur.z/size)
          else{
            if(i)span[j]+=cur.distanceTo(last.fromBufferAttribute(pos,a-columns))
            uv.setXY(a,repeat*j/around,span[j]/size)
          }
          const f=(1-.39*bell(cur.y,0,60))*shade(t,PI+tau*j/around)
          color.push(f,f,f)
          if(!flat&&i===count&&cap<end)seam.push(new Vector3().fromBufferAttribute(normal,a))
          if(flat&&i===0&&seam[j]){
            last.fromBufferAttribute(normal,a).add(seam[j]).normalize()
            normal.setXYZ(a,last.x,last.y,last.z)
            seam[j].copy(last)
          }
        }
      }
      // All samples at a collapsed pole meet. Keep one fan and make
      // its normal continuous across the longitudinal UV seam.
      const pole=row=>point(0,row).distanceToSquared(point(PI,row))<1e-9
      const bottom=pole(from),top=pole(to)
      if(bottom||top){
        const ix=g.index.array
        g.setIndex(Array.from(ix).filter((_,i)=>
          !(bottom&&i<around*6&&i%6<3)&&!(top&&i>=ix.length-around*6&&i%6>=3)))
        for(let j=0;j<columns;j++){
          if(bottom)normal.setXYZ(j,0,-1,0)
          if(top)normal.setXYZ(count*columns+j,0,1,0)
        }
      }
      g.setAttribute('color',new Float32BufferAttribute(color,3))
      g.userData.tailored=true
      return g
    }
    const sides=panel(start,cap,false),top=panel(cap,end,true)
    m.vertexColors=true
    if(sides){
      const a=sides.attributes.normal
      seam.forEach((n,i)=>a.setXYZ(a.count-columns+i,n.x,n.y,n.z))
      b.put(sides,m)
    }
    if(top)b.put(top,m)
  }
  function welt(b,m,point,row,r=1.6,count=96){
    b.curve(m,line(count,u=>point(tau*u,row)).slice(0,-1),r,count,true,6)
  }
  function Puuf(b){
    const rib=finish(0xc7beac,.92,'rib'),knit=finish(0xc9c0ae,.92,'knit'),edge=finish(0xaca391,.87)
    const face=skin([
      [0,0,1,0],[201,200,2,0],[279,274,10,0],[321,317,43,0],
      [346,343,120,0],[344,342,208,0],[325,320,264,0],[292,285,298,0],
      [224,220,325,0],[130,121,342,0],[48,41,348,0],[0,0,348,0]
    ],(p,a,t,u,v)=>{
      const k=sin(PI*t/11)
      const pull=(2.8*sin(6*a+t*.37)+1.1*cos(12*a-t*.51)+2*sin(21*a+v*3.1))*k
      const pinch=bell(t,3,.95)*4.6*pow(.5+.5*cos(a*19+t*.3),5)
      p.x+=u*(pull-pinch)
      p.z-=v*(pull-pinch)
      p.y+=k*(2.2*cos(5*a+.18*t)+1.9*sin(9*a+.33*t))
    })
    fabric(b,rib,face,0,7)
    fabric(b,knit,face,7,11,96,4,7)
    welt(b,edge,face,7,1.8)
  }
  function Sacco(b){
    const leather=finish(0x99674d,.51,'grain'),cord=finish(0x875035,.6)
    const face=skin([
      [0,0,3,0,0],[195,188,2,0,0],[267,260,11,0,0],[314,305,54,0,0],
      [337,335,149,0,15],[328,325,218,1,122],[286,295,254,3,248],
      [255,255,267,2,338],[228,200,248,-10,373],[202,164,205,-34,320],
      [155,115,170,-55,181],[100,76,156,-74,72],[47,37,149,-76,11],[0,0,148,-76,0]
    ],(p,a,t,u,v,h)=>{
      const back=(1-v)*.5,high=pow(back,2.42),k=sin(t*PI/13)
      const shoulder=bell(t,8,2)*high
      p.y+=h*high+bell(t,8,1.3)*high*(14*bell(abs(u),.34,.15)-4*bell(u,0,.18))
      p.x*=1-.18*shoulder
      p.x+=11*shoulder+9*high*bell(t,6,2)
      p.z-=48*shoulder
      // Fan shaped compressions where the front panel is drawn inward.
      const f=bell(t,9,2.7)*sin(PI*t/13)
      const fold=sin(9*a+t*.74)+.68*sin(17*a+t*.46)+.31*cos(28*a+1.3*t)
      const gather=bell(t,5,2.4)*pow(.5+.5*cos(13*a+.64*t),4)
      p.y+=f*(6.2*fold-14*bell(u,.47,.11))+k*2.4*sin(8*a)
      const drift=k*(6.1*sin(5*a+.43*t)+2.5*cos(8*a-.44*t)-6*gather)+f*4.7*fold
      p.x+=drift*u
      p.z-=drift*v
    },2.38)
    fabric(b,leather,face,0,13,112,5,11,t=>1-.22*bell(t,12,2.5))
    for(const side of [-1,1]){
      const seam=t=>face(side*(.72+.106*t+.045*sin(t*.86)),t)
      b.curve(cord,line(44,s=>seam(1.8+s*10.8)),1.34,60,false,6)
    }
    b.curve(cord,line(44,u=>face(PI,1+u*12)),1.42,55,false,6)
    welt(b,cord,face,2,1.56)
  }
  function Luxe(b){
    const boucle=finish(0x8a867d,.89,'slub'),edge=finish(0x484842,.84)
    const face=skin([
      [0,0,1,0,0],[232,235,2,-12,0],[332,360,28,-6,0],
      [372,413,104,2,9],[363,412,187,4,83],[330,384,244,8,216],
      [299,352,265,9,354],[265,312,263,3,469],[236,266,241,-5,540],
      [201,224,216,-10,576],[170,180,184,-25,539],[140,131,166,-55,382],
      [100,81,164,-68,174],[45,38,161,-70,31],[0,0,158,-70,0]
    ],(p,a,t,u,v,h)=>{
      const arch=pow((1-v)*.5,2.77)
      const k=sin(t/14*PI),draw=bell(t,8.8,2.55)*arch
      p.x*=1-.37*draw
      p.y+=h*arch+k*(3.6*sin(a*7+.72*t)+2.4*cos(a*4-.68*t))
      p.z+=draw*16
      const pinch=bell(t,6,3)*(4*sin(8*a+t*.33)+3.5*cos(15*a-t*.56))
      const crease=bell(t,10,2.4)*sin(11*a-.57*t)*k*.57
      p.y+=crease*5
      p.x+=k*u*pinch
      p.z-=k*v*pinch+10*crease
    },2.36)
    fabric(b,boucle,face,0,14,96,4,12,t=>1-.16*bell(t,12,2.6))
    for(const side of [-1,1]){
      b.curve(edge,line(46,s=>face(side*(.84+.19*s+1.88*pow(s,2)),1.75+7.4*s)),1.75,72,false,6)
    }
    welt(b,edge,face,2,1.52)
  }
  function Canvas(b){
    const canvas=finish(0x355159,.89,'weave'),trim=finish(0x233c42,.77)
    const thread=finish(0xc3ae87,.81),leather=finish(0x956348,.6,'grain')
    const face=skin([
      [0,0,2,0,0],[226,304,1,0,0],[324,394,13,-2,0],[375,439,55,-3,0],
      [394,459,146,-6,14],[394,458,232,-6,132],[388,451,311,0,260],
      [370,425,336,-1,343],[335,370,332,-12,337],[289,311,316,-30,292],
      [246,245,289,-56,187],[185,170,270,-81,55],[99,87,259,-84,6],[0,0,258,-85,0]
    ],(p,a,t,u,v,h)=>{
      const k=sin(PI*t/13),arch=pow((1-v)*.5,3.4)
      p.y+=arch*h-k*(38*bell(v,.04,.46)*bell(t,7,2.4))
      p.z+=k*arch*(11*cos(a*3+.76*t)-12)
      p.x*=1-.18*arch*k
      p.x+=k*u*(4*cos(a*7-t*.68)+3.3*sin(12*a+t))
      p.y+=k*(2.9*cos(a*6+.41*t)+2.2*sin(11*a-.56*t))
    },3.58)
    fabric(b,canvas,face,0,13,104,4,10,t=>1-.15*bell(t,11,1.9))
    welt(b,trim,face,2,2.2)
    // Two interlaced stitches over each cut edge, sharing one draw call.
    function stitch(path,count){
      for(const j of [-1,1]){
        const pts=line(count*2,v=>path(v,j*(Math.round(v*count*2)%2?1:-1)))
        b.curve(thread,pts,1.65,count*3,false,4)
      }
    }
    stitch((s,edge)=>face(s*tau,7+edge*.14),86)
    for(const side of [-1,1]){
      stitch((s,edge)=>face(side*(2.27+.03*sin(s*PI)+edge*.016),2+s*5),24)
    }
    const anchors=[-1,1].map(side=>face(PI+side*.48,5.64))
    for(const p of anchors){
      b.rod(leather,p.clone().add(new Vector3(0,0,-10)),p.clone().add(new Vector3(0,0,8)),27,25,24)
      b.rod(trim,p,p.clone().add(new Vector3(0,0,11)),14,13,20)
    }
    b.curve(thread,line(24,s=>{
      const p=anchors[0].clone().lerp(anchors[1],s)
      p.y-=57*sin(s*PI);p.z+=94*pow(sin(s*PI),.61)
      return p
    }),10.5,40)
    const label=face(-1.02,5.5)
    b.box(leather,label.toArray(),51,23,7,3,[0,.86,0])
  }
  function Butterfly(b){
    const tweed=finish(0xb7aa9c,.92,'tweed'),weltTone=finish(0xa08b7c,.91,'weave'),tag=finish(0x403f41)
    const face=skin([
      [0,0,1,0,0],[213,208,1,0,0],[313,318,9,0,0],
      [375,379,42,0,0],[396,394,169,0,5],[397,395,291,0,48],
      [396,393,345,0,157],[394,394,382,0,336],[378,385,399,1,485],
      [349,364,402,3,548],[310,322,393,2,531],[274,287,365,1,431],
      [246,257,337,-14,258],[224,227,332,-27,74],[168,166,314,-52,5],
      [74,69,303,-61,0],[0,0,303,-61,0]
    ],(p,a,t,u,v,h)=>{
      const k=sin(t*PI/16)
      const back=(1-v)/2,around=pow(back,1.21)
      p.y+=h*around
      const channels=14*(a-PI)+.15*sin(t*1.4)
      const pinch=pow(.5+.5*cos(channels),4)
      const inner=bell(t,11,2.2)*Math.min(1,back*4)
      const ridges=bell(t,9,1.24)*Math.min(1,back*4)
      const sag=pinch*inner*25+6*bell(t,13,1.6)
      const edge=bell(t,6.7,.37)*around*14
      const slack=k*(1.9*cos(a*7+t*.52)+2.1*sin(a*11-.41*t)+2.4*sin(a*16+.75*t))
      p.x+=u*(sag-edge+slack)
      p.z-=v*(sag-edge+slack)
      p.y+=slack*.75-pinch*ridges*14
    },2.48)
    fabric(b,tweed,face,0,16,140,4,13,(t,a)=>
      1-.42*bell(t,13,1.38)-.167*bell(t,10.85,2.5)*pow(.5+.5*cos(14*(a-PI)+.15*sin(t*1.4)),4)*Math.min(1,2*(1-cos(a))))
    welt(b,weltTone,face,2,1.95,120)
    welt(b,weltTone,face,8.2,1.44,132)
    // A quilted seat with an indented perimeter and four recessed tufts.
    b.pad(finish(0xbdb0a2,.93,'tweed'),[0,361,-62],622,127,569,{t:.66,b:.71,detail:78,puff:.61,fold:(p,x,z,k,e)=>{
      if(e<=0)return
      const a=abs(x)-.41,c=abs(z)-.43
      p.y-=(30*exp(-20*(a*a+c*c))+5.4*(exp(-88*a*a)+exp(-74*c*c)))*sin(e)
      p.y+=sin(e)*2*cos(18*x-2.5*z)
    }})
    const tab=face(-1.35,7.27)
    b.box(tag,tab.toArray(),10,71,26,4,[.11,-.18,.04])
  }
  return {Puuf,Sacco,Canvas,Luxe,Butterfly}
}
