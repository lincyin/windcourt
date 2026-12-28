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
assert.deepEqual(fs.readdirSync(dir).sort(),['NOTICE.txt','index.html',file])
for(const entry of fs.readdirSync(dir))assert(fs.lstatSync(dir+entry).isFile())
assert(!/testView|crypto\.subtle\.decrypt|noKey|Unable to unlock the model|包含密钥|id="asset"/.test(html))
assert(html.includes('DecompressionStream'))
assert(fs.readFileSync(dir+'NOTICE.txt','utf8').includes('fflate'))
const payload=fs.readFileSync(dir+file)
assert.equal(file,'scene-'+createHash('sha256').update(payload).digest('hex').slice(0,16)+'.bin')
const bytes=gunzipSync(payload)
assert(payload.length<bytes.length,'Expected a smaller gzip transfer')
const end=4+bytes.readUInt32LE()
const data=JSON.parse(bytes.subarray(4,end))
const fields=['rooms','nav','lighting','zones','en','site']
assert.deepEqual(Object.keys(data),fields)
for(const name of fields)assert.deepEqual(data[name],JSON.parse(fs.readFileSync(name+'.json')))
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
