// Static floor clearance. The caller separately handles animated door leaves.
export function createNav({x0,z0,w,h,step,mask}) {
  const cells=new Uint8Array(w*h);
  const bytes=atob(mask);
  let index=0,scale=1;
  for(let j=0;j<bytes.length;j++) {
    const b=bytes.charCodeAt(j);
    index+=(b&127)*scale;
    if(b<128) {cells[index]=1;scale=1;}
    else scale*=128;
  }
  for(let p=w+1;p<cells.length;p++) cells[p]^=cells[p-1]^cells[p-w]^cells[p-w-1];
  function can(x,z) {
    const col=Math.floor((x-x0)/step),row=Math.floor((z-z0)/step);
    return col>=0 && row>=0 && col<w && row<h && cells[col+row*w]===1;
  }
  function move(x,z,dx,dz) {
    if(!Number.isFinite(dx)||!Number.isFinite(dz)||!can(x,z))return [x,z];
    const count=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))/(step*.5)));
    const sx=dx/count,sz=dz/count;
    for(let j=0;j<count;j++) {
      const ax=x+sx,az=z+sz;
      const horizontal=can(ax,z),vertical=can(x,az);
      if(can(ax,az)&&(horizontal||vertical)){ x=ax; z=az; }
      else if (horizontal && sx && (!vertical || Math.abs(sx)>=Math.abs(sz))) x=ax;
      else if(vertical && sz) z=az;
      else break;
    }
    return [x,z];
  }
  return {can,move};
}
