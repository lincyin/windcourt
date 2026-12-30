import {readHouse} from './scene.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {loadPacket} from './packet.js'

const dir='dist/public/'
const html=fs.readFileSync(dir+'index.html','utf8')
const files=new Set(html.match(/scene-[a-f0-9]{16}\.bin/g))
assert.equal(files.size,1)
const [file]=files
assert(file,'Expected a relative scene packet')
const tiles=new Set(html.match(/city-[a-f0-9]{16}\.bin/g))
const {landmarks,regions}=await import('./places.js')
assert.equal(tiles.size,landmarks.length+Object.keys(regions).length)
assert.deepEqual(fs.readdirSync(dir).sort(),['NOTICE.txt','index.html',file,...tiles].sort())
for(const tile of tiles){
  const packet=fs.readFileSync(dir+tile)
  assert.equal(tile,'city-'+createHash('sha256').update(packet).digest('hex').slice(0,16)+'.bin')
  const raw=gunzipSync(packet)
  assert(packet.length<raw.length&&packet.length<600000)
  const table=JSON.parse(raw.subarray(4,4+raw.readUInt32LE()))
  assert.deepEqual(Object.keys(table),['parts','ground','probe'])
  if(table.ground)assert.equal(table.probe,null)
  else assert.equal(Buffer.from(table.probe,'base64').length,8192)
  assert(table.parts.length>0&&table.parts.every(a=>a.length===12))
  for(const marker of ['/Users/','file:///','github_pat_','-----BEGIN PRIVATE KEY-----','.blend'])assert(!raw.includes(marker))
}
for(const entry of fs.readdirSync(dir))assert(fs.lstatSync(dir+entry).isFile())
assert(!/testView|crypto\.subtle\.decrypt|noKey|Unable to unlock the model|包含密钥|id="asset"/.test(html))
assert(html.includes('DecompressionStream'))
assert(!html.includes('doorAction'))
assert(fs.readFileSync(dir+'NOTICE.txt','utf8').includes('fflate'))
const payload=fs.readFileSync(dir+file)
assert.equal(file,'scene-'+createHash('sha256').update(payload).digest('hex').slice(0,16)+'.bin')
const bytes=gunzipSync(payload)
assert(payload.length<bytes.length,'Expected a smaller gzip transfer')
const end=4+bytes.readUInt32LE()
const data=JSON.parse(bytes.subarray(4,end))
const proxy=data.site.section
const vertices=Buffer.from(proxy.p,'base64').length/6
assert(vertices>500&&vertices<65535)
for(const [k,stride] of [['d',3],['n',3],['c',1]])assert.equal(Buffer.from(proxy[k],'base64').length,vertices*stride)
assert(Buffer.from(proxy.c,'base64').every(x=>x<128))
const tris=Buffer.from(proxy.i,'base64')
assert(tris.length>0&&tris.length%6===0&&tris.length<6*48000)
for(let i=0;i<tris.length;i+=2)assert(tris.readUInt16LE(i)<vertices)
// A permissive simplification can collapse an isolated plank in
// the flyover even though its indexed mesh stays valid. Check the
// horizontal deck area in square metres after millimetre packing.
const points=Buffer.from(proxy.p,'base64')
let floorArea=0
for(let i=0;i<tris.length;i+=6){
  const a=6*tris.readUInt16LE(i),b=6*tris.readUInt16LE(i+2),c=6*tris.readUInt16LE(i+4)
  if(points.readInt16LE(a+2)||points.readInt16LE(b+2)||points.readInt16LE(c+2))continue
  const x=points.readInt16LE(a),z=points.readInt16LE(a+4)
  const cross=(points.readInt16LE(b+4)-z)*(points.readInt16LE(c)-x)
             -(points.readInt16LE(b)-x)*(points.readInt16LE(c+4)-z)
  floorArea+=Math.max(0,cross)/2e6
}
assert(floorArea>93&&floorArea<96,'Unexpected open floor coverage')
delete data.site.section
const fields=['rooms','nav','lighting','zones','en','site']
assert.deepEqual(Object.keys(data),fields)
for(const name of fields)assert.deepEqual(data[name],JSON.parse(fs.readFileSync(name+'.json')))
data.site.section=proxy
assert(bytes.subarray(end).equals(readHouse()))
assert(!bytes.includes('.blend'))
assert(!/\.blend\b/.test(html))
for(const content of [bytes,Buffer.from(html)]){
  for(const marker of ['/Users/','file:///','github_pat_','-----BEGIN PRIVATE KEY-----']){
    assert(!content.includes(marker),'Unexpected source metadata in Pages output')
  }
}

// Exercise the actual browser loader against a single, local, chunked response.
// Include browsers without native gzip support. No HTTP server is needed.
const native=globalThis.DecompressionStream, originalFetch=globalThis.fetch
Object.assign(globalThis,{
  PACKET:file, PACKET_GZIP:true, PACKET_INFO_SIZE:end, PACKET_GLB_SIZE:bytes.length-end,
  document:{getElementById:()=>null}
})
try{
  for(const decoder of [native,undefined]){
    globalThis.DecompressionStream=decoder
    let requests=0, offset=0
    globalThis.fetch=async (name,options)=>{
      assert.equal(++requests,1)
      assert.equal(name,file)
      assert.equal(options.credentials,'omit')
      return new Response(new ReadableStream({
        pull(controller){
          if(offset===payload.length)return controller.close()
          const chunk=payload.subarray(offset,offset+65536)
          offset+=chunk.length
          controller.enqueue(chunk)
        }
      }))
    }
    const progress=[]
    const {cfg,glb}=await loadPacket(value=>{
      assert(value>=0 && value<=1 && value>=(progress.at(-1)??0))
      progress.push(value)
    })
    assert.equal(progress[0],0)
    assert.equal(progress.at(-1),1)
    assert(progress.some(p=>p>0 && p<1))
    assert.equal(requests,1)
    assert.deepEqual(cfg,data)
    assert(glb instanceof ArrayBuffer && Buffer.from(glb).equals(bytes.subarray(end)))
  }
}finally{
  globalThis.fetch=originalFetch
  globalThis.DecompressionStream=native
  for(const prop of ['document','PACKET','PACKET_GZIP','PACKET_INFO_SIZE','PACKET_GLB_SIZE'])delete globalThis[prop]
}
console.log('Public build verified. Native and fallback gzip decoders reproduce the current model and configuration.')
