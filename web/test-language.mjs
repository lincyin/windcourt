import {readHouse} from './scene.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {preferredLanguage} from './language.js'

for(const [languages,language,expected] of [
  [['zh-Hans-CN','en-US'],'en','zh'],
  [['fr','zh-TW','en'],'fr','zh'],
  [['en-GB','zh-Hant'],'zh','en'],
  [['de-DE','ko'],'de','en'],
  [[], 'zh-HK','zh'],
  [undefined,'ZH_cn','zh'],
  [undefined,undefined,'en']
]) assert.equal(preferredLanguage({languages,language}),expected)

const read=file=>fs.readFileSync(new URL(file,import.meta.url))
const en=JSON.parse(read('en.json'))
const rooms=JSON.parse(read('rooms.json')).map(([label])=>label)
const lights=JSON.parse(read('lighting.json')).rooms.map(group=>group.map(([,label])=>label))
const glb=readHouse()
const doors=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12))).nodes
  .filter(n=>n.extras?.openAngle||n.extras?.slide).map(n=>n.extras.label)

function check(group,names) {
  assert.deepEqual(new Set(Object.keys(en[group])),new Set(names),group)
  for(const raw of names) {
    const label=en[group][raw]
    assert(label?.trim()&&!/\p{Script=Han}/u.test(label),group+' / '+raw)
  }
}
check('rooms',rooms)
check('doors',doors)
check('lights',lights.flat())
assert.equal(rooms.length,lights.length)
assert.equal(new Set(Object.values(en.rooms)).size,rooms.length)
for(const [i,group] of lights.entries()){
  assert.equal(new Set(group.map(raw=>en.lights[raw])).size,group.length,rooms[i])
}
console.log('Locale selection and translation coverage:',rooms.length,'rooms,',lights.flat().length,'lights,',doors.length,'doors')
