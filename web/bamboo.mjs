import {form,belt,tau,at} from './fabric.mjs'
const {cos,sin,round,max,PI}=Math

// A ring profile is shared by the glass and the 56 perimeter blades. They
// fork into a diamond lattice near the plaza and gather again at the tip.
export function resources(data,grade,near){
 const {b,e,circle,bed,wall,rod,tree,v}=form([845,-1652.5],grade,near)
 const sections=[[0,30.1],[19,34.8],[42,36.8],[95,36.45],[164,35.36],[220,33.64],[266,30.55],[297,28.1],[331,24.11],[352,20.17],[371,14.48],[383,9.39],[390,5],[392.5,2.8]]
 const n=near?112:28
 let offset=0
 for(let i=1;i<sections.length;i++){
   const [y,r]=sections[i-1],[Y,R]=sections[i]
   const levels=max(1,round((Y-y)/5.09))
   const a=circle(0,0,r,r,n),c=circle(0,0,R,R,n)
   belt(b,a,c,grade+y,grade+Y,Y>337?14:Y<=19?3:13,33,levels,offset,near?1:4,.86)
   offset+=levels
   if(near){
     for(const j of [1,2,3].filter(()=>Y-y>19)){
       const t=j/4,H=y*(1-t)+Y*t,r1=r*(1-t)+R*t+.074
       const p=circle(0,0,r1,r1,56)
       belt(b,p,p,grade+H-.08,grade+H+.08,16)
     }
   }
 }
 const sample=(i,a,rise=0)=>{
   const [h,r]=sections[i]
   return [(r+rise)*cos(a),(r+rise)*sin(a),h]
 }
 const end=sections.length-1
 bed(circle(0,0,2.8,2.8,n),392.5,9)
 for(let k=0;k<56;k+=near?1:2){
   const a=k*tau/56,anchor=a+(k%2?-1:1)*PI/56
   if(near){
     const foot=a+(k%2?-1:1)*PI/28
     rod(sample(0,foot,1),sample(1,anchor,.65),1.66,9,5,1.36)
     rod(sample(1,anchor,.65),sample(2,a,.6),1.36,9,5,1.14)
     rod(sample(0,foot,1.14),sample(1,anchor,1.37),.22,18)
     for(let j=3;j<=8;j++){
       rod(sample(j-1,a,.57),sample(j,a,.57),1.12,9,4,.94)
       if(k%4===0)rod(sample(j-1,a,1.03),sample(j,a,1.03),.17,19)
     }
   }
   for(let j=9;j<=end;j++){
     const A=j===9?a:anchor
     if(j>9&&k%2)break
     const turn=(j-9)*.023
     const q=sample(j-1,A+max(0,turn-.023),.34),p=sample(j,anchor+turn,.34)
     if(near||k%4===0){
       rod(q,p,j<10?1.2:1.36,9,4,j===end?.55:1.08)
       if(near&&j>=10)rod(sample(j-1,A+max(0,turn-.023),.93),sample(j,anchor+turn,.89),.26,19)
     }
   }
 }
 if(near){
   for(const [h,r] of [[42,36.92],[95,36.61],[164,35.46],[220,33.74],[266,30.73],[297,28.21],[331,24.29]]){
     const p=circle(0,0,r,r,112)
     belt(b,p,p,grade+h-.98,grade+h+.48,8)
     belt(b,p,p,grade+h+.48,grade+h+.64,19)
   }
   const rim=circle(0,0,41,41,80),inside=circle(0,0,32,32,80)
   belt(b,inside,rim,grade+6.6,grade+5.85,16)
   belt(b,rim,rim,grade+5.47,grade+5.85,9)
   bed(circle(0,0,54,54,80),.14,36)
   for(let k=0;k<36;k++){
     const a=(k+.5)*tau/36
     if(k%9<6)tree(48*cos(a),48*sin(a),5.8+sin(k*15)*1.1,.18)
     if(k%3===0)rod([41*cos(a),41*sin(a),.2],[41*cos(a),41*sin(a),5.7],.47,9)
   }
   for(const k of [0,1,2,3]){
     const a=k*PI/2
     rod([2.6*cos(a),2.6*sin(a),392.5],[2.6*cos(a),2.6*sin(a),393],.47,17)
   }
 }
 return b.mesh(null,'Spring Bamboo')
}
