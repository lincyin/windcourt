import {PlaneGeometry,ShaderMaterial,MeshBasicMaterial,DoubleSide,Color,Vector3} from 'three'

// Linear colour values match the studio wallpaper stored in the Blender file.
const rgb=(r,g,b)=>'vec3('+[r,g,b].map(v=>((v/255)**2.2).toFixed(7)).join(',')+')'
const wallpaper=`
varying vec2 screenUV;
float bell(float d,float width){
  float v=d/width;
  return exp(-v*v);
}
vec3 ribbon(vec3 base,float curve,vec3 lightTone,vec3 darkTone,vec3 rim,float width,float phase){
  float d=curve-screenUV.y;
  // Integrate the edge and the fine specular ribbon over its projected pixel.
  float footprint=max(.0004,fwidth(d));
  float edgeWidth=sqrt(.013*.013+.16*footprint*footprint);
  vec3 shade=mix(base,${rgb(26,15,92)},.37*bell(d,.07));
  float lift=exp(-max(d,0.)*1.8/width)*(.74+.26*cos(6.*screenUV.x+phase));
  vec3 band=mix(darkTone,lightTone,lift);
  band=mix(band,rim,.92*bell(d,edgeWidth)*.013/edgeWidth);
  return mix(shade,band,smoothstep(-.6*footprint,.6*footprint,d));
}
void main(){
  float x=screenUV.x,y=screenUV.y;
  vec3 c=mix(${rgb(46,66,178)},${rgb(159,218,255)},clamp(.22+.6*y+.22*cos(6.2*x-2.3),0.,1.));
  c=mix(c,${rgb(249,222,215)},bell(y-.88+1.06*x-.14*sin(x*5.5),.26));
  c=ribbon(c,.97-1.06*x+.16*sin(6.*x),${rgb(180,210,248)},${rgb(36,57,157)},${rgb(221,233,255)},.33,0.);
  c=ribbon(c,.2+.76*x-.18*sin(4.9*x),${rgb(129,164,248)},${rgb(40,40,123)},${rgb(231,217,255)},.33,2.);
  c=ribbon(c,.72-.48*x+.14*cos(6.*x+.6),${rgb(255,176,155)},${rgb(122,66,165)},${rgb(255,240,207)},.21,4.);
  c=ribbon(c,.28+.18*cos(6.3*x+1.03)+.26*x,${rgb(160,165,247)},${rgb(21,37,103)},${rgb(217,218,255)},.26,6.);
  c=ribbon(c,.41-.44*x+.14*cos(5.5*x),${rgb(99,178,251)},${rgb(19,58,155)},${rgb(172,224,255)},.27,8.);
  gl_FragColor=vec4(c*1.23,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

// The front of the 27-inch screen is a single +X plane. Evaluate the original
// artwork at display resolution instead of interpolating a grid of 321 x 181 colours.
export function installDesktop(mesh){
  const old=mesh.geometry,box=old.boundingBox
  const size=box.getSize(new Vector3()),center=box.getCenter(new Vector3())
  if(size.x>1e-5||Math.abs(size.z/size.y-16/9)>.01){
    mesh.material=new MeshBasicMaterial({name:'Desktop',vertexColors:true,side:DoubleSide,color:new Color(1.23,1.23,1.23)})
    return
  }
  mesh.geometry=new PlaneGeometry(size.z,size.y).rotateY(Math.PI/2).translate(center.x,center.y,center.z)
  mesh.geometry.computeBoundingBox()
  mesh.material=new ShaderMaterial({
    name:'Desktop',side:DoubleSide,
    vertexShader:`varying vec2 screenUV;
      void main(){
        screenUV=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:wallpaper
  })
  old.dispose()
}
