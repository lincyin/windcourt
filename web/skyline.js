import * as T from 'three'
import {batch,edges,light,point,within,skinVertex,skinFunctions} from './massing.js'

const {min,max,round,hypot,abs}=Math
// Bow-front loggias. A single curved screen carries all the floors,
// including the narrow white fascias and green railings.
function loggia(b,e,c,w,y,Y,n){
  const strip=[[-w,.055],[-w,.87],[-w*.58,1.367],[0,1.53],[w*.58,1.367],[w,.87],[w,.055]]
  const roof=[]
  for(let i=0;i<strip.length;i++){
    const [f,d]=strip[i],[x,z]=point(e,c+f,d)
    roof.push(x,z)
    if(!i)continue
    const [a,r]=strip[i-1],[u,v]=point(e,c+a,r)
    const k=i*(strip.length-i)
    const m=(f-a)/hypot(f-a,d-r),j=(r-d)/hypot(f-a,d-r)
    const l=light(e.nx*m+e.u*j,e.nz*m+e.v*j)
    b.quad([u,y,v],[x,y,z],[x,Y,z],[u,Y,v],-2,l,k<8?1:2,n,2*i,0)
  }
  b.cap(roof,Y,12,.89)
}

function profile(b,coords,y,Y,k,id,near){
  const facades=edges(coords),h=Y-y
  const main=facades.reduce((a,t)=>t.len>a.len?t:a)
  const high=y>-.3&&h>109
  const floor=high&&k===4?3.18:k===2||k>7?4.02:k===3?3.79:3.075
  const levels=max(1,round(h/floor))
  const glass=k===2||k===9||k===10
  const school=k===3,slab=k===6
  b.identify(id)
  for(const e of facades){
    const l=e.len,s=light(e.nx,e.nz),n=max(1,round(l/(glass?1.88:k===8?4.6:school?2.63:3.25)))
    b.wall(e,0,l,0,y,Y,high&&k===4?-1:k,s,n,levels)
    if(!near||l<5||h<8)continue
    if(high){
      // The stepped slab tops are open frames around inset planted decks.
      b.wall(e,-.024,l+.024,.035,Y-.41,Y+1.96,12,s*.79)
      b.deck(e,0,l,-.45,.12,Y+1.96,12,1.)
      b.wall(e,0,l,-.45,Y,Y+1.96,13,.61)
      if(l>11){
        const w=min(l*.095,1.23)
        b.box(e,.045,w,-.025,.52,y,Y+2.6,12,.94,false)
        b.box(e,l-w,l-.045,-.025,.52,y,Y+2.6,12,.94,false)
        if(l>21){
          const c=l*.535
          b.box(e,c-1.37,c+1.37,-.023,.59,y,Y+1.42,13,.73,false)
          b.wall(e,c-.41,c+.41,.63,y+.2,Y+.14,12,s)
          b.box(e,w,l-w,-.026,.53,y+h*.344,y+h*.344+1.58,12,.99,false)
        }
      }
      continue
    }
    if((k===5||school)&&l>7){
      b.wall(e,0,l,.115,Y-.43,Y+.07,12,s)
      b.deck(e,0,l,0,.14,Y+.07,12,1.)
    }
    if(k===5){
      // White stack ends with blue lift bands and repeated corner glazing.
      if(l<9)continue
      const w=min(l*.215,3.23)
      b.box(e,l*.5-w*.5,l*.5+w*.5,-.015,.29,y,Y+.28,15,.91,false)
      if(l>15)b.wall(e,.11,l*.18,.46,y+.54,Y-.44,4,s,1,levels)
    }else if(k===7){
      b.wall(e,-.16,l+.16,.74,Y-.14,Y+.1,12,s)
      b.deck(e,-.16,l+.16,-.06,.74,Y+.1,12,1.)
      b.deck(e,-.16,l+.16,-.06,.74,Y-.14,12,.35)
      b.wall(e,0,l,.07,y+2.93,y+3.17,12,s)
      if(l>12&&abs(e.nx)>.71){
        const count=max(1,round(l/13.4))
        for(let j=0;j<count;j++){
          const w=l/count,c=w*(j+.5),a=min(w*.244,3.6)
          loggia(b,e,c,a,y+3.05,Y-.14,levels-1)
          b.box(e,c-a-.21,c-a,-.01,1.015,y,Y-.07,12,.86,false)
          b.box(e,c+a,c+a+.21,-.01,1.015,y,Y-.07,12,.86,false)
          b.box(e,c-a-.3,c+a+.3,0,1.61,y+2.97,y+3.21,12,.89,false,true)
        }
      }
    }else if(school&&l>12){
      for(let i=0;i<levels;i++)b.box(e,-.08,l+.08,-.035,.86,y+i*h/levels,y+i*h/levels+.33,16,.82,false)
    }else if(glass&&l>8&&h>23){
      b.wall(e,.055,l-.055,.08,Y-1.,Y+.28,13,max(s,.55))
      if(k===9){
        b.box(e,-.04,.86,-.1,.61,y,Y+.5,17,.93,false)
        b.box(e,l-.86,l+.04,-.1,.61,y,Y+.5,17,.93,false)
      }
    }
  }
  b.cap(coords,Y,11,1.)
  if(y>-12.25)b.cap(coords,y,13,.58)
  // Budget silhouettes in the middle distance. Place roof details on
  // internal rectangles to keep courtyards, alleys and gaps open.
  if(k===8||h<9||!near&&h<34||main.len<6.2)return
  const {len}=main
  function interior(a,w,d,D){
    for(const x of [a-w,a,a+w])for(const z of [-d,-D])if(!within(coords,...point(main,x,z)))return false
    return true
  }
  const n=k===7?max(1,round(len/26)):glass||k===5?1:near&&!slab?max(1,round(len/27)):1
  for(let j=0;j<n;j++){
    let c=(j+.5)*len/n
    const w=min(len/n*.326,high?12:glass?11.3:k===7?2.33:k===5?4.1:3.39)
    const d=high?7.9:glass?11.2:k===7?4.72:5.8
    if(!interior(c,w,.56,d)){
      c=len*.31
      if(!interior(c,w,.56,d))continue
    }
    if(high){
      b.box(main,c-w,c+w,-d,-2.08,Y+.012,Y+1.13,13,.88)
      b.box(main,c-w,c+w,-d+.32,-2.24,Y+1.11,Y+2.11,14,.93)
      b.box(main,c-w*.58,c+w*.61,-d-.32,-d+3.84,Y+2.09,Y+4.77,13)
      b.box(main,c-w-.22,c+w+.22,-d-.27,-d+.42,Y+4.74,Y+5.05,12)
      for(const r of [c-w,c+w])b.box(main,r-.18,r+.18,-d,-d+.33,Y+1.08,Y+4.9,12)
    }else if(k===7){
      b.box(main,c-w,c+w,-d,-.56,Y-.01,Y+2.57,12,.93)
      b.wall(main,c-w*.61,c+w*.61,-.541,Y+.95,Y+2.17,13,.79)
      b.box(main,c-w-.59,c+w+.59,-d-.51,-.04,Y+2.57,Y+2.86,12,1.,true,true)
      if(len>22)b.box(main,c+w+.24,c+w+2.64,-d,-1.62,Y-.02,Y+.42,14,.83)
    }else if(k===5){
      const a=c-w,z=c+w
      b.box(main,a,z,-d,-.92,Y-.05,Y+2.96,12,.81)
      // Lightweight open crown with a raking top edge.
      for(let j=0;j<4;j++){
        const x=a+.1+(2*w-.38)*j/3
        b.box(main,x,x+.19,-1.44,-1.15,Y+2.93,Y+4.1+1.99*j/3,15)
      }
      const p=(x,t)=>{const [u,v]=point(main,x,-1.09);return [u,t,v]}
      b.quad(p(a,Y+3.91),p(z,Y+5.91),p(z,Y+6.25),p(a,Y+4.25),15,.95)
      b.wall(main,a,z,-1.08,Y+3.75,Y+4.01,15)
    }else if(glass){
      const d0=min(6,h*.036)
      b.box(main,c-w,c+w,-d,-2.05,Y-.05,Y+d0,13,.85)
      if(near)b.box(main,c-w*.69,c+w*.59,-d+.65,-3.8,Y+d0,Y+d0+.8,12,.97)
    }else{
      b.box(main,c-w,c+w,-d,-1.35,Y-.05,Y+(slab?1.68:2.53),12,.79)
      if(near&&k===4)b.box(main,c-w-.22,c+w+.22,-d-.18,-1.15,Y+2.53,Y+2.8,12)
    }
  }
}

function cityShader(u,air){
  return new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,vertexShader:skinVertex,
    fragmentShader:air+skinFunctions+`
    void main(){
      float k=detail.x,s=detail.y,seed=detail.z;
      if(cut>0.&&dot(P.xz,cameraPosition.xz)>0.&&P.y>mix(350.,-4.,cut))discard;
      float f=hash(vec2(seed,4.));
      vec3 c;
      if(k>10.5){
        vec3 paint=vec3(.79,.753,.692);
        if(k==11.)paint=mix(vec3(.34,.355,.35),vec3(.655,.623,.56),f);
        if(k==13.)paint=vec3(.19,.252,.275);
        if(k==14.)paint=vec3(.087,.192,.079);
        if(k==15.)paint=vec3(.045,.21,.444);
        if(k==16.)paint=vec3(.858,.61,.378);
        if(k==17.)paint=vec3(.573,.273,.086);
        c=paint*s*mix(vec3(.78),vec3(.029,.042,.079),dusk);
      }else{
        vec2 cell=floor(grid),v=fract(grid),w=fwidth(grid);
        float fade=1.-smoothstep(.33,1.38,max(w.x,w.y));
        float rnd=hash(cell+vec2(37.6,4.26)*seed),col=hash(vec2(cell.x,seed));
        float rise=smoothstep(-12.4,31.,P.y);
        float base=(.49+.51*smoothstep(-12.4,6.,P.y))*(.80+.20*rise);
        float lintel=band(v.y-.1,.055,w.y);
        vec3 wall=mix(vec3(.477,.475,.47),vec3(.82,.756,.613),f);
        vec3 g=mix(vec3(.038,.080,.090),vec3(.238,.343,.359),rnd);
        vec2 span=vec2(.328,.291);
        bool business=k==2.||k==9.||k==10.;
        float ribs=0.;
        if(k== -1.){
          wall=mix(vec3(.343,.384,.429),vec3(.585,.648,.679),f);
          span=vec2(.455,.393);
          g=mix(vec3(.063,.106,.155),vec3(.208,.302,.398),.22*rnd+.39*col+.39*rise);
          if(mod(cell.x,4.)==1.)g*=.69;
          ribs=band(v.x-.1,.05,w.x);
        }else if(k== -2.){
          wall=vec3(.11,.163,.169);
          span=vec2(.43,.307);
          g=mix(vec3(.038,.095,.086),vec3(.199,.34,.303),rnd);
          if(v.y<.349){
            wall=mix(vec3(.11,.222,.211),vec3(.79,.798,.732),max(band(v.y-.074,.061,w.y),band(v.y-.33,.027,w.y)));
            span=vec2(.001);
          }
          ribs=band(fract(2.*v.x)-.5,.051,2.*w.x);
        }else if(business){
          wall=mix(vec3(.096,.179,.212),vec3(.40,.44,.457),f);
          if(k==9.)wall=vec3(.142,.189,.209);
          if(k==10.)wall=vec3(.074,.127,.143);
          span=vec2(.473,.392);
          g=mix(vec3(.024,.053,.076),vec3(.221,.344,.403),.47*rise+.19*rnd+.34*col);
          g+=vec3(.057,.078,.09)*smoothstep(.41,.89,rnd)*rise;
          ribs=band(v.x-.08,.064,w.x)*step(.88,col);
        }else if(k==3.){
          wall=vec3(.78,.669,.536);
          span=vec2(.44,.294);
          g=mix(g,vec3(.103,.188,.187),.45);
        }else if(k==4.){
          span=vec2(.365,.358);
          wall=mix(vec3(.437,.371,.332),vec3(.802,.784,.736),f);
          if(mod(cell.x,4.)<1.)wall*=.71;
          if(col<.155)span=vec2(.114,.265);
        }else if(k==5.){
          wall=vec3(.85,.826,.74);
          span=vec2(.427,.352);
          g=mix(g,vec3(.103,.36,.306),.31);
          if(mod(cell.x,4.)==1.)wall=vec3(.684,.492,.239);
          ribs=band(v.x-.18,.037,w.x)+band(v.x-.82,.037,w.x);
        }else if(k==6.){
          wall=mix(vec3(.547,.385,.304),vec3(.772,.738,.674),f);
          span=vec2(.339,.24);
        }else if(k==7.){
          wall=vec3(.774,.68,.528);
          span=vec2(.305,.306);
          g=mix(vec3(.035,.111,.087),vec3(.14,.353,.273),rnd);
          if(mod(cell.x,4.)==0.)span=vec2(.39,.39);
          if(v.y<.064||v.x<.083)wall=vec3(.96,.916,.839);
          if(cell.y==0.){
            wall=vec3(.493,.423,.346);
            g=vec3(.054,.062,.058);
            span=vec2(.435,.43-.32*pow(2.*abs(v.x-.5),3.));
          }
        }else if(k==8.){
          wall=vec3(.409,.386,.368);
          span=vec2(.419,.345);
        }
        float rail=band(v.x-.5,.018,w.x);
        if(!business)rail=max(rail,band(v.y-.687,.014,w.y));
        float pane=panes(v-vec2(.5,.511),span,w);
        float occupancy=4.*span.x*span.y;
        float area=mix(occupancy,pane,fade);
        g*=mix(1.,.74+.43*v.y,fade);
        g=mix(g,wall*1.08,min(1.,ribs+rail*.7)*fade);
        wall*=1.-(.097*col+.18*lintel)*fade;
        vec3 day=mix(wall,g,area)*base*(.86*s+.032);
        // Offices tend to light up in runs by floor. Apartments
        // vary by household, with dimmer curtains and warmer lamps.
        float group=hash(vec2(seed+floor(cell.x*.236),cell.y+seed*.812));
        float floorLamp=hash(vec2(seed*2.34,cell.y));
        float useLevel=business?(.48*floorLamp+.35*group+.17*rnd):(.54*rnd+.39*group+.07*floorLamp);
        float on=smoothstep(.45,.757,useLevel)*(.12+.68*hash(cell+seed*49.));
        on*=.72+.59*v.y;
        vec3 cool=wall*vec3(.023,.045,.11)*(.61+.48*s);
        vec3 room=mix(lamp(rnd),vec3(.913,.962,1.),business?.52:.07)*on*(1.-.62*rail);
        vec3 glow=mix(vec3(.088,.071,.061),room,fade);
        vec3 dark=mix(cool,vec3(.004,.009,.023)+glow,area)+vec3(.04,.026,.008)*exp(-abs(P.y+10.)*.18);
        if(business||k== -1.)dark+=vec3(.018,.035,.046)*s*rise;
        c=mix(day,dark,dusk);
      }
      gl_FragColor=vec4(aerial(sunlight(c)),.36);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`})
}
export function skyline(data,u,air,grade){
  const group=new T.Group(),cells=new Map(),shader=cityShader(u,air)
  for(let i=0;i<data.blocks.length;i++){
    const [height,kind,p]=data.blocks[i]
    if(kind===1||data.sculpted?.includes(i))continue
    const x=p[0],z=p[1],range=hypot(x,z)
    const cell=range<196?'Neighbourhood':Math.floor(x/385)+':'+Math.floor(z/385)
    if(!cells.has(cell))cells.set(cell,batch())
    profile(cells.get(cell),p,grade+(data.bases[i]||0),grade+height,kind,i%701+7,range<290||height>=76)
  }
  for(const [id,b] of cells)group.add(b.mesh(shader,id))
  return group
}
