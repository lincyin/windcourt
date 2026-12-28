import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'

// Keep the Meshopt GLB losslessly packed on disk. The web viewer still
// streams a single gzip payload including the room and lighting metadata.
export function readHouse(){
  return gunzipSync(readFileSync(new URL('house.glb.gz',import.meta.url)))
}
