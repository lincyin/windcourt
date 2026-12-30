// Static floor clearance. The caller separately handles animated door leaves.
export function decodeGrid({w,h},mask) {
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
  return cells
}
export function createNav(data){
  const {x0,z0,w,h,step,mask}=data
  const fixed=decodeGrid(data,mask),cells=fixed.slice()
  function can(x,z) {
    const col=Math.floor((x-x0)/step),row=Math.floor((z-z0)/step);
    return col>=0 && row>=0 && col<w && row<h && cells[col+row*w]===1;
  }
  // Exact grid traversal. At a shared corner both cells beside the ray must be
  // free. The map already includes the walker's radius and all static obstacles.
  function clear(x,z,X,Z){
    if(!can(x,z)||!can(X,Z))return false
    const a=(x-x0)/step,b=(z-z0)/step,c=(X-x0)/step,d=(Z-z0)/step
    let i=Math.floor(a),j=Math.floor(b)
    const I=Math.floor(c),J=Math.floor(d),sx=Math.sign(c-a),sz=Math.sign(d-b)
    const tx=1/Math.abs(c-a),tz=1/Math.abs(d-b)
    let u=sx?(sx>0?i+1-a:a-i)*tx:Infinity,v=sz?(sz>0?j+1-b:b-j)*tz:Infinity
    while(i!==I||j!==J){
      if(i!==I&&j!==J&&Math.abs(u-v)<1e-9){
        if(!cells[i+sx+j*w]||!cells[i+(j+sz)*w])return false
        i+=sx;j+=sz;u+=tx;v+=tz
      }else if(j===J||i!==I&&u<v){i+=sx;u+=tx}
      else{j+=sz;v+=tz}
      if(!cells[i+j*w])return false
    }
    return true
  }
  // Choose a local tangent rather than discarding one global coordinate. The
  // short probe averages the 1 cm stair-steps along an angled chair or sofa.
  const fan=Array.from({length:19},(_,i)=>{
    const a=(i<16?(i+1)*5:[85,88,89][i-16])*Math.PI/180
    return [Math.cos(a),Math.sin(a)]
  })
  let bias=1,lastX,lastZ,lastDX,lastDZ
  function move(x,z,dx,dz,gate,slide=true){
    const length=Math.hypot(dx,dz)
    if(!Number.isFinite(length)||length<1e-10||!can(x,z))return [x,z]
    const u=dx/length,v=dz/length
    if(x!==lastX||z!==lastZ||u*lastDX+v*lastDZ<.94)bias=1
    const free=(X,Z)=>clear(x,z,X,Z)&&(!gate||gate(x,z,X,Z,false)===true)
    // A head-on collision should only deflect us if a nearby edge leads to
    // usable space. A long flat wall stops us instead of moving us sideways.
    function edge(){
      const signs=[bias,-bias]
      for(let k=1;k<=23;k++){
        for(let j=0;j<2;j++){
          const s=signs[j];if(!s)continue
          const X=x-v*s*k*.03,Z=z+u*s*k*.03
          if(!free(X,Z)){signs[j]=0;continue}
          if(clear(X,Z,X+u*.14,Z+v*.14)&&(!gate||gate(X,Z,X+u*.14,Z+v*.14,false)===true))return s
        }
        if(!signs[0]&&!signs[1])break
      }
      return 0
    }
    function tangent(){
      let checkedEdge=false
      for(const [c,s] of fan){
        // Commit to a clear bypass before a nearly sideways tangent uses up
        // the small gap needed to glide over a diagonal's pixel-sized steps.
        if(!checkedEdge&&c<.4){
          checkedEdge=true
          const side=edge()
          if(side){bias=side;return [-v*side,u*side,.53]}
        }
        for(const side of [bias,-bias]){
          const a=u*c-v*s*side,b=v*c+u*s*side
          const probe=c<.17 ? .18 : .09
          if(!free(x+a*probe,z+b*probe))continue
          // Very shallow glances still slide, but don't drift along a wall
          // when the same minute forward component is possible on both sides.
          if(c<.17&&free(x+(u*c+v*s*side)*probe,z+(v*c-u*s*side)*probe))continue
          bias=side;return [a,b,.42+.58*c]
        }
      }
      return null
    }
    const steps=Math.ceil(length/.012),stride=length/steps
    for(let i=0;i<steps;i++){
      const X=x+u*stride,Z=z+v*stride
      // Reserve a full cell diagonal plus one substep so a straight
      // approach to an angled face leaves room for lateral movement.
      const probe=slide ? .012+Math.SQRT2*step+.002 : stride
      const allowed=gate?gate(x,z,x+u*probe,z+v*probe,true):true
      if(allowed==='wait')break
      const direct=allowed&&clear(x,z,X,Z)
      if(slide&&(!direct||!clear(x,z,x+u*probe,z+v*probe))){
        const side=tangent()
        if(side){
          x+=side[0]*stride*side[2];z+=side[1]*stride*side[2];continue
        }
      }
      if(!direct)break
      x=X;z=Z
    }
    lastX=x;lastZ=z;lastDX=u;lastDZ=v
    return [x,z]
  }

  // Only plan click-to-walk routes. The coarser graph keeps a search small
  // on phones; every edge and shortcut is still verified on the original grid.
  function route(x,z,X,Z,gate){
    if(!can(x,z)||!Number.isFinite(X+Z))return []
    const see=(a,b,c,d)=>clear(a,b,c,d)&&(!gate||gate(a,b,c,d,'plan')===true)
    if(!can(X,Z)){
      // Clicking next to an object often hits the floor within its padded rim.
      let r=.22,near
      for(let j=-.21;j<=.21;j+=step)for(let i=-.21;i<=.21;i+=step){
        const d=Math.hypot(i,j)
        if(d<r&&can(X+i,Z+j)){r=d;near=[X+i,Z+j]}
      }
      if(!near)return []
      ;[X,Z]=near
    }
    if(see(x,z,X,Z))return [[X,Z]]
    const stride=Math.max(1,Math.round(.05/step)),size=stride*step
    const W=Math.ceil(w/stride),H=Math.ceil(h/stride)
    const xAt=i=>x0+(i%W)*size+step*.5,zAt=i=>z0+Math.floor(i/W)*size+step*.5
    const from=new Int32Array(W*H),queue=new Int32Array(W*H)
    let n=0,hit=-1
    const ix=Math.round((x-x0-step*.5)/size),iz=Math.round((z-z0-step*.5)/size)
    for(let j=iz-1;j<=iz+1;j++)for(let i=ix-1;i<=ix+1;i++){
      const p=i+j*W
      if(i>=0&&i<W&&j>=0&&j<H&&see(x,z,xAt(p),zAt(p))){from[p]=-1;queue[n++]=p}
    }
    const offsets=[1,-1,W,-W,W+1,W-1,-W+1,-W-1]
    for(let k=0;k<n;k++){
      const p=queue[k],a=xAt(p),b=zAt(p)
      if(Math.abs(a-X)<.1&&Math.abs(b-Z)<.1&&see(a,b,X,Z)){hit=p;break}
      for(const offset of offsets){
        const q=p+offset
        if(q<0||q>=from.length||from[q]||Math.abs(p%W-q%W)>1)continue
        const c=xAt(q),d=zAt(q)
        if(see(a,b,c,d)){from[q]=p+1;queue[n++]=q}
      }
    }
    if(hit===-1)return []
    const points=[[X,Z]],out=[]
    for(let p=hit;p>=0;p=from[p]-1)points.push([xAt(p),zAt(p)])
    // String pulling avoids steering along every cell of the route.
    for(let i=points.length-1;i>=0;){
      let next=0
      while(next<i&&!see(x,z,...points[next]))next++
      ;[x,z]=points[next];out.push(points[next]);i=next-1
    }
    return out
  }
  // Rebuild only the affected floor footprints at commit time. The
  // navigation code, sliding probes and paths all read the very same grid.
  function furnish(shapes){
    cells.set(fixed)
    for(const {x,z,u,v,c,s,round,reach,top,y} of shapes){
      if(y>=1.8||top<.095||y>.12)continue
      const pad=.148,extent=reach+pad
      const i0=Math.max(0,Math.floor((x-x0-extent)/step)),i1=Math.min(w-1,Math.ceil((x-x0+extent)/step))
      const j0=Math.max(0,Math.floor((z-z0-extent)/step)),j1=Math.min(h-1,Math.ceil((z-z0+extent)/step))
      for(let j=j0;j<=j1;j++){
        const dz=z0+(j+.5)*step-z
        for(let i=i0;i<=i1;i++){
          const dx=x0+(i+.5)*step-x
          if(round){
            if(dx*dx+dz*dz<=(u+pad)**2)cells[j*w+i]=0
          }else{
            const a=Math.max(0,Math.abs(dx*c-dz*s)-u),b=Math.max(0,Math.abs(dx*s+dz*c)-v)
            if(a*a+b*b<=pad*pad)cells[j*w+i]=0
          }
        }
      }
    }
  }
  function nearest(x,z){
    if(can(x,z))return [x,z]
    for(let j=1;j<=100;j++){
      const d=j*.025
      for(let i=0;i<64;i++){
        const a=i*Math.PI/32,X=x+d*Math.cos(a),Z=z+d*Math.sin(a)
        if(can(X,Z)&&can(X+.05,Z)&&can(X-.05,Z)&&can(X,Z+.05)&&can(X,Z-.05))return [X,Z]
      }
    }
    return [x,z]
  }
  return {can,move,route,clear,furnish,nearest};
}
