// Dimensions in mm. All pivots are on the support plane; a seat faces -Z.
export const categories=['seat','bag','bedside','lamp','plant']
export const products=new Map()
const define=(category,sku,brand,name,zh,width,depth,height,options={})=>{
  const item={category,sku,brand,name,zh,width,depth,height,...options}
  products.set(sku,item)
  return item
}
const seat=(...a)=>define('seat',...a),bag=(...a)=>define('bag',...a),
 bedside=(...a)=>define('bedside',...a),lamp=(...a)=>define('lamp',...a),plant=(...a)=>define('plant',...a)
const apple={source:'selection'}
const ikea={source:'ikea'}
seat('Poang','IKEA','POÄNG','POÄNG',680,830,1000,{...ikea})
seat('Hiroshima','Maruni','HIROSHIMA','HIROSHIMA',560,530,765,{...apple,native:'Hiroshima1',tuck:168})
seat('Grand','Cassina','LC3','LC3',990,730,620,{...apple,make:true})
seat('Womb','Knoll','Womb · Medium','Womb · 中号',889,787,794,{...apple,make:true})
seat('Bertoia','Knoll','Bertoia Side Chair','Bertoia 网椅',540,580,730,{...apple,make:true,tuck:210})
seat('CH25','Carl Hansen & Søn','CH25','CH25',710,730,730,{...apple,make:true})
seat('SoftPad','Herman Miller','Eames Soft Pad','Eames Soft Pad',584,584,870,{...apple,make:true,tuck:168})
seat('Embody','Herman Miller','Embody','Embody',746,694,1065,{round:true,tuck:152,base:618})
seat('GuestChair','Windcourt','Writing chair','曲木书椅',468,433,808,{tuck:178})
seat('Ottoman','IKEA','POÄNG · Ottoman','POÄNG 脚凳',680,543,390,{...ikea,tuck:543})
seat('PianoSeat','Windcourt','Piano bench','亚麻琴凳',680,370,470,{tuck:370})
bag('Ocean','MUJI','Relax · Indigo','舒适沙发 · 靛蓝',650,650,430,{soft:true})
bag('Bussan','IKEA','BUSSAN','BUSSAN',670,940,700,{...ikea,make:true,soft:true})
bag('Pebble','MUJI','Relax · Sand','舒适沙发 · 灰米',650,650,430,{soft:true})
bag('BussanFlat','IKEA','BUSSAN · Open','BUSSAN · 展开',670,1870,290,{...ikea,make:true,soft:true})
const lounge={source:'design',make:true,soft:true}
bag('Puuf','IDÉE','PUUF NEST','PUUF NEST',700,700,350,{...lounge,round:true,base:714})
bag('Sacco','Zanotta','Sacco Medium','Sacco · 中号',680,680,630,{...lounge})
bag('Canvas','sackit','Canvas Lounge','Canvas 休闲椅',800,960,700,{...lounge,model:'Canvas Lounge Chair'})
bag('Luxe','Yogibo','Luxe Lounger','Luxe Lounger',750,850,800,{...lounge,model:'Luxe Lounger Premium'})
bag('Butterfly','Ambient Lounge','Butterfly','Butterfly · 织纹',800,800,950,{...lounge,model:'Butterfly Sofa · Eco Weave'})
bedside('Nordkisa','IKEA','NORDKISA','NORDKISA',400,400,670,{...ikea,make:true})
bedside('Hemnes','IKEA','HEMNES','HEMNES',540,380,660,{...ikea,make:true})
bedside('GuestTable','Windcourt','Oak · Shelf','橡木抽屉柜',440,400,450,{drawer:'GuestBed',circuit:110,bulb:608})
bedside('OakTable','Windcourt','Oak · Low','低矮橡木柜',744,450,300,{drawer:'SuiteBed',circuit:61,bulb:528})
bedside('DrumTable','Windcourt','Oak · Drum','圆柱床边几',550,550,428,{round:true,circuit:80,bulb:656})
lamp('Lauters','IKEA','LAUTERS','LAUTERS',620,620,1510,{...ikea,bulb:1350,make:true,round:true})
lamp('Evedal','IKEA','EVEDAL','EVEDAL',410,410,1450,{...ikea,bulb:1320,circuit:116,round:true})
lamp('Okensand','IKEA','ÖKENSAND','ÖKENSAND',480,480,1540,{...ikea,bulb:878,make:true,round:true})
lamp('Hashira','Audo Copenhagen','Hashira','Hashira',300,300,830,{bulb:465,circuit:59,round:true})
lamp('Chimera','Artemide','Chimera','Chimera',200,200,1800,{bulb:985,circuit:60,round:true})
plant('Monstera','IKEA','MONSTERA','MONSTERA 龟背竹',432,396,410,{...ikea,make:true,pot:150})
plant('Dracaena','Windcourt','Dracaena','千年木',950,581,1801,{pot:324})
plant('Pothos','IKEA','EPIPREMNUM','EPIPREMNUM 绿萝',223,208,174,{...ikea,make:true,pot:96})
plant('Olive','Windcourt','Indoor tree','小叶乔木',248,531,1608,{pot:174})
plant('Plant20','Windcourt','Corner tree','陶盆小乔木',366,409,1460,{pot:310})
plant('Palm','Windcourt','Parlour palm','袖珍椰子',444,497,503,{pot:195})
plant('Aspidistra','Windcourt','Cast iron plant','一叶兰',352,370,910,{pot:258})
plant('Peperomia','Windcourt','Peperomia','西瓜皮椒草',260,229,304,{pot:146})
plant('Basil','Windcourt','Basil','罗勒',169,183,269,{pot:128})
plant('Fern','Windcourt','Maidenhair fern','铁线蕨',296,241,214,{pot:124})
// Smaller windowsill specimens can be edited and duplicated in situ.
const pots=[
 [219,229,338,138],[178,191,258,125],[244,267,438,170],[300,247,622,195],
 [251,194,292,132],[305,316,634,239],[122,146,225,95],[198,252,307,143],
 [331,223,379,160],[151,160,202,124],[150,152,242,105],[130,119,202,95],
 [468,300,936,247],[172,192,375,138],[216,172,277,125],[144,133,174,103],
 [317,308,468,170],[131,161,237,115],[174,175,274,125],null,
 [111,137,198,95],[213,186,263,137],[153,161,230,101],[155,153,276,109],
 null,[84,82,144,78]
]
pots.forEach((dims,i)=>{
 if(!dims)return
 const [w,d,h,pot]=dims
 plant('Plant'+String(i+1).padStart(2,'0'),'Windcourt','Potted plant','陶盆绿植',w,d,h,{pot,hidden:true})
})
export const collection=[...products.values()].filter(x=>!x.hidden)
export const productName=(item,zh)=>zh?item.zh:item.name
export const measure=item=>[item.width,item.depth,item.height].map(v=>Math.round(v/10)).join(' × ')+' cm'
export const spec=p=>products.get(p.sku)
export const samePose=(a,b)=>!!a&&!!b&&a.sku===b.sku&&a.x===b.x&&a.z===b.z&&a.y===b.y&&a.a===b.a
export const rad=Math.PI/180
export function startingPiece({piece,anchor}){
 const [x,y,z,a]=anchor
 const sku=piece.startsWith('Hiroshima')?'Hiroshima':piece
 if(!products.has(sku))throw new Error('Missing model '+piece)
 return {id:piece,sku,x:x+(piece==='Fern'?.11:0),z:z+(piece==='Fern'?.14:0),y,a:a+(['Embody','GuestChair'].includes(piece)?180:0)}
}
export const layoutKey='windcourt.layout.1'
export const maxExtra=60
export const snapshot=rows=>JSON.stringify(rows.map(p=>[p.id,p.sku,p.x,p.z,p.y,p.a]))
// The local record contains only item codes, positions and headings.
// Treat malformed or unsupported records as absent. No light state is saved.
export function restore(text,originals){
 if(typeof text!=='string'||text.length>24000)return
 try{
   const rows=JSON.parse(text),ids=new Set()
   if(!Array.isArray(rows)||rows.length>originals.size+maxExtra)return
   return rows.map(row=>{
     if(!Array.isArray(row)||row.length!==6)throw Error()
     const [id,sku,x,z,y,a]=row,original=originals.get(id)
     if(typeof id!=='string'||ids.has(id)||(!original&&!/^add[1-9]\d{0,4}$/.test(id))||
       !products.has(sku)||(original&&spec(original).category!==products.get(sku).category)||![x,y,z,a].every(Number.isFinite)||Math.abs(x)>6.6||Math.abs(z)>6.4||y<-.03||y>2.31||Math.abs(a)>720)throw Error()
     ids.add(id)
     return {id,sku,x,z,y,a}
   })
 }catch{return}
}
