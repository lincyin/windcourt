import { brotliDecompressSync } from 'node:zlib';
import { existsSync } from 'node:fs';
// Independent door and route checks. The baked floor map itself ignores all leaves.
import assert from 'node:assert/strict';
import { NodeIO } from '../web/node_modules/@gltf-transform/core/dist/index.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createNav } from './nav.js';
const path=name=>fileURLToPath(new URL(name,import.meta.url));
const data=JSON.parse(readFileSync(path('nav.json'),'utf8'));
const {x0,z0,w,h,step}=data;
const nav=createNav(data);
const guests=JSON.parse(readFileSync(process.argv[2] || path('../web/rooms.json'),'utf8'));
const raw=path('../export/home.glb'),io=new NodeIO();
const doc=existsSync(raw) ? await io.read(raw) : await io.readBinary(brotliDecompressSync(readFileSync(raw+'.br')));
const ids=guests.map(([s],i)=>'P'+String(i+1).padStart(2,'0'));
const idx=(x,z)=>Math.floor((x-x0)/step)+w*Math.floor((z-z0)/step);
const world=i=>[x0+(i%w+.5)*step,z0+(Math.floor(i/w)+.5)*step];
const mask=new Uint8Array(w*h);
for(let i=0;i<mask.length;i++)mask[i]=Number(nav.can(...world(i)));
const dynamic=doc.getRoot().listScenes()[0].listChildren().filter(n=>!n.getName().startsWith("Fit") && (n.getExtras().slide||n.getExtras().openAngle));
assert.equal(dynamic.length,9);
function removeDoor(grid,obj,frac,radius){
  const {openAngle=0,slide=[0,0,0]}=obj.getExtras();
  const center=obj.getTranslation().map((v,j)=>v+frac*slide[j]);
  const a=openAngle*frac, cs=Math.cos(a),sn=Math.sin(a);
  let left=Infinity,right=-Infinity,lo=Infinity,hi=-Infinity;
  for(const child of obj.listChildren())for(const primitive of child.getMesh().listPrimitives()){
    const p=primitive.getAttribute('POSITION');
    const min=p.getMin([]),max=p.getMax([]);
    left=Math.min(left,min[0]);right=Math.max(right,max[0]);
    lo=Math.min(lo,min[2]);hi=Math.max(hi,max[2]);
  }
  const extent=Math.hypot(Math.max(-left,right),Math.max(-lo,hi))+radius;
  const cx=Math.floor((center[0]-x0)/step),cz=Math.floor((center[2]-z0)/step);
  const q=Math.ceil(extent/step)+2;
  for(let iz=Math.max(0,cz-q);iz<Math.min(h,cz+q);iz++)for(let ix=Math.max(0,cx-q);ix<Math.min(w,cx+q);ix++) {
    const i=iz*w+ix;
    if(!grid[i]) continue;
    const dx=x0+(ix+.5)*step-center[0],dz=z0+(iz+.5)*step-center[2];
    const x=dx*cs-dz*sn,z=dx*sn+dz*cs;
    const offsetX=Math.max(0,left-x,x-right),offsetZ=Math.max(0,lo-z,z-hi);
    if(offsetX*offsetX+offsetZ*offsetZ<radius*radius)grid[i]=0;
  }
}
function walk(grid){
  const queue=new Int32Array(w*h),from=new Int32Array(w*h);
  const d=[1,-1,w,-w];
  const seed=idx(guests[0][1],guests[0][2]);
  assert(grid[seed],'foyer');
  from[seed]=seed;queue[0]=seed;
  let n=1;
  for(let j=0;j<n;j++){
    const t=queue[j];
    for(const k of d)if(grid[t+k]&&!from[t+k]){from[t+k]=t;queue[n++]=t+k;}
  }
  const missing=[];
  guests.forEach(([,x,z],j)=>{
    let p=idx(x,z);
    if(!from[p]){missing.push(ids[j]);return;}
    // Follow a shortest route back to the foyer via the public movement API.
    while(p!==seed) {
      const [px,pz]=world(p),[tx,tz]=world(from[p]);
      const out=nav.move(px,pz,tx-px,tz-pz);
      assert.equal(idx(...out),from[p],ids[j]);
      p=from[p];
    }
  });
  return missing;
}
for (const [j,[name,x,z]] of guests.entries()){
  assert(nav.can(x,z),ids[j]);
  for (let i=0;i<16;i++){
    const a=i*Math.PI/8, dx=Math.cos(a),dz=Math.sin(a);
    const [u,v]=nav.move(x,z,.06*dx,.06*dz);
    assert(Math.hypot((u-x)-.06*dx,(v-z)-.06*dz)<1e-8,ids[j]);
    const [ex,ez]=nav.move(x,z,20*dx,20*dz);
    assert(nav.can(ex,ez),ids[j]);
  }
}
assert.deepEqual(walk(mask),[]);
const liveMap=(await import('../web/nav.js')).createNav(data);for(const x of [1.89,3.28])assert(liveMap.clear(x,3.63,x,2.69),'Walk-in aisle');
for(const radius of [.135,.155,.18,.20,.22]) {
  const grid=mask.slice();
  for(const obj of dynamic)removeDoor(grid,obj,1,radius);
  const missing=walk(grid);
  console.log('Open doors, incl. knobs + clearance',radius,'unreachable',missing);
  assert.deepEqual(missing,[]);
}
const expected={Door00:['P07'],Door01:['P08'],Door02:['P09'],Door03:['P10','P11','P12','P14','P15'],Door04:['P12'],Kitchen:['P06']};
for(const obj of dynamic){
  const grid=mask.slice();
  removeDoor(grid,obj,0,.155);
  const missing=walk(grid);
  assert.deepEqual(missing,expected[obj.getName()]||[],obj.getName());
  console.log(obj.getName(),'closed',missing);
}
const all=mask.slice();
for(const obj of dynamic)removeDoor(all,obj,0,.155);
assert.deepEqual(walk(all),ids.slice(5));
console.log('All closed',walk(all));
for(const [name,x,z] of [['exterior',0,-5.3],['TV',2.6,-4.55],['island',-.85,-1.5],['pillar',1,-.35],['dining',2.35,-.2],['bed',3,4.9],['steel upright bay',2.65,2.66],['ironing cabinet',4.85,3],['bathroom glass',-4,.0],['outside',1e9,0]]){
  console.log(name,nav.can(x,z));assert(!nav.can(x,z),name);
}
