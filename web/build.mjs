import {atlas} from './atlas-build.mjs'
import {section} from './section.mjs'
import {readHouse} from './scene.mjs'
import fs from 'node:fs'
import {build} from 'esbuild'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
const site=process.argv.includes('--publish'), offline=process.argv.includes('--offline');
if(site&&offline)throw new Error('Choose --publish or --offline')
const mode=site?'public':offline?'offline':'dev'
const dst='dist/'+mode+'/'
fs.mkdirSync(dst,{recursive:true})
const rooms=JSON.parse(fs.readFileSync('rooms.json')),nav=fs.existsSync('nav.json')?JSON.parse(fs.readFileSync('nav.json')):null
const lighting=JSON.parse(fs.readFileSync('lighting.json')),zones=JSON.parse(fs.readFileSync('zones.json'))
const en=JSON.parse(fs.readFileSync('en.json'))
const glb=readHouse(),survey=JSON.parse(fs.readFileSync('site.json'))
survey.section=await section(glb)
const cfg=Buffer.from(JSON.stringify({rooms,nav,lighting,zones,en,site:survey}))
const header=Buffer.alloc(4); header.writeUInt32LE(cfg.length)
const packet=Buffer.concat([header,cfg,glb])
if(site && !nav)throw new Error('Missing navigation data')
// Keep the .bin extension so static servers serve the gzip payload as-is.
const payload=site?gzipSync(packet,{level:9}):packet
const file=site?'scene-'+createHash('sha256').update(payload).digest('hex').slice(0,16)+'.bin':'scene.bin'
const {basis,packets}=await atlas(survey.grade)
const parts=Object.fromEntries(Object.entries(packets).map(([key,{file,bytes}])=>{
 if(!offline)fs.writeFileSync(dst+file,bytes)
 return [key,offline?bytes.toString('base64'):file]
}))
if(!offline){
 const keep=new Set(Object.values(parts))
 for(const old of fs.readdirSync(dst)){
   if(!keep.has(old)&&/^city-[a-f0-9]{16}\.bin$/.test(old))fs.unlinkSync(dst+old)
 }
}
const bundle=await build({entryPoints:['app.js'],bundle:true,format:'iife',minify:true,legalComments:'none',write:false,
 define:{CITY_BASE:JSON.stringify(basis),CITY_PARTS:JSON.stringify(parts),DEBUG:JSON.stringify(mode==='dev'),PACKET:JSON.stringify(file),PACKET_GZIP:JSON.stringify(site),
         PACKET_INFO_SIZE:String(header.length+cfg.length),PACKET_GLB_SIZE:String(glb.length)}})
const script=bundle.outputFiles[0].text.replaceAll('</script','<\\/script')
let html=fs.readFileSync('page.html','utf8').replace('</style>',()=>fs.readFileSync('furniture.css','utf8')+'</style>').replace('/* viewer */',()=>script)
if(offline)html=html.replace('<script>',()=>'<script id="asset" type="application/octet-stream">'+packet.toString('base64')+'</script><script>')
else fs.writeFileSync(dst+file,payload)
fs.writeFileSync(dst+'index.html',html)
const notices=['three/LICENSE','meshoptimizer/LICENSE.md'].map(path=>fs.readFileSync('node_modules/'+path,'utf8'))
// Three ships the MIT-licensed fflate module with a link to its license.
notices.push('fflate (https://github.com/101arrowz/fflate)\n'+
  notices[1].replace(/^Copyright .*$/m,'Copyright (c) 2020 Arjun Barrett'))
notices.push('Local map geometry © OpenStreetMap contributors, ODbL 1.0. Building heights and architectural details include estimates.\nhttps://www.openstreetmap.org/copyright\nhttps://github.com/lincyin/windcourt/blob/main/web/district.json')
notices.push('Terrain derived from Mapzen Terrain Tiles on AWS. SRTM terrain data courtesy of the U.S. Geological Survey. GMTED2010 data provided by USGS and NGA.\nhttps://registry.opendata.aws/terrain-tiles/\nhttps://github.com/tilezen/joerd/blob/master/docs/attribution.md')
notices.push('Nanshan skyline and park geometry © OpenStreetMap contributors, ODbL 1.0. Architectural models are interpretive.\nhttps://www.openstreetmap.org/copyright\nhttps://github.com/lincyin/windcourt/blob/main/web/metropolis.json\nhttps://github.com/lincyin/windcourt/blob/main/web/waterside.json')
notices.push('Tencent is a trademark of Tencent Holdings Limited. Its building signage is modelled for identification only. Letterforms adapted from Tencent logo 2017.\nhttps://commons.wikimedia.org/wiki/File:Tencent_logo_2017.svg')
fs.writeFileSync(dst+'NOTICE.txt',notices.join('\n\n'))
if(site){
 // Leave only the currently referenced packet in the generated Pages directory.
 for(const old of fs.readdirSync(dst)){
   if(old!==file && /^(?:view-[a-f0-9]{12}|scene-[a-f0-9]{16})\.bin$/.test(old))fs.unlinkSync(dst+old)
 }
}
console.log(mode,file,payload.length,'bytes,',packet.length,'uncompressed,',html.length,'HTML characters')
