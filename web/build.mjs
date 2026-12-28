import fs from 'node:fs'
import {build} from 'esbuild'
import {randomBytes,createCipheriv} from 'node:crypto'
const site=process.argv.includes('--publish'), offline=process.argv.includes('--offline');
const mode=site?'public':offline?'offline':'dev'
const dst='dist/'+mode+'/'
fs.mkdirSync(dst,{recursive:true})
const rooms=JSON.parse(fs.readFileSync('rooms.json')),nav=fs.existsSync('nav.json')?JSON.parse(fs.readFileSync('nav.json')):null
const lighting=JSON.parse(fs.readFileSync('lighting.json')),zones=JSON.parse(fs.readFileSync('zones.json'))
const en=JSON.parse(fs.readFileSync('en.json'))
const cfg=Buffer.from(JSON.stringify({rooms,nav,lighting,zones,en,site:JSON.parse(fs.readFileSync('site.json'))})),glb=fs.readFileSync('house.glb')
const header=Buffer.alloc(4); header.writeUInt32LE(cfg.length)
const packet=Buffer.concat([header,cfg,glb])
let data=packet, file='scene.bin'
if(site){
 if(!nav)throw new Error("Missing navigation data");
 if(!fs.existsSync('.key'))fs.writeFileSync('.key',randomBytes(32),{mode:0o600,flag:'wx'})
 const key=fs.readFileSync('.key'),iv=randomBytes(12)
 const c=createCipheriv('aes-256-gcm',key,iv)
 data=Buffer.concat([iv,c.update(packet),c.final(),c.getAuthTag()])
 file='view-'+randomBytes(6).toString('hex')+'.bin'
}
const bundle=await build({entryPoints:['app.js'],bundle:true,format:'iife',minify:true,legalComments:'none',write:false,
 define:{SITE:JSON.stringify(site),DEBUG:JSON.stringify(mode==='dev'),PACKET:JSON.stringify(file)}})
const script=bundle.outputFiles[0].text.replaceAll('</script','<\\/script')
let html=fs.readFileSync('page.html','utf8').replace('/* viewer */',()=>script)
if(offline)html=html.replace('<script>',()=>'<script id="asset" type="application/octet-stream">'+packet.toString('base64')+'</script><script>')
else fs.writeFileSync(dst+file,data)
fs.writeFileSync(dst+'index.html',html)
fs.writeFileSync(dst+'NOTICE.txt',['three/LICENSE','meshoptimizer/LICENSE.md'].map(path=>fs.readFileSync('node_modules/'+path,'utf8')).join('\n\n'))
console.log(mode,file,packet.length,html.length)
