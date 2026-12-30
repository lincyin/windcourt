import {form,belt,beam,tau} from './fabric.mjs'
const {cos,sin,max,abs,sqrt,exp,PI,hypot}=Math
const q=(x)=>x*x
function grid(b,n,m,surface,uv,kind,lit){
 const points=[],uvs=[],tri=[]
 for(let j=0;j<=m;j++){
   for(let i=0;i<=n;i++){
     const p=surface(i/n,j/m)
     const k=points.length
     points.push(p);uvs.push(uv(p,i/n,j/m))
     if(i*j)tri.push([k-n-2,k-n-1,k],[k-n-2,k,k-1])
   }
 }
 b.patch(points,tri,kind,lit,uvs)
}

export function cocoon(rows,grade,near){
 const f=form([475.3,-1945.1],grade,near,-.132)
 const {b,v,p,slab,tree,bed,wall,rod,rect,circle}=f
 const n=near?128:36
 const holeX=149
 // A single continuous roof around the stadium opening. The arena and
 // swimming hall share the western half of the gently undulating shell.
 function shell(u,t){
   const a=tau*u,dx=cos(a),dz=u===.5||u===1?0:sin(a)
   const radius=1/sqrt(q(dx/79)+q(dz/95))
   // A broad eastern bowl narrows toward the arena. An ellipse
   // centred on the entire complex cuts through the two end stands.
   const aX=19+265*dx
   const breadth=aX>holeX?117*sqrt(max(0,1-q((aX-holeX)/135))):
           117*sqrt(max(0,1-q((aX-holeX)/395)))
   const x=t*aX+(1-t)*(holeX+radius*dx)
   const z=t*Math.sign(dz)*breadth+(1-t)*radius*dz
   const h=17+31*exp(-q((x-holeX)/134)-q(z/112))+17*exp(-q((x+98)/146)-q(z/88))
          +3.35*sin(x*.036)-3.6*q(t)+5.7*(1-t)
   return v(x,z,h)
 }
 grid(b,n,near?22:7,shell,([x,y,z])=>[(x+z)/9,(x-z)/9],33,1.)
 const footprint=[]
 for(let i=0;i<n;i++){
   const a=i/n,c=(i+1)/n
   const A=shell(a,1),B=shell(c,1),C=shell(a,0),D=shell(c,0)
   const ground=P=>[P[0],grade+.23,P[2]]
   footprint.push(A[0],A[2])
   const bottom=([x,y,z])=>[x,y-2.64,z]
   b.identify(i*.91)
   b.quad(ground(A),ground(B),B,A,39,.71,hypot(B[0]-A[0],B[2]-A[2])/2.42,5,.19)
   b.quad(C,D,bottom(D),bottom(C),8,.74)
   if(near){
     beam(b,C,D,1.64,9)
     beam(b,bottom(C),bottom(D),.78,19)
     beam(b,A,B,1.45,9)
     beam(b,A,ground(B),1.02,9)
     beam(b,B,ground(A),1.02,9)
     if(i%2===0)beam(b,bottom(C),[C[0],C[1]-3.46,C[2]],1.78,18,5)
     // The lower chord and diagonal braces are visible from the pitch.
     if(i%4===0){
       for(let m=0;m<8;m++){
         const s=shell(a,m/8),e=shell(a,(m+1)/8)
         beam(b,bottom(s),bottom(e),.74,9,3)
         beam(b,s,bottom(e),.41,16,3)
       }
     }
     if(i%8<4){
       const strip=([x,y,z],h)=>[x,y-h,z]
       beam(b,strip(C,2.1),strip(D,2.1),.83,19)
     }
     if(i%8===0&&Math.abs(A[0]-475)<88)beam(b,ground(A),A,.61,18)

   }
 }
 bed(footprint,.18,7)
 const x=holeX
 const track=(w,d,r,N)=>{
   const ring=[]
   for(let k=0;k<4;k++)for(let i=0;i<=N;i++){
     const a=(k+i/N)*PI/2
     ring.push([x+(k===0||k===3?1:-1)*(w-r)+r*cos(a), (k<2?1:-1)*(d-r)+r*sin(a)])
   }
   return p(...ring)
 }
 bed(track(47,83,43,near?14:5),.36,29)
 bed(rect(x,0,67,105),.64,28)
 const tiers=near?18:3
 for(let j=0;j<tiers;j++){
   const ring=t=>track(49+36*t,84+19*t,37+18*t,near?14:5)
   const a=j/tiers,c=(j+1)/tiers
   belt(b,ring(a),ring(c),grade+1+23*a,grade+1+23*c,near&&j%6===0?7:j<tiers/2?32:20,71,1,0,1,1.17)
 }
 if(near){
   for(let k=0;k<8;k++){
     const a=track(37.42+1.19*k,73.4+1.19*k,36+.88*k,20),c=track(37.56+1.19*k,73.54+1.19*k,36.14+.88*k,20)
     belt(b,a,c,grade+.51,grade+.51,30)
   }
   for(const sign of [-1,1]){
     slab(x+sign*33.5,0,.31,105,.66,.74,30)
     slab(x,sign*52.5,67,.31,.66,.74,30)
     slab(x,sign*36.2,38,.24,.66,.74,30)
     for(const z of [-19,19])slab(x+z,sign*44.2,.26,16.4,.66,.74,30)
     for(const u of [-3.66,3.66])rod([x+u,sign*52.5,.6],[x+u,sign*52.5,3.05],.19,30)
     rod([x-3.66,sign*52.5,3.05],[x+3.66,sign*52.5,3.05],.19,30)
   }
   slab(x,0,67,.23,.66,.74,30)
   bed(circle(x,0,9.4,9.4,36),.69,30)
   bed(circle(x,0,9.05,9.05,36),.71,28)
   // Radial circulation aisles follow the actual seating perimeter.
   const inner=track(49,84,37,14),outer=track(85,103,55,14)
   for(let k=0;k<inner.length;k+=4){
     beam(b,[inner[k],grade+1.2,inner[k+1]],[outer[k],grade+24.2,outer[k+1]],1.55,7,4)
   }
   belt(b,outer,outer,grade+23.9,grade+25,16)
   for(const s of [-1,1]){
     for(const t of [-1,1]){
       rod([x+s*42,t*85,18],[x+s*42,t*85,31],.82,9)
       slab(x+s*42,t*85,14,1.05,24,29,10)
     }
     for(let i=0;i<14;i++)tree(-218+i*9,s*(93-10*cos(i*.24))+3,5.3+sin(i*1.7))
   }

   for(let j=0;j<2;j++){
     const x=-54-j*112
     wall(rect(x,2,94,118-j*17),0,12.6,3,7,4,j*71,2.4)
   }
   for(let j=0;j<39;j++)tree(-228+j*12,-133-10*cos(j*.15),7+sin(j*1.8)*2)
   for(let j=0;j<2;j++){
     const x=-152+j*94
     bed(rect(x,173,82,117),.15,28)
     for(const s of [-1,1]){
       slab(x+34*s,173,.4,104,.21,.34,30)
       slab(x,173+s*52,68,.4,.21,.34,30)
     }
     slab(x,173,68,.39,.21,.31,30)
   }
 }
 return b.mesh(null,'Spring Cocoon')
}
