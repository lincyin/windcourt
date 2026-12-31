import {unitZ} from './site-frame.js'
import * as T from 'three'
import {batch,frame,point,skinVertex,skinFunctions} from './massing.js'

// The planted arc, paving and paired seats sit around the mapped roundel.
// All lengths are in metres. Only one opaque draw is needed near the court.
const {cos,sin,atan2,hypot,PI,min,max}=Math
const arc=PI*2
const center=[27.29,-13.109-unitZ]
const beds=[[19,3.8,6.3,2.64,-.64],[26.1,11,8.2,2.86,-.16],
 [32.7,-36,8.8,3.38,-.93],[47,3.68,6.51,2.93,-1.34],[20.68,41.01,6.45,3.,.86],
 [30.2,67.5,6.61,2.57,-.55],[46.01,-60.1,9.2,3.22,-.97]].map(([x,z,...shape])=>[x,z-unitZ,...shape])
const veranda=[39.2,-15.9-unitZ,1.36]
// Reserve the hard landscaping before street trees are sown.
export function paved(x,z){
  const dx=x-center[0],dz=z-center[1],r=hypot(dx,dz)
  if(r<11.77||r<13.1&&dz<2)return true
  const [a,b,t]=veranda
  return Math.abs((x-a)*cos(t)+(z-b)*sin(t))<6.9&&Math.abs((z-b)*cos(t)-(x-a)*sin(t))<2.7
}
export function turf(c){
  for(const [x,z,w,h,angle] of beds){
    c.save();c.translate(x,z);c.rotate(angle)
    for(const [extent,color] of [[1.12,'#777f56'],[1.04,'#5e723e'],[.96,'#474f31'],[.72,'#718644']]){
      c.beginPath();c.ellipse(0,0,w*extent,h*extent,0,0,arc);c.fillStyle=color;c.fill()
    }
    c.restore()
  }
  for(const [a,b,d,e,r] of hedgeLines){
    c.strokeStyle='#526236';c.lineWidth=r*1.44
    c.beginPath();c.moveTo(a,b);c.lineTo(d,e);c.stroke()
  }
  c.save();c.translate(...center)
  for(const [r,color] of [[11.47,'#bfb49f'],[11.12,'#c9b69c'],[10.84,'#dbd0bd'],[8,'#655344'],[7.62,'#ba9783'],[7.31,'#c8b59f']]){
    c.beginPath();c.arc(0,0,r,0,arc);c.fillStyle=color;c.fill()
  }
  c.strokeStyle='#706459';c.lineWidth=.19
  for(let i=0;i<8;i++){
    c.rotate(PI/4)
    c.beginPath();c.moveTo(7.73,0);c.lineTo(11.37,0);c.stroke()
    c.beginPath();c.ellipse(4.14,0,3.14,1.005,0,0,arc);c.fillStyle='#f3e7d4';c.fill()
  }
  c.beginPath();c.arc(0,0,1.088,0,arc);c.fillStyle='#957765';c.fill()
  c.restore()
}
// Small colour differences are baked into a mip chain, not extra paving
// meshes. There is no high-frequency grid over other roads or the grass.
export function pavers(c,paths){
  c.save()
  c.lineCap='butt'
  for(const [w,path] of paths){
    if(w>3.9)continue
    for(let i=2;i<path.length;i+=2){
      const x=path[i-2],z=path[i-1],a=path[i]-x,b=path[i+1]-z
      if(hypot(x,z)>140||hypot(a,b)<.1)continue
      c.save();c.translate(x,z);c.rotate(atan2(b,a))
      const L=hypot(a,b),n=Math.ceil(L/.39),dx=L/n,dz=w/6
      c.fillStyle='#b7ae9b';c.fillRect(0,-w/2,L,w)
      for(let k=0;k<n;k++)for(let j=0;j<6;j++){
        c.fillStyle=(k+j*2)%12===0?'#9c988b':(k*7+j*3)%4===0?'#ddc9a5':'#ead9bc'
        c.fillRect(dx*k,-w/2+j*dz,dx-.044,dz-.034)
      }
      c.restore()
    }
  }
  c.restore()
  turf(c)
}
const hedgeLines=[
 [8.39,10.74,8.39,22.4,1.21],[8.39,27.74,8.39,39.8,1.16],[13.1,7.4,11.09,40.52,.87],
 [10.74,42.91,10.42,50.83,.9],[11.45,56.9,12.21,62.13,.77],
 [16.14,-28.8,18.62,-34.91,.95],[20.43,-40.8,24.75,-53.14,1.02],
 [30.6,-70.7,33.86,-81.1,1.07],[52.84,45.85,55.06,34.25,1.26],
 [56.03,28.86,59.69,8.8,1.21],[61.02,1.21,63.41,-13.41,.87],
 [64.75,-19.47,67.13,-31.14,1.19],[-7.82,11.86,-7.82,38.51,1.7],
 [-9.71,45.81,-9.71,51.03,1.4],[-10.58,-11.58,-4.05,-11.64,1.08],[5.03,-12.18,12.4,-12.48,1.15]
].map(([x,z,X,Z,w])=>[x,z-unitZ,X,Z-unitZ,w])
export function court(u,air,g){
  const b=batch(),mat=new T.ShaderMaterial({side:T.DoubleSide,uniforms:u,vertexShader:skinVertex,
    fragmentShader:air+skinFunctions+`
    void main(){
      float k=detail.x,l=detail.y;
      if(k==9.&&length(grid-.5)>.46)discard;
      if((k==2.||k==0.&&grid.y<=1.&&grid.x<=1.)&&detail.z<0.&&abs(grid.x-.5)>.44*sin(grid.y*2.64+.44))discard;
      vec3 c=vec3(.45,.377,.295);
      if(k<3.5){
        float n=hash(floor(P.xz*13.5+P.y*10.1));
        float aa=max(length(fwidth(P)),.0001);
        float v=smoothstep(.035,.21,aa);
        vec3 hedge=mix(vec3(.062,.122,.031),vec3(.143,.22,.046),abs(detail.z));
        if(k==1.)hedge=vec3(.085,.133,.028);
        if(k==2.)hedge=vec3(.082,.193,.049);
        if(k==3.)hedge=vec3(.223,.089,.06);
        c=hedge*mix(.38+1.26*n,1.,v);
      }
      if(k==4.)c=vec3(.352,.285,.227);
      if(k==5.)c=vec3(.523,.513,.454);
      if(k==6.)c=vec3(.037,.078,.069);
      if(k==7.)c=vec3(.663,.534,.405)*(1.-.21*band(fract(grid.y*4.)-.5,.028,fwidth(grid.y)*4.));
      if(k==8.)c=vec3(.094,.196,.122);
      if(k==9.)c=vec3(.604,.187,.051);
      vec3 night=c*(vec3(.037,.055,.113)+vec3(.165,.092,.038)*max(.0,cos(P.z*.5+P.x*.22)));
      gl_FragColor=vec4(aerial(sunlight(mix(c,night,dusk)*l)),.48);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`})
  const orient=(x,z,a)=>frame(x,z,cos(a),sin(a))
  for(const [x,z,X,Z,w] of hedgeLines){
    const l=hypot(X-x,Z-z),e=orient(x,z,atan2(Z-z,X-x)),n=Math.ceil(l/1.15)
    b.box(e,0,l,-w*.523,w*.535,g,g+.186,4,.82)
    b.box(e,0,l,-w*.46,w*.46,g+.157,g+w*.614,0,.73)
    for(let i=0;i<n;i++){
      b.identify(.34+.19*sin(i*1.77))
      const A=i*l/n,B=(i+1)*l/n
      const h=g+w*(.72+.033*cos(i*.85)),d=w*(.503+.016*sin(2*i))
      b.box(e,A-.002,B+.002,-d,d,g+.226,h,0,.96)
    }
  }
  // Openings and projecting stone rafters around the planted wall.
  const pergola=orient(...veranda)
  b.identify(.6)
  b.box(pergola,-5.54,5.54,-.51,.51,g,g+.44,4,.9)
  for(let i=0;i<6;i++){
    const a=-5.42+2.096*i
    b.box(pergola,a,a+.42,-.248,.248,g+.41,g+2.44,7)
  }
  b.box(pergola,-5.54,5.54,-.30,.3,g+2.42,g+2.74,7,.89,true,true)
  for(let i=0;i<15;i++){
    const a=-5.34+.75*i
    b.box(pergola,a,a+.18,-1.08,1.085,g+2.74,g+2.87,4,.85,true,true)
  }
  for(const a of [.867,1.17,1.472,1.774,2.077,4.51,4.812,5.114]){
    const [x,z]=center,e=orient(x+9.99*cos(a),z+9.99*sin(a),a+PI/2)
    for(const i of [-.91,.91])b.box(e,i-.13,i+.13,-.26,.26,g,g+.465,5)
    for(const t of [-.172,0,.172])b.box(e,-1.09,1.09,t-.079,t+.079,g+.374,g+.47,8)
  }
  for(const [x,z,w,h,t] of beds){
    const e=orient(x,z,t),n=56
    for(let j=0;j<n;j++){
      const a=j*arc/n,A=(j+1)*arc/n
      const at=(a,d,H)=>{const [X,Z]=point(e,w*d*cos(a),h*d*sin(a));return [X,g+H,Z]}
      const H=.23+.085*sin(j*1.37)
      b.identify(.5+.47*sin(j*.79))
      b.quad(at(a,1.101,0),at(A,1.101,0),at(A,1.,H),at(a,1.,H),3,.92)
      b.quad(at(a,1.,H),at(A,1.,H),at(A,.66,H*1.24),at(a,.66,H*1.24),1,1.)
      b.identify(-.4-.318*sin(j*.75))
      for(let i=0;i<3;i++){
        const q=a+i*arc/(n*3),v=.75+.22*cos(21.3*q+j)
        const X=w*v*cos(q),Z=h*v*sin(q),H=.44+.25*cos(j*2.38+i)+.18*sin(j*.31)
        const [a0,z0]=point(e,X,Z)
        const m=orient(a0,z0,i*2.09+a+.7)
        b.wall(m,-.131,.131,0,g+.104,g+H,2,.81+i*.27)
        b.wall(orient(a0,z0,i*2.09+a-.9),-.116,.116,0,g+.12,g+H*.87,0,1.12)
        if(i===1&&j%2===0)b.wall(m,-.063,.063,.043,g+H-.027,g+H+.094,9,1.1)
      }
    }
  }
  return b.mesh(mat,'Court planting')
}
