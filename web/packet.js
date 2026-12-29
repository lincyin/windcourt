import {Gunzip} from 'three/addons/libs/fflate.module.js'

// Each block ends on a base64 boundary. Limit temporary strings on file://.
async function readEmbedded(text,append){
  const step=65536
  for(let i=0;i<text.length;i+=step){
    if(i && i%(step*128)===0)await new Promise(resolve=>setTimeout(resolve,0))
    const block=text.slice(i,i+step).replace(/-/g,'+').replace(/_/g,'/')
    if(Uint8Array.fromBase64)append(Uint8Array.fromBase64(block))
    else{
      const raw=atob(block), bytes=new Uint8Array(raw.length)
      for(let j=0;j<raw.length;j++)bytes[j]=raw.charCodeAt(j)
      append(bytes)
    }
  }
}

async function readResponse(response,append){
  if(!response.ok)throw 'download'
  let stream=response.body, decoder
  if(PACKET_GZIP){
    if(stream?.pipeThrough && typeof DecompressionStream==='function'){
      stream=stream.pipeThrough(new DecompressionStream('gzip'))
    }else decoder=new Gunzip(append)
  }
  const push=decoder ? chunk=>decoder.push(chunk,false) : append
  if(stream?.getReader){
    const reader=stream.getReader()
    try{
      for(;;){
        const {value,done}=await reader.read()
        if(done)break
        push(value)
      }
    }catch(e){
      await reader.cancel().catch(()=>{})
      throw e
    }
  }else{
    const raw=new Uint8Array(await response.arrayBuffer())
    for(let i=0;i<raw.length;i+=65536)push(raw.subarray(i,i+65536))
  }
  if(decoder)decoder.push(new Uint8Array(0),true)
}

export async function loadPacket(onProgress){
  // Split the 4-byte length + JSON prefix from the GLB as bytes arrive.
  // The GLB goes straight into GLTFLoader's final ArrayBuffer, without slice().
  const info=new Uint8Array(PACKET_INFO_SIZE), model=new Uint8Array(PACKET_GLB_SIZE)
  let offset=0
  const total=info.length+model.length
  onProgress?.(0)
  function append(chunk){
    if(offset+chunk.length>info.length+model.length)throw 'download'
    if(offset<info.length){
      const length=Math.min(chunk.length,info.length-offset)
      info.set(chunk.subarray(0,length),offset)
      offset+=length
      chunk=chunk.subarray(length)
    }
    if(chunk.length){
      model.set(chunk,offset-info.length)
      offset+=chunk.length
    }
    onProgress?.(offset/total)
  }
  const asset=document.getElementById('asset')
  if(asset){
    await readEmbedded(asset.textContent,append)
    asset.remove()
  }else{
    try{
      const response=await fetch(PACKET,{credentials:'omit',referrerPolicy:'no-referrer'})
      await readResponse(response,append)
    }catch{
      // Network errors can also arrive after the response headers.
      throw 'download'
    }
  }
  if(offset!==info.length+model.length || new DataView(info.buffer).getUint32(0,true)!==info.length-4)throw 'download'
  const cfg=JSON.parse(new TextDecoder().decode(info.subarray(4)))
  return {cfg,glb:model.buffer}
}
