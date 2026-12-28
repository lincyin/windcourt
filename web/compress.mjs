import {gzipSync} from 'node:zlib'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'
import fs from 'node:fs'
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready])
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const doc=await io.read(process.argv[2]||'../export/radiance.glb')
const top=d=>d.getRoot().listScenes()[0].listChildren().map(n=>[n.getName(),n.getTranslation(),Object.keys(n.getExtras()),n.listChildren().length])
console.log('before',top(doc))
await doc.transform(meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:16,quantizeNormal:14,quantizeTexcoord:16,quantizeColor:12,quantizationVolume:'scene'}))
const buf=await io.writeBinary(doc)
const back=await io.readBinary(buf)
console.log('after',top(back))
console.log('compressed',buf.length)
fs.writeFileSync('house.glb',buf)
fs.writeFileSync('house.glb.gz',gzipSync(buf,{level:9}))
