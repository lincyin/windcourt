import {atHome,localExtent} from './site-frame.js'
// Each bookmark is an orbit target, framing span, bearing and elevation.
// Map north follows the same rotation as the floor plan and compass.
const pins=[
 {key:'tencent',name:['腾讯滨海大厦','Tencent Seafront Towers'],region:null,xyz:[99,94,-404],size:[254,357],view:[.705,.254],range:980},
 {key:'innovation',name:['深圳湾创新科技中心','Shenzhen Bay Innovation & Technology Centre'],region:'tech',xyz:[-687,126,-1491],size:[258,446],view:[-1.14,.213],range:1160},
 {key:'resources',name:['华润大厦 · 春笋','China Resources Tower'],region:'bay',xyz:[845,161,-1652.5],size:[226,537],view:[2.64,.226],range:1260},
 {key:'cocoon',name:['深圳湾体育中心 · 春茧','Shenzhen Bay Sports Center'],region:'bay',xyz:[480,17,-1955],size:[642,422],view:[1.94,.675],range:1280},
 {key:'talent',name:['深圳人才公园','Shenzhen Talent Park'],region:'bay',xyz:[1180,88,-1816],size:[1024,757],portrait:618,view:[2.124,.256],range:1900},
 {key:'coastal',name:['海岸城','Coastal City'],region:'houhai',xyz:[659,44,-606],size:[528,397],view:[1.16,.676],range:1050},
 {key:'poly',name:['深圳保利剧院','Shenzhen Poly Theatre'],region:'houhai',xyz:[762,6,-846],size:[197,125],view:[.97,.364],range:570},
 {key:'hanking',name:['汉京中心','Hanking Center'],region:'campus',xyz:[-1854,153,-302],size:[233,495],view:[2.33,.224],range:1320}
]
export const landmarks=pins.map(p=>({...p,xyz:atHome(p.xyz)}))
const bounds={
 houhai:[1040,-360,2150],bay:[702,-1800,3050],campus:[-1850,-380,2290],tech:[-758,-1595,1990]
}
export const regions=Object.fromEntries(Object.entries(bounds).map(([k,b])=>[k,localExtent(b)]))
export function placeCamera(camera,controls,place){
 const {xyz,size:[w,h],view:[theta,alt]}=place
 const tangent=2*Math.tan(camera.fov*Math.PI/360)
 // Preserve the vertical skyline in portrait, where fitting the entire
 // park width would push the distant shoreline outside its detail range.
 const a=camera.aspect
 const width=place.portrait?place.portrait+(w-place.portrait)*Math.min(1,Math.max(0,(a-.49)/.74)):w
 const distance=Math.max(width/a,h)/tangent
 controls.target.fromArray(xyz)
 camera.position.setFromSphericalCoords(distance,Math.PI*.5-alt,theta).add(controls.target)
 camera.zoom=1;camera.updateProjectionMatrix();controls.update();camera.updateMatrixWorld()
}
