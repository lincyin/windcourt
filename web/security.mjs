import {userInfo} from 'node:os'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createDecipheriv} from 'node:crypto'
const key=fs.readFileSync('.key'),file=fs.readFileSync('dist/public/index.html','utf8').match(/view-[a-f0-9]{12}\.bin/)[0]
const blob=fs.readFileSync('dist/public/'+file), dec=createDecipheriv('aes-256-gcm',key,blob.subarray(0,12))
dec.setAuthTag(blob.subarray(-16))
const orig=Buffer.concat([dec.update(blob.subarray(12,-16)),dec.final()])
assert(orig.equals(fs.readFileSync('dist/dev/scene.bin')))
assert(orig.subarray(4+orig.readUInt32LE()).equals(fs.readFileSync('house.glb')))
const hidden=[key,key.toString('hex'),key.toString('base64url'),key.toString('base64'),'/Users/',userInfo().username,'海文','Windcourt','windcourt','主卧台盆','衣帽间','玄关','客卫','餐厅','lighting.json','zones.json','rooms.json','nav.json',...JSON.parse(fs.readFileSync('lighting.json')).rooms.flat().map(([,name])=>name),fs.readFileSync('nav.json').subarray(30,144)]
for(const name of [file,'index.html','NOTICE.txt']){
 const b=fs.readFileSync('dist/public/'+name)
 hidden.forEach((s,i)=>assert(!b.includes(s),name+' failed check '+i))
}
console.log('Authenticated, byte-for-byte identical to the latest model. No local names, key, unencrypted map or room labels.')
