import * as T from 'three'
import {batch,edges,point,light,within,skinVertex,skinFunctions} from './massing.js'

const footprint=[-6.5,-6.3,-3.36,-6.3,-3.36,-5.04,6.64,-5.04,6.64,-.26,4.53,-.26,4.53,1.9,5.36,1.9,5.36,2.64,6,2.64,6,5.32,5.35,5.32,5.35,6.3,-1.54,6.3,-1.54,5.88,-2.43,5.88,-2.43,4.48,-4.2,4.48,-4.2,4.02,-4.68,4.02,-4.68,1.88,-4.2,1.88,-4.2,1.42,-4.92,1.42,-4.92,.2,-5.2,.2,-5.2,-2.1,-6.5,-2.1]
const {max,min,round,hypot}=Math
// Faces 0–3 are punched walls, loggias, clear bays and stair glazing.
// All elements of a row share a batch, including the recessed pilotis.
function material(u,air){
  return new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:u,
    vertexShader:'uniform float reveal;\n'+skinVertex.replace('P=position;',`
      P=position;
      if(block.w>1.5){
        // Lower the neighbouring bay by one storey for close inspection.
        // The side elevation, footprint and window spacing stay intact.
        P.y-=3.11*(1.-reveal);
      }
    `),
    fragmentShader:air+skinFunctions+`
    uniform float reveal;
    void main(){
      float k=detail.x,s=detail.y,seed=detail.z,part=detail.w;
      if(part<.5&&cut>0.&&dot(P.xz,cameraPosition.xz)>0.&&P.y>mix(57.,-3.9,cut))discard;

      float level=smoothstep(-12.4,23.,P.y);
      float ao=.48+.52*smoothstep(-12.4,-1.,P.y);
      float f=hash(vec2(seed,4.));
      vec3 paint=mix(vec3(.538,.417,.385),vec3(.668,.536,.507),f);
      vec3 ivory=vec3(.824,.818,.749);
      vec3 c;
      if(k<3.5){
        vec2 v=fract(grid),g=floor(grid),aa=fwidth(grid);
        float t=hash(vec2(seed*2.7+g.x,g.y+seed*39.1));
        float fade=1.-smoothstep(.33,1.38,max(aa.x,aa.y));
        float bay=step(1.5,k);
        vec2 span=k<.5?vec2(.277,.283):k<1.5?vec2(.418,.409):k<2.5?vec2(.464,.384):vec2(.316,.424);
        vec2 local=v-vec2(.5,k<.5?.531:k<1.5?.477:.505);
        float opening=panes(local,span,aa);
        float surround=panes(local,span+vec2(.021,.025),aa)-opening;
        float ribbon=band(v.y-.065,k<1.5?.031:.064,aa.y);
        float shaded=band(v.y-.16,.077,aa.y);
        float bar=max(band(v.y-(k<.5?.633:.694),.011,aa.y),band(v.x-.50,.0108,aa.x));
        if(bay>.5)bar=max(bar,band(abs(local.x)-.265,.0108,aa.x));
        float curtain=step(.58,t)*smoothstep(.056,.31,abs(local.x));
        vec3 glass=mix(vec3(.022,.076,.069),vec3(.234,.385,.36),.43*t+.21*level+.19*v.y+.17*f);
        glass*=.7+.36*v.y;
        glass=mix(glass,vec3(.512,.493,.392),curtain*.73);
        vec3 frame=mix(paint,ivory,clamp((surround+ribbon)*fade*1.33,0.,1.));
        if(k==1.)frame=paint*.49;
        if(k==2.)frame=ivory;
        if(k==3.)frame*=.63;
        float pane=mix(4.*span.x*span.y,opening,fade);
        vec3 day=mix(frame,mix(glass,ivory,bar*.92*fade),pane);
        day*=(.915+.025*level-.20*shaded*fade)*s*ao;
        float on=smoothstep(.47,.83,t);
        float floorLight=hash(vec2(seed,17.3+g.y));
        vec3 room=lamp(.31+.63*hash(g+seed))*(.14+.55*floorLight)*on;
        room*=(.67+.59*v.y)*(.66+.4*f);
        room=mix(room,vec3(.054,.043,.031),curtain*.44);
        vec3 concrete=frame*vec3(.038,.055,.113)*(.50+.72*s);
        vec3 night=mix(concrete,vec3(.006,.017,.031)+mix(vec3(.084,.065,.045),room*(1.-.72*bar),fade),pane);
        c=mix(day,night,dusk);
      }else{
        if(k==5.)paint=ivory;
        if(k==6.)paint=vec3(.23,.24,.219);
        if(k==7.){
          float f1=fract(grid.x),f2=fract(grid.y);
          vec2 aa=fwidth(grid);
          if(f2>.13&&f2<.965)discard;
          float y=f2<.13?f2:f2-1.;
          if(y<.005&&y>-.02)discard;
          if(y<.085&&y>-.013&&f1>.20&&aa.x<.78)discard;
          paint=mix(vec3(.10,.122,.108),vec3(.453,.467,.412),step(.084,y));
        }
        if(k==8.)paint=vec3(.309,.304,.276);
        if(k==9.)paint=vec3(.087,.101,.101);
        if(k==10.)paint=vec3(.246,.377,.35);
        if(k==11.)paint=vec3(.635,.608,.551);
        if(k==13.){
          // The cut plane is deliberately quiet. Narrow joints align with
          // facade bays without suggesting a made-up neighbouring interior.
          vec2 joints=abs(fract((grid-vec2(.75,8.6))/vec2(5.75,5.25)+.5)-.5);
          vec2 width=fwidth(grid)/vec2(5.75,5.25);
          float score=max(band(joints.x,.005,width.x),band(joints.y,.005,width.y));
          paint=vec3(.372,.355,.319)*(1.-.18*score*(1.-smoothstep(.08,.35,max(width.x,width.y))));
        }
        c=paint*s*mix(vec3(.916*ao),vec3(.036,.056,.103),dusk);
      }
      float pool=exp(-abs(P.y+10.4)*.84);
      c+=vec3(.118,.059,.019)*dusk*pool*(.12+.88*f);
      if(k==12.)c=mix(ivory,vec3(1.74,1.01,.527),dusk);
      gl_FragColor=vec4(aerial(sunlight(c)),.4);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`})
}

function balcony(b,e,a,c,y,Y,count,host){
  const w=c-a,d=host?.86:1.03,step=(Y-y)/count,s=light(e.nx,e.nz)
  b.wall(e,a,c,.021,y,Y,1,s*.71,max(1,round(w/3.4)),count)
  // The outer white ledge, dark rail, white uprights and recessed window
  // are separate planes. In profile these are open balconies.
  b.box(e,a,a+.18,0,d,y,Y,5,.90,false)
  b.box(e,c-.18,c,0,d,y,Y,5,.90,false)
  for(let j=0;j<count;j++){
    const h=y+j*step
    b.box(e,a-.058,c+.058,0,d+.075,h,h+.21,5,.97,false,true)
    if(j===0)continue
    b.wall(e,a+.18,c-.18,d-.014,h+.22,h+1.20,7,s,(w-.36)/.138,.116,0,.009)
    b.box(e,a+.17,c-.17,d-.069,d+.012,h+1.19,h+1.25,6,1.04,false,true)
    if(j%4===1&&w>3){
      b.box(e,c-.96,c-.31,.23,.6,h+.205,h+.616,11,.75)
      b.wall(e,c-.85,c-.48,.613,h+.274,h+.549,6,s*.68)
    }
  }
  b.box(e,a-.075,c+.075,-.022,d+.065,Y-.17,Y,5,.93,false,true)
}
function oriel(b,e,x,X,y,Y,floors,host){
  const d=host?.404:.446
  b.wall(e,x,X,d,y,Y,2,light(e.nx,e.nz),max(1,round((X-x)/3.74)),floors)
  for(const [u,j] of [[x,-1],[X,1]]){
    const [a,c]=point(e,u),[r,t]=point(e,u,d)
    b.quad([a,y,c],[r,y,t],[r,Y,t],[a,Y,c],2,light(j*e.u,j*e.v),1,floors)
  }
  for(let j=1;j<floors;j++){
    const h=y+(Y-y)*j/floors
    b.deck(e,x-.039,X+.039,0,d+.036,h,5,.95)
    b.wall(e,x-.039,X+.039,d+.036,h-.083,h+.056,5,light(e.nx,e.nz))
  }
  b.deck(e,x-.085,X+.085,0,d+.07,Y,5,1.)
}
function stair(b,e,x,X,y,Y,floors){
  b.box(e,x,X,0,.714,y,Y,4,.92,false)
  const w=X-x
  b.wall(e,x+w*.24,X-w*.24,.721,y,Y,3,1.03,1,floors)
  b.box(e,x-.18,X+.18,.02,.971,Y-.09,Y+.020,5,.95,false,true)
}
function entrance(b,e,x,y){
  const a=x-1.51,c=x+1.51
  b.box(e,a,c,-.01,.34,y,y+2.77,6,.8,false)
  b.wall(e,x-1.06,x+1.06,.348,y+.14,y+2.46,10,.36)
  b.box(e,x-.034,x+.034,.352,.405,y+.14,y+2.48,5)
  b.box(e,a-.2,c+.2,0,1.95,y+2.55,y+2.79,5,.92,false,true)
  for(const f of [a,c]){
    b.box(e,f-.101,f+.101,1.55,1.78,y,y+2.56,5,.83)
    b.wall(e,f-.085,f+.085,1.805,y+2.11,y+2.41,12)
  }
  for(let j=0;j<2;j++)b.box(e,a-.21,c+.21,.27,2.42-.35*j,y+j*.08,y+(j+1)*.08,11,.93,false)
}
function capRow(b,ring,p,Y){
  b.cap(p,Y,8,1.)
  for(const e of ring){
    b.wall(e,0,e.len,0,Y,Y+.62,11,.72)
    b.deck(e,0,e.len,-.21,.06,Y+.62,5)
    b.wall(e,0,e.len,-.21,Y,Y+.62,6,.75)
  }
  const e=ring.reduce((m,t)=>t.len>m.len?t:m),n=max(1,round(e.len/17.5))
  const valid=(a,d)=>within(p,...point(e,a,d))
  for(let i=0;i<n;i++){
    const x=(i+.5)*e.len/n
    const a=x-2.66,c=x+2.66
    if(![a,c].every(s=>[-1,-6.8].every(z=>valid(s,z))))continue
    b.box(e,a,c,-6.56,-1.24,Y,Y+2.4,4)
    b.box(e,a-.42,c+.42,-6.92,-.79,Y+2.4,Y+2.63,5)
    b.wall(e,a+.48,c-.53,-1.217,Y+.99,Y+1.72,6,.89)
    b.box(e,x-1.21,x+1.05,-5.49,-2.42,Y+2.63,Y+3.12,11)
    for(const off of [-4.9,4.9]){
      const j=x+off
      if(![j-1.4,j+1.4].every(s=>[-2,-6].every(z=>valid(s,z))))continue
      b.box(e,j-1.22,j+1.22,-5.8,-2.1,Y,Y+.36,6)
      for(let t=0;t<3;t++)b.box(e,j-.93,j+.93,-5.59+t*1.21,-4.64+t*1.21,Y+.36,Y+.95,11)
    }
  }
}

// Return the front door to a recessed shared landing, with a stair
// lit by tall, translucent panes. The top is cut at the apartment.
function landing(b,e,y,Y,count){
  const s=light(e.nx,e.nz),d=1.902
  const H=(Y-y)/count
  b.box(e,.09,4.84,.01,d,y,-1.654,4,.95,false)
  b.box(e,.09,4.84,d-.128,d,-1.654,Y-.11,4,.95)
  b.box(e,2.13,4.84,.01,d-.128,-1.654,Y-.11,4,.95)
  b.box(e,.09,.187,.01,d-.128,-1.654,Y-.11,4,.95)
  b.wall(e,.42,2.05,d+.011,y+.06,Y-.12,3,s,1,count)
  b.wall(e,2.19,2.74,d+.011,y+.06,Y-.12,3,s,1,count)
  for(const j of [.27,2.067,2.774,4.63])b.box(e,j,j+.079,d-.012,d+.09,y,Y,5,.96,false)
  for(let j=0;j<count;j++){
    const v=y+j*H
    b.box(e,.048,4.88,d-.04,d+.18,v+.046,v+.19,5,.86,false,true)
    if(j>0)b.wall(e,3.38,4.063,d+.019,v+.533,v+2.48,3,s*.85)
    b.box(e,4.837,4.966,0,d+.052,v+.046,v+.19,5,.84)
    b.wall(e,5.012,e.len,.038,v+.035,v+.149,5,s)
    b.wall(e,5.012,e.len,.038,v+.161,v+.186,6,s*.52)
    b.wall(e,8.855,9.615,.079,v+.472,v+2.345,3,s*.97)
  }
  entrance(b,{...e,x:e.x+d*e.nx,z:e.z+d*e.nz},3.475,y)
  b.box(e,2.13,4.849,-.03,d+.044,Y-.15,-.006,11)
  const tread=(2.13-.187)/9,rise=(Y-y)/18
  for(let j=0;j<9;j++){
    const x=2.13-tread*j,t=-.006-rise*(j+1)
    b.box(e,x-tread,x,.021,d-.128,-1.654,t,11,.89)
    b.deck(e,x-tread,x-tread+.026,.024,d-.131,t+.002,6,.73)
  }
  // A low parapet and a light upper rail keep the stair visible.
  for(const j of [.16,1.35,2.51,3.674,4.79])b.box(e,j-.021,j+.021,d-.054,d-.012,.435,1.016,6,.83)
  b.box(e,.116,4.84,d-.064,d-.002,1.016,1.064,6,.85)
  for(const x of [.117,4.795]){
    const start=x<1?1.22:.02
    b.box(e,x-.021,x+.021,start,start+.042,.433,1.016,6,.83)
    b.box(e,x-.031,x+.031,start,d-.061,1.016,1.064,6,.88)
  }
  b.box(e,.047,4.864,d-.112,d+.07,Y-.211,.373,5,.91,true)
  b.box(e,4.715,4.866,.02,d+.01,Y-.21,.373,5,.96)
  b.box(e,.047,.187,1.20,d+.01,Y-.21,.373,5,.96)
  b.box(e,.025,4.886,d-.112,d+.073,.373,.435,6,.81)
  b.box(e,4.703,4.885,.038,d-.113,.373,.435,6,.88)
}

function row(b,p,y,Y,levels,id,part=0){
  const ring=edges(p),host=part>0
  b.identify(id,part)
  if(!host)capRow(b,ring,p,Y)
  else b.cap(p,Y,part===1?6:13,part===1?.9:.89)
  for(const [i,e] of ring.entries()){
    const l=e.len,s=light(e.nx,e.nz)
    b.identify(id+i*3,part)
    const w=max(1,round(l/3.28))
    // Return walls and solid infills remain opaque beside the openings.
    const solid=l<1.56||part===1&&[0,1,2,10].includes(i)
    const feature=part===1&&[3,4,5,8,16,19,21,23].includes(i)
    b.wall(e,0,l,0,y,Y,solid?4:feature?2:0,s,w,levels)
    if(part===2&&l>.56){
      b.deck(e,0,l,-.22,.08,Y+.012,5,.915)
      if(l>16){
        for(let j=1;j<3;j++)b.deck(e,j*l/3-.078,j*l/3+.078,-6.43,-.24,Y+.015,11,.91)
      }
    }
    if(l<.68)continue
    b.box(e,-.033,l+.033,-.014,.175,Y-.27,Y-.018,5,.96,false,true)
    b.wall(e,0,l,.024,y,y+.68,6,s*.76)
    if(part===1){
      if(i===2)landing(b,e,y,Y,levels)
      if(i===3)balcony(b,e,.065,l-.046,y,Y,levels,true)
      if(i===8||i===16)oriel(b,e,.056,l-.057,y,Y,levels,true)
      if(i===23)oriel(b,e,.22,l-.223,y,Y,levels,true)
      if(i===21||i===19)b.wall(e,0,l,.032,y,Y,2,s,1,levels)
      if(i===10)for(let m=0;m<levels;m++)b.wall(e,.08,l-.08,.06,y+(Y-y)*m/levels+.15,y+(Y-y)*m/levels+.236,5,s)
      continue
    }
    if(l<2.37)continue
    if(part===2&&Math.abs(e.nz)>.82&&e.z<6.7)continue
    const wide=l>14
    const count=wide?max(1,round(l/11.52)):1
    for(let n=0;n<count;n++){
      const unit=l/count,x=n*unit,m=(n+.5)*unit
      if(wide&&e.nx<-.57&&n%2===0){
        stair(b,e,m-1.62,m+1.62,y,Y,levels)
        if(n===0||n===2)entrance(b,e,m,y)
      }else if(wide){
        const width=min(unit*.424,4.46)
        const start=x+unit*(n%2?.145:.493)
        balcony(b,e,start,min(start+width,x+unit-.04),y,Y,levels,host)
        if(unit>9.4){
          const c=x+unit*(n%2?.78:.22)
          oriel(b,e,c-1.16,c+1.16,y,Y,levels,host)
        }
      }else if(l<5.45&&l>2.73&&i%3!==2){
        oriel(b,e,.28,l-.27,y,Y,levels,host)
      }else if(l>6.25&&i%2===0)balcony(b,e,.61,min(4.26,l-.57),y,Y,levels,host)
    }
  }
}

export function residences(data,u,air,grade){
  const facade=material(u,air),near=batch(),base=batch(),wing=batch()
  let id=51
  for(const [h,k,outline] of data.blocks)if(k===1){
    row(near,outline,grade,grade+h,round(h/3.04),id)
    id+=61
  }
  // The end unit stays open at every zoom. Four storeys support the
  // surveyed plan, and the adjoining wing stops at the same cut plane.
  row(base,footprint,grade,-.105,4,576,1)
  const p=[-1.54,6.304,5.35,6.304,5.35,8.68,6.46,8.68,6.46,40.21,3.88,40.21,3.88,40.88,-3.7,40.88,-3.7,40.26,-6.39,40.26,-6.39,8.29,-1.54,8.29]
  row(wing,p,grade,2.78,5,658,2)
  return [near.mesh(facade,'Garden residences'),base.mesh(facade,'Home base'),wing.mesh(facade,'Home wing')]
}
