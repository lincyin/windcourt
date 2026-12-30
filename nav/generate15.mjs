import { brotliDecompressSync } from 'node:zlib';
import { existsSync } from 'node:fs';
// Build the navigation bitmap from the raw or Meshopt-compressed house.
// Run with node generate.mjs [input.glb] [rooms.json] from any working directory.
import { NodeIO } from '../web/node_modules/@gltf-transform/core/dist/index.js';
import { ALL_EXTENSIONS } from '../web/node_modules/@gltf-transform/extensions/dist/index.js';
import { MeshoptDecoder } from '../web/node_modules/meshoptimizer/meshopt_decoder.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createNav } from './nav.js';

const path = name => fileURLToPath(new URL(name, import.meta.url));
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
const raw = path('../export/home.glb');
const doc = process.argv[2] || existsSync(raw)
  ? await io.read(process.argv[2] || raw)
  : await io.readBinary(brotliDecompressSync(readFileSync(raw + '.br')));
const views = JSON.parse(readFileSync(process.argv[3] || path('../web/rooms.json'), 'utf8'));
const stations = views.map(([,x,z],i) => ({id:'P'+String(i+1).padStart(2,'0'),x,z}));
assert.equal(stations.length,15);
const groups = doc.getRoot().listScenes()[0].listChildren().filter(n => ['Interior','Shell'].includes(n.getName()));
assert.equal(groups.length,2);
const surfaces = [];
let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
for(const g of groups) for(const child of g.listChildren()) {
  // Handle both world-space float exports and signed meshopt positions with
  // a dequantization transform on each child.
  const m=child.getWorldMatrix();
  for(const p of child.getMesh().listPrimitives()) {
    const pos=p.getAttribute('POSITION'),v=[0,0,0];
    const xyz = new Float32Array(pos.getCount()*3);
    for(let j=0;j<pos.getCount();j++) {
      pos.getElement(j,v);
      for(let k=0;k<3;k++)xyz[3*j+k]=v[0]*m[k]+v[1]*m[k+4]+v[2]*m[k+8]+m[k+12];
    }
    for(let j=0;j<xyz.length;j+=3) {
      minX=Math.min(minX,xyz[j]); maxX=Math.max(maxX,xyz[j]);
      minZ=Math.min(minZ,xyz[j+2]); maxZ=Math.max(maxZ,xyz[j+2]);
    }
    surfaces.push({xyz,indices:p.getIndices().getArray(),material:p.getMaterial()?.getName()});
  }
}
const step=.01, pad=2;
const x0=Math.floor(minX/step)*step-pad*step;
const z0=Math.floor(minZ/step)*step-pad*step;
const w=Math.ceil((maxX-x0)/step)+pad+1;
const h=Math.ceil((maxZ-z0)/step)+pad+1;
const length=w*h;
const ground=new Uint8Array(length), block=new Uint8Array(length);
// Installation uses the actual footprint. Under-table clearance is
// evaluated separately from the backrest and from pedestrian clearance.
const waist=new Uint8Array(length), rug=new Uint8Array(length);

const idx=(x,z)=>Math.floor((x-x0)/step)+w*Math.floor((z-z0)/step);
const world=i=>[x0+(i%w+.5)*step,z0+(Math.floor(i/w)+.5)*step];

// Fill every cell touched by a triangle, including perfectly vertical, zero-area
// projections such as glazing. Sort vertices by row and sweep each of its edges.
function raster(dest,a,b,c,above) {
  if (a.z>b.z) [a,b]=[b,a];
  if (b.z>c.z) [b,c]=[c,b];
  if (a.z>b.z) [a,b]=[b,a];
  const interp=(u,v,z)=>u.z===v.z ? u.x : u.x+(v.x-u.x)*((z-u.z)/(v.z-u.z));
  for(let r=Math.floor(a.z); r<=Math.floor(c.z); r++) {
    const top=Math.max(a.z,r),bottom=Math.min(c.z,r+1);
    let left=interp(a,c,top),right=interp(a,c,bottom);
    const x1=top<=b.z?interp(a,b,top):interp(b,c,top);
    const x2=bottom>=b.z?interp(b,c,bottom):interp(a,b,bottom);
    let lo=Math.min(left,right,x1,x2),hi=Math.max(left,right,x1,x2);
    if (b.z>=top && b.z<=bottom) { lo=Math.min(lo,b.x); hi=Math.max(hi,b.x); }
    if(c.z===b.z && bottom===c.z){lo=Math.min(lo,c.x);hi=Math.max(hi,c.x);}
    const start=r*w+Math.floor(lo),end=r*w+Math.floor(hi)+1
    if(above===undefined)dest.fill(1,start,end)
    else for(let i=start;i<end;i++)if(dest[i]>above)dest[i]=above
  }
}
const walls=new Uint8Array(length),tops=new Map()
const planes=[.15,.39,.43,.45,.52,.65,.72,.75,.78,.80,.84,.85,.86,.875,.89,.91,.92,.95,1.45,1.47,1.82,2,2.1]
const allowed=new Set(['Table','Board','BlackBoard','Oak','Travertine','Quartz','Corian','Satin','Tile','PureWhite','Matte','Gloss','DarkAsh'])
for(const {xyz,indices,material} of surfaces) {
  const point=i=>({x:(xyz[i]-x0)/step,z:(xyz[i+2]-z0)/step});
  for(let p=0;p<indices.length;p+=3){
    const a=indices[p]*3,b=indices[p+1]*3,c=indices[p+2]*3;
    const low=Math.min(xyz[a+1],xyz[b+1],xyz[c+1]);
    const high=Math.max(xyz[a+1],xyz[b+1],xyz[c+1]);
    // Slab, wood boards, tiles, thresholds and rugs support movement. The floor
    // continues through door openings even where the surface finish has a seam.
    if(low>=-.047 && high<=.081 && high-low<.005) raster(ground,point(a),point(b),point(c));
    // Furniture, pillars, static jambs, fixtures, walls and windows.
    if(high>1.24&&low<1.47)raster(walls,point(a),point(b),point(c))
    if(high>.13&&high-low<.003&&allowed.has(material)){
      const y=planes.find(t=>Math.abs(high-t)<.004)
      if(y!=null){
        if(!tops.has(y))tops.set(y,new Uint8Array(length))
        raster(tops.get(y),point(a),point(b),point(c))
      }
    }
    if(high>.095 && low<1.80) raster(block,point(a),point(b),point(c));
    if(high>.08 && low<.604)raster(waist,point(a),point(b),point(c));
    if(low>.008 && high<.031 && high-low<.004)raster(rug,point(a),point(b),point(c));
  }
}

// Euclidean clearance, capped at 0.4 m. Vertical sweep then horizontal minimum.
const cap=Math.round(.4/step);
const vertical=new Int16Array(length),dist=new Int32Array(length);
for(let x=0;x<w;x++) {
  let d=cap;
  for(let p=x;p<length;p+=w) {
    d=ground[p]&&!block[p]?Math.min(d+1,cap):0;
    vertical[p]=d*d;
  }
  d=cap;
  for(let p=length-w+x;p>=0;p-=w) {
    d=vertical[p]?Math.min(d+1,cap):0;
    vertical[p]=Math.min(vertical[p],d*d);
  }
}
for(let p=0;p<length;p++){
  let r=vertical[p];
  for(let k=1;k*k<r;k++)r=Math.min(r,Math.min(vertical[p+k],vertical[p-k])+k*k);
  dist[p]=r;
}
const queue=new Int32Array(length);
const offsets=[-1,1,-w,w];
function connected(radius) {
  const limit=(radius/step)**2;
  const mask=new Uint8Array(length);
  const seed=idx(stations[0].x,stations[0].z);
  assert(dist[seed]>=limit);
  let n=1;
  queue[0]=seed;
  mask[seed]=1;
  for(let j=0;j<n;j++){
    const p=queue[j];
    for(const d of offsets){
      const t=p+d;
      if (!mask[t] && dist[t]>=limit) {queue[n++]=t;mask[t]=1;}
    }
  }
  return {mask,n};
}
const radius=Number(process.env.RADIUS||.155);
assert(radius>0 && radius<=cap*step);
const {mask,n}=connected(radius);
console.log('Grid',w,h,'radius',radius,'accessible',Math.round(n*step*step*100)/100,'m²');
for (const {id,x,z} of stations) {
  const p=idx(x,z);
  let nearest='';
  if (!mask[p]) {
    let best=Infinity;
    for(let q=0;q<n;q++){
      const a=queue[q], [u,v]=world(a), d=(x-u)**2+(z-v)**2;
      if(d<best) { best=d; nearest=[u.toFixed(3),v.toFixed(3),Math.sqrt(d).toFixed(3)]; }
    }
  }
  console.log(id,x,z,mask[p]?'OK':dist[p]>=((radius/step)**2)?'disconnected':'blocked',Math.round(Math.sqrt(dist[p])*step*1000),nearest);
}
if (process.env.MAP) {
  let text='';
  const sz=Number(process.env.MAP);
  for(let row=0;row<h;row+=sz){
    for(let col=0;col<w;col+=sz){
      const p=col+row*w;
      let sym=mask[p]?' ':block[p]?'#':!ground[p]?'·':dist[p]>=(radius/step)**2?'x':'.';
      for (let j=0;j<stations.length;j++){
        const s=stations[j],sp=idx(s.x,s.z),tx=sp%w-col,tz=Math.floor(sp/w)-row;
        if(tx>=0 && tx<sz && tz>=0 && tz<sz) sym=(j+1).toString(16).toUpperCase();
      }
      text+=sym;
    }
    text+='\n';
  }
  console.log(text);
}

// Encode only corners of the binary mask. A vertical or horizontal run has no
// storage cost except at each end; delta-coded indices stay small on curves.
function pack(mask){
const bytes=[];
let last=0;
for(let p=w+1;p<length;p++) {
  if (!(mask[p]^mask[p-1]^mask[p-w]^mask[p-w-1]))continue;
  let d=p-last;last=p;
  while(d>=128){bytes.push(128|(d&127)); d>>>=7;}
  bytes.push(d);
}
return Buffer.from(bytes).toString('base64')
}
// Keep the walker's clearance conservative but allow furniture tight to a
// wall. Retain only cells adjacent to the reachable interior.
const interior=new Uint8Array(length)
for(let col=0;col<w;col++){
  let d=100;for(let i=col;i<length;i+=w){d=mask[i]?0:d+1;interior[i]=+(d<31)}
  d=100;for(let i=length-w+col;i>=0;i-=w){d=mask[i]?0:d+1;if(d<31)interior[i]=1}
}
const near=interior.slice()
for(let row=0;row<length;row+=w){
  let d=100;for(let i=row;i<row+w;i++){d=interior[i]?0:d+1;if(d<31)near[i]=1}
  d=100;for(let i=row+w-1;i>=row;i--){d=interior[i]?0:d+1;if(d<31)near[i]=1}
}
const space=new Uint8Array(length),short=new Uint8Array(length)
for(let i=0;i<length;i++){
  space[i]=+(near[i]&&ground[i]&&!block[i])
  short[i]=+(near[i]&&ground[i]&&!waist[i])
  rug[i]&=space[i]
}
// Shelf support and vertical clearance: keep only runs long enough
// for a small planter. Store the space to the nearest object above.
const ledges=[]
for(const [y,top] of tops){
  let cells=0
  for(let i=0;i<length;i++)cells+=top[i]
  if(cells<76)continue
  const head=new Uint8Array(length).fill(255)
  for(const {xyz,indices} of surfaces) {
    const point=i=>({x:(xyz[i]-x0)/step,z:(xyz[i+2]-z0)/step})
    for(let p=0;p<indices.length;p+=3){
      const a=indices[p]*3,b=indices[p+1]*3,c=indices[p+2]*3
      const low=Math.min(xyz[a+1],xyz[b+1],xyz[c+1]),high=Math.max(xyz[a+1],xyz[b+1],xyz[c+1])
      if(high<y+.006||low>y+1.12)continue
      const above=Math.max(0,Math.floor((low-y)*100))
      raster(head,point(a),point(b),point(c),above)
    }
  }
  const runs=[]
  for(let j=0;j<h;j++){
    let i=j*w
    while(i<(j+1)*w){
      if(!top[i]||head[i]<11){i++;continue}
      const start=i,clear=head[i++]
      while(i<(j+1)*w&&top[i]&&head[i]===clear)i++
      if(i-start>=3)runs.push(start,i-start,clear)
    }
  }
  if(runs.length>9)ledges.push([y,runs])
}
console.log('Shelf levels',ledges.map(([y,v])=>y+' / '+v.length/3).join(', '))
const data={x0,z0,w,h,step,mask:pack(mask),walls:pack(walls),ledges,space:pack(space),short:pack(short),rug:pack(rug)};
const nav=createNav(data);
for(const {id,x,z} of stations) assert(nav.can(x,z),id+' needs a reachable starting position');
for(let i=0;i<length;i++)assert.equal(nav.can(...world(i)),!!mask[i]);
const json=JSON.stringify(data);
console.log('encoded and checked',json.length,'bytes');
if(!process.env.PROBE)writeFileSync(path('nav.json'),json);
