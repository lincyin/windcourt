import * as T from 'three'
import relief from './relief.json'

// SRTM/GMTED-derived relief, filtered to remove building returns. The
// neighbourhood and its street grades share a flat patch at the centre.
export function terrain(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(relief.vertices,3))
  g.setIndex(relief.indices)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

// Streets, park belts and the outlines of the sea are three channels of
// one coarse field. No far buildings, live tiles or additional draw calls.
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
  uniform sampler2D shoreMap,weather;
  varying vec3 terrainNormal;
  varying float altitude;
  vec3 coast(vec3 c){
    float r=length(P.xz);
    vec3 toEye=cameraPosition-P;
    float d=length(toEye);
    float blend=smoothstep(715.,1180.,r);
    if(blend>0.){
      vec2 uv=(P.xz+vec2(7850.,14200.))/vec2(24350.,23130.);
      vec3 a=texture2D(shoreMap,uv).rgb;
      float hills=smoothstep(6.,128.,altitude);
      vec3 N=normalize(terrainNormal);
      float side=dot(N,vec3(.88,.53,-.65));
      float road=a.r*(1.-hills*.64);
      float green=max(hills,a.g);
      float fresh=min(a.b,a.g);
      vec2 q=mat2(.893,-.45,.45,.893)*P.xz;
      float swell=texture2D(weather,q*vec2(.0000041,.0000112)).r;
      float ripple=texture2D(weather,q*vec2(.000014,.000136)+swell*.019).r;
      float field=.24+.57*swell+.19*ripple;
      vec3 land=mix(vec3(.466,.486,.462),vec3(.378,.407,.389),field);
      land=mix(land,mix(vec3(.233,.341,.204),vec3(.093,.201,.176),hills),green)*(.55+.85*side);
      land=mix(land,vec3(.755,.752,.696),road*.90);
      vec3 sea=mix(vec3(.024,.146,.229),vec3(.086,.31,.368),field*.54+.39*fresh);
      float sheen=pow(max(.0,dot(toEye/d,normalize(vec3(-.52,.22,.87)))),13.);
      sea+=vec3(.32,.31,.252)*sheen*(.83+.26*ripple);
      vec3 day=mix(land,sea,a.b*(1.-road*.82));
      vec3 night=mix(vec3(.022,.033,.059),vec3(.005,.016,.036),max(green,a.b));
      night+=vec3(.359,.161,.052)*road*(.48+.51*field);
      night+=vec3(.019,.039,.062)*a.b*(.24*field+sheen*(.45+.55*ripple));
      c=mix(c,mix(day,night,dusk),blend);
    }
    float edge=1.-smoothstep(.73,.98,max(abs((P.x-4325.)/12175.),abs((P.z+2635.)/11565.)));
    vec3 haze=mix(vec3(.759,1.016,1.274),vec3(.023,.048,.10),dusk);
    float mist=exp(-d*mix(.000045,.00011,dusk));
    return mix(haze,c,mist*edge*(1.-.47*smoothstep(8000.,16500.,d)));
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
