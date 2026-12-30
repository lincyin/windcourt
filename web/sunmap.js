import * as T from 'three'

// A small, fixed sun projection is sufficient for the grounds. This is
// computed once with the shared opaque meshes, never per camera or window.
export function sunlight(gl,compact,grade,meshes,prior){
  const size=compact?1024:2048
  const depth=prior?.depthTexture||new T.DepthTexture(size,size,T.UnsignedIntType)
  depth.compareFunction=T.LessEqualCompare
  depth.minFilter=depth.magFilter=T.LinearFilter
  const map=prior||new T.WebGLRenderTarget(size,size,{depthTexture:depth,format:T.RedFormat})
  const scratch=new T.Scene(),view=new T.Camera()
  const material=new T.ShaderMaterial({
    uniforms:{base:{value:grade}},side:T.DoubleSide,colorWrite:false,
    vertexShader:`
      uniform float base;
      void main(){
        float h=position.y-base;
        vec2 xy=position.xz+h*vec2(-.48,.30);
        gl_Position=vec4(xy/114.,1.-h/70.,1.);
      }`,
    fragmentShader:'void main(){gl_FragColor=vec4(0.);}'
  })
  for(const mesh of meshes){
    const caster=new T.Mesh(mesh.geometry,material)
    caster.frustumCulled=false;scratch.add(caster)
  }
  const previous=gl.getRenderTarget()
  gl.setRenderTarget(map)
  gl.render(scratch,view)
  gl.setRenderTarget(previous)
  material.dispose()
  return map
}

export const daylight=`
  uniform highp sampler2DShadow lightMap;
  vec3 sunlight(vec3 c){
    vec3 n=cross(dFdx(P),dFdy(P));
    n*=inversesqrt(max(dot(n,n),1.e-18));
    if(dusk>.99)return c;
    float h=P.y+12.4;
    vec2 q=(P.xz+h*vec2(-.48,.30))/228.+.5;
    float limit=max(abs(q.x-.5),abs(q.y-.5));
    if(limit>.498||h>132.)return c;
    float stepUV=1./float(textureSize(lightMap,0).x);
    // Lift the receiver along its face normal so the PCF taps never
    // intersect their own wall, even when a face grazes the light.
    q+=n.xz*stepUV*1.68;
    float z=1.-h/140.-stepUV*(.24+1.93*(1.-abs(n.y)));
    float orient=smoothstep(-.19,.48,dot(n,vec3(.48,1.,-.30)));
    vec2 d=vec2(.47,.92)*stepUV;
    float visible=texture(lightMap,vec3(q+d,z))+texture(lightMap,vec3(q-d,z));
    visible+=texture(lightMap,vec3(q+vec2(d.y,-d.x),z))+texture(lightMap,vec3(q+vec2(-d.y,d.x),z));
    float shade=(1.-.25*visible)*(1.-smoothstep(.397,.491,limit));
    return c*(1.-vec3(.55,.50,.401)*shade*(.45+.55*orient));
  }
`
