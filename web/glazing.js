import {unitZ} from './site-frame.js'
import * as T from 'three'
import {skinVertex,skinFunctions} from './massing.js'
import {field} from './weather.js'

// One orthographic depth capture for the nearest landmark. The direction
// matches the district's terrain and the sun on the residential block.
export const solar=/* glsl */`
 uniform highp sampler2DShadow urbanDepth;
 uniform vec4 sunCrop;
 vec3 direct(vec3 c){
   if(sunCrop.z<.1||dusk>.96)return c;
   float h=P.y+12.4;
   vec2 q=(P.xz+h*vec2(-.48,.3)-sunCrop.xy)/sunCrop.z;
   float radius=max(abs(q.x),abs(q.y));
   if(radius>.495)return c;
   vec3 n=cross(dFdx(P),dFdy(P));
   n*=inversesqrt(max(1.e-18,dot(n,n)));
   float stepUV=1./float(textureSize(urbanDepth,0).x);
   q+=.5+n.xz*stepUV*1.61;
   float z=1.-(h+6.)/sunCrop.w-stepUV*(.58+1.42*(1.-abs(n.y)))*sunCrop.z/sunCrop.w;
   vec2 r=vec2(.44,.28)*stepUV;
   float hit=texture(urbanDepth,vec3(q+r,z))+texture(urbanDepth,vec3(q-r,z));
   float shade=(1.-.5*hit)*(1.-smoothstep(.398,.495,radius));
   return c*(1.-vec3(.47,.405,.318)*shade);
 }
`
export function sunlightAt(gl,u,compact){
 const scratch=new T.Scene(),camera=new T.Camera(),crop=u.sunCrop.value
 const mat=new T.ShaderMaterial({
   uniforms:{sunCrop:u.sunCrop},side:T.DoubleSide,colorWrite:false,
   vertexShader:`
     uniform vec4 sunCrop;
     void main(){
       float h=position.y+12.4;
       vec2 xy=position.xz+h*vec2(-.48,.3);
       gl_Position=vec4((xy-sunCrop.xy)*2./sunCrop.z,1.-2.*(h+6.)/sunCrop.w,1.);
     }`,
   fragmentShader:'void main(){gl_FragColor=vec4(0.);}'
 })
 let previous=null,target
 const capture=(site,meshes)=>{
   if(site===previous)return
   previous=site
   if(!site){crop.z=0;return}
   if(!target){
     const side=compact?1024:2048
     const depth=new T.DepthTexture(side,side,T.UnsignedIntType)
     depth.compareFunction=T.LessEqualCompare
     depth.minFilter=depth.magFilter=T.LinearFilter
     target=new T.WebGLRenderTarget(side,side,{depthTexture:depth,format:T.RedFormat})
     u.urbanDepth.value=depth
   }
   const [x,y,z]=site.xyz,span=Math.max(...site.size)
   crop.set(x-.48*y,z+.3*y,span*1.32,Math.max(352,span*1.55))
   for(const m of meshes){
     const caster=new T.Mesh(m.geometry,mat)
     caster.frustumCulled=false;scratch.add(caster)
   }
   const before=gl.getRenderTarget()
   gl.setRenderTarget(target)
   gl.render(scratch,camera)
   gl.setRenderTarget(before)
   scratch.clear()
 }
 capture.dispose=()=>{
   crop.z=0;previous=null
   u.urbanDepth.value=u.lightMap.value
   target?.dispose();target=null
 }
 return capture
}

export function glass(u,air){
 return new T.ShaderMaterial({
   uniforms:{...u,skyField:{value:field}},side:T.DoubleSide,vertexShader:skinVertex,
   fragmentShader:air+skinFunctions+solar+/* glsl */`
   uniform sampler2D skyField,skylineRays;
   uniform vec3 skylineOrigin,avenueBounds;
   uniform sampler2D avenues;
   // Height-aware parallax on glass. A ray sees the nearest occupied
   // depth band below its roof, otherwise the sky or the ground plane.
   vec3 reflectCity(vec3 direction,float seed,out float covered){
     vec2 offset=P.xz-skylineOrigin.xy;
     covered=0.;
     if(skylineOrigin.z<1.||dot(offset,offset)>skylineOrigin.z*skylineOrigin.z)return vec3(0.);
     float r=max(.024,length(direction.xz));
     vec2 dir=direction.xz/r;
     float slope=direction.y/r;
     vec3 outColor=vec3(0.);
     float rotation=seed*.0024;
     for(int j=0;j<4;j++){
       float dist=j==0?142.:j==1?361.:j==2?690.:1330.;
       vec2 q=dir*dist+offset;
       float angle=.5+atan(q.y,q.x)*.159154943+rotation;
       vec4 row=textureLod(skylineRays,vec2(angle,(float(j)+.5)*.25),0.);
       float depth=max(21.,row.g*1912.5-dot(dir,offset));
       float height=P.y+12.4+slope*depth;
       float hit=smoothstep(-2.,4.,height)*smoothstep(-2.,3.,row.r*637.5-height);
       if(hit>.025){
         float floors=height*.249+row.b;
         float ribs=angle*6.283*depth*.37;
         vec2 uv=vec2(ribs,floors);
         float reflectance=.45+.51*row.b;
         float lamps=hash(floor(uv*vec2(.36,1.))+row.b);
         float edge=step(.12,fract(floors))*step(.18,fract(ribs));
         float pattern=mix(.58,edge,1.-smoothstep(190.,610.,depth));
         vec3 light=vec3(.738,.579,.413)*max(0.,lamps-.56)*pattern;
         vec3 day=(vec3(.052,.098,.135)+vec3(.043,.065,.082)*pattern)*reflectance;
         day=mix(day,vec3(.217,.342,.418),min(1.,depth*.00057));
         outColor=mix(day,vec3(.011,.022,.041)+light,dusk);
         covered=hit;
         break;
       }
     }
     return outColor;
   }
   // Allow a partially lit office to span several bays. Mullions, sun
   // screens and blinds fall back to their mean when undersampled.
   vec3 panesAndLights(float k,float lit,float seed){
     vec2 width=fwidth(grid),cell=floor(grid),q=fract(grid);
     float fade=1.-smoothstep(.31,1.18,max(width.x,width.y));
     float stack=hash(vec2(cell.x,seed));
     float slice=hash(cell+vec2(seed,31.4));
     float row=hash(vec2(seed*.017,cell.y+6.));
     float suite=hash(vec2(floor((cell.x+seed)*.19),cell.y+seed));
     float course=hash(vec2(floor((cell.x+.39*cell.y)/3.),floor(cell.y/3.))+seed);
     vec3 eye=normalize(cameraPosition-P);
     vec2 n=vec2(cos(detail.w),sin(detail.w));
     float tangent=dot(eye.xz,vec2(n.y,-n.x));
     float skim=1.-min(1.,abs(dot(eye.xz,n)));
     float fresnel=skim*skim;
     float film=smoothstep(4.,220.,P.y);
     // Sky and urban horizon move with the eye. Small changes in the
     // orientation of insulated units cause bands to break across panes.
     float s=tangent+.007*(stack-.5)+.012*suite;
     float v=-eye.y+.33*film+.027*(slice-.5);
     float tower=.17*hash(vec2(floor((s+n.x)*29.),7.))+.052*sin(s*63.);
     float skyline=smoothstep(tower-.03,tower+.03,v+.08*film);
     float cloud=texture2D(skyField,vec2(s*.18+n.x*.27,v*.2+n.y*.4)).r;
     float shimmer=.06*cos(s*83.)+.12*sin(s*23.)+.048*sin(s*143.);
     float top=clamp(.25+film*.35+.23*skyline+.18*v+.14*cloud,0.,1.);
     vec3 glass=mix(vec3(.015,.044,.068),vec3(.196,.343,.466),top*top);
     glass*=.68+.24*stack+.18*course+.12*slice+(1.-skyline)*shimmer;
     glass+=vec3(.213,.274,.301)*fresnel+vec3(.103,.126,.144)*skyline*cloud;
     float reflected;
     vec3 reflectedRay=reflect(-eye,vec3(n.x,0.,n.y));
     reflectedRay.y+=.007*(slice-.5);
     vec3 reflectedBlock=reflectCity(reflectedRay,stack-.5,reflected);
     float rim=pow(max(0.,dot(reflectedRay,normalize(vec3(.48,1.,-.3)))),27.);
     glass=mix(glass,reflectedBlock,reflected*(.38+.25*fresnel));
     glass+=vec3(.49,.411,.297)*rim*(1.-reflected);
     float screen=step(.693,stack)*band(mod(grid.y,8.)-1.6,1.36,width.y);
     float base=max(band(q.y-.04,.039,width.y),band(q.y-.73,.013,width.y));
     float web=band(q.x-.032,.035,width.x);
     float rail=band(q.y-.192,.123,width.y);
     float framing=max(web,base);
     vec3 trim=vec3(.48,.554,.603);
     if(k==0.){
       glass*=1.-fade*(.48*screen+.26*rail);
       framing=max(framing,.78*band(q.x-.225,.056,width.x)*step(.64,stack));
       glass*=.92+.19*course;
     }
     if(k==13.){
       framing=max(framing,band(q.x-.082,.038,width.x));
       glass*=mix(vec3(.55,.77,.88),vec3(1.24,1.35,1.46),film*.74);
       glass*=1.-.16*rail*fade;
     }
     if(k==2.||k==3.||k==14.||k==39.){
       glass*=k==14.?vec3(1.57,1.56,1.46):vec3(.84,.87,.81);
       trim=k==14.?vec3(.84,.91,.94):vec3(.212,.267,.31);
       framing=max(framing,band(q.x-.5,.012,width.x));
       if(k==3.)glass+=vec3(.16,.104,.061)*smoothstep(.39,.9,suite);
     }
     if(k==24.){
       glass*=vec3(.52,.72,.98);
       glass+=vec3(.046,.098,.143)*skyline*cloud;
       trim=vec3(.133,.178,.218);
       framing=max(framing,.41*rail);
     }
     if(k==15.||k==21.){
       glass*=vec3(.61,.69,.78);
       framing=max(framing,band(q.x-.075,k==21.?.117:.064,width.x));
       if(k==15.)framing=max(framing,band(q.y-.19,.104,width.y)*.51);
     }
     vec3 day=mix(glass,trim,mix(.085,framing,fade))*(.42+.67*lit);
     float shade=mix(.033,.83,smoothstep(.396,.67,.55*suite+.38*row+.07*slice));
     float blinds=smoothstep(.44,.74,stack)*smoothstep(.39,.94,slice);
     float stripe=band(q.y-.74,.048,width.y);
     float light=shade*(.16+.7*suite)*(.48+.48*q.y+.62*stripe)*(.95-.48*blinds);
     vec3 led=mix(vec3(.68,.842,1.),vec3(1.,.677,.39),smoothstep(.21,.84,row*.79+.21*suite));
     if(k==2.||k==14.||k==3.)light+=.19+.42*stripe+.132*suite;
     if(k==14.)led=vec3(.699,.896,1.);
     if(k==24.){
       light*=.92-.62*band(mod(grid.y,13.)-1.,.9,width.y);
       led=mix(led,vec3(.63,.83,1.),.53);
     }
     if(k==3.)led=vec3(1.,.587,.286);
     vec3 inside=led*light*(.73+.29*slice)*(.94-.66*framing-.36*rail);
     vec3 night=vec3(.005,.014,.032)+mix(vec3(.072,.064,.059),inside,fade);
     night+=vec3(.031,.064,.099)*fresnel+.02*glass;
     night+=reflectedBlock*reflected*(.47+.32*fresnel);
     night*=1.-.6*screen*fade;
     if(k==1.){
       float flute=band(fract(grid.y*13.)-.41,.203,width.y*13.);
       float mesh=mix(.52,.34+flute*.52,1.-smoothstep(.31,1.,width.y*13.));
       float stave=band(fract(grid.x*.333)-.03,.017,width.x*.333);
       vec3 copper=vec3(.368,.129,.054)*(.55+.60*lit)*(.78+.18*course+.21*stack);
       day=mix(glass*.69,copper,mesh+.21*stave);
       vec3 interior=vec3(1.,.527,.21)*(.18+.46*light+.47*stripe+.28*q.y);
       night=vec3(.085,.028,.009)+interior*(1.-.75*mesh-.17*framing-.08*stave);
     }
     if(k==14.){
       day=mix(day,vec3(.754,.844,.914)*(.61+.38*lit),.49+.12*rail);
       night+=vec3(.112,.185,.263)*(.69+.49*slice);
     }
     if(k==0.){
       float seamFloor=band(fract(grid.y/11.)-.55,.094,width.y/11.);
       float grille=step(.61,stack+.31*slice)*seamFloor;
       day*=1.-.44*grille*fade;
       night*=1.-.76*grille*fade;
     }
     if(k==2.)night+=vec3(.27,.124,.047)*(.41+.72*q.y);
     return mix(day,night,dusk);
   }
   vec3 surfaces(float k,float lit){
     vec3 paint=vec3(.42,.45,.463);
     vec3 glow=vec3(0.);
     if(k==4.){paint=vec3(.461,.165,.07);glow=vec3(.127,.047,.018);}
     if(k==5.)paint=vec3(.135,.056,.025);
     if(k==6.){paint=vec3(.67,.368,.142);glow=vec3(2.84,1.33,.434);}
     if(k==7.)paint=vec3(.43,.439,.437);
     if(k==8.)paint=vec3(.104,.151,.189);
     if(k==9.)paint=vec3(.711,.755,.784);
     if(k==10.)paint=vec3(.022,.038,.055);
     if(k==11.){paint=vec3(.006,.083,.72);glow=vec3(.062,.83,3.2);}
     if(k==12.){paint=vec3(.004,.032,.208);glow=vec3(.009,.078,.38);}
     if(k==16.)paint=vec3(.381,.466,.543);
     if(k==17.){paint=vec3(.78,.06,.012);glow=vec3(3.8,.032,.007);}
     if(k==18.){paint=vec3(.82,.79,.623);glow=vec3(2.77,1.69,.772);}
     if(k==19.){paint=vec3(.71,.803,.85);glow=vec3(1.04,1.67,2.46);}
     if(k==20.){paint=vec3(.024,.337,.381);glow=vec3(.011,.129,.138);}
     if(k==22.){
       // Brushed silver facets, perforated diagonal seams and recessed
       // glazing. The real shell, reveal and entrance use one draw.
       vec3 eye=normalize(cameraPosition-P);
       vec3 local=vec3(${847+unitZ}+P.z,P.y+.9,P.x-763.);
       vec3 n=normalize(vec3(local.z/1514.,local.y/590.,local.x/3624.));
       vec3 env=reflect(-eye,n);
       vec2 w=fwidth(grid),d=fract(grid);
       float visible=1.-smoothstep(.36,1.,max(w.x,w.y));
       float seam=max(band(d.x-.017,.014,w.x),band(d.y-.037,.023,w.y));
       float diag=band(d.x+d.y-1.,.012,w.x+w.y);
       float brushed=hash(floor(grid));
       float light=.4+.45*max(.0,dot(n,normalize(vec3(.68,1.,-.48))))+.28*brushed;
       float gleam=pow(max(.0,dot(env,normalize(vec3(.71,.65,-.17)))),15.);
       float lobe=max(.0,env.y*.33+.6);
       paint=mix(vec3(.24,.244,.235),vec3(.70,.76,.839),lobe)*light;
       paint+=vec3(.885,.807,.661)*gleam;
       paint*=1.-(.56*seam+.35*diag)*visible;
       float lamp=.3+.7*pow(.5+.5*cos(.65*local.x-.17*local.z),3.);
       glow=(vec3(.616,.376,.154)*exp(-.073*(P.y+12.4))*lamp+vec3(.073,.114,.233)*lobe)*(.83+.18*brushed)*(1.-seam*visible*.39);
       vec2 pos=vec2((local.x+15.)/21.,(local.y-3.7+.118*local.x)/7.62);
       float opening=1.-smoothstep(.952,1.,dot(pos,pos));
       float entrance=smoothstep(42.,43.,local.x)*(1.-smoothstep(1.,1.35,(local.y+5.)*.16+abs(local.z)*.022));
       float panes=band(fract(grid.x)-.031,.034,w.x)+band(fract(grid.y*.5)-.03,.026,w.y*.5);
       vec3 blue=mix(vec3(.023,.058,.074),vec3(.176,.392,.534),lobe*lobe);
       float cut=max(entrance,opening);
       paint=mix(paint,blue*(1.-.32*panes*visible),cut);
       glow=mix(glow,vec3(.88,.62,.38)*(.25+.8*brushed)*(1.-.45*panes*visible),cut);
     }
     if(k==23.){
       paint=vec3(.52,.046,.025);
       glow=vec3(.31,.022,.014);
     }
     if(k==25.){
       vec2 w=fwidth(grid);
       float seam=band(fract(grid.x)-.048,.024,w.x)+band(fract(grid.y)-.01,.012,w.y);
       float steel=clamp(.9+.14*cos(grid.y*.38)+.06*sin(grid.x*1.04),.71,1.15);
       paint=vec3(.38,.424,.471)*(1.-.25*seam)*steel;
       glow=vec3(.028,.036,.054)*steel;
     }
     if(k==26.){
       float rib=band(fract(grid.x)-.11,.051,fwidth(grid.x));
       float trim=band(fract(grid.y)-.013,.01,fwidth(grid.y));
       paint=vec3(.378,.331,.277)*(1.-.52*rib-.14*trim);
       glow=vec3(.24,.126,.057)*(.5+.4*fract(grid.y))*(1.-.62*rib);
     }
     if(k==27.||k==34.){
       vec2 w=fwidth(grid),r=fract(grid);
       float bar=max(band(r.x-.055,.035,w.x),band(r.y-.045,.047,w.y));
       float grain=hash(floor(grid));
       paint=mix(vec3(.143,.271,.352),vec3(.39,.59,.68),grain)*(1.-.42*bar);
       vec3 panel=mix(vec3(.115,.264,.81),vec3(.638,.313,.71),.5+.5*sin(P.x*.17+.15*P.y));
       glow=(k==34.?panel:vec3(.386,.622,.774))*(.59+.41*grain)*(1.-.57*bar);
     }
     if(k==28.){paint=vec3(.077,.304,.083)*(.83+.17*step(.5,fract(P.z/12.6)));glow=paint*.93;}
     if(k==29.){paint=vec3(.046,.296,.39);glow=paint*.62;}
     if(k==30.){paint=vec3(.854,.888,.911);glow=paint*.96;}
     if(k==31.){
       float split=smoothstep(-.02,.02,sin(P.y*.25+P.x*.12-P.z*.37));
       paint=mix(vec3(.062,.143,.182),vec3(.311,.087,.046),split);
       glow=mix(vec3(.146,.38,.563),vec3(.836,.241,.094),split);
     }
     if(k==32.){paint=vec3(.108,.411,.326);glow=paint*.62;}
     if(k==33.){
       vec2 w=fwidth(grid),d=abs(fract(grid)-.5);
       float mesh=max(band(d.x,.078,w.x),band(d.y,.078,w.y));
       float hole=band(d.x+d.y,.49,w.x+w.y);
       float f=1.-smoothstep(.25,1.27,max(w.x,w.y));
       paint=mix(vec3(.44,.50,.57),mix(vec3(.249,.341,.414),vec3(.731,.813,.863),mesh+.37*hole),f);
       glow=mix(vec3(.12,.46,.84),vec3(.29,.13,.36),.5+.5*sin(P.z*.061))*(.61+.63*mesh*f);
       glow+=vec3(.72,.86,.97)*f*band(d.x+d.y,.085,w.x+w.y);
     }
     if(k==35.)paint=vec3(.214,.228,.255);
     if(k==36.){
       float wave=.88+.052*hash(floor(P.xz*.36))+.021*cos(.67*P.x)+.026*sin(.9*P.z);
       vec2 g=P.xz*.155,w=fwidth(g);
       float joint=max(band(fract(g.x)-.04,.018,w.x),band(fract(g.y)-.04,.018,w.y));
       paint=vec3(.491,.472,.446)*wave*(1.-.18*joint);
       glow=vec3(.032,.024,.014);
     }
     if(k==37.)paint=vec3(.424,.041,.017);
     if(k==40.)paint=vec3(.045,.135,.073);
     if(k==41.)paint=vec3(.119,.225,.064);
     if(k==42.)paint=vec3(.085,.168,.112);
     if(k>=40.&&k<=42.){
       float leaf=texture2D(skyField,P.xz*.013+P.y*.021).r;
       paint*=.72+.57*leaf;
     }
     if(k==43.){paint=vec3(.556,.676,.731);glow=vec3(.21,.334,.51);}
     if(k==44.){paint=vec3(.027,.105,.129);glow=vec3(.011,.075,.106);}
     if(k==16.||k==9.||k==33.||k==25.||k==7.){
       vec3 n=cross(dFdx(P),dFdy(P));
       n*=inversesqrt(max(1.e-18,dot(n,n)));
       vec3 sun=normalize(vec3(.48,1.,-.30));
       float shine=max(0.,dot(normalize(sun+normalize(cameraPosition-P)),n));
       float slope=max(0.,dot(n,sun));
       paint*=.62+.431*slope;
       paint+=vec3(.153,.165,.171)*pow(shine,k==33.?9.:31.);
     }
     return mix(paint*lit,paint*vec3(.045,.078,.134)*(.56+.44*lit)+glow,dusk);
   }
   vec3 parkFinish(float k,float lit){
     vec2 plane=P.xz;
     float v=texture2D(skyField,plane*.000074).r;
     float fine=texture2D(skyField,plane*.00061).r;
     float shade=.52+.24*v+.47*fine;
     if(k==50.)return mix(vec3(.046,.203,.246)*shade,vec3(.009,.027,.043)*shade,dusk);
     if(k==51.){
       float plank=band(fract((plane.x+plane.y*.31)*4.7)-.05,.052,max(.01,fwidth(plane.x)*4.7));
       vec3 wood=vec3(.29,.177,.091)*(.91+.24*v-.31*plank)*lit;
       return mix(wood,wood*vec3(.28,.24,.19),dusk);
     }
     if(k==52.){
       vec2 t=vec2(atan(sin(detail.w),cos(detail.w))*6.,P.y*14.);
       float holes=step(.62,hash(floor(t)));
       return mix(vec3(.54,.364,.134)*lit,vec3(3.4,1.32,.202)*(.46+.88*holes),dusk);
     }
     if(k==60.)return mix(vec3(.022,.038,.055),vec3(.016,.021,.028)+vec3(.34,.185,.072)*exp(-11.*dot(grid/vec2(22.,17.84)-.5,grid/vec2(22.,17.84)-.5)),dusk);
     if(k==53.){
       vec2 p=grid/vec2(6.5,3.04)-.5;
       float g=exp(-15.*dot(p,p));
       return mix(vec3(.319,.183,.09)*shade,vec3(.096,.048,.018)+vec3(2.57,1.08,.21)*g,dusk);
     }
     if(k==54.){
       vec3 lawn=mix(vec3(.046,.129,.061),vec3(.278,.38,.114),v)*shade;
       vec4 shadeMap=vec4(0.,.38,0.,1.);
       vec2 s=(plane-avenueBounds.xy)/max(1.,avenueBounds.z);
       if(max(abs(s.x),abs(s.y))<.495)shadeMap=texture2D(avenues,s+.5);
       float field=.80+.20*cos(dot(plane,vec2(.264,.095)));
       float glow=max(0.,shadeMap.g-.43);
       return mix(lawn*shadeMap.a*shadeMap.a,lawn*vec3(.052,.075,.148)*field+vec3(.31,.15,.061)*glow,dusk);
     }
     if(k==55.)return mix(vec3(.753,.786,.758),mix(vec3(.32,.532,1.27),vec3(1.28,.92,.32),smoothstep(.16,.78,v)),dusk)*lit;
     if(k==56.)return mix(vec3(.322,.282,.196),vec3(.022,.024,.031),dusk)*lit*shade;
     if(k==57.)return mix(vec3(.446,.119,.051),vec3(.066,.034,.018),dusk)*shade;
     return mix(vec3(.493,.488,.414),vec3(.054,.047,.033),dusk)*lit*shade;
   }
   vec3 blocks(float k,float lit,float seed){
     vec2 w=fwidth(grid),q=fract(grid);
     float pane=panes(q-.5,k<48.?vec2(.43,.34):vec2(.316,.30),w);
     float f=1.-smoothstep(.32,1.1,max(w.x,w.y));
     float a=hash(floor(grid*vec2(.33,1.))+seed);
     float col=hash(vec2(seed,27.));
     vec3 frame=k<48.?mix(vec3(.23,.29,.345),vec3(.484,.471,.423),col):vec3(.59,.553,.499);
     vec3 glass=mix(vec3(.046,.094,.13),vec3(.212,.32,.392),.56*col+.43*smoothstep(0.,161.,P.y));
     vec3 tint=mix(frame,glass,mix(k<48.?.69:.48,pane,f))*(.85+.21*a);
     float open=smoothstep(.52,.88,a);
     float occupied=.17+.83*smoothstep(.21,.68,hash(vec2(floor(grid.y/4.),seed))*.44+col*.56);
     float foot=smoothstep(-16.,42.,P.y);
     vec3 night=vec3(.009,.019,.038)+lamp(.63*col+.37*a)*mix(.038,pane*open*.39,f)*occupied;
     return mix(tint*(.29+.81*lit)*(.68+.32*foot),night*(.64+.36*foot),dusk);
   }
   void main(){
     float k=detail.x,lit=detail.y;
     vec3 c;
     if(k>=50.)c=parkFinish(k,lit);
     else if(k>=45.)c=blocks(k,lit,detail.z);
     else if(k<4.||(k>=13.&&k<=15.)||k==21.||k==24.||k==39.)c=panesAndLights(k,lit,detail.z);
     else c=surfaces(k,lit);
     if(k!=11.)c=direct(c);
     gl_FragColor=vec4(aerial(c),.36);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
   }`
 })
}
