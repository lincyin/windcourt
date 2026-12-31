import {unitZ} from './site-frame.js'
import * as T from 'three'
import relief from './relief.json'

// SRTM/GMTED-derived relief, filtered to remove building returns. The
// neighbourhood and its street grades share a flat patch at the centre.
export function terrain(){
  const g=new T.BufferGeometry()
  // Continue the four flat edges to an apron under the distant haze.
  const p=relief.vertices.slice(),indices=relief.indices.slice()
  const corners=[],ext=[]
  for(const x of [-7700,16800])for(const z of [-14525,9100]){
    const index=p.findIndex((v,i)=>i%3===0&&v===x&&p[i+2]===z)/3
    if(index<0)throw Error('Terrain extent')
    corners.push(index);ext.push(p.length/3)
    p.push(x+Math.sign(x)*12500,0,z+Math.sign(z)*12500)
  }
  for(const [i,j] of [[0,1],[1,3],[3,2],[2,0]]){
    indices.push(ext[i],ext[j],corners[i],corners[i],ext[j],corners[j])
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setIndex(indices)
  g.translate(0,0,-unitZ)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

// Streets, park belts and the outlines of the sea are three channels of
// one coarse field. A local street texture refines the active district.
export function shoreline(data,compact){
  const canvas=document.createElement('canvas'),s=compact?1024:1536
  canvas.width=canvas.height=s
  const c=canvas.getContext('2d',{alpha:false})
  c.scale(s/24350,s/23130);c.translate(7850,14200)
  c.lineJoin=c.lineCap='round'
  function path(rings){
    c.beginPath()
    for(const p of rings){
      c.moveTo(p[0],p[1])
      for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1])
    }
  }
  c.fillStyle='#00ee00';path(data.park);c.fill()
  c.fillStyle='#0098ab';path(data.lake);c.fill()
  c.strokeStyle='#006aaf';c.lineWidth=58;path(data.channels);c.stroke()
  path(data.water)
  c.strokeStyle='#00ab24';c.lineWidth=115;c.stroke()
  c.fillStyle='#0000ff';c.fill('evenodd')
  c.globalCompositeOperation='lighter'
  for(const [lines,width,r] of [[data.avenues,20,63],[data.main,31,123],[data.bayBridge,28,209]]){
    c.strokeStyle='rgb('+r+',0,0)';c.lineWidth=width;path(lines);c.stroke()
  }
  const tex=new T.CanvasTexture(canvas)
  tex.flipY=false;tex.anisotropy=4
  return tex
}

export const shore=/* glsl */`
  uniform sampler2D shoreMap;
  varying vec3 terrainNormal;
  varying float altitude;
  vec3 coast(vec3 c){
    float r=length(P.xz);
    vec3 toEye=cameraPosition-P;
    float d=length(toEye);
    float blend=smoothstep(715.,1180.,r);
    if(blend>0.){
      vec2 uv=(P.xz+vec2(7850.,${14200+unitZ}))/vec2(24350.,23130.);
      vec3 a=texture2D(shoreMap,uv).rgb;
      float fringe=smoothstep(.486,.507,max(abs(uv.x-.5),abs(uv.y-.5)));
      a=mix(a,vec3(.01,.47,0.),fringe);
      float hills=smoothstep(4.,72.,altitude);
      vec3 N=normalize(terrainNormal);
      float side=dot(N,vec3(.88,.53,-.65));
      float road=a.r*(1.-hills*.64);
      float green=max(smoothstep(.055,.77,hills),a.g);
      float fresh=min(a.b,a.g);
      vec2 q=mat2(.893,-.45,.45,.893)*P.xz;
      float swell=texture2D(weather,q*vec2(.0000041,.0000112)).r;
      float ripple=texture2D(weather,q*vec2(.000014,.000136)+swell*.019).r;
      float field=.24+.57*swell+.19*ripple;
      float grain=texture2D(weather,q*.00031).r;
      float centre=texture2D(weather,q*.000049).r;
      vec3 land=mix(vec3(.255,.272,.264),vec3(.13,.163,.144),.74*field+.26*centre);
      vec3 forest=mix(vec3(.061,.154,.085),vec3(.036,.087,.058),hills*.76+centre*.24);
      land=mix(land,forest*(.63+.41*grain+.36*centre),green)*(.5+.79*side);
      land*=.79+.21*centre+.22*grain;
      land=mix(land,vec3(.35,.364,.372),road*.68);
      vec3 sea=mix(vec3(.024,.146,.229),vec3(.086,.31,.368),field*.54+.39*fresh);
      float sheen=pow(max(.0,dot(toEye/d,normalize(vec3(-.52,.22,.87)))),13.);
      sea+=vec3(.32,.31,.252)*sheen*(.83+.26*ripple);
      vec3 day=mix(land,sea,a.b*(1.-road*.82));
      vec3 night=mix(vec3(.022,.033,.059),vec3(.005,.016,.036),max(green,a.b));
      night+=vec3(.376,.176,.064)*road*(.42+.64*grain);
      night+=vec3(.061,.038,.014)*smoothstep(.32,.83,centre)*(.26+.74*grain)*(1.-max(green,a.b));
      night+=vec3(.019,.039,.062)*a.b*(.24*field+sheen*(.45+.55*ripple));
      c=mix(c,localStreets(mix(day,night,dusk),d,a,sea,field,r),blend);
    }
    float edge=1.-smoothstep(.83,1.,max(abs((P.x-4550.)/24750.),abs((P.z+${2712.5+unitZ})/24312.5)));
    return atmosphere(c,edge);
  }
`

export function sky(u){
  const m=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    depthWrite:false,uniforms:u,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=vec3((position.x+projectionMatrix[2].x)/projectionMatrix[0].x,
                 (position.y+projectionMatrix[2].y)/projectionMatrix[1].y,-1.)*mat3(viewMatrix);
        gl_Position=vec4(position.xy,1.,1.);
      }`,
    fragmentShader:`
      varying vec3 ray;
      uniform float dusk;
      void main(){
        vec3 v=normalize(ray);
        float h=smoothstep(0.,.49,v.y);
        vec3 day=mix(vec3(.759,1.016,1.274),vec3(.158,.392,.759),h);
        vec3 night=mix(vec3(.023,.048,.10),vec3(.004,.009,.028),h);
        gl_FragColor=vec4(mix(day,night,dusk),.36);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  m.name='Sky'
  m.frustumCulled=false
  m.renderOrder=700
  return m
}
