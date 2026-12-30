import {at,beam,cooling,form,line,oval,pairs,rng,span,tau} from './fabric.mjs'
import {edges,light,point} from './massing.js'

const {sin,cos,min,max,round,atan2,PI,hypot}=Math
const inset=(p,dx,dz,scale)=>p.map((v,i)=>v*scale+(i%2?dz:dx)*(1-scale))

// Align frames with the outside of each mapped facade. Each continuous
// window run has a common azimuth, even on the folds of a curtain wall.
function facing(b,e,id){
 b.identify(id,atan2(e.nz,e.nx))
}
function course(b,e,y,depth,height,kind){
 b.box(e,0,e.len,-.083,depth,y,y+height,kind,.96,false,true)
}
function glazed(b,p,y,Y,k,storeys,seed,detail,step=1.65){
 const ring=span(b,p,y,Y,k,8,storeys,seed,step)
 if(!detail)return ring
 for(const [i,e] of ring.entries()){
   facing(b,e,seed+i)
   b.box(e,0,.28,-.08,.22,y,Y,9,.94)
   const w=e.len/max(1,round(e.len/step))
   for(let t=w;t<e.len-.15;t+=w){
     b.box(e,t-.033,t+.033,-.05,.143,y,Y,16,.77,false)
   }
   const size=(Y-y)/storeys
   for(let j=1;j<storeys;j++){
     const gap=j%12===0
     course(b,e,y+j*size-.134,gap?.41:.127,gap?.39:.114,gap?16:8)
   }
   course(b,e,Y-.23,.32,.29,16)
 }
 return ring
}

// The two glazed halves meet along a shallow ridge. The offset service
// core has an open cross-braced slot between the two enclosures.
export function hanking(rows,grade,near){
 const {b,v,slab,wall,rod,tree,p,rect,bed,e}=form([-1849.55,-304.1],grade,near,.043-6.97*PI/180)
 const shell=rows[0][3],base=rows[2][3]
 const entrances=wall(base,0,6.8,3,8,1,302,2.35)
 const ring=glazed(b,shell,grade+6.8,grade+340.45,24,65,219,near,1.57)
 const y=grade+340.45
 // A tilted cap above the occupied floors.
 const h=[348.5,358.9,356.4,353.3,352.6,349.9,347.4,347.9]
 const deck=[]
 for(const [j,f] of ring.entries()){
   facing(b,f,702+j)
   const a=grade+h[j],c=grade+h[(j+1)%ring.length]
   const A=at(f,0,0,a),C=at(f,f.len,0,c)
   b.quad(at(f,0,0,y),at(f,f.len,0,y),C,A,24,light(f.nx,f.nz),round(f.len/1.56),3.45)
   deck.push(A)
   if(!near)continue
   beam(b,A,C,.52,9)
   beam(b,at(f,0,.12,a-.28),at(f,f.len,.12,c-.28),.145,19)
   const sections=max(1,round(f.len/1.56))
   for(let n=0;n<sections;n++){
     const r=n/sections
     beam(b,at(f,r*f.len,.083,y),at(f,r*f.len,.083,a*(1-r)+c*r),.145,16)
   }
   if(j===2||j===6){
     for(let m=0;m<6;m++)b.wall(f,.28,f.len-.28,.093,y+.57+m*.91,y+.95+m*.91,10,.84)
   }
 }
 for(let j=0;j<deck.length;j++)b.patch([deck[j],deck[(j+1)%deck.length],v(0,1,351.2)],[[0,1,2]],8,.91)
 const core=rect(2.05,30.44,40.45,17.87)
 for(const [i,f] of wall(core,6.8,345.85,25,7,68,144,1.24).entries()){
   if(!near)continue
   b.box(f,0,.31,-.1,.26,grade+7,grade+345.8,9)
   for(let s=3.3;s<f.len;s+=4.4){
     b.wall(f,s-.42,s+.42,.08,grade+10,grade+341,10,.77)
     b.box(f,s-.48,s-.37,-.06,.129,grade+10,grade+342,7)
   }
   for(let j=1;j<18;j++){
     const t=grade+9+j*18.35
     course(b,f,t,.26,.27,8)
   }
   course(b,f,grade+344.17,.23,.13,18)
 }
 for(let j=0;j<17;j++){
   const Y=8.6+j*19.48
   slab(1.6,19.2,35.25,5.32,Y,Y+1.16,8)
   if(near){
     slab(1.6,19.2,35.23,5.29,Y+1.18,Y+4.77,10)
     for(let n=1;n<4;n++){
       const t=Y+4.87*n
       slab(1.7,19.2,35.71,5.27,t,t+.39,16)
       slab(1.7,19.2,35.91,5.26,t+.14,t+.269,18)
     }
     for(const x of [-16.13,19.5]){
       rod([x,16.31,Y+.15],[x,21.94,Y+10.31],.82,9)
       rod([x,21.94,Y+.15],[x,16.31,Y+10.31],.82,9)
       rod([x,16.31,Y+9.93],[x,21.94,Y+19.54],.82,9)
       rod([x,21.94,Y+9.93],[x,16.31,Y+19.54],.82,9)
     }
   }
 }
 const court=p([-76,-17],[-35,-17],[-34,29],[-75,35])
 wall(court,6.8,15.85,39,16,2,43,2.32)
 // Recessed retail atrium with a folded triangular lantern.
 const apices=[[-76,-17,16],[-35,-17,16],[-34,29,16],[-75,35,16]]
 const apex=[-44,-.55,56.4]
 for(let i=0;i<apices.length;i++){
   const a=apices[i],c=apices[(i+1)%4]
   const mix=(x,y,v)=>x.map((k,j)=>k*(1-v)+y[j]*v)
   b.identify(i+500)
   b.patch([v(...a),v(...c),v(...apex)],[[0,1,2]],27,.73+i*.057,[[0,0],[20,0],[15,11]])
   if(!near)continue
   rod(a,apex,.65,16);rod(a,c,.43,9)
   for(let j=1;j<19;j++)rod(mix(a,c,j/19),apex,.154,16)
   for(let j=1;j<12;j++)rod(mix(a,apex,j/12),mix(c,apex,j/12),.17,16)
 }
 if(near){
   for(const f of entrances){
     course(b,f,grade+6.55,.56,.39,9)
     course(b,f,grade+5.83,.46,.148,18)
     for(let i=1;i<f.len-1;i+=2.56)b.box(f,i-.07,i+.071,-.066,.16,grade+.05,grade+6.53,16,.81)
   }
   for(let x=-13;x<16;x+=7)cooling(b,e,x,31,grade+345.9)
   slab(0,-19.98,46,6.1,5.9,6.27,8,1,true)
   for(let j=0;j<10;j++){
     slab(0,-23.1-j*.455,41,.48,-.07,.58-.058*j,9)
     if(j%3===0)slab(0,-23.35-j*.455,40,.056,.536-.058*j,.575-.058*j,18)
   }
   for(let j=0;j<18;j++)tree(-74+6.7*j,-30.8+.96*sin(j*2),5.8+2.67*cos(j*.84))
   for(const x of [30,-30]){
     slab(x,-23.39,7.16,5,.14,.67,8)
     slab(x,-23.29,6.81,4.66,.68,1.,41)
     tree(x,-22.6,6.16,.87)
   }
   bed(rect(-15,-22.5,126,14),.072,36)
   for(const x of [-17,21])rod([x,36,345.8],[x,36,346.25],.39,17,6)
   const f=ring[0]
   for(const x of [.35,1.6,2.64]){
     const h=grade+339.6+x
     b.wall(f,f.len-8.6+x,f.len-7.66+x,.25,h-2.32,h+2.43,17)
   }
 }
 return b.mesh(null,'Hanking Center')
}


// Silver tessellated shell on a recessed, glazed plinth. Its east end
// flattens into the stage house. The western end overhangs the foyer.
export function poly(rows,grade,near){
 const {b,v,p,slab,tree,wall,rod,bed,rect,circle}=form([763,-847],grade,near,-6.97*PI/180)
 const [shell,shopping]=rows
 const width=shell[1],base=11.5
 const around=near?128:36,up=near?48:10
 function skin(angle,lat){
   const r=cos(lat),x=60.8*cos(angle)*r
   const z=38.9*sin(angle)*r*(1.-.117*cos(angle))
   const s=max(0,x-34)
   return [x-.0067*s*s+1.4-3.4*sin(lat)+z*.097,z-.034*x+.91,base+(width-base)*sin(lat)]
 }
 const pts=[],uv=[],faces=[]
 const floor=Math.asin((.57-base)/(width-base))
 for(let h=0;h<up;h++){
   const phi=floor+(PI/2-floor)*h/up
   for(let i=0;i<=around;i++){
     const r=i/around
     const k=pts.length
     pts.push(v(...skin(tau*r,phi)))
     uv.push([r*108,(phi-floor)*17.3])
     if(h&&i)faces.push([k-around-2,k-around-1,k],[k-around-2,k,k-1])
   }
 }
 for(let j=0;j<around;j++){
   const k=(up-1)*(around+1)+j
   faces.push([k,k+1,pts.length])
   pts.push(v(...skin(0,PI/2)));uv.push([(j+.5)*108/around,(PI/2-floor)*17.3])
 }
 b.patch(pts,faces,22,1,uv)
 wall(circle(2,.8,53.75,35,around),0,.6,10,8,1,147)
 const shops=shopping[3]
 const frontage=wall(shops,0,24.16,39,7,4,75,2.21)
 wall(shops,24.16,25.03,9,36,1,9)
 // Cantilevered lobby over six low rows of steps.
 const entry=p([-57.5,-17.9],[-57.5,13.6],[-40,14],[-40,-19.2])
 const doorway=wall(entry,.12,8.46,3,16,2,69,2.01)
 slab(-55,-2.35,12.08,34.44,8.47,8.86,9,1,true)
 for(let i=0;i<7;i++)slab(-58.11-.59*i,-1,1.05,35+i*.49,.3,.3+.23*(7-i),7)
 if(near){
   for(const f of doorway){
     for(let j=.31;j<f.len;j+=1.97)b.box(f,j-.07,j+.07,-.08,.26,grade+.5,grade+8.43,16)
   }
   for(const f of frontage){
     course(b,f,grade+23.1,.72,.92,9)
     course(b,f,grade+22.85,.36,.18,18)
     if(f.len<18)continue
     for(let j=0;j<3;j++)course(b,f,grade+6.1+5.86*j,1.04,.62,7)
     for(let j=1.4;j<f.len-1;j+=3.38){
       b.box(f,j-.16,j+.16,-.05,.34,grade+6,grade+22.81,9)
       if(j%11<2.9)b.box(f,j-.41,j+.41,-.04,1.11,grade,grade+6.22,7)
     }
     for(let j=7;j<f.len-13;j+=22){
       b.box(f,j-3.4,j+6.2,-.11,.83,grade+9.51,grade+19.53,8)
       b.wall(f,j-3.05,j+5.85,.87,grade+9.93,grade+19.21,31,.9)
     }
   }
   for(let j=0;j<14;j++){
     slab(-158+j*14,83,9.1,19,25.1,26.5,7)
     slab(-158+j*14,83,8.4,18.34,26.51,26.88,8)
     for(const z of [77,83,89])bed(circle(-158+j*14,z,2.,2.,12),26.93,10)
   }
   bed(rect(-11,1.5,164,107),.082,36)
   for(let i=0;i<8;i++){
     const s=.2+.61*i
     slab(4,-39.7-s,77+i*.84,.65,.08,.14+.112*(8-i),9)
     if(i===2||i===6)slab(4,-40.04-s,75,.064,.1+.112*(8-i),.142+.112*(8-i),18)
   }
   for(let j=0;j<10;j++){
     const x=-34.6+7.38*j
     const a=Math.atan2(-1.,(x-.2)/60.8)
     const ref=skin(a,-.12)
     const z=ref[1]
     const end=[x-1.17,z-1.1,10.7]
     rod([x,z-2.14,1.31],end,.318,16,5)
     rod([x,z+.2,1.31],end,.218,16,5)
   }
   for(let j=0;j<16;j++){
     const x=-59+7.8*j,z=-48.4+1.2*cos(j*.67)
     const h=4.28+1.91*(1+sin(j*7.9))
     bed(circle(x,z,2.17,2.17,9),.121,8)
     tree(x,z,h)
     rod([x+.7,z,0],[x+.7,z,.85],.29,16)
     rod([x+.7,z,.85],[x+.7,z,.99],.325,18)
   }
   for(let i=0;i<15;i++)tree(67.4,-45+i*6.33,5.1+1.53*sin(i))
   for(const s of [-1,1]){
     slab(-63.1,s*27,4.37,14.02,.13,.59,7)
     slab(-63.1,s*27,4.12,13.71,.59,.84,41)
     for(let i=0;i<3;i++)tree(-63.1,s*(22.55+i*4.37),5.2+.33*i,.73)
   }
   for(let j=0;j<12;j++){
     const x=53-9.52*j
     slab(x,49.7,7.26,1.15,.11,.63,7)
     slab(x,49.7,7.23,1.13,.63,.72,4)
     tree(x,52.1,5.42+1.32*sin(j))
   }
 }
 return b.mesh(null,'Shenzhen Poly Theatre')
}


// Coastal City's office blocks follow the separate cadastral footprints.
// The retail bridge and sheltered walk share an upper pedestrian deck.
export function coastal(rows,grade,near){
 const {b,e,tree,rod,slab,wall,p,bed,rect}=form([666,-601],grade,near,-6.97*PI/180)
 const podium=[rows[1],rows[3],rows[5],rows[6],rows[7]]
 for(const [j,[lo,top,n,coords]] of podium.entries()){
   const Y=top||16
   const upper=j===4
   const ring=wall(coords,lo,Y-.68,upper?26:3,7,n,41+j*32,2.15,lo>0)
   wall(coords,Y-.68,Y,9,36,1,j+17)
   if(!near)continue
   for(const [i,f] of ring.entries()){
     if(f.len<2)continue
     course(b,f,grade+Y-.97,.48,.25,18)
     if(f.len<5.8)continue
     const step=(Y-lo)/n
     if(!upper||f.len>57){
       for(let q=1;q<n;q++)course(b,f,grade+lo+q*step-.32,.55,.48,16)
     }
     if(upper){
       for(let k=1.2;k<f.len-1;k+=2.21)b.box(f,k-.083,k+.083,-.28,.21,grade+lo+.4,grade+Y-1.1,7,.88,false)
     }
     if(f.len<16)continue
     if(!upper&&lo<1){
       for(let k=2.7;k<f.len-2.3;k+=5.47)b.box(f,k-.214,k+.214,-.1,.55,grade,grade+min(6.24,Y-.5),9)
     }
   }
 }
 // Folded west tower with two intersecting sloping parapets.
 const courseY=grade+136
 const flanks=glazed(b,rows[0][3],grade,courseY,13,32,400,near)
 for(const [i,f] of flanks.entries()){
   const tilt=p=>min(155,137.19+.213*(p[1]+639)+max(0,(p[0]-565)*.055))
   const l=grade+tilt([f.x,f.z]),r=grade+tilt([f.X,f.Z])
   const A=at(f,0,0,l),B=at(f,f.len,0,r)
   facing(b,f,400+i)
   b.quad(at(f,0,0,courseY),at(f,f.len,0,courseY),B,A,13,light(f.nx,f.nz),round(f.len/1.58),3)
   if(!near)continue
   beam(b,A,B,.37,9)
   const num=round(f.len/1.7)
   for(let j=0;j<num;j++){
     const u=j/num
     beam(b,at(f,u*f.len,.084,courseY),at(f,u*f.len,.084,l+(r-l)*u),.19,16)
   }
 }
 const sail=p([-28,102],[19,106],[37,96],[10,88],[-33,86])
 wall(sail,136,149.24,24,8,3,805,1.69)
 for(const s of [2,4]){
   const [lo,Y,n,coords]=rows[s]
   const ring=glazed(b,coords,grade+lo,grade+Y,39,n,280+s*15,near)
   if(near)for(const f of ring){
     course(b,f,grade+Y-.64,.51,.141,19)
     if(f.len>24)for(let j=7;j<f.len;j+=14.8)b.box(f,j-.57,j+.57,-.06,.39,grade+16.4,grade+Y-.5,8)
   }
 }
 bed(rect(-93,-4,220,77),5.98,36)
 slab(-86,24,201,38,5.47,5.965,7,1,true)
 // The blue corner marks the east end of the shopping concourse.
 const lantern=rect(10,-52.33,16.6,15.5)
 wall(lantern,6.07,33.8,34,8,7,143,2.7)
 slab(-9.1,-50.7,14.6,3.14,6.1,27.77,31)
 slab(-31.3,-50.7,20.24,3.14,6.1,27.77,27)
 slab(-59,-50.7,26.7,3.14,6.1,28.76,3)
 for(const x of [-74,-44])slab(x,-49.23,1.8,3.7,6.01,28.7,9)
 const concourse=[[-81,41],[-77,31],[-70,24],[-54,16],[-43,13],[-40,2],[-44,-9],[-60,-15],[-81,-18]]
 const arch=(i,t)=>{
   const [x,z]=concourse[i],a=concourse[max(0,i-1)],c=concourse[min(concourse.length-1,i+1)]
   const len=hypot(c[1]-a[1],c[0]-a[0])
   return [x+5.2*(c[1]-a[1])*cos(t)/len,z-5.2*(c[0]-a[0])*cos(t)/len,9.2+5.3*sin(t)]
 }
 const steps=near?16:6
 for(let j=0;j<concourse.length;j++){
   for(let i=0;i<steps;i++){
     const a=i*PI/steps,c=(i+1)*PI/steps
     const p0=arch(j,a),p1=arch(j,c)
     if(j){
       const p2=arch(j-1,c),p3=arch(j-1,a)
       const vert=r=>[666-r[1],r[2]+grade,-601-r[0]]
       b.quad(vert(p0),vert(p1),vert(p2),vert(p3),27,.94,1,5)
       if(near){
         rod(p0,p3,.133,9)
         for(let k=1;k<4;k++){
           const mid=(a,b)=>a.map((v,i)=>v+(b[i]-v)*k*.25)
           rod(mid(p0,p3),mid(p1,p2),.18,9)
         }
       }
     }
     if(near)rod(p0,p1,.3,9)
   }
   if(near)for(const t of [0,PI]){
     const a=arch(j,t)
     rod([a[0],a[1],5.84],a,.263,9)
   }
 }
 if(near){
   const rand=rng(955)
   for(const x of [-38,-28,-18,-8])for(const z of [92,100])cooling(b,e,x,z,grade+149.3)
   for(const x of [135,145,155,165])for(const z of [90,102])cooling(b,e,x,z,grade+100)
   for(const x of [-161,-151,-141])for(const z of [-12,0,12])cooling(b,e,x,z,grade+30)
   for(let j=0;j<18;j++)for(const s of [-1,1]){
     const x=-35+j*9.16
     const z=31+s*8.2
     slab(x,z,5.55,2.58,5.97,6.63,7)
     slab(x,z,5.29,2.4,6.64,6.95,41)
     tree(x,z,4.07+rand()*1.87,6.69)
   }
   for(let j=0;j<7;j++){
     const x=-81+10*j
     tree(x,-37.6,5.3+rand()*1.5,6)
     slab(x,-37.6,4.07,3.06,6.01,6.39,7)
     slab(x,-37.6,4.,2.96,6.39,6.78,41)
   }
   for(let j=0;j<26;j++)slab(-155+j*5.87,33,1.05,1.05,0,5.53,7)
   for(const x of [-54,15,65,108]){
     slab(x,39.8,9.19,.85,.18,5.54,35)
     for(let j=0;j<29;j++)slab(x,-9.77+.43*j,5,.48,0,.201+j*.201,7)
   }
   for(let j=0;j<12;j++){
     const x=-63+j*7.4
     slab(x,-74,5.7,16.6,30.03,30.77,8)
     slab(x,-74,5.57,16.47,30.77,31.3,27)
     slab(x,-74,5.67,.29,31.3,31.41,9)
   }
   for(const x of [-74,-44])slab(x,-47.23,.21,.28,6.3,28.33,18)
   slab(-59,-47.13,31.99,.51,28.45,28.74,18)
 }
 return b.mesh(null,'Coastal City')
}
