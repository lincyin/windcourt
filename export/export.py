"""Export a clean, self-contained GLB from the source scene. Run with ./revbl.
No document geometry, source textures, object labels, paths or Blender metadata
are copied. Procedural patterns are baked into PNGs in memory.
"""
import math, json, struct, time, zlib
from pathlib import Path
from collections import defaultdict,Counter
import bpy
import numpy as np

start=time.monotonic()
out=Path(__file__).resolve().with_name('home.glb')
sc=next(s for s in bpy.data.scenes if s.name.startswith('00'))
bpy.context.window.scene=sc
vl=bpy.context.view_layer
for c in vl.layer_collection.children:
    if c.name.startswith('04 '): c.hide_viewport=False
axis=np.array([[1.,0.,0.],[0.,0.,1.],[0.,-1.,0.]])
controls={}; origins={}; tags={}; scene_objs=[]
for o in sc.objects:
    cid=o.get('WC ID','')
    if not cid.startswith(('door-','fitting-')): continue
    i=int(cid[-2:])
    name='Fit%02d'%i if cid.startswith('fitting-') else {7:'Entry',8:'Kitchen'}.get(i,'Door%02d'%i)
    prop='Open °' if 'Open °' in o else 'Open %'
    controls[name]=(o,prop)
    for child in o.children_recursive: tags[child]=name
    o[prop]=float(o.id_properties_ui(prop).as_dict()['max'])
    o.update_tag()
vl.update()
assert len(controls)==19
opened={k:o.matrix_world.copy() for k,(o,p) in controls.items()}
for o,p in controls.values():o[p]=0.;o.update_tag()
vl.update()
extra={}
for k,(o,p) in controls.items():
    origins[k]=(axis@np.asarray(o.matrix_world.translation)).round(6)
    if p=='Open %':
        extra[k]={'slide':(axis@np.asarray(opened[k].translation)-origins[k]).round(6).tolist()}
    else:
        extra[k]={'openAngle':round((opened[k]@o.matrix_world.inverted()).to_euler().z,7)}
    assert any(extra[k].get('slide',[])) or abs(extra[k].get('openAngle',0))>1
print('MOTION',extra,flush=True)

def material_id(m):
    return m.get('Finish ID','') if m else ''
for o in sc.objects:
    if o.hide_render or o.type not in ('MESH','CURVE'):continue
    c=o.users_collection[0].name.split()[0]
    if not c.startswith(tuple(str(i)+'.' for i in range(1,13))):continue
    mid=material_id(o.active_material)
    if mid in ('backdrop','print','toto-etch','fur00','fur01','fur02','fur03') or '滴孔' in o.name or '盘编' in o.name or '底面接缝' in o.name:continue
    scene_objs.append((o,c))
    if o.type=='CURVE':
        o.data.resolution_u=min(o.data.resolution_u,3)
        o.data.bevel_resolution=0
    for mod in o.modifiers:
        if mod.type in ('SUBSURF','WEIGHTED_NORMAL'):mod.show_viewport=False
        if mod.type=='BEVEL':
            mod.show_viewport=mod.width>=.006 and c not in ('2.1','4.3') and o.type=='MESH' and len(o.data.vertices)<256
            if mod.show_viewport:mod.segments=min(3,mod.segments)
        if mod.type=='SOLIDIFY' and o.type=='MESH' and len(o.data.vertices)>1000:mod.show_viewport=False
    if o.type=='MESH':
        n=len(o.data.vertices)
        if n>60:
            cap=130 if n<2500 else 640
            if mid in ('boucle','blue','canvas','cotton','bedflax','tweed','tan','twill','linen','pillow','grey','char','cloth'):
                cap=2000 if n>10000 else 420
            if '泡棉软包' in o.name:cap=5000
            if '长虹玻璃' in o.name:cap=2500
            if '可丽耐' in o.name:cap=2300
            if 'TOTO / finish' in o:
                cap=1050 if any(txt in o.name for txt in ('斜切','手柄')) else 125
            if c in ('4.3','8.5','10.2','9.3','9.5','5.8'):cap=64
            if c=='6.6':cap=850 if n>5000 else 190
            if c=='5.7' and mid in ('wood','woodx','woody'):cap=390 if n>5000 else 114
            if mid=='njj-metal':cap=340
            if c in ('3.2','3.3'):cap=500
            if c.startswith('1.') or c in ('4.2','2.1','2.4','3.1','7.2','5.5','11.1'):cap=n
            if n>cap*1.3:
                dec=o.modifiers.new('reduce','DECIMATE')
                dec.ratio=cap/n
    if o.type=='CURVE':
        n=sum(len(sp.points) for sp in o.data.splines)
        if n>110 and c not in ('5.7','6.5'):
            dec=o.modifiers.new('reduce','DECIMATE')
            dec.ratio=max(.12,min(1,72/n))
vl.update()
deps=bpy.context.evaluated_depsgraph_get()
print('READY',len(scene_objs),time.monotonic()-start,flush=True)

# All color values are linear except PNG data. Consolidate opaque colors using
# vertex RGB within a small number of finish/reflectance classes.
finishes={
    'Matte':(.77,0,1),'Satin':(.41,0,1),'Gloss':(.19,.06,1),
    'Alloy':(.33,.62,1),'Chrome':(.14,.89,1),'Mirror':(.07,.85,1),
    'Oak':(.44,0,1),'Floor':(.58,0,1),'Travertine':(.42,0,1),
    'Window':(.12,.05,.12),'SatinGlass':(.63,0,.72),'FlutedGlass':(.19,.04,.34),
    'Glass':(.16,.04,.31),'Shade':(.79,0,.66),'Light':(.42,0,1),
    'Textile':(.79,0,1),'Canvas':(.72,0,1),'Display':(.48,0,1)}
kind={
    'glass':'Window','showglass':'FlutedGlass','acid':'SatinGlass','cornerfrost':'SatinGlass',
    'crystal':'Glass','water':'Glass','greyglass':'Glass','sheer':'Shade',
    'mirror':'Mirror','floor':'Floor','stone':'Travertine','roman-white':'Travertine',
    'artTV':'Display','artBed':'Canvas'}
kind.update(dict.fromkeys(('strip','task','bulb','even','loggia-3500','coves14'),'Light'))
kind.update(dict.fromkeys(('wood','woodx','woody','honey','honeyY','walnut','pale','H3349 ST19','oak'),'Oak'))
kind.update(dict.fromkeys(('boucle','blue','canvas','cotton','bedflax','tweed','tan','twill','linen','pillow','grey','char','cloth','rug','basket','twill2'),'Textile'))
texnames={'Textile':'fabric','Oak':'wood','Floor':'wood','Travertine':'stone','Display':'land','Canvas':'bloom','FlutedGlass':'rib'}
palette={}
def surface(m):
    if m in palette:return palette[m]
    mid=material_id(m)
    b=next((x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED'),None) if m and m.node_tree else None
    if b:
        co=list(b.inputs['Base Color'].default_value[:3]);r=b.inputs['Roughness'].default_value;metal=b.inputs['Metallic'].default_value
    else:co=[.84,.89,.89];r=.5;metal=0.
    f=kind.get(mid,'Chrome' if metal>.77 else 'Alloy' if metal>.22 else 'Matte' if r>.55 else 'Gloss' if r<.28 else 'Satin')
    if mid in ('catfur','catdark','catlight'):co=[.84,.82,.78]
    if mid=='floor':co=[.58,.414,.272]
    if mid=='H3349 ST19':co=[.78,.58,.395]
    if f in ('Display','Canvas'):co=[1,1,1]
    palette[m]=(mid,f,np.array(co))
    return palette[m]

def get(seq,field,n,dtype=np.float32):
    a=np.empty((len(seq),n),dtype=dtype)
    seq.foreach_get(field,a.ravel())
    return a

groups=defaultdict(lambda:defaultdict(list));stats=Counter()
for ix,(obj,c) in enumerate(scene_objs):
    e=obj.evaluated_get(deps)
    me=e.to_mesh()
    try:
        if not len(me.loop_triangles):continue
        matrix=axis@np.asarray(e.matrix_world)[:3]
        a=matrix[:,:3]
        pos=get(me.vertices,'co',3)@a.T+matrix[:,3]
        # The 0.56 mm expansion gaps alias as a broken black line from
        # orthographic views. Meet plank edges at their nominal millimetre;
        # keep individual board grains, physical outlines and colour changes.
        if c=='2.1' and material_id(obj.active_material)=='floor':
            pos[:,[0,2]]=np.round(pos[:,[0,2]],3)
        lo=pos.min(0);hi=pos.max(0)
        group=tags.get(obj)
        if not group:
            if c.startswith('4.'):group='Roof'
            elif c=='1.3':group='Upper'
            elif lo[1]>=1.96 and c not in ('5.2','5.3','5.5','5.6','7.2','8.4','8.5','8.5b','9.1','10.2','10.2b'):group='Upper'
            elif c.startswith('1.'):group='Shell'
            else:group='Interior'
        if np.abs(pos).max()>12:raise ValueError(('oversized',obj.name,lo,hi))
        norm=get(me.corner_normals,'vector',3)@np.linalg.inv(a)
        norm/=np.maximum(np.linalg.norm(norm,axis=1,keepdims=True),1e-10)
        coords=pos[get(me.loops,'vertex_index',1,np.int32).ravel()]
        tris=get(me.loop_triangles,'loops',3,np.int32)
        if np.linalg.det(a)<0:tris=tris[:,::-1]
        mult=len(me.materials)>1
        slots=get(me.loop_triangles,'material_index',1,np.int32).ravel() if mult else None
        for k in np.unique(slots) if mult else (0,):
            mat=me.materials[k] if k<len(me.materials) else None
            mid,f,col=surface(mat)
            face=tris[slots==k] if mult else tris
            idx=face.ravel()
            p=coords[idx];n=norm[idx]
            arr=np.empty((len(idx),11 if f in texnames else 9),np.float32)
            arr[:,:3]=np.round(p-origins.get(group,0.),5)
            arr[:,3:6]=np.rint(n*480)/480
            arr[:,6:9]=np.clip(col,0,1)
            if mid=='gap' and c=='2.1':arr[:,6:9]=[.38,.275,.18]
            if mid=='floor':arr[:,6:9]*=.905+.155*((ix*37)%97)/96
            if f in texnames:
                x,y,z=p.T;dx,dy,dz=hi-lo
                hor=np.where(np.abs(n[:,0])>.65,z,x)
                if f=='Floor':
                    u,v=(z/.8+ix*.307,x/2.1+ix*.121) if dx>dz else (x/.8+ix*.307,z/2.1+ix*.121)
                elif f=='Oak':
                    u,v=hor/1.15,np.where(np.abs(n[:,1])>.65,z,y)/2.7
                    if mid in ('woodx','oak','honeyY') or dy<min(dx,dz):u,v=(y+z)/1.15,x/2.7
                    elif mid=='woody':u,v=(x+y)/1.15,z/2.7
                elif f=='Travertine':u,v=hor/2.1,np.where(np.abs(n[:,1])>.65,z,y)/1.2
                elif f=='Textile':u,v=(x+.39*y-.59*z)/.42,(y+.73*z-.04*x)/.42
                elif f=='FlutedGlass':u,v=hor/.016,y/2
                else:
                    u=(x-lo[0])/dx if dx>dz else (z-lo[2])/dz
                    v=(hi[1]-y)/max(.0001,dy)
                # Wrap whole meshes by full mirrored periods. Retain continuous UVs
                # and exactly represent all samples on a binary sub-texel grid.
                step=1024 if f in ('Oak','Floor','Travertine') else 512
                arr[:,9]=np.rint((u-2*math.floor(u.min()*.5))*step)/step
                arr[:,10]=np.rint((v-2*math.floor(v.min()*.5))*step)/step
            groups[group][f].append(arr);stats[c]+=len(idx)//3
    finally:e.to_mesh_clear()
# In the full model the foyer cabinet runs tight to the false ceiling.
# An thin cut face closes its top in the overhead web view. Do not
# seal the adjacent walk-in storage or either walk-in dressing aisle.
deck=np.zeros((6,9),np.float32)
deck[:,:3]=[[-.937,2.709,-4.79],[-.937,2.709,-3.773],[-.623,2.709,-3.773],
            [-.937,2.709,-4.79],[-.623,2.709,-3.773],[-.623,2.709,-4.79]]
deck[:,4]=1.
deck[:,6:9]=[.96,.97,.90]
groups['Interior']['Satin'].append(deck)
if '15' in str(sc.get('Revision','')):
    taps={o.name for o,c in scene_objs if 'TOTO / finish' in o}
    assert any('客卫' in t and '墙出斜切薄嘴' in t for t in taps)
    assert any('主卧' in t and '一体立柱' in t for t in taps)
    print('BASIN MIXERS',len(taps),'components',flush=True)
print('TRIS',sum(stats.values()),stats.most_common(15),time.monotonic()-start,flush=True)

def pattern(style):
    """Seam-safe, mirrored small surface samples. All texture data is synthetic."""
    rng=np.random.default_rng(540)
    w,h=(512,512) if style in ('wood','stone') else (256,256) if style=='fabric' else (32,4) if style=='rib' else (256,192)
    y,x=np.mgrid[:h,:w]/np.array([[[h]],[[w]]])
    def noise(nx,ny,u=x,v=y):
        a=rng.uniform(-1,1,(ny,nx))
        xx=u*nx;yy=v*ny
        x1=np.floor(xx).astype(int);y1=np.floor(yy).astype(int)
        tx=xx-x1;ty=yy-y1
        return ((1-tx)*a[y1%ny,x1%nx]+tx*a[y1%ny,(x1+1)%nx])*(1-ty)+((1-tx)*a[(y1+1)%ny,x1%nx]+tx*a[(y1+1)%ny,(x1+1)%nx])*ty
    if style=='wood':
        u=x+.014*noise(4,3)+.006*np.sin(11*y+5*x)+.003*noise(10,6)
        z=237+8*noise(13,3,u)+9*noise(60,6,u)+10*noise(231,9,u)+7*noise(458,27,u)+5*noise(w,h)
        data=z[:,:,None]*np.array([1.005,1,.995])
    elif style=='fabric':
        z=242+6*np.sin(x*math.pi*128)*np.cos(y*math.pi*128)+9*noise(155,157)+11*noise(w,h)
        data=z[:,:,None]*np.array([1.,1.,1.])
    elif style=='stone':
        v=y+.018*noise(3,9)+.009*noise(8,19)
        z=246+5*noise(5,33,x,v)+6*noise(17,159,x,v)+4*noise(w,h)-np.maximum(0,noise(138,205,x,v)-.50)*57
        data=z[:,:,None]*np.array([1.,1.,1.])
    elif style=='rib':
        data=(205+48*np.cos(x*math.pi))[:,:,None]*np.array([.96,1,1])
    elif style=='land':
        # Impressionistic swathes of wheat, blue-grey distant hills and
        # a cypress. Synthesized from fields, no source artwork or images.
        cloud=noise(7,4);flow=y+.025*np.sin(16*x+9*y)+.021*cloud
        brush=noise(83,110,x,flow);haze=noise(18,30,x,flow)
        edge=brush*.021+haze*.015
        data=np.clip(.1+1.05*y+cloud*.18+haze*.22,0,1)[:,:,None]
        data=np.array([127,165,181])*(1.-data)+np.array([237,230,207])*data
        def paint(mask,col):
            data[mask]=np.asarray(col)
        paint(y>.56+.05*np.sin(15*x+1.)+.034*np.sin(28*x)+edge,[118,151,162])
        paint(y>.62+.042*np.sin(13*x+2.)+.017*np.sin(31*x)+edge,[95,128,127])
        paint(y>.65+.058*np.sin(8*x)+edge,[165,170,108])
        paint(y>.71+.032*np.sin(12*x)+edge,[97,122,76])
        for xx,yy,ww,hh in ((.79,.69,.11,.08),(.91,.675,.072,.087),(.54,.64,.039,.064),(.36,.667,.092,.073),(.2,.595,.065,.249),(.12,.407,.054,.435),(.066,.597,.045,.225)):
            shade=[47,79,59] if xx<.25 else [116,139,87]
            paint(((x-xx)/(ww*(y+.51-.14*np.sin(8*y))))**2+((y-yy)/hh)**2<1+brush*.38+haze*.16,shade)
        paint(y>.79-.038*np.sin(14*x+1.)+edge,[205,178,111])
        paint(y>.81+.09*x+edge,[222,192,103])
        data=data+(brush*22+noise(213,155)*12+haze*10)[:,:,None]
    elif style=='bloom':
        a=noise(12,8)
        data=np.where((a+y*.5>.27)[:,:,None],[150,169,128],[186,198,181])
        for _ in range(34):
            u,v=rng.random(2)
            x1=x-u;y1=(y-v)*1.28
            w1=rng.uniform(.019,.055)
            dist=np.hypot(x1,y1)
            petals=dist/w1+.25*np.sin(np.arctan2(x1,y1)*9)+.10*noise(76,66)
            data[petals<1.]=[241,232,202] if u>.28 else [209,213,224]
            data[dist<w1*.275]=[215,176,102]
        data=data+(a*15+noise(126,91)*17)[:,:,None]
    def chunk(t,d):
        return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d))
    px=np.uint8(np.clip(data,0,255))
    raw=b''.join(b'\0'+row.tobytes() for row in px)
    return (b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>2I5B',w,h,8,2,0,0,0))+
            chunk(b'IDAT',zlib.compress(raw,5))+chunk(b'IEND',b''))

buf=bytearray()
doc=dict(asset={'version':'2.0'},buffers=[{}],bufferViews=[],accessors=[],nodes=[],meshes=[],materials=[],
         images=[],textures=[],samplers=[dict(wrapS=33648,wrapT=33648,magFilter=9729,minFilter=9987)],
         scenes=[dict(nodes=[])],scene=0)

def push(key,obj):
    doc[key].append(obj)
    return len(doc[key])-1

def store(raw,target=0):
    view=dict(buffer=0,byteOffset=len(buf),byteLength=len(raw))
    if target:view['target']=target
    buf.extend(raw)
    buf.extend(b'\0'*(-len(buf)%4))
    return push('bufferViews',view)

def acc(a,dtype,dim,positions=False):
    a=np.ascontiguousarray(a,dtype={5126:'<f4',5121:'u1',5123:'<u2',5125:'<u4'}[dtype])
    assert np.isfinite(a).all()
    obj=dict(bufferView=store(a.tobytes(),34963 if dim==1 else 34962),componentType=dtype,count=len(a),type='SCALAR' if dim==1 else f'VEC{dim}')
    if positions:obj.update(min=a.min(0).tolist(),max=a.max(0).tolist())
    if dtype==5121:obj['normalized']=True
    return push('accessors',obj)

from mathutils.bvhtree import BVHTree

def detail_surface(rows,g,f):
    # Broad flat geometry needs a few more samples to retain contact shadows.
    if g in controls or f not in ('Matte','Satin','Oak','Floor','Travertine'):return rows
    tris=rows.reshape(-1,3,rows.shape[1])
    p=tris[:,:,:3]
    a2=np.linalg.norm(np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0]),axis=1)
    ok=(a2>(.002 if g in ('Shell','Roof') else .022))&(np.abs(tris[:,0,3:6]).max(1)>.995)
    if f=='Floor':ok&=tris[:,0,4]>.5
    if g=='Roof':ok&=tris[:,0,4]<-.5
    if g=='Shell':ok&=p[:,:,1].max(1)>-.02
    more=tris[ok]
    if not len(more):return rows
    parts=[tris[~ok]]
    for i in range(14):
        e=more[:,:,:3]-np.roll(more[:,:,:3],-1,axis=1)
        lensq=np.sum(e*e,axis=-1)
        a2=np.linalg.norm(np.cross(e[:,0,:],e[:,1,:]),axis=1)
        limit=.20 if f=='Floor' else .365 if g in ('Roof','Shell') else .32
        keep=(lensq.max(1)<limit**2)
        if g not in ('Roof','Shell'):keep|=a2<(.012 if f=='Floor' else .025)
        else:keep|=(a2<.0008)
        parts.append(more[keep]);more=more[~keep]
        if not len(more):break
        k=lensq[~keep].argmax(1)
        ij=np.arange(len(k))
        a,b,c=(more[ij,(k+t)%3] for t in range(3))
        ab=(a+b)*.5
        more=np.concatenate((np.stack((a,ab,c),axis=1),np.stack((ab,b,c),axis=1)))
    return np.concatenate(parts+[more]).reshape(-1,rows.shape[1])

def shadow_volume():
    opaque=[]
    for name,mats in groups.items():
        if name in controls:continue
        for f,parts in mats.items():
            if finishes[f][2]<1 or f in ('Light','Floor'):continue
            for a in parts:
                opaque.append(a[:,:3])
    v=np.concatenate(opaque).reshape(-1,3,3)
    area2=np.linalg.norm(np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0]),axis=1)
    # Retain large surfaces, clothing and furniture. Ignore seams, hardware and glazing.
    v=v[area2>.00048].reshape(-1,3)
    print('Ambient BVH',len(v)//3,flush=True)
    return BVHTree.FromPolygons(v.tolist(),np.arange(len(v)).reshape(-1,3).tolist(),all_triangles=True)

def directions(n):
    # Deterministic low discrepancy cosine-weighted hemisphere.
    vectors=[]
    for i in range(n):
        r=math.sqrt((i+.5)/n)
        a=i*2.39996323+.27
        vectors.append((math.cos(a)*r,math.sin(a)*r,math.sqrt(1-r*r)))
    vectors=np.asarray(vectors)
    return {(axis,s):np.roll(vectors*s,axis+1,axis=1).tolist() for axis in range(3) for s in (-1,1)}

volume=shadow_volume()
rays=directions(22)
def ambient(v,g,f,faces):
    if g in controls or f not in ('Matte','Satin','Oak','Floor','Travertine','Textile'):return
    norm=v[:,3:6]
    # Only axial or nearly axial faces. For curved fabric use geometric self shading.
    axis=np.argmax(np.abs(norm),axis=1)
    sign=norm[np.arange(len(v)),axis]
    mask=np.abs(sign)>.986
    if f=='Floor':mask&=norm[:,1]>.5
    if g=='Roof':mask&=norm[:,1]<-.5
    if g=='Shell':mask&=v[:,1]>-.02
    ids=np.flatnonzero(mask)
    p=v[ids,:3]
    q=np.rint(p/.016).astype(np.int32)
    frame=2*axis[ids]+(sign[ids]>0)
    key=np.column_stack([q,frame]).astype(np.int32)
    _,select,inverse=np.unique(key.view('V16').ravel(),return_index=True,return_inverse=True)
    factors=np.ones(len(select))
    cast=volume.ray_cast
    radius=.56
    ids2=ids[select]
    origin=v[ids2,:3]+norm[ids2]*.011
    for j,(o,k) in enumerate(zip(origin.tolist(),frame[select].tolist())):
        occlusion=0.
        for direction in rays[(k//2,1 if k%2 else -1)]:
            d=cast(o,direction,radius)[3]
            if d is not None:
                occlusion+=(1.-d/radius)**1.6
        factors[j]=1.-.63*occlusion/22.
    occlusion=factors[inverse.ravel()]
    # Low-pass the vertex samples along each planar surface. The mesh uses
    # split normals at actual corners so no shading leaks through a wall.
    if f!='Textile':
        values=np.ones(len(v))
        values[ids]=occlusion
        src=faces.ravel()
        dst=np.roll(faces,1,axis=1).ravel()
        lengths=np.linalg.norm(v[src,:3]-v[dst,:3],axis=1)
        weights=np.exp(-np.square(lengths/.31))
        links=np.bincount(src,weights,minlength=len(v))+np.bincount(dst,weights,minlength=len(v))
        for _ in range(3 if g=='Shell' else 2 if g=='Roof' else 1):
            neighbors=(np.bincount(src,weights*values[dst],minlength=len(v))+
                       np.bincount(dst,weights*values[src],minlength=len(v)))
            values=(values*1.85+neighbors)/(links+1.85)
        occlusion=values[ids]
    if g=='Roof':occlusion=.42+.58*occlusion
    if g=='Shell':occlusion=.17+.83*occlusion
    if f=='Textile':occlusion=.76+.24*occlusion
    # Shadows from soft reflected daylight, with a little warm bounce.
    v[ids,6:9]*=1.-(1.-occlusion[:,None])*np.array([.96,1.,1.035])

texture={};materials={}
def matidx(f):
    if f in materials:return materials[f]
    rough,metal,alpha=finishes[f]
    pbr=dict(baseColorFactor=[1,1,1,alpha],metallicFactor=metal,roughnessFactor=rough)
    if f in texnames:
        key=texnames[f]
        if key not in texture:
            img=push('images',dict(bufferView=store(pattern(key)),mimeType='image/png'))
            texture[key]=push('textures',dict(sampler=0,source=img))
        pbr['baseColorTexture']={'index':texture[key]}
    m=dict(name=f,pbrMetallicRoughness=pbr,doubleSided=True)
    if alpha<1:m['alphaMode']='BLEND'
    if f=='Light':m['emissiveFactor']=[1.,.8,.52]
    materials[f]=push('materials',m)
    return materials[f]

assert set(groups)==set(controls)|{'Interior','Roof','Upper','Shell'}
total=0
for g,mats in sorted(groups.items()):
    group=dict(name=g,children=[])
    if g in controls:group.update(translation=origins[g].tolist(),extras=extra[g])
    doc['scenes'][0]['nodes'].append(push('nodes',group))
    print('BATCH',g,len(mats),sum(len(a)//3 for l in mats.values() for a in l),flush=True)
    for f,parts in sorted(mats.items()):
        verts=detail_surface(np.concatenate(parts),g,f)
        verts[verts==0]=0
        # Keep original ordering for locality within each room, preserve hard edges.
        _,ix,inv=np.unique(verts.view('V%d'%verts.strides[0]).ravel(),return_index=True,return_inverse=True)
        order=np.argsort(ix)
        remap=np.empty_like(order);remap[order]=np.arange(len(order))
        v=verts[ix[order]]
        faces=remap[inv.ravel()].reshape(-1,3)
        faceok=np.all(faces!=np.roll(faces,1,axis=1),axis=1)
        faces=faces[faceok]
        if not len(faces):continue
        norm=v[:,3:6];lens=np.linalg.norm(norm,axis=1)
        norm[lens<1e-6]=[0,1,0]
        norm/=np.linalg.norm(norm,axis=1,keepdims=True)
        ambient(v,g,f,faces)
        color=np.full((len(v),4),255,np.uint8)
        color[:,:3]=np.rint(255*v[:,6:9])
        attrs=dict(POSITION=acc(v[:,:3],5126,3,True),NORMAL=acc(norm,5126,3),COLOR_0=acc(color,5121,4))
        if f in texnames:attrs['TEXCOORD_0']=acc(v[:,9:],5126,2)
        prim=dict(attributes=attrs,material=matidx(f),indices=acc(faces.ravel(),5123 if len(v)<=65535 else 5125,1))
        node=dict(mesh=push('meshes',dict(primitives=[prim])))
        group['children'].append(push('nodes',node))
        total+=len(faces)
doc['buffers'][0]['byteLength']=len(buf)
js=json.dumps(doc,separators=(',',':'),allow_nan=False).encode()
assert b'"uri"' not in js and b'/Users/' not in js and b'.blend' not in js
assert all(len(doc['nodes'][n]['children']) for n in doc['scenes'][0]['nodes'])
js+=b' '*(-len(js)%4)
size=len(js)+len(buf)+28
tmp=out.with_suffix('.part')
with tmp.open('wb') as fh:
    fh.write(struct.pack('<4sIII4s',b'glTF',2,size,len(js),b'JSON'))
    fh.write(js)
    fh.write(struct.pack('<I4s',len(buf),b'BIN\0'))
    fh.write(buf)
assert tmp.stat().st_size==size
tmp.replace(out)
print('GLB',size,'bytes',total,'triangles',len(doc['meshes']),'batches',time.monotonic()-start,flush=True)
