import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

const dir='dist/public/'
const html=fs.readFileSync(dir+'index.html','utf8')
const [file]=new Set(html.match(/scene-[a-f0-9]{16}\.bin/g))
assert(file,'Expected a relative scene packet')
assert.deepEqual(fs.readdirSync(dir).sort(),['NOTICE.txt','index.html',file])
for(const entry of fs.readdirSync(dir))assert(fs.lstatSync(dir+entry).isFile())
assert(!/testView|crypto\.subtle\.decrypt|noKey|Unable to unlock the model|包含密钥|id="asset"/.test(html))
const bytes=fs.readFileSync(dir+file)
assert.equal(file,'scene-'+createHash('sha256').update(bytes).digest('hex').slice(0,16)+'.bin')
const end=4+bytes.readUInt32LE()
const data=JSON.parse(bytes.subarray(4,end))
const fields=['rooms','nav','lighting','zones','en','site']
assert.deepEqual(Object.keys(data),fields)
for(const name of fields)assert.deepEqual(data[name],JSON.parse(fs.readFileSync(name+'.json')))
assert(bytes.subarray(end).equals(fs.readFileSync('house.glb')))
assert(!bytes.includes('.blend'))
assert(!/\.blend\b/.test(html))
for(const payload of [bytes,Buffer.from(html)]){
  for(const marker of ['/Users/','file:///','github_pat_','-----BEGIN PRIVATE KEY-----']){
    assert(!payload.includes(marker),'Unexpected source metadata in Pages output')
  }
}
console.log('Public build verified. The viewer loads the current model directly.')
