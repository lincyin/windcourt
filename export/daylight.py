"""Solve diffuse transport on the exported apartment. numpy + embreex.
The stable mesh remains the input to navigation. Only the runtime copy
gets extra attributes; the static transport cache is never shipped.
"""
import os, math, struct, json, time, sys
from pathlib import Path
import numpy as np
from embreex import mesh_construction,rtcore_scene
F=np.float32
V=lambda x:np.asarray(x,dtype=F)
dot=lambda x,y:np.einsum('...i,...i->...',x,y)
ln=lambda x:np.sqrt(dot(x,x))
root=Path(__file__).resolve().parent
start=time.monotonic()
def log(*a):print(round(time.monotonic()-start,1),*a,flush=True)
data=(root/'home.glb').read_bytes()
jlen=int.from_bytes(data[12:16],'little')
doc=json.loads(data[20:20+jlen])
buf=bytearray(data[28+jlen:])
def get(i):
 a=doc['accessors'][i];v=doc['bufferViews'][a['bufferView']]
 dt={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']]
 return np.frombuffer(buf,dtype=dt,count=v['byteLength']//np.dtype(dt).itemsize,offset=v.get('byteOffset',0)).reshape(a['count'],-1)
import circuits
circuits.deck_samples(doc,buf,get,log)
positions=[];normals=[];albedo=[];rings=[];opaque=[];legacy=[];jobs=[];mobile=[];total=0
moving=set()
fixed_diffusers=[]
solid=[]
for i in doc['scenes'][0]['nodes']:
 g=doc['nodes'][i];name=g['name']
 for n in g['children']:
  t=doc['meshes'][doc['nodes'][n]['mesh']]['primitives'][0]
  m=doc['materials'][t['material']]
  mid=m['name'];a=t['attributes']
  p=get(a['POSITION'])+V(g.get('translation',[0,0,0]))
  norm=get(a['NORMAL']).copy()
  c=get(a['COLOR_0'])[:,:3]
  c=V(c)/np.iinfo(c.dtype).max
  f=get(t['indices']).reshape(-1,3).astype('i')+total
  if name in ('Shell','Roof','Interior','Upper') and 'alphaMode' not in m and mid not in ('Opal','Light','Downlight','FrostedWindow'):
   opaque.append(f)
   # A long countertop or thin panel still blocks light after refinement.
   solid.append(np.full(len(f),mid in ('Quartz','Travertine','Corian','Tile','Board','Floor') or name in ('Shell','Roof'),bool))
  if mid.startswith('Fruit') or mid in ('Matte','Satin','Tile','Board','Floor','Travertine','Quartz','Corian','Oak','Gloss','Textile','Acoustic','Velvet','Fur','Loop','Wool','BlackBoard','Table','Earthenware'):rings.append(f)
  if mid=='Floor':c*=.51
  if mid in ('Board','Oak','Table'):c*=.81
  positions.append(p);normals.append(norm);albedo.append(c)
  legacy.append(get(a['_LAMP']).copy()[:,0].astype(F)*(3./255))
  movable='translation' in g or name.startswith('Roman')
  mobile.append(np.full(len(p),movable,bool))
  jobs.append((a,mid,name,slice(total,total+len(p))))
  if 'circuit' in m.get('extras',{}):
   assert mid in ('Light','Opal')
   fixed_diffusers.append((m['extras']['circuit'],jobs[-1][-1]))
  total+=len(p)
p=np.concatenate(positions);n=np.concatenate(normals);c=np.concatenate(albedo);lamp=np.concatenate(legacy);free=np.concatenate(mobile)
tris=np.concatenate(opaque)
A,B,C=p[tris].transpose(1,0,2)
# Near the bowl, keep triangles below the furniture cut-off and use
# 2 mm surface cells. This preserves peel, stem and foot contact shadows.
fruit=np.concatenate([p[sl] for _,mid,_,sl in jobs if mid.startswith('Fruit')])
lower=fruit.min(0)-V([.135,.10,.135]);upper=fruit.max(0)+V([.135,.06,.135])
fine=np.all((p>=lower)&(p<=upper),axis=1)
small=fine[tris].all(1)
tris=tris[ln(np.cross(B-A,C-A))>np.where(small|np.concatenate(solid),1.e-9,.000069)]
del A,B,C,opaque,positions,normals,albedo,legacy,mobile
# Share near-identical samples on small geometry. Keep the two sides of
# thin sheets separated, including parallel finishes only millimetres apart.
key=np.column_stack((np.rint(p/.016),np.rint(n*6.5))).astype('i2')
key[fine,:3]=np.rint(p[fine]/.002)
# Keep spatial bins for the two resolutions disjoint.
key[fine,1]+=10000
_,ids,index=np.unique(key.view('V12').reshape(-1),return_index=True,return_inverse=True)
index=index.ravel().astype('i')
P=p[ids];N=n[ids];Q=P+.005*N
Q[fine[ids]]=P[fine[ids]]+.00052*N[fine[ids]]
log('fruit and surroundings',len(fruit),fine[ids].sum(),'samples',small.sum(),'fine triangles')
count=len(P)
log('samples',count,'vertices',total,'occluders',len(tris))
s=rtcore_scene.EmbreeScene()
mesh=mesh_construction.TriangleMesh(s,p,tris)
s.run(P[:1],N[:1])
log('acceleration ready')
# Low-discrepancy cosine gather. Store first-hit patch indices for all
# channels and rebounds. Dynamic geometry receives the field but does not
# block light after a door has opened or a fabric shade is rolled up.
rays=int(os.environ.get('GATHER','96'))
def gather():
 h=np.empty((count,rays),dtype='i')
 t=(np.arange(rays,dtype=F)+.5)/rays
 a=np.arange(rays,dtype=F)*2.39996323
 x=np.sqrt(t)*np.cos(a);y=np.sqrt(t)*np.sin(a);z=np.sqrt(1-t)
 for j in range(0,count,8192):
  part=slice(j,j+8192)
  w=N[part]
  u=np.cross(w,V([.071,.597,.8]));u=u/np.maximum(ln(u)[:,None],1.e-8)
  v=np.cross(w,u)
  d=(x[:,None]*u[:,None]+y[:,None]*v[:,None]+z[:,None]*w[:,None]).reshape(-1,3)
  h[part]=s.run(Q[part].repeat(rays,axis=0),d).reshape(-1,rays)
  if j%131072==0:log('transport',j)
 return h
cache=root/'transfer.tmp.npy'
if '--reuse' in sys.argv and cache.exists():
 h=np.load(cache);assert h.shape==(count,rays)
else:
 h=gather();np.save(cache,h)
log('gather complete',np.mean(h>=0))
fixtures=json.loads((root/'fixtures.json').read_text())
sky=[a for a in fixtures['D01'] if a['collection']=='97.1']
spots=[a for a in fixtures['N01'] if a['collection']=='96.1']
assert len(sky)==11 and len(spots)==55
# Use the local emitter direction, finite extent, visibility and smooth
# spotlight profile. The proxy fill lights in the still scenes are excluded.
data=np.zeros((count,6),'f')
sources=circuits.rig(fixtures['N01'])
config=json.loads((root.parent/'web'/'lighting.json').read_text())
aliases=config['aliases']
# Use the same linear RGB as Blender's native temperature control, also
# for helper emitters cloned from a different room. Normalize their power
# to the original preview exposure. Sky lights keep their measured colour.
temp=config['temperature']
tints=V([temp['linearRGB'][str(temp['kitchen' if i in temp['taskCircuits'] else 'default'])]
         for i in range(128)])*.78
for code,src in sources:
 src['color']=tints[aliases.get(str(code),code)]
for i,src in enumerate(spots):
 assert src['type']=='SPOT' and math.isclose(src['angle'],math.radians(40),abs_tol=.00001)
 src['color']=tints[i]
direct=np.zeros((count,128),'f')
def emit(a,channel=None,switch=None):
 day=channel is not None
 point=a['type']=='POINT';spot=a['type']=='SPOT'
 ceiling=a['collection']=='96.1'
 x,u,v,aim=(V(a[k]) for k in ('p','u','v','dir'))
 power=a['energy']*2**a['exposure']
 if ceiling:x=x+aim*.044
 if point:u=V([.048,0,0]);v=V([0,.044,.02])
 e2=ln(u)**2+ln(v)**2
 center=x-Q
 dist2=dot(center,center)
 cutoff=min(8.,3.65+math.sqrt(e2)) if day else (3.7 if ceiling else min(4.,1.05+math.sqrt(e2)+math.sqrt(a.get('budget',power))*.59))
 ok=(dist2<cutoff**2)&(dot(N,center)>-np.sqrt(e2))
 if day:ok=(dist2<9.5**2)&(dot(N,center)>-np.sqrt(e2))
 if not point:ok&=dot(center,aim)<.02
 if spot:ok&=(-dot(center,aim)>np.cos(a['angle']*.515)*np.sqrt(dist2))
 take=np.where(ok)[0]
 if not len(take):return
 I=Q[take];normal=N[take];value=np.zeros(len(I),'f')
 samples=(44 if day else 1 if spot else 9 if point else 12)
 for k in range(samples):
  r=x+u*(2.*((k+.5)/samples)-1)+v*(2.*((.5+k*.61803399)%1)-1)-I
  r2=dot(r,r)
  d=np.sqrt(r2+1e-8)
  l=r/d[:,None]
  facing=np.maximum(dot(l,normal),0.)
  outgoing=-dot(l,aim)
  if point:
   z=power*.047
  elif spot:
   edge=np.cos(.5*a['angle'])
   t=np.clip((outgoing-edge)/((1.-edge)*max(a['blend'],.055)),0.,1.)
   # Concentrate flux over the narrower, soft-edged spot beam.
   solid_angle=(1.-edge)*(1.-.5*a['blend'])
   z=power*.052*(.1136/solid_angle)*(t*t*(3.-2.*t))
  else:
   t=np.clip((outgoing-np.cos(.5*a['angle']))/(1.-np.cos(.5*a['angle'])),0.,1.)
   z=power*(.068 if day else .113)*t
  diff=facing*z/(r2+(.025 if not ceiling else .48))
  block=np.flatnonzero(diff>.00025)
  if len(block):
   # Skip only the emitting cover itself, retaining nearby shelves.
   end=np.maximum(.0001,d[block]-(.026 if point else .003))
   hit=s.run(I[block],l[block],dists=end,query='OCCLUDED')
   diff[block[hit>=0]]=0.
  value+=np.minimum(diff,7.5 if day else 4.)
 value/=samples
 if day:data[take,channel]+=value
 else:
  data[take,3:]+=value[:,None]*V(a['color'])
  direct[take,switch]+=value
raw=root/'emit.tmp.npy'
if '--reuse' in sys.argv and raw.exists():
 data=np.load(raw);assert data.shape==(count,6)
else:
 for k,a in enumerate(sky):
  emit(a,1 if k==0 else 2 if k==1 else 0);log('sky',k)
 np.save(raw,data)
data[:,3:]=0
# Sample the full illuminated height in the diffuse bake. One on/off
# channel, a single total power budget and no extra runtime lights.
limits={k:(min(p[sl,1].min() for code,sl in fixed_diffusers if code==k),
           max(p[sl,1].max() for code,sl in fixed_diffusers if code==k)) for k in (59,60)}
for k,a in sources:
 if k in limits:
  assert a['type']=='POINT'
  bottom,top=limits[k]
  heights=(.18,.32,.68,.82) if k==59 else np.linspace(.14,.86,7)
  count_lamps=len(heights)
  for t in heights:
   sample=dict(a,p=[a['p'][0],bottom+(top-bottom)*t,a['p'][2]],energy=a['energy']/count_lamps,budget=a['energy']*2**a['exposure'])
   emit(sample,switch=k)
  log('distributed glow',k,bottom,top,count_lamps)
 else:
  emit(a,switch=aliases.get(str(k),k))
 if k%16==0:log('fixture',k)
expected={code for room in config['rooms'] for code,_ in room}
assert expected==set(np.flatnonzero(direct.max(axis=0)>1.e-6)), 'Lamp with no direct contribution'
log('verified direct channels',len(expected))
log('direct',np.percentile(data,[25,50,85,98,99.8],axis=0))
# Three diffuse rebounds use the same form factors. Preserve the two
# balcony windows separately, including on secondarily illuminated walls.
idx=index[tris]
rgb=np.clip(c[tris].mean(1),.05,.81)
gain=np.hstack((np.tile((rgb@V([.32,.55,.13]))[:,None],(1,3)),rgb))*.872
components=circuits.transport(h,idx,gain,direct,log)
del direct
lo=V([.35,.35,.35,.12,.08,.06])
energy=data.copy()
# Pass a small part of the old narrow LED field into the diffuse solution.
colour=components@tints
total=components.sum(axis=1,keepdims=True)
np.divide(colour,total,out=colour,where=total>0)
energy[:,3:]+=lamp[ids,None]*.21*colour
del colour,total
light=energy.copy()
for k in range(3):
 radiance=np.zeros((len(idx)+1,6),'f')
 radiance[:-1]=gain*light[idx].mean(axis=1)
 for j in range(0,count,8192):
  part=slice(j,j+8192)
  light[part]=radiance[h[part]].mean(axis=1)
 energy+=light
 log('bounce',k,light.mean(axis=0))
field=energy[index]
# Filter over the original mesh topology before compression. Join only
# neighbours at short distances and with similar normals.
edges=np.concatenate(rings)
A=edges.ravel();B=np.roll(edges,1,axis=1).ravel()
valid=(dot(n[A],n[B])>.8)&(ln(p[A]-p[B])<.31)
A=A[valid];B=B[valid]
w=np.exp(-dot(p[A]-p[B],p[A]-p[B])/.026)
weights=np.bincount(A,w,minlength=len(p))+np.bincount(B,w,minlength=len(p))
def smooth(field,steps=2):
 for k in range(steps):
  for col in field.T:
   acc=np.bincount(A,w*col[B],minlength=len(col))+np.bincount(B,w*col[A],minlength=len(col))
   col[:]=(col*2.8+acc)/(weights+2.8)
smooth(field,3)
components=circuits.blend(components,index,A,B,w)
# Blur the low frequency irradiance across thin triangle fans and batches
# of each coplanar sheet, while protecting corners, edges and occluders.
from scipy.spatial import cKDTree
sel=[]
for a,mid,g,sl in jobs:
 if mid in ('Floor','Matte','Tile','Satin','Board','Travertine','Quartz','Table','Oak') and not g.startswith('Contents'):
  take=np.flatnonzero(np.max(np.abs(n[sl]),axis=1)>.9999)+sl.start
  sel.extend(take)
sel=np.asarray(sel,dtype='i')
plane=np.argmax(abs(n[sel]),axis=1)
# Never average across unrelated finishes or moving assemblies.
surface_ids={}
surface=np.zeros(len(p),'i')
for _,mid,g,sl in jobs:
 surface[sl]=surface_ids.setdefault((g,mid),len(surface_ids))
label=(6*np.rint(p[sel,plane]*1800)+plane*2+(n[sel,plane]>0)).astype('i8')
label+=surface[sel].astype('i8')*1000000
allfields=np.column_stack((field,lamp,c))
order=np.argsort(label)
for group in np.split(sel[order],np.flatnonzero(np.diff(label[order]))+1):
 if len(group)<26:continue
 tree=cKDTree(p[group])
 r=.135 if np.min(p[group,1])>2.2 else .076
 dist,ii=tree.query(p[group],k=min(len(group),36),distance_upper_bound=r*2.3)
 jj=group[np.minimum(ii,len(group)-1)]
 weight=np.exp(-(dist/r)**2)
 weight*=np.exp(-np.minimum(6.,np.sum((c[jj]-c[group,None])**2,axis=2)*36.))
 weight/=np.maximum(1.e-8,weight.sum(1,keepdims=True))
 val=np.einsum('ik,ikj->ij',weight,allfields[jj])
 field[group]=field[group]*.1+val[:,:6]*.9
 lamp[group]=lamp[group]*.15+val[:,6]*.85
 # Treat the base contact shading conservatively.
 c[group]=c[group]*.25+val[:,7:]*.75
for a,mid,g,sl in jobs:
 if g in ('Interior','Roof','Shell','Upper') and mid in ('Matte','Satin','Quartz','Tile','Travertine','Board','Table','Oak'):
  # Exclude Floor above to retain the narrow plank joint.
  # Undo the albedo multiplier used only for the diffuse transport solver.
  scale=.81 if mid in ('Board','Oak','Table') else 1.
  get(a['COLOR_0'])[:,:3]=np.clip(np.rint((255/scale)*c[sl]),0,255)
for node in doc['nodes']:
 if node.get('name')=='Roof':
  node['extras']['spots']=[[round(float(x),5)for x in a['p']] for a in spots]
# A single continuous finish rolls from the deck to the waste. The axial
# contact mask of the raw export is unsuitable on that transition. Recover
# homogeneous albedo and fit the broad, smooth transport field on the face.
# A normal term separates opposite sides of the bowl without edge seams.
for material,box in [('Corian',(-4.0,-2.34,.68,.842,-.336,.146)),
                     ('Travertine',(.795,1.385,.774,.921,4.155,5.07))]:
 indices=[];peak=np.zeros(3)
 for att,mid,g,sl in jobs:
  if mid!=material:continue
  point=p[sl]
  lo,hi,a,b,j,k=box
  take=np.flatnonzero((point[:,0]>=lo-.0002)&(point[:,0]<=hi+.0002)&
       (point[:,1]>=a)&(point[:,1]<=b)&(point[:,2]>=j-.0002)&(point[:,2]<=k+.0002)&(n[sl,1]>.19))
  if not len(take):continue
  peak=np.maximum(peak,c[sl][take].max(0))
  indices.append((sl,att,take))
 ids=np.concatenate([sl.start+take for sl,att,take in indices])
 assert len(ids)>8000
 pp=p[ids];nn=n[ids]
 xyz=(pp-pp.mean(0))/np.maximum(.08,pp.std(0))
 x,y,z=xyz.T
 # Broad gradients from the windows and tap. Small-scale occlusion and
 # glossy highlights are still evaluated from the current view.
 design=np.column_stack((np.ones(len(x)),x,y,z,x*x,y*y,z*z,x*y,y*z,z*x,
        x*x*z,z*z*x,x**3,z**3,nn,nn*x[:,None],nn*z[:,None],nn*y[:,None]))
 vals=np.column_stack((field[ids],lamp[ids]))
 fit=design@np.linalg.lstsq(design,vals,rcond=1.e-6)[0]
 fit=np.clip(fit,0,vals.max(0))
 field[ids]=fit[:,:6];lamp[ids]=fit[:,6]
 # Apply the deck's continuous approximation to each local light too,
 # so switching one source cannot reveal diagonal interpolation seams.
 samples=index[ids]
 basis=components[samples]
 response=design@np.linalg.lstsq(design,basis,rcond=1.e-6)[0]
 components[samples]=np.clip(response,0,basis.max(0))
 for sl,att,take in indices:
  col=get(att['COLOR_0'])
  col[take,:3]=np.rint(peak*255*.969)
  del col
 log('continuous deck',material,len(ids),peak)
log('spatial filter')
switch,share=circuits.encode(components,p,jobs,index,sources,aliases,log)
# Even at the edge nearest a competing source, each folded or
# cylindrical shade must stay on its own switch.
assert {k for k,_ in fixed_diffusers}=={59,60}
for k,sl in fixed_diffusers:
 switch[sl]=[k,0,0,0]
 share[sl]=[255,0,0,0]
 log('fixed diffuser',k,sl.stop-sl.start)
del components
for attr,mid,g,sl in jobs:
 if mid=='Floor' or g in ['Shell','Roof'] and mid=='Matte' and sl.stop-sl.start>3900:
  y=field[sl];log(mid,g,len(y),np.round(np.percentile(y[:,:3].sum(1),[20,50,75,95]),3),np.round(np.percentile(y[:,3],[20,50,75,95]),3))
assert np.isfinite(field).all()
def add(a):
 t=len(doc['bufferViews'])
 doc['bufferViews'].append(dict(buffer=0,byteOffset=len(buf),byteLength=a.nbytes,target=34962))
 buf.extend(a.tobytes())
 doc['accessors'].append(dict(bufferView=t,type='VEC4',normalized=True,count=len(a),componentType=5121))
 return len(doc['accessors'])-1
# Square root encoding keeps precision near the black point. The original
# single-channel emitter response supplies a restrained narrow-light accent.
out=np.column_stack((field[:,:3],lamp,field[:,3:],np.zeros(len(field),'f')))
out=np.uint8(np.rint(np.sqrt(np.clip(out/4.,0.,1.))*255))
# Local specular radiance. Trace each probe through the original surfaces,
# keep HDR headroom for glazing and lamp highlights, ship only the sampled
# environment. No cube-camera scene passes are needed on the device.
import base64
stations=json.loads((root.parent/'web'/'rooms.json').read_text())
probes=V([[x,1.36,z] for _,x,z,*_ in stations])
tree=cKDTree(probes[:,[0,2]])
# Sample the kitchen by the outlet rather than at the nearest doorway.
# Keep both faces of each polished spout on the same local reflection.
taps=[[-4.23,1.09,-.80],[-.84,1.155,-1.625]]
probes=np.vstack((probes,V(taps)))
width=192
height=width//2
az=((np.arange(width,dtype=F)+.5)/width-.5)*2*np.pi
alt=((np.arange(height,dtype=F)+.5)/height-.5)*np.pi
phi,theta=np.meshgrid(az,alt)
r=V([np.cos(theta)*np.cos(phi),np.sin(theta),np.cos(theta)*np.sin(phi)]).reshape(3,-1).T.copy()
outR=[]
for station in probes:
 d=s.run(np.tile(station,(len(r),1)),r,output=1)
 k=d['primID'];face=tris[k]
 miss=k<0
 coeff=V([1.-d['u']-d['v'],d['u'],d['v']]).T
 coeff[miss]=[1,0,0]
 surf=np.einsum('ij,ijk->ik',coeff,c[face])
 val=np.einsum('ij,ijk->ik',coeff,field[face])
 illumination=val[:,:3]@V([1,.75,.69])
 day=surf*(.19+1.36*illumination[:,None])*V([1.,.963,.918])
 night=surf*(V([.045,.034,.023])+val[:,3:]*.88)
 day[miss]=V([4.9,4.78,4.65]);night[miss]=V([.025,.039,.086])
 # Resolve small light apertures at subpixel solid angles.
 for a in spots:
  vec=V(a['p'])-station
  dist=ln(vec)
  if dist>=4:continue
  cosine=dot(r,vec/dist)
  night[(cosine>.99955)&(d['tfar']>dist-.07)]+=V(a['color'])*4.
 for src in (day,night):
  dst=np.full((len(r),4),255,'u1')
  dst[:,:3]=np.rint(np.sqrt(np.clip(src*.16,0.,1.))*255)
  outR.append(dst)
for node in doc['nodes']:
 if node.get('name')=='Roof':
  node['extras']['radiance']=base64.urlsafe_b64encode(np.vstack(outR).tobytes()).decode('ascii')
  node['extras']['probeWidth']=width
metal={'Alloy','Chrome','Polished','Brushed','Stainless','Aluminium','BlackGlass','ApplianceGlass','Mirror'}
for a,mid,g,sl in jobs:
 if mid in metal:
  nearest=tree.query(p[sl][:,[0,2]])[1]
  # The nearest station can change midway across a stainless sheet.
  # One reflection per sink prevents triangle-shaped jumps in its polish.
  if mid=='Stainless':
   nearest=np.where(p[sl,0]<-2.,5,4)
  if mid=='Polished':
   near_bath=np.all(np.abs(p[sl]-V([-2.67,.99,-.22]))<V([.25,.2,.17]),axis=1)
   nearest[near_bath]=7
   for ix,center in enumerate(taps):
    use=np.all(np.abs(p[sl]-V(center))<V([.42,.30,.37]),axis=1)
    if use.any():
     nearest[use]=len(stations)+ix
     log('kitchen spout',ix,use.sum())
  out[sl,7]=nearest
log('reflections',len(probes))
for a,mid,g,sl in jobs:
 a['_SKY']=add(out[sl,:4].copy())
 a['_FLUX']=add(out[sl,4:].copy())
 a['_CIRCUIT']=add(switch[sl].copy())
 a['_SHARE']=add(share[sl].copy())
 del a['_LAMP']
doc['buffers'][0]['byteLength']=len(buf)
js=json.dumps(doc,separators=(',',':'),allow_nan=False).encode()
js+=b' '*(-len(js)%4)
with (root/'radiance.glb').open('wb') as file:
 file.write(struct.pack('<4sIII4s',b'glTF',2,len(js)+len(buf)+28,len(js),b'JSON'))
 file.write(js);file.write(struct.pack('<I4s',len(buf),b'BIN\0'));file.write(buf)
log('done')
