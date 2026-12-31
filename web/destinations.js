import {atHome} from './site-frame.js'
import {landmarks} from './places.js'

// Miniature silhouettes keep the map list legible without on-map labels.
const icons={
 tencent:'M3 21V6h6v15m6 0V3h6v18M2 9h8v3H2zM9 15h7v3H9m0-9 6-3m0 3-5 3M1 21h22',
 innovation:'M3 21V3h7v18m4 0V6h7v15M9 11l6-2v3l-6 2m0 3 6-2v2l-6 2M1 21h22',
 resources:'M3 21h18M6 21C5 15 7 6 12 2c5 4 7 13 6 19M10 21q-.7-13 2-19 2.7 6 2 19',
 cocoon:'M2 14q0-6 10-6t10 6v2q0 3-10 3T2 16zm0-1q2 3 10 3t10-3M12 11a3.5 1.3 0 1 1 7 0 3.5 1.3 0 1 1-7 0',
 talent:'M2 15h20M4 15v-3c4-4 12-4 16 0v3M6 10V6m12 4V6M3 19q2-2 4 0t5 0 5 0 4 0',
 coastal:'M2 21h20M3 21V9l6-2v14m1-10 6-2v12m0-16 5-2v18M3 17h18M9 7V3l5 3',
 poly:'M2 16c-1-6 4-10 10-10s11 4 10 10l-1 2H3zM6 18v-3c2-3 10-3 12 0v3M4 11l7-5m-2 6 6-5m-1 5 5-3',
 hanking:'M2 21h20M5 21V6l8-3v18m3 0V5l3 2v14M13 6l3 3-3 3 3 3-3 3M7 9l4-2m-4 6 4-2'
}
const closeViews={
 tencent:{key:'tencent-sign',xyz:[165,16,-412.7],size:[47,31],portrait:38,view:[1.345,.131]},
 talent:{key:'talent-bridge',xyz:[1222,-3,-2182],size:[157,138],portrait:97,view:[2.006,.103]}
}
export function detailOf(place){
 const extra=closeViews[place.key]
 if(extra)return {...place,...extra,xyz:atHome(extra.xyz),parent:place.key}
}
export function nextSite(hit,current){
 if(!hit)return
 return hit.key===current?.key?detailOf(hit):hit
}
export function destination(id=location.hash){
 const key=id.slice(1).toLowerCase()
 const hit=landmarks.find(p=>p.key===key||closeViews[p.key]?.key===key)
 return hit?.key===key?hit:hit&&detailOf(hit)
}
export function destinations({onChange,visit,opening}){
 const toggle=document.querySelector('#places')
 const panel=document.querySelector('#landmarks')
 const opts=[]
 function close(focus=false){
   if(panel.hidden)return
   panel.hidden=true;toggle.setAttribute('aria-expanded','false')
   if(focus)toggle.focus({preventScroll:true})
 }
 function show(focus){
   opening()
   panel.hidden=false;toggle.setAttribute('aria-expanded','true')
   if(focus)(panel.querySelector('[aria-current="location"]')||opts[0]).focus()
 }
 function current(key){
   for(const el of opts){
     if(el.dataset.site===key)el.setAttribute('aria-current','location')
     else el.removeAttribute('aria-current')
   }
 }
 for(const p of landmarks){
   const b=document.createElement('button')
   b.type='button';b.dataset.site=p.key
   const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path')
   path.setAttribute('d',icons[p.key])
   svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.append(path)
   const label=document.createElement('span')
   b.append(svg,label);panel.append(b);opts.push(b)
   onChange(()=>label.textContent=p.name[+!document.documentElement.lang.startsWith('zh')])
   b.onclick=()=>{close();visit(p)}
 }
 toggle.onclick=e=>panel.hidden?show(e.detail===0):close(true)
 toggle.addEventListener('keydown',e=>{
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){
     e.preventDefault();show(true)
   }
 })
 panel.addEventListener('keydown',e=>{
   const i=opts.indexOf(e.target)
   const k=({ArrowDown:i+1,ArrowUp:i-1,Home:0,End:opts.length-1})[e.key]
   if(k!=null){
     e.preventDefault();opts[(k+opts.length)%opts.length].focus()
   }
 })
 document.addEventListener('keydown',e=>{
   if(!panel.hidden&&e.key==='Escape'){e.preventDefault();close(true)}
 })
 function dismiss(e){
   if(panel.hidden||panel.contains(e.target)||toggle.contains(e.target))return
   close()
   if(e.type==='pointerdown'&&e.target.tagName==='CANVAS'){e.preventDefault();e.stopPropagation()}
 }
 document.addEventListener('focusin',dismiss)
 document.addEventListener('pointerdown',dismiss,true)
 return {close,current,get open(){return !panel.hidden}}
}
