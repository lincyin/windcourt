import * as T from 'three'

// One 64 KiB field for cloud density and long bands of wind over water.
// Sample at world-space positions. Mip levels stabilize grazing views.
export const field=(()=>{
 let seed=1944
 const pixels=new Uint8Array(256*256)
 for(let i=0;i<pixels.length;i++)pixels[i]=(seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>24
 const field=new T.DataTexture(pixels,256,256,T.RedFormat)
 field.wrapS=field.wrapT=T.RepeatWrapping
 field.magFilter=T.LinearFilter;field.minFilter=T.LinearMipmapLinearFilter
 field.generateMipmaps=true;field.needsUpdate=true
 return field
})()
