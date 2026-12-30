import * as T from 'three'

// Day and night colours are packed into the same draw, with one dominant
// fixture circuit per vertex for changes that remain visible from outside.
export function cutaway(data,air,u,lights){
  function decode(buffer,Ctor){
    const s=atob(buffer),a=new Uint8Array(s.length)
    for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i)
    return new Ctor(a.buffer)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(Float32Array.from(decode(data.p,Int16Array),x=>x*.001),3))
  geo.setAttribute('sky',new T.BufferAttribute(decode(data.d,Uint8Array),3,true))
  geo.setAttribute('lit',new T.BufferAttribute(decode(data.n,Uint8Array),3,true))
  geo.setAttribute('circuit',new T.BufferAttribute(decode(data.c,Uint8Array),1))
  geo.setIndex(new T.BufferAttribute(decode(data.i,Uint16Array),1))
  geo.computeBoundingBox()
  const mat=new T.ShaderMaterial({
    uniforms:{...u,lights:{value:lights}},
    side:T.DoubleSide,
    vertexShader:`
      attribute vec3 sky,lit;
      attribute float circuit;
      uniform vec4 lights[32];
      uniform float dusk;
      varying vec3 surface;
      varying vec3 P;
      void main(){
        int key=int(circuit);
        float on=lights[key/4][key%4];
        vec3 natural=sky*sky*1.394;
        vec3 powered=lit*lit*1.394;
        vec3 dark=natural*vec3(.039,.052,.082);
        surface=mix(natural+powered*on*.31,mix(dark,powered,on),dusk);
        P=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(P,1.);
      }`,
    fragmentShader:air+`
      varying vec3 surface;
      void main(){
        gl_FragColor=vec4(aerial(surface),.86);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(geo,mat)
  mesh.name='Open floor'
  mesh.raycast=()=>{}
  return mesh
}
