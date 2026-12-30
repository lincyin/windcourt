"""Export a clean, self-contained GLB from the source scene. Run with ./revbl.
Only geometry and sanitized surface samples are encoded. No reference photos,
project metadata, paths or source files are embedded.
"""
import sys, io, math, json, struct, time
sys.dont_write_bytecode=True
from pathlib import Path
from collections import defaultdict,Counter
import bpy
from mathutils import Vector
import numpy as np
import os
if os.environ.get('BLENDER_PILLOW_PATH'):
    sys.path.append(os.environ['BLENDER_PILLOW_PATH'])
else:
    root=Path(__file__).resolve()
    for _ in range(4):root=root.parent
    local=root/'env3/lib'/('python%d.%d'%sys.version_info[:2])/'site-packages'
    if local.is_dir():sys.path.append(str(local))
from PIL import Image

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
assert len(controls)==16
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

# Windows animate about a horizontal hinge. Leave the handles at their
# own pivots so the viewer can attach them to the moving sash and turn
# them independently. Do not classify these as passage doors.
casements={o['Casement ID']:o for o in sc.objects if o.type=='EMPTY' and 'Casement ID' in o}
assert set(casements)=={'GuestSash01','GuestSash02','GuestHandle01','GuestHandle02'},set(casements)
for name,root in casements.items():
    origins[name]=(axis@np.asarray(root.matrix_world.translation)).round(6)
    for child in root.children_recursive:
        tags[child]=name
    print('CASEMENT',name,origins[name].tolist(),len(root.children_recursive),flush=True)

# Keep the local coordinates for each moving assembly. Navigation only
# treats actual passage doors as automatic, never storage or appliances.
units={o.name:o for o in sc.objects if o.type=='EMPTY' and 'Cabinet38' in o}
for name,root in units.items():
    origins[name]=(axis@np.asarray(root.matrix_world.translation)).round(6)
    extra[name]={'fixture':json.loads(root['Cabinet38'])}
    for child in root.children_recursive:tags[child]=name
# Keep contents out of the draw list until an associated front opens.
# A drawer owns its own cargo. Shared shelf items stay in world space.
bins={}
for obj in sc.objects:
    if not obj.get('Inside38') or obj.hide_render:continue
    keys=tuple(k if k.startswith('Fit') else 'Unit'+k for k in obj['Inside38'].split())
    assert all(k in origins for k in keys)
    parent=tags.get(obj)
    assert not parent or parent in keys,(obj.name,parent,keys)
    name=bins.setdefault((keys,parent),'Contents%03d'%len(bins))
    tags[obj]=name
    extra[name]={'inside':list(keys),'owner':parent or ''}
    origins[name]=np.zeros(3)
print('FITTINGS',len(units),'COMPARTMENTS',len(bins),flush=True)

def material_id(m):
    return m.get('Finish ID','') if m else ''

def soft_shell_uv(mesh):
    # The source beanbag shell consists of rows of 448 radial samples plus
    # pole vertices. Measure draped distances down the seat/back profile,
    # then unwrap a continuous band around the crests and the four gussets.
    # A separate planar inset on the seat avoids a polar singularity.
    key='Upholstery'
    if key in mesh.uv_layers:return
    count=448
    rows=(len(mesh.vertices)-2)//count
    if count*rows+2!=len(mesh.vertices):return
    xyz=np.empty((len(mesh.vertices),3),np.float32)
    mesh.vertices.foreach_get('co',xyz.ravel())
    shell=xyz[:-2].reshape(rows,count,3)
    distance=np.linalg.norm(np.diff(shell,axis=0),axis=-1)
    profile=np.vstack((np.zeros(count),np.cumsum(distance,axis=0)))
    loop=np.empty(len(mesh.loops),np.int32)
    mesh.loops.foreach_get('vertex_index',loop)
    quads=(rows-1)*count*4
    assert np.all(loop[:quads]<count*rows)
    # Caps use local X/Y, while the high-curvature seam portion
    # follows the length of the physical cloth instead of a projection.
    dst=xyz[loop,:2].copy()
    p=loop[:quads].reshape(-1,4)
    which=np.arange(len(p))//count
    mask=(which>=21)&(which<(rows-1)*.83)
    theta=(p%count)/count
    seam=np.ptp(theta,axis=1)>.5
    theta[seam]=np.where(theta[seam]<.5,theta[seam]+1.,theta[seam])
    depth=profile.ravel()[p]
    band=np.stack((theta*3.24,depth),-1)
    dst[:quads].reshape(-1,4,2)[mask]=band[mask]
    assert np.isfinite(dst).all()
    uv=mesh.uv_layers.new(name=key,do_init=False)
    uv.data.foreach_set('uv',dst.ravel())
    mesh.update()

for o in sc.objects:
    if o.hide_render or o.type not in ('MESH','CURVE'):continue
    c=o.users_collection[0].name.split()[0]
    if not c.startswith(tuple(str(i)+'.' for i in range(1,13))):continue
    mid=material_id(o.active_material)
    if mid in ('backdrop','print','toto-etch','fur00','fur01','fur02','fur03') or '底面接缝' in o.name:continue
    if '泡棉软包' in o.name:soft_shell_uv(o.data)
    scene_objs.append((o,c))
    part=o
    botanical=any(material_id(s.material).startswith('fern-') for s in o.material_slots)
    # Keep the small stems, stippled fruit skins and patterned bowl intact.
    # These small prop meshes are already tessellated for the web. Decimation
    # can collapse grouped items such as hanging tools or the seams of a coat.
    if tags.get(o) in casements or o.get('Web props 34'):continue
    if any(material_id(s.material).startswith('fruit30-') for s in o.material_slots):continue
    featured=botanical or mid.startswith('lamp28-') or o.name.startswith(('Chimera · ','Hashira · ')) or o.get("Pantry item") or mid.startswith(('washer-','weiyi-','library-','evedal-','aesop-'))
    while part is not None:
        if any(tag in part.name.lower() for tag in ('homepod 2','妆台 · ','藏格 · ','sackit','atelier','公牛','意式咖啡机','at-lp120','ls3/5a','panthella','friheten','猫 · ','embody','studio display','studio-display','studio_display','studiodisplay','hiroshima','my5','magic keyboard','magic trackpad')):
            featured=True;break
        part=part.parent
    # Ship the sculpted rim, flanges and complete leaf blades. The plant UVs
    # follow the actual ribs. Decimation can separate the stems from their tips.
    blade=o.type=='MESH' and 'Leaf' in o.data.uv_layers
    basin='圆弧一体盆' in o.name
    rounded=any(m.type=='SUBSURF' for m in o.modifiers) and '挂衣' not in o.name
    fitting='Tap model' in o or mid=='mirror-chrome' or '同色弹跳盖' in o.name or 'TOTO / finish' in o or '台灯' in o.name or '落水器' in o.name
    soft=any(s in o.name for s in ('猫窝','软凳','边桌 · 亚光','泡棉','调节立柱','琴凳','花器','玻璃花筒','灯罩'))
    if o.type=='CURVE' and (mid in ('stem','leaf3','bark') or '花器 · ' in o.name):
        continue
    if o.type=='CURVE' and ('Tap model' in o or '水管' in o.name or mid in ('mirror-chrome','nickel08') or '存水弯' in o.name):
        o.data.bevel_resolution=max(4,o.data.bevel_resolution)
        continue
    if o.type=='CURVE':
        o.data.resolution_u=min(o.data.resolution_u,8 if featured else 5)
        o.data.bevel_resolution=min(o.data.bevel_resolution,2 if featured else 1 if c in ('3.4','11.3','7.4','6.4','8.3') else 0)
    n=len(o.data.vertices) if o.type=='MESH' else 0
    profile=(mid in ('H3349 ST19','W1000','roman-white','quartz-light','corian-white','wood','oak','woodx','woody','porc','mirror-chrome','flush-white-25','tile') or c in ('3.4','7.4','8.3','11.3'))
    for mod in o.modifiers:
        if mod.type=='SUBSURF':
            mod.show_viewport=rounded or n<=240 and (featured or c in ('9.4','3.4','10.3'))
            mod.levels=min(1,mod.levels)
        if mod.type=='BEVEL':
            threshold=.00013 if featured else .00043 if profile else .0015
            mod.show_viewport=(mod.width>=.00018 and (fitting or soft or rounded)) or (mod.width>=threshold and c not in ('2.1','4.3') and n<=384)
            if mod.show_viewport:
                mod.segments=min(4 if featured or mod.width>.006 else 2 if profile else 1,mod.segments)
        if mod.type=='SOLIDIFY' and n>1300:mod.show_viewport=False
    if n>80:
        cap=720 if n<4000 else 2250
        if mid in ('boucle','blue','canvas','cotton','bedflax','tweed','tan','twill','linen','pillow','grey','char','cloth'):
            cap=8400 if n>10000 else 1850
        if '泡棉软包' in o.name:cap=20200
        if '长虹玻璃' in o.name:cap=8200
        if '可丽耐' in o.name:cap=9400
        if 'TOTO / finish' in o:cap=1850 if any(txt in o.name for txt in ('斜切','手柄')) else 370
        if c in ('4.3','8.5','10.2','9.5','5.8'):cap=174
        if c=='6.6':cap=4800 if n>5000 else 880
        if c=='5.7' and mid in ('wood','woodx','woody'):cap=1380 if n>5000 else 540
        if c in ('9.3','9.4') and not featured:cap=780
        if mid=='njj-metal':cap=1290
        if c in ('3.2','3.3'):cap=1200
        if c.startswith('1.') or c in ('4.2','2.1','2.4','3.1','7.2','5.5','11.1'):cap=n
        if featured:cap=min(n,7600 if n>16000 else n)
        if mid.startswith('lamp28-') or mid=='studio-wallpaper' or botanical or mid=='maruni-oak':cap=n
        if '盘编' in o.name:cap=14500
        if '滴孔' in o.name:cap=4000
        if '频闪测速标' in o.name:cap=5000
        if mid.startswith(('library-','weiyi-','evedal-')):cap=n
        if 'SACKit' in o.name or mid.startswith(('homepod-','bes876-')):cap=n
        if '洞洞板' in o.name or '铁架' in o.name or o.get('Roman') or mid=='k16-brushed-sink':cap=n
        if any(t in o.name for t in ('MUJI','POÄNG','LYCKSELE','Jones · ')):cap=n
        if c in ('8.1','10.1') and n>10000:cap=max(cap,18300)
        if basin or blade or rounded or fitting or soft or c=='11.4':cap=n
        if o.get('Dishes25'):cap=n
        if n>cap*1.22:
            dec=o.modifiers.new('reduce','DECIMATE')
            dec.ratio=cap/n
    if o.name.endswith(' · 陶盆') or (c=='10.3' and o.name in ('坐面','坐壳')) or 'Embody' in o.name and '扶手软垫' in o.name:
        mod=o.modifiers.new('Profile continuity','SUBSURF')
        mod.levels=1
vl.update()
deps=bpy.context.evaluated_depsgraph_get()
print('READY',len(scene_objs),time.monotonic()-start,flush=True)

# All color values are linear except JPEG texture data. Consolidate opaque colors using
# vertex RGB within a small number of finish/reflectance classes.
finishes={
    'Matte':(.77,0,1),'Satin':(.41,0,1),'Gloss':(.19,.06,1),
    'Alloy':(.33,.62,1),'Chrome':(.135,.91,1),'Polished':(.049,.97,1),'Brushed':(.28,.86,1),'Mirror':(.07,.85,1),
    'Board':(.44,0,1),'Oak':(.43,0,1),'Table':(.43,0,1),'Floor':(.58,0,1),'Travertine':(.435,0,1),
    'Quartz':(.30,0,1),'Earthenware':(.61,0,1),'Corian':(.37,0,1),'Tile':(.43,0,1),
    'Window':(.12,.05,.12),'SatinGlass':(.63,0,.72),'FrostedWindow':(.57,0,1),'FlutedGlass':(.19,.04,.34),
    'Glass':(.16,.04,.31),'Shade':(.79,0,.66),'Light':(.42,0,1),
    'Textile':(.79,0,1),'Wool':(.81,0,1),'Loop':(.84,0,1),'Velvet':(.74,0,1),'Fur':(.91,0,1),'Canvas':(.72,0,1),'Display':(.48,0,1)}
kind={
    'glass':'Window','showglass':'FlutedGlass','acid':'SatinGlass','cornerfrost':'FrostedWindow',
    'crystal':'Glass','water':'Glass','greyglass':'Glass','sheer':'Shade',
    'mirror':'Mirror','floor':'Floor','roman-white':'Travertine',
    'maruni-oak':'Oak','quartz-light':'Quartz','earthenware':'Earthenware','corian-white':'Corian','tile':'Tile','tile2':'Tile',
    'artTV':'Display','artBed':'Canvas'}
kind.update(dict.fromkeys(('strip','task','bulb','even','loggia-3500','coves14'),'Light'))
kind.update(dict.fromkeys(('wood','woodx','woody','honey','honeyY','walnut','pale','H3349 ST19','oak'),'Oak'))
kind.update(dict.fromkeys(('boucle','blue','canvas','cotton','bedflax','tweed','tan','twill','linen','pillow','grey','char','cloth','rug','basket','twill2'),'Textile'))
finishes['Folio']=(.78,0,1)
finishes['BlackBoard']=(.48,0,1)
kind['jones-1856']='Folio'
kind['U999 ST12']='BlackBoard'
finishes['Papers']=(.78,0,1)
kind['ux-papers']='Papers'
finishes['Desktop']=(.53,0,1)
kind['studio-wallpaper']='Desktop'
kind['mirror-chrome']='Polished'
kind['satin-steel-47']='SatinSteel'
finishes['SatinSteel']=(.426,.925,1)
kind['vanity-light-47']='Light'
kind['vanity-touch-49']='TouchRing'
finishes['TouchRing']=(.33,.1,1)
kind.update(dict.fromkeys(('nickel08','gunmetal','steel','brass','bronze','njj-metal'),'Brushed'))
kind.update({'H3349 ST19':'Board','oak':'Table','twill':'Wool','tweed':'Wool','check':'Wool',
    'blue':'Velvet','boucle':'Loop','rug':'Loop','catlight':'Fur','catfur':'Fur','catdark':'Fur'})
texnames={'Textile':'fabric','Loop':'loop','Velvet':'velvet','Fur':'fur','Wool':'wool','Oak':'wood','Table':'table','Board':'board','Floor':'floor','Travertine':'stone','Display':'land','Canvas':'bloom','FlutedGlass':'rib'}
finishes.update({'ApplianceGlass':(.15,.025,1.),'ApplianceEnamel':(.28,.055,1.),'Controls':(.35,.08,1.),
    'Stainless':(.307,.975,1.),'Aluminium':(.31,.83,1.),'BlackGlass':(.175,.06,1.),'Optics':(.075,.52,1.),'Ports':(.41,.14,1.)})
kind.update({'k16-white-glass':'ApplianceGlass','k16-white-enamel':'ApplianceEnamel','k16-appliance-controls':'Controls',
    'k16-brushed-sink':'Stainless','display-aluminium':'Aluminium','display-border':'BlackGlass','display-optics':'Optics','display-i-o':'Ports'})
finishes.update({'Smoke':(.088,.085,.245),'Opal':(.33,0,1)})
kind.update({'homepod-knit':'Acoustic','homepod-glass':'ApplianceGlass','homepod-rubber':'Matte','homepod-ink':'Satin',
             'bes876-satin':'Brushed','bes876-trim':'Chrome','bes876-smoke':'Smoke','bes876-dial':'Satin'})
kind.update({'evedal-smoke':'Smoke','evedal-opal':'Opal','evedal-wood':'Oak','evedal-brass':'Brushed','evedal-base':'Gloss'})
kind.update({'pantry-amber':'Glass','panthella-opal':'Opal','lens':'Downlight'})
finishes['Downlight']=(.25,0,1.)
# Thin shades use distinct textures while sharing the viewer's Opal material
# semantics. Both glow and bounced light are gated by the same fixture channel.
kind.update({'lamp28-linen':'Hashira','lamp28-opal':'Chimera',
             'lamp28-ash':'DarkAsh','lamp28-enamel':'Satin',
             'lamp28-seam':'Matte','lamp28-ink':'Matte'})
diffusers={'Hashira':59,'Chimera':60}
finishes.update(Hashira=(.84,0,1.),Chimera=(.42,0,1.),DarkAsh=(.57,0,1.))
texnames.update(Hashira='linen-glow',Chimera='opal-glow',DarkAsh='ash')
floor_lights={int(o['WC Circuit']):o.evaluated_get(deps) for o in sc.objects
              if o.type=='LIGHT' and 'WC Circuit' in o}
assert set(floor_lights)=={59,60}
def lamp_position(code):
    return axis@np.asarray(floor_lights[code].matrix_world.translation)

# Use the whole shade's height, even if it spans multiple surface patches.
intervals={}
shade_rotation={}
for key,code in diffusers.items():
    bounds=[(o.matrix_world@Vector(v)).z for o,_ in scene_objs
            if any(kind.get(material_id(slot.material))==key for slot in o.material_slots)
            for v in o.bound_box]
    bottom,top=min(bounds),max(bounds)
    assert top-bottom>.5
    intervals[code]=(bottom,top)
    shade_rotation[code]=floor_lights[code].parent.matrix_world.to_euler().z
    print('LUMINAIRE',key,bottom,top,lamp_position(code),flush=True)

texnames.update(Folio='folio',BlackBoard='blackwood')
texnames['Papers']='papers'
kind['perforated44']='Grille'
texnames['Grille']='screen44'
finishes['Grille']=(.35,.12,1.)
gallery={'GalleryFlowers':'01-Anemones','GallerySails':'02-Sails','GalleryOrchard':'03-Orchard'}
for i,key in enumerate(gallery):
    kind['gallery34-'+str(i)]=key
    texnames[key]=key
    finishes[key]=(.77,0,1.)
texnames['Packaging']='packaging'
kind['store34-labels']='Packaging'
finishes['Packaging']=(.41,.0,1.)
texnames.update(Supplies='stock39',Wrapper='wrap39')
kind.update({'stock39-labels':'Supplies','wrap39-labels':'Wrapper','pure-white-stone':'PureWhite'})
finishes.update(Supplies=(.43,.0,1.),Wrapper=(.34,.0,1.),PureWhite=(.33,.0,1.))
texnames['Retail']='retail'
kind['store35-labels']='Retail'
finishes['Retail']=(.42,.0,1.)
texnames['Stainless']='hairline'
texnames['Quartz']='crystal_grain'
# M0 uses one slab shader. Its tint is shared between all primitives.
# Vertex colour supplies ambient shading and the packed texture modulates it.
slab_objects={o for o in sc.objects if material_id(o.active_material)=='roman-white'}
slab_materials={o.active_material for o in slab_objects}
assert len(slab_materials)==1 and slab_objects
slab=slab_materials.pop()
slab_nodes=slab.node_tree.nodes
slab_linear=np.asarray(slab.diffuse_color[:3],dtype=float)
assert np.isfinite(slab_linear).all() and 0.<slab_linear.min()<=slab_linear.max()<=1.
# A single scalar matches the previous luminance budget, without bleaching
# the warm body colour. PBR factors are linear, not sRGB.
slab_gain=min(1./slab_linear.max(),.936/np.dot(slab_linear,[.2126,.7152,.0722]))
slab_tint=np.clip(slab_linear*slab_gain,0.,1.).tolist()
slab_image=next(t for t in slab_nodes if t.type=='TEX_IMAGE')
assert slab_image.image.name=='vein_cut.png' and slab_image.image.packed_file
assert slab_image.extension=='REPEAT'
slab_maps={}
for node in slab_nodes:
    if node.type!='MAP_RANGE' or not node.inputs[0].is_linked:continue
    link=node.inputs[0].links[0]
    if link.from_node.type!='SEPARATE_COLOR':continue
    channel=list(link.from_node.outputs).index(link.from_socket)
    slab_maps[channel]=tuple(float(i.default_value) for i in node.inputs[1:5])
assert set(slab_maps)=={0,1,2}
def slab_channel(src,channel):
    lo,hi,a,b=slab_maps[channel]
    return a+(b-a)*np.clip((src[:,:,channel]/255.-lo)/(hi-lo),0.,1.)
quartz_objects={o for o in sc.objects if material_id(o.active_material)=='quartz-light'}
quartz_materials={o.active_material for o in quartz_objects}
assert len(quartz_objects)==2 and len(quartz_materials)==1
quartz=quartz_materials.pop()
quartz_tint=list(quartz.diffuse_color[:3])
slab_seen=set()
quartz_seen=set()
finishes['Leaf']=(.51,0,1)
finishes['Acoustic']=(.8,.0,1.)
texnames['Acoustic']='knit'
kind['marimekko-ink']='Oiva'
finishes['Oiva']=(.205,.01,1.)
texnames['Oiva']='oiva'
# The source contains individual fruit albedos, plus shallow procedural
# bump. Leave the albedo on its native vertices and supply a periodic
# tangent-space normal map for grain that is finer than a vertex interval.
skin_grain={'FruitApple':(.00042,.029),'FruitPear':(.00056,.047),'FruitMandarin':(.00106,.097)}
for m in bpy.data.materials:
    mid=material_id(m)
    if mid.startswith('fruit30-'):
        key='Fruit'+''.join(part.capitalize() for part in mid[8:].split('-'))
        assert key.isascii() and key.isalnum()
        kind[mid]=key
uvset=set(texnames)|{'Leaf'}|set(skin_grain)
palette={}
def surface(m):
    if m in palette:return palette[m]
    mid=material_id(m)
    b=next((x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED'),None) if m and m.node_tree else None
    if b:
        co=list(b.inputs['Base Color'].default_value[:3]);r=b.inputs['Roughness'].default_value;metal=b.inputs['Metallic'].default_value
    else:co=[.84,.89,.89];r=.5;metal=0.
    f=kind.get(mid,'Chrome' if metal>.77 else 'Alloy' if metal>.22 else 'Matte' if r>.55 else 'Gloss' if r<.28 else 'Satin')
    if mid.startswith('fruit30-'):
        assert b and f.startswith('Fruit')
        finishes[f]=(float(r),float(metal),1.)
    if mid in ('catfur','catdark','catlight'):co=[.84,.82,.78]
    if mid=='floor':co=[1.,1.,1.]
    if mid=='H3349 ST19':co=[1.,1.,1.]
    if f=='Travertine':
        assert m.original==slab
        co=[1.,1.,1.]
    if f=='Quartz':
        assert m.original==quartz
        co=[1.,1.,1.]
    if f in ('Earthenware','Corian','Tile'):
        co=m.diffuse_color[:3]
        finishes[f]=(float(m.roughness),float(m.metallic),1.)
    if mid=='maruni-oak' or mid.startswith(('fern-','evedal-')):co=m.diffuse_color[:3]
    if f=='Oak':co=(np.asarray(co)*1.23).clip(0,1)
    if f=='Table':co=[.79,.58,.37]
    if f in ('Textile','Wool','Velvet','Loop','Fur'):co=(np.asarray(co)*1.23).clip(0,1)
    if f in gallery or f in ('Display','Canvas','Papers','Packaging','Retail','Supplies','Wrapper','Folio','BlackBoard'):co=[1,1,1]
    palette[m]=(mid,f,np.array(co))
    return palette[m]

def get(seq,field,n,dtype=np.float32):
    a=np.empty((len(seq),n),dtype=dtype)
    seq.foreach_get(field,a.ravel())
    return a

# A joint is narrower than one 16-bit position step across this scene.
# Snap the nominal seams shut and shade a ~1.2 mm feather on the inside.
# The feather integrates to a contact line of roughly 0.14 mm, without
# z-fighting, alpha decals or a flickering view into the backing plane.
plank_count=0
plank_trim=0
def plank_edges(rows):
    global plank_count,plank_trim
    plank_count+=1
    tris=rows.reshape(-1,3,rows.shape[1])
    deck=np.all(tris[:,:,4]>.995,axis=1)
    upper=tris[deck]
    assert len(upper)
    verts=upper.reshape(-1,rows.shape[1])
    x0,z0=verts[:,[0,2]].min(0)
    x1,z1=verts[:,[0,2]].max(0)
    w=x1-x0
    h=z1-z0
    width=.0012
    if min(w,h)<width*3:return rows
    p=upper[:,:,:3]
    area=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])[:,1].sum()*.5
    # Do not fill a notched wall return or an oblique floor cut. Such
    # pieces keep their exact CAD shape, UV and adjoining seam shadows.
    if abs(area-w*h)>w*h*1e-5:return rows
    corners=np.array([[x0,z0],[x0,z1],[x1,z1],[x1,z0]])
    ids=np.abs(corners[:,None,:]-verts[None,:,[0,2]]).sum(-1).argmin(1)
    rim=verts[ids].copy()
    if not np.allclose(rim[:,[0,2]],corners,atol=1e-6):return rows
    inside=rim+(rim[[3,2,1,0]]-rim)*(width/w)+(rim[[1,0,3,2]]-rim)*(width/h)
    rim[:,6:9]*=.88
    ring=np.concatenate((rim,inside))
    faces=((0,1,5),(0,5,4),(1,2,6),(1,6,5),(2,3,7),(2,7,6),
           (3,0,4),(3,4,7),(4,5,6),(4,6,7))
    plank_trim+=1
    return np.concatenate((tris[~deck],ring[np.asarray(faces)])).reshape(-1,rows.shape[1])

def skin_uv(mesh,idx,diameter,offset):
    # Ellipsoidal coordinates in object space keep the north pole on
    # the stem even if individual fruits have been rotated.
    xyz=get(mesh.vertices,'co',3)
    xyz=(xyz-(xyz.max(0)+xyz.min(0))*.5)/np.maximum(np.ptp(xyz,axis=0),1.e-6)
    a,b,h=xyz[get(mesh.loops,'vertex_index',1,np.int32).ravel()[idx]].T
    u=(np.arctan2(b,a)/math.tau+.5).reshape(-1,3)
    u+=((np.ptp(u,axis=1)>.5)[:,None] & (u<.5))
    v=.5-np.arctan2(h,np.hypot(a,b))/math.pi
    turns=max(1,round(math.pi*diameter/.0512))
    return u.ravel()*turns+offset,v*(turns*.5)

sys.path.insert(0, str(out.parent))
from furniture import assemblies
free_tags,free_groups=assemblies(sc,tags)
groups=defaultdict(lambda:defaultdict(list));stats=Counter()
for obj,c in scene_objs:
    e=obj.evaluated_get(deps)
    me=e.to_mesh()
    try:
        if not len(me.loop_triangles):continue
        matrix=axis@np.asarray(e.matrix_world)[:3]
        a=matrix[:,:3]
        pos=get(me.vertices,'co',3)@a.T+matrix[:,3]
        # Nominal board edges are in whole mm. Quantize them together,
        # then form a shaded joint on the top face of each full board.
        if c=='2.1' and material_id(obj.active_material)=='floor':
            pos[:,[0,2]]=np.round(pos[:,[0,2]],3)
        lo=pos.min(0);hi=pos.max(0)
        group=obj.get('Roman ID') or tags.get(obj) or free_tags.get(obj)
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
            if 'Leaf' in me.uv_layers and (mid.startswith(('foliage','twig','leaf','fern-')) or mid in ('ivory','petal')) and mid!='fern-rachis0':
                f='Leaf'
                print('LEAF UV',obj.name,mid,flush=True)
            if '圆弧一体盆' in obj.name:print('PROFILE',obj.name,len(tris),'triangles',flush=True)
            face=tris[slots==k] if mult else tris
            idx=face.ravel()
            p=coords[idx];n=norm[idx]
            arr=np.empty((len(idx),11 if f in uvset else 9),np.float32)
            # Keep display surfaces separate after mobile 16-bit quantization.
            # Original gaps between artwork / backing are just 0.10–0.17 mm.
            if f in ('Display','Canvas'):p=p+n*.00063
            if f=='Desktop':p=p+n*.00036
            if '键面印字' in obj.name or mid=='homepod-ink':p[:,1]+=.00032
            if mid.startswith(('homepod-','bes876-')):print('ACCENT',mid,len(face),lo,hi,flush=True)
            if f=='Ports' and '部冲孔' in obj.name:p=p+n*.00041
            arr[:,:3]=np.round(p-origins.get(group,0.),5)
            arr[:,3:6]=np.rint(n*4096)/4096
            arr[:,6:9]=np.clip(col,0,1)
            if f.startswith('Fruit'):
                source=me.color_attributes.get('Fruit')
                if source:
                    assert source.domain=='POINT' and source.data_type=='FLOAT_COLOR'
                    point_ids=get(me.loops,'vertex_index',1,np.int32).ravel()[idx]
                    arr[:,6:9]=np.clip(get(source.data,'color',4)[point_ids,:3],0.,1.)
                if f in skin_grain:assert source,mid
                print('FRUIT',obj.name,mid,f,len(face),lo.tolist(),hi.tolist(),flush=True)
            if mid=='blue' and 'Velour nap' in me.attributes:
                nap=me.attributes['Velour nap']
                assert nap.domain=='POINT'
                points=get(me.loops,'vertex_index',1,np.int32).ravel()[idx]
                arr[:,6:9]*=np.clip(1.+2.3*(get(nap.data,'value',1)[points]-.52),.82,1.18)
            if f=='Desktop':
                source=me.color_attributes.get('Desktop')
                assert source and source.domain=='POINT' and source.data_type=='FLOAT_COLOR'
                color=get(source.data,'color',4)
                point_ids=get(me.loops,'vertex_index',1,np.int32).ravel()[idx]
                assert len(color)==321*181 and len(idx)==320*180*6
                arr[:,6:9]=np.clip(color[point_ids,:3],0.,1.)
                print('DESKTOP',len(color),'points',len(idx)//3,'triangles',flush=True)
            if mid=='gap' and c=='2.1':arr[:,6:9]=[.38,.275,.18]
            if f in uvset:
                x,y,z=p.T;dx,dy,dz=hi-lo
                hor=np.where(np.abs(n[:,0])>.65,z,x)
                layer='Gallery' if f in gallery else {'Folio':'Folio','BlackBoard':'EGGER 08','Papers':'Paper','Packaging':'Packaging','Retail':'Packaging','Supplies':'Packaging','Wrapper':'Packaging','Floor':'PowerDekor','Board':'EGGER 08','Oak':'Dimensioned UV','Travertine':'Dimensioned UV','Table':'Dimensioned UV'}.get(f)
                if f=='Oiva':layer='Oiva'
                if f=='Grille':
                    layer='Grille'
                    assert layer in me.uv_layers
                if mid in ('maruni-oak','ux-papers','store34-labels','store35-labels'):assert layer in me.uv_layers
                if f in skin_grain:
                    u,v=skin_uv(me,idx,.5*(dx+dz),float(lo[0]*81.7)%1.)
                elif f=='Leaf':
                    u,v=get(me.uv_layers['Leaf'].data,'uv',2)[idx].T
                    # The two patterned cultivars keep their stripes and margins
                    # in the vertex colors without needing another draw call.
                    if mid.startswith('fern-25-'):
                        arr[:,6:9]*=1.11
                        across=np.abs(u*2.-1.)
                        if mid=='fern-25-melon':
                            band=np.cos((across*(.45+.55*np.sin(v*np.pi))+.09*np.cos(v*np.pi))*12.7)
                            arr[:,6:9]+=np.clip((band-.07)*1.28,0,1)[:,None]*np.array((.14,.15,.127))
                        if mid=='fern-25-var':
                            arr[:,6:9]+=np.maximum((across-.63)*2,0.)[:,None]*np.array((.36,.4,.19))
                elif f=='Acoustic':
                    assert 'Upholstery' in me.uv_layers
                    u,v=get(me.uv_layers['Upholstery'].data,'uv',2)[idx].T
                    u=u*(144/(8*math.tau*.071))
                    v=v/(8*.0045)
                elif f=='Quartz':
                    # Uniform submillimetre crystals, independent of the
                    # long-axis slab mapping used on the island and sills.
                    assert obj in quartz_objects and mat.original==quartz
                    quartz_seen.add(obj)
                    fn=np.mean(n.reshape(-1,3,3),axis=1)
                    major=np.repeat(np.argmax(np.abs(fn),axis=1),3)
                    u=np.where(major==0,z,x)/.36
                    v=np.where(major==1,z,y)/.36
                elif layer and layer in me.uv_layers:
                    uv=get(me.uv_layers[layer].data,'uv',2)[idx]
                    u,v=uv[:,0],1.-uv[:,1]
                    if f=='Travertine':
                        assert obj in slab_objects and mat.original==slab
                        slab_seen.add(obj)
                elif f=='Floor':raise ValueError('Missing PowerDekor floor UV')
                elif f in ('Oak','Table','Board'):u,v=hor/1.3,np.where(np.abs(n[:,1])>.65,z,y)/2.8
                elif f=='Travertine':raise ValueError('A physical slab has no dimensioned UVs')
                elif f=='Stainless':
                    fn=np.mean(n.reshape(-1,3,3),axis=1)
                    major=np.repeat(np.argmax(np.abs(fn),axis=1),3)
                    u=np.where(major==0,z,x)/.32
                    v=np.where(major==1,z,y)/.26
                elif f in ('Textile','Loop','Velvet','Fur','Wool'):
                    scale={'Loop':.29,'Textile':.33,'Velvet':.34,'Wool':.49,'Fur':.103}[f]
                    if 'Upholstery' in me.uv_layers:
                        u,v=get(me.uv_layers['Upholstery'].data,'uv',2)[idx].T/scale
                    elif 'UV' in me.uv_layers and mid in ('cotton','twill','tan','bedflax','tweed','grey','linen'):
                        u,v=get(me.uv_layers['UV'].data,'uv',2)[idx].T*(.62/scale)
                    else:
                        u,v=(x+.30*y-.61*z)/scale,(y+.94*z+.23*x)/scale
                elif f in diffusers or f=='DarkAsh':
                    # Wrap natural linen around the cylinder. The Chimera's
                    # concave folded screen uses facing angle instead.
                    code=diffusers.get(f,59)
                    cx,_,cz=lamp_position(code)
                    if f=='Chimera':
                        u=.5+.49*(.8*n[:,0]+.6*n[:,2])
                    else:
                        u=(np.arctan2(z-cz,x-cx)/math.tau+.5).reshape(-1,3)
                        u+=((np.ptp(u,axis=1)>.5)[:,None] & (u<.5))
                        u=u.ravel()
                    bottom,top=intervals[code] if f in diffusers else (lo[1],hi[1])
                    v=np.clip((top-y)/max(.0001,top-bottom),.001,.999)
                elif f=='FlutedGlass':u,v=hor/.012,y/2
                else:
                    assert f in ('Display','Canvas')
                    source=get(me.uv_layers.active.data,'uv',2)[idx]
                    uv=(source-source.min(0))/np.ptp(source,axis=0)
                    u,v=uv[:,0],1.-uv[:,1]
                # Wrap whole meshes by full mirrored periods. Retain continuous UVs
                # and exactly represent all samples on a binary sub-texel grid.
                step=32768 if f in ('Floor','Papers','Packaging','Retail','Supplies','Wrapper','Folio') else 8192
                arr[:,9]=np.rint((u-2*math.floor(u.min()*.5))*step)/step
                arr[:,10]=np.rint((v-2*math.floor(v.min()*.5))*step)/step
            if f=='Floor':
                assert c=='2.1'
                arr=plank_edges(arr)
            if obj.get('Roman'):
                points=get(me.loops,'vertex_index',1,np.int32).ravel()[idx]
                delta=get(me.attributes['roman_delta'].data,'vector',3)[points]
                assert f=='Shade' and delta[:,1].max()>1.8
                arr=np.column_stack((arr,delta))
            groups[group][f].append(arr);stats[c]+=len(arr)//3
    finally:e.to_mesh_clear()
# In the full model the foyer cabinet runs tight to the false ceiling.
# A thin cut face closes its top in the overhead web view. Do not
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
print('FLOOR WEB',plank_count,'PowerDekor planks,',plank_trim,'feathered,',plank_count-plank_trim,'notched or narrow',flush=True)
assert plank_count and plank_trim
assert quartz_seen==quartz_objects
print('QUARTZ WEB',len(quartz_seen),'kitchen parts, glTF linear',quartz_tint,flush=True)
assert slab_seen==slab_objects,(len(slab_seen),len(slab_objects))
print('STONE WEB',len(slab_seen),'parts, one finish, source linear',slab_linear.tolist(),'glTF linear',slab_tint,flush=True)
print('TRIS',sum(stats.values()),stats.most_common(15),time.monotonic()-start,flush=True)

# Only encode approved surface pixels, never source JPG/PNG chunks or metadata.
# The landscape artwork is an inset UV region of a packed reference. Its
# material UVs map to a fixed 1146 x 644 region, away from frame and walls.
assets={
 'land':('Ref-762.jpg',(1146,644)),
 'bloom':('Garden-07.png',(1024,1536)),
 'folio':('Jones1856.jpg',(2560,2120)),
 'blackwood':('EGGER-H3349-ST19.jpg',(768,1536)),
 'papers':('ux_papers.jpg',(4096,4096)),
 'board':('EGGER-H3349-ST19.jpg',(1280,2560)),
 'wood':('oak_veneer_02_diff_4k.jpg',(1024,1024)),
 'table':('white_oak_veneer_diff_2k.jpg',(1024,1024)),
 # The 2 × 10 atlas allocates twice as many pixels/mm across the grain
 # as along it. Band-limit across the short axis for almost square
 # physical texels without sacrificing length or clipping any plank.
 'floor':('powerdekor_oak.jpg',(4096,2048)),
 'wool':('poly_wool_herringbone_diff_2k.jpg',(768,768)),
 'stone':('vein_cut.png',(2560,1280)),
}
relief={}
microfinish={}
def encode(px,quality=92):
    raw=io.BytesIO()
    image=Image.fromarray(np.uint8(np.clip(px,0,255)))
    image.save(raw,format='JPEG',quality=quality,subsampling=0)
    return raw.getvalue()

def normalmap(key,h,amp):
    dim=1280 if key in ('stone','board') else 768
    size=np.array(h.shape[::-1])
    if max(size)>dim:
        h=np.asarray(Image.fromarray(h.astype('float32')).resize(tuple((size*dim/max(size)).astype(int)),Image.Resampling.LANCZOS))
    ny,nx=np.gradient(h.astype('float32'))
    raw=np.stack((-nx*amp,ny*amp,np.ones_like(nx)),axis=-1)
    raw/=np.linalg.norm(raw,axis=-1,keepdims=True)
    relief[key]=encode((raw+1)*127.5,90)

def skin_maps(key):
    # One 51.2 mm seamless tile. A raised lip around each randomly
    # dispersed pit is strongest on mandarin peel. Keep the apple glossy.
    pitch,amplitude=skin_grain[key]
    rng=np.random.default_rng(30401+int(pitch*1.e6))
    side=512
    count=round((.0512/pitch)**2)
    seeds=np.zeros((side,side),np.float32)
    np.add.at(seeds,(rng.integers(side,size=count),rng.integers(side,size=count)),rng.uniform(.55,1.25,count))
    f=np.fft.fftfreq(side)
    q=(f[:,None]**2+f**2)*(math.tau*pitch*.19/.0001)**2
    height=np.fft.ifft2(np.fft.fft2(seeds)*(np.exp(-2.*q)-np.exp(-.5*q))).real
    dx=np.roll(height,-1,1)-np.roll(height,1,1)
    dy=np.roll(height,-1,0)-np.roll(height,1,0)
    slope=np.clip(np.stack((-dx,dy),axis=-1)*(amplitude/dx.std()),-.42,.42)
    normal=np.concatenate((slope,np.ones_like(dx[:,:,None])),axis=-1)
    normal/=np.linalg.norm(normal,axis=-1,keepdims=True)
    # A restrained amber tint in the dimples keeps the natural mottling
    # visible when a diffuse sky supplies most of the incident light.
    pit=np.clip((-height/height.std()-1.25)/3.,0.,1.)
    tint=(1.-.64*pit[:,:,None]*np.array([.60,.75,.87]))**(1/2.2)
    return encode((normal+1.)*127.5,96),encode(tint*255.,94)

def pattern(style):
    if style=='screen44':
        packed=bpy.data.images['Powder mesh 44'].packed_file.data
        return encode(np.asarray(Image.open(io.BytesIO(packed)).convert('RGB')),98)
    if style=='stock39':
        return bytes(bpy.data.images['Stock 39'].packed_file.data)
    if style=='wrap39':
        packed=bpy.data.images['Snack 39'].packed_file.data
        return encode(np.asarray(Image.open(io.BytesIO(packed)).convert('RGB')),94)
    if style in gallery:
        packed=bpy.data.images[gallery[style]].packed_file.data
        return encode(np.asarray(Image.open(io.BytesIO(packed)).convert('RGB')),94)
    if style=='retail':
        return bytes(bpy.data.images['Box fronts 35'].packed_file.data)
    if style=='packaging':
        return bytes(bpy.data.images['Household labels 34'].packed_file.data)
    if style in ('linen-glow','opal-glow','ash'):
        rng=np.random.default_rng(28144)
        W,H={'linen-glow':(1536,1280),'opal-glow':(160,896),'ash':(768,128)}[style]
        u,v=(np.arange(W)[None,:]+.5)/W,(np.arange(H)[:,None]+.5)/H
        def fibre(w,h):
            field=Image.fromarray(rng.standard_normal((h,w),dtype=np.float32))
            return np.asarray(field.resize((W,H),Image.Resampling.BICUBIC))
        if style=='ash':
            grain=11*fibre(330,14)+4.8*fibre(32,3)+3.5*fibre(W,H)
            return encode((226+grain)[:,:,None]*np.array([1.,.988,.97]),94)
        if style=='linen-glow':
            # Vary warp and weft and add sparse flax slubs. Respect the
            # upright supports and the rings under the linen.
            slub=3.8*fibre(720,23)+2.7*fibre(35,551)+2.5*fibre(50,48)
            theta=-math.tau*(u-.5)-shade_rotation[59]
            woven=8.4*np.abs(np.cos(theta*348))**3.5+10.6*np.cos(math.pi*v*515)**4+3.0*fibre(W,H)-6.
            upright=np.abs(np.cos(4*theta+.26))**340
            bands=np.abs(np.cos(math.pi*4*v))**1110
            cage=upright+bands
            base=(241+slub+woven)*np.maximum(0,1-.155*cage)**.46
            # The twin luminous lobes and underlying skeleton are visible
            # through the same continuous woven linen cover.
            lobe=(.38+.77*np.abs(np.sin(2*math.pi*v))**1.46)/1.15
            glow=(221+slub+woven)*np.maximum(0,(1-.30*cage)*lobe)**.46
            tint=np.array([1.,.932,.867])
        else:
            # Satin acrylic with a continuous soft vertical glow, slightly
            # darker folded edges and a gentle roll-off at both ends.
            soft=((.24+.955*np.sin(math.pi*v)**.52)/1.195)**.46
            facing=.902+.098*np.cos(math.pi*(u-.52))
            base=(242+1.05*fibre(W,H))*(.966+.034*facing)
            glow=224*soft*facing+.8*fibre(W,H)
            tint=np.array([.953,.978,1.])
        microfinish[style]=encode(glow[:,:,None]*tint,95)
        return encode(np.repeat(base[:,:,None],3,axis=2),94)
    if style=='oiva':return encode(np.asarray(Image.open(io.BytesIO(bpy.data.images['Oiva25.png'].packed_file.data)).convert('RGB')),96)
    if style=='knit':
        # Use the same eight diamonds per tile as the acoustic fabric in Cycles.
        image=bpy.data.images['HomePod · Acoustic mesh / 8']
        assert image.packed_file and tuple(image.size)==(512,512)
        tex=np.empty(512*512*4,dtype='f')
        image.pixels.foreach_get(tex)
        h=tex.reshape(512,512,4)[::-1,:,0]
        assert h.max()>.75 and h.min()<.02
        h=np.array(Image.fromarray(h).resize((256,256),Image.Resampling.LANCZOS)).clip(0,1)
        t=np.clip(h/.84,0.,1.)
        shade=140+114*(t*t*(3-2*t))
        normalmap(style,shade,.007)
        return encode(np.repeat(shade[:,:,None],3,axis=2),97)
    if style in assets:
        filename,dim=assets[style]
        src=Image.open(io.BytesIO(bpy.data.images[filename].packed_file.data))
        if style=='land':
            assert src.size==(6900,2888)
            src=src.crop((2973,1123,4116,1766))
        if style=='papers':
            assert src.size==dim
            return encode(np.asarray(src.convert('RGB')),97)
        if style=='floor':
            assert src.size==(4096,4096)
            src=src.convert('RGB').resize(dim,Image.Resampling.LANCZOS)
            # Apply the same non-destructive linear tone as the floor shader.
            floor=next(m for m in bpy.data.materials if material_id(m)=='floor')
            gain=np.array(floor.get('Tone multiplier',[1.,1.,1.]),dtype=np.float32)
            assert gain.shape==(3,) and np.all(gain>0)
            # Albedo samples are sRGB. The LUT preserves the original UV atlas.
            v=np.arange(256,dtype=np.float32)/255.
            linear=np.where(v<=.04045,v/12.92,((v+.055)/1.055)**2.4)
            adjusted=linear[:,None]*gain[None,:]
            lut=np.rint(np.clip(np.where(adjusted<=.0031308,adjusted*12.92,
                1.055*adjusted**(1/2.4)-.055)*255,0,255)).astype(np.uint8)
            print('FLOOR tone',gain.tolist(),flush=True)
            return encode(lut[np.asarray(src),np.arange(3)],97)
        src=src.convert('RGB').resize(dim,Image.Resampling.LANCZOS)
        src=np.asarray(src,dtype='float32')
        if style in ('land','bloom','folio'):return encode(src,95)
        lum=src@np.array([.26,.62,.12],dtype='float32')
        if style=='stone':
            pores=src[:,:,1]/255
            factor=slab_channel(src,0)*slab_channel(src,1)
            shade=237*np.power(factor,.425)
            normalmap(style,(pores-.6)*185,.016)
            # Bake non-colour roughness from the original B channel. glTF
            # applies green to roughness, while metallic remains zero.
            r=Image.fromarray(slab_channel(src,2)).resize((1024,512),Image.Resampling.LANCZOS)
            microfinish[style]=encode(np.repeat(np.asarray(r)[:,:,None]*255,3,axis=2),94)
        elif style=='blackwood':
            normalmap(style,lum,.012)
            shade=np.clip(32+(lum-lum.mean())*.22,20,45)
        elif style=='board':
            normalmap(style,lum,.011)
            return encode(src+(lum-lum.mean())[:,:,None]*.51,94)
        else:
            gain={'wood':1.26,'table':1.32,'wool':1.58}[style]
            shade=231+(lum-lum.mean())*gain
            if style=='wool':normalmap(style,lum,.016)
    else:
        rng=np.random.default_rng(545)
        dim=640 if style!='rib' else 64
        y,x=np.mgrid[:dim,:dim].astype('float32')
        def field(cols,rows):
            grid=rng.normal(size=(rows,cols)).astype('float32')
            return np.asarray(Image.fromarray(grid).resize((dim,dim),Image.Resampling.BICUBIC))
        noise=field(dim,dim)
        if style=='rib':shade=211+42*np.cos(x*math.pi/dim)
        elif style=='crystal_grain':
            # Fine aggregate, no bands, striations or pores. A separate
            # micro-normal catches a grazing highlight on both worktops.
            grain=field(308,308)
            specks=np.clip((grain-1.44)*1.75,0.,1.)
            shade=253+1.8*noise+1.85*field(196,196)-specks*24.
            normalmap(style,shade,.008)
        elif style=='hairline':
            shade=246+5*field(7,570)+2.4*field(16,352)+1.8*noise
            normalmap(style,shade,.013)
        elif style=='fabric':
            warp=np.cos(x*math.pi*.53+.22*field(52,51))*np.cos(y*math.pi*.47+.19*field(55,56))
            shade=228+12*warp+10*noise+7*field(97,104)+3*field(18,22)
            normalmap(style,shade,.017)
        elif style=='loop':
            loops=field(131,129)
            shade=222+12*field(69,71)+12*noise+13*loops+5*field(25,23)
            normalmap(style,shade,.015)
        elif style=='velvet':
            shade=230+noise*11+field(9,9)*5+field(40,40)*6+field(137,151)*9
            normalmap(style,shade,.012)
        elif style=='fur':
            shade=226+12*field(317,44)+8*noise+7*field(89,29)
        else:raise ValueError(style)
    return encode(np.repeat(shade[:,:,None],3,axis=2),94)
buf=bytearray()
doc=dict(asset={'version':'2.0'},buffers=[{}],bufferViews=[],accessors=[],nodes=[],meshes=[],materials=[],
         images=[],textures=[],samplers=[dict(wrapS=w,wrapT=w,magFilter=9729,minFilter=9987) for w in (33648,10497)],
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
    if dtype==5121 or (dtype==5123 and dim>1):obj['normalized']=True
    return push('accessors',obj)

from mathutils.bvhtree import BVHTree

sys.path.insert(0,str(Path(__file__).resolve().parent))
import planar

def detail_surface(rows,g,f):
    if f not in planar.FINISHES or g.startswith('Contents'):return rows
    moving=g in origins
    if moving and f not in ('Satin','Board','Matte','Travertine','Oak'):return rows
    tris=rows.reshape(-1,3,rows.shape[1])
    p=tris[:,:,:3]
    a2=np.linalg.norm(np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0]),axis=1)
    # A cut-out can leave very long slivers with almost no area. Use an
    # edge budget on visible panels as well as the ordinary area criterion.
    stone=f in ('Quartz','Travertine','Corian')
    limit=.072 if f=='Quartz' else .113 if stone else .16 if moving else .118 if f=='Floor' else .119 if g in ('Roof','Shell') else .134
    maxedge=.072 if f=='Quartz' else .135 if stone else .16 if moving else .19
    ok=(a2>(.0001 if stone else .00062))&(np.abs(tris[:,0,3:6]).max(1)>.995)
    if f=='Quartz':ok=a2>1.e-9
    if f=='Floor':ok&=tris[:,0,4]>.5
    if g=='Roof':ok&=tris[:,0,4]<.5
    if g=='Shell':ok&=p[:,:,1].max(1)>-.02
    more=tris[ok]
    if not len(more):return rows
    parts=[tris[~ok]]
    for i in range(14):
        e=more[:,:,:3]-np.roll(more[:,:,:3],-1,axis=1)
        lensq=np.sum(e*e,axis=-1)
        a2=np.linalg.norm(np.cross(e[:,0,:],e[:,1,:]),axis=1)
        longest=lensq.max(1)
        small=a2<(.0005 if g in ('Roof','Shell') else .005 if f=='Floor' else .006)
        keep=(longest<limit**2)|(small&(longest<maxedge**2))
        parts.append(more[keep]);more=more[~keep]
        if not len(more):break
        k=lensq[~keep].argmax(1)
        ij=np.arange(len(k))
        a,b,c=(more[ij,(k+t)%3] for t in range(3))
        ab=(a+b)*.5
        more=np.concatenate((np.stack((a,ab,c),axis=1),np.stack((ab,b,c),axis=1)))
    # Conform both sides of split edges before encoding. Hanging midpoints
    # otherwise open pinholes as Meshopt rounds the two triangles separately.
    leaf=np.concatenate(parts+[more])
    def coord(a):
        q=np.rint(a.astype(float)*30000.).astype(np.int64)
        return ((q[...,0]*1048576+q[...,1])*1048576+q[...,2])
    keys=np.unique(coord(leaf[:,:,:3]))
    for step in range(10):
        p=leaf[:,:,:3]
        mid=(p+np.roll(p,-1,axis=1))*.5
        valid=(np.sum((p-mid)**2,axis=2)>.00001)&np.isin(coord(mid),keys,kind='sort')
        valid &= np.abs(leaf[:,:,3:6]).max(2)>.998
        select=valid.any(1)
        if not np.any(select):break
        k=valid[select].argmax(1);q=leaf[select];idx=np.arange(len(k))
        a,b,c=(q[idx,(k+t)%3] for t in range(3))
        ab=(a+b)*.5
        leaf=np.concatenate((leaf[~select],np.stack((a,ab,c),axis=1),np.stack((ab,b,c),axis=1)))
    return leaf.reshape(-1,rows.shape[1])

def shadow_volume():
    opaque=[]
    for name,mats in groups.items():
        if name in origins or name in free_groups:continue
        for f,parts in mats.items():
            if finishes[f][2]<1 or f in ('FrostedWindow','Light','Opal','Floor','Hashira','Chimera'):continue
            for a in parts:
                opaque.append(a[:,:3])
    v=np.concatenate(opaque).reshape(-1,3,3)
    area2=np.linalg.norm(np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0]),axis=1)
    # Retain large surfaces, clothing and furniture. Ignore seams, hardware and glazing.
    v=v[area2>.00039].reshape(-1,3)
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
rays=directions(26)
def ambient(v,g,f,faces):
    if g in origins or f not in ('Matte','Satin','Oak','Board','BlackBoard','Table','Floor','Travertine','Quartz','Corian','Tile','Earthenware','Textile','Loop','Velvet','Wool'):return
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
    radius=.64
    ids2=ids[select]
    origin=v[ids2,:3]+norm[ids2]*.011
    for j,(o,k) in enumerate(zip(origin.tolist(),frame[select].tolist())):
        occlusion=0.
        for direction in rays[(k//2,1 if k%2 else -1)]:
            d=cast(o,direction,radius)[3]
            if d is not None:
                occlusion+=(1.-d/radius)**1.6
        factors[j]=1.-.70*occlusion/26.
    occlusion=factors[inverse.ravel()]
    # Low-pass the vertex samples along each planar surface. The mesh uses
    # split normals at actual corners so no shading leaks through a wall.
    if len(ids):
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
    if g=='Roof':occlusion=.56+.44*occlusion
    if g=='Shell':occlusion=.26+.74*occlusion
    if f in ('Textile','Loop','Velvet','Wool'):occlusion=.59+.41*occlusion
    # Shadows from soft reflected daylight, with a little warm bounce.
    v[ids,6:9]*=1.-(1.-occlusion[:,None])*np.array([.96,1.,1.035])

# A one-byte light field captures the installed sources at the geometry itself.
# The lamp layout travels with the model, separate from the viewer code.
light_sources=[]
for obj in bpy.data.objects:
    if obj.type=='LIGHT' and '深杯' in obj.name and obj.data.type=='SPOT':
        source=axis@np.asarray(obj.matrix_world.translation)
        # Evening collections are not evaluated in the day scene.
        if not np.any(source):source=axis@np.asarray(obj.location)
        source[1]-=.086
        gain=min(1.,obj.data.energy/50.5)
        light_sources.append(('cone',source,0,0,gain))
print('LIGHT FIELD',len(light_sources),'recessed',flush=True)
assert len(light_sources)>=50
for obj,_ in scene_objs:
    mid=material_id(obj.active_material)
    if mid not in ('strip','task','loggia-3500','coves14'):continue
    pts=np.asarray([axis@np.asarray(obj.matrix_world@Vector(v)) for v in obj.bound_box])
    length=np.ptp(pts,axis=0);i=length.argmax()
    if length[i]<.12:continue
    p=pts.mean(0); is_cove=p[1]>2.6 or mid in ('coves14','loggia-3500')
    light_sources.append(('cove' if is_cove else 'task',p,i,length[i]/2,1.))
# The indirect accent follows the emitter, including its actual mounting height.
for slot,source in sorted(floor_lights.items()):
    flux=source.data.energy*2.**source.data.exposure
    # Distribute the fixed total over the luminous height.
    bottom,top=intervals[slot]
    for t in ((.18,.32,.68,.82) if slot==59 else (.14,.38,.62,.86)):
        pos=lamp_position(slot).copy()
        pos[1]=bottom+(top-bottom)*t
        light_sources.append(('lamp',pos,0,0,min(.56,.12*flux)*.25))
for pos,power in [((5.658,1.318,-4.14),.56),((1.77,.49,5.815),.27),((4.585,.62,5.68),.27),((-4.395,.61,-5.814),.35),
                  ((1.89,1.82,3.09),.22),((3.28,1.82,3.09),.22),((-2.02,2.32,-3.962),.29)]:
    light_sources.append(('lamp',np.array(pos),0,0,power))
print('LIGHT FIELD',len(light_sources),'total')
def indirect(v,g):
    p=v[:,:3]+np.asarray(origins.get(g,0.),dtype=np.float32)
    n=v[:,3:6]
    a=np.zeros(len(v),np.float32)
    lo=p.min(0);hi=p.max(0)
    for typ,at,i,half,power in light_sources:
        reach={'cone':3.1,'task':.85,'cove':1.1,'lamp':1.9}[typ]
        ext=np.full(3,reach);ext[i]+=half
        if (at+ext<lo).any() or (at-ext>hi).any():continue
        mask=(np.abs(p[:,0]-at[0])<ext[0])&(np.abs(p[:,1]-at[1])<ext[1])&(np.abs(p[:,2]-at[2])<ext[2])
        if typ=='cone':
            mask&=(p[:,1]<at[1])&((p[:,0]-at[0])**2+(p[:,2]-at[2])**2<(.9*(at[1]-p[:,1])+.23)**2)
        j=np.flatnonzero(mask)
        if not j.size:continue
        ray=at.astype('f')-p[j]
        if half:ray[:,i]-=np.clip(ray[:,i],-half,half)
        dist2=(ray*ray).sum(1);d=np.sqrt(dist2+.00002)
        lam=np.maximum(0,(n[j]*ray).sum(1)/d)
        if typ=='cone':
            cone=np.clip((ray[:,1]/d-.764)/.216,0.,1.)
            cone=cone*cone*(3.-2.*cone)
            q=power*cone*(.12+.88*lam)*2.06/(1.54+dist2)
            # Occlude direct downlight using the same static BVH as daylight.
            if g not in origins:
                ids=np.flatnonzero(q>.04)
                if len(ids):
                    r=ray[ids];t=d[ids]
                    coords=p[j[ids]]+n[j[ids]]*.009
                    shadow=np.fromiter((volume.ray_cast(x,y,z)[3] is not None for x,y,z in zip(coords.tolist(),r.tolist(),(t-.072).tolist())),bool,len(ids))
                    q[ids[shadow]]*=.18
        elif typ=='cove':
            q=(.34+.66*lam)*(.42 if i!=1 and at[1]>2.35 else 1.5)*np.exp(-4.9*d)
        elif typ=='task':
            q=(.24+.76*lam)*1.72*np.exp(-4.75*d)
            if i!=1:q*=np.clip(.84+ray[:,1]*4.,.18,1.)
        else:
            q=power*(.23+.77*lam)*.46/(.084+dist2)
        a[j]+=q*np.clip((reach-d)/(.18*reach),0,1)
    return np.rint(np.clip(a/3.,0,1)*255).astype(np.uint8)

# Spatially compact meshes keep off-camera rooms outside the draw list.
def patches(v,t,g,f):
    if g not in ('Interior','Roof','Shell') or len(t)<13000 or f in ('Desktop','Mirror','Glass','Shade','FlutedGlass'):
        yield slice(None),t
        return
    p=np.mean(v[t,:3],axis=1)
    zone=np.floor(p[:,[0,2]]/1.90).astype(np.int32)
    code=zone[:,0]*16+zone[:,1]
    order=np.argsort(code,kind='stable')
    groups=np.split(order,1+np.flatnonzero(np.diff(code[order])))
    small=[]
    for cells in groups:
        if len(cells)<1900:
            small.append(cells);continue
        ids,idx=np.unique(t[cells],return_inverse=True)
        yield ids,idx.reshape(-1,3)
    if small:
        ids,idx=np.unique(t[np.concatenate(small)],return_inverse=True)
        yield ids,idx.reshape(-1,3)
texture={};materials={}
def matidx(f):
    if f in materials:return materials[f]
    rough,metal,alpha=finishes[f]
    sampler=1 if f in ('Travertine','Acoustic','Hashira','Chimera','DarkAsh') else 0
    pbr=dict(baseColorFactor=[1,1,1,alpha],metallicFactor=metal,roughnessFactor=rough)
    if f in texnames:
        key=texnames[f]
        if key not in texture:
            img=push('images',dict(bufferView=store(pattern(key)),mimeType='image/jpeg'))
            texture[key]=push('textures',dict(sampler=sampler,source=img))
        pbr['baseColorTexture']={'index':texture[key]}
    if f=='Quartz':pbr['baseColorFactor']=[*quartz_tint,1.]
    if f=='Travertine':
        pbr['baseColorFactor']=[*slab_tint,1.]
        pbr['roughnessFactor']=1.
        img=push('images',dict(bufferView=store(microfinish[key]),mimeType='image/jpeg'))
        pbr['metallicRoughnessTexture']=dict(index=push('textures',dict(sampler=sampler,source=img)))
    m=dict(name=f,pbrMetallicRoughness=pbr,doubleSided=True)
    if f in ('Board','BlackBoard','Travertine','Quartz','Textile','Loop','Velvet','Wool','Acoustic','Stainless'):
        key=texnames[f]; roughness=relief[key]
        img=push('images',dict(bufferView=store(roughness),mimeType='image/jpeg'))
        m['normalTexture']=dict(index=push('textures',dict(sampler=sampler,source=img)),scale=1.)
    if f in skin_grain:
        normal,tint=skin_maps(f)
        img=push('images',dict(bufferView=store(tint),mimeType='image/jpeg'))
        pbr['baseColorTexture']=dict(index=push('textures',dict(sampler=1,source=img)))
        img=push('images',dict(bufferView=store(normal),mimeType='image/jpeg'))
        m['normalTexture']=dict(index=push('textures',dict(sampler=1,source=img)),scale=1.)
    if alpha<1:m['alphaMode']='BLEND'
    if f=='Opal':m['emissiveFactor']=[1.,.77,.48]
    if f=='Light':m['emissiveFactor']=[1.,.8,.52]
    if f in diffusers:
        img=push('images',dict(bufferView=store(microfinish[texnames[f]]),mimeType='image/jpeg'))
        m.update(name='Opal',emissiveFactor=[1.,.685,.393],extras={'circuit':diffusers[f]},
                 emissiveTexture={'index':push('textures',dict(sampler=sampler,source=img))})
    materials[f]=push('materials',m)
    return materials[f]

assert set(groups)==set(free_groups)|set(origins)|{'Interior','Roof','Upper','Shell','RomanEast','RomanSouth'}
total=0
for g,mats in sorted(groups.items()):
    group=dict(name=g,children=[])
    if g in free_groups:group['extras']=free_groups[g]
    if g=='Roof':
        group['extras']={'deck':[-3.465,-.955,-4.81,-3.749,.080],'coves':[[round(float(x),5)for x in (*p,h if i==0 else -h)]for t,p,i,h,_ in light_sources if t=='cove' and i!=1 and p[1]>2.35]}
        print('COVE lines',len(group['extras']['coves']))
    if g in extra and 'inside' in extra[g]:group.update(translation=origins[g].tolist(),extras=extra[g])
    if g in units:group.update(translation=origins[g].tolist(),extras=extra[g])
    if g in casements:group.update(translation=origins[g].tolist())
    if g in controls:
        labels=dict(Entry='入户门',Kitchen='厨房移门',Door00='次卧门',Door01='客卫门',Door02='书房门',Door03='主卧门',Door04='主卫门',Door05='储物间左门',Door06='储物间右门',Fit19='洗手台侧柜',Fit13='熨衣柜左门',Fit14='熨衣柜右门')
        extra[g]['label']=labels.get(g,'衣帽间柜门')
        group.update(translation=origins[g].tolist(),extras=extra[g])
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
        if f in planar.FINISHES and not g.startswith('Contents'):
            swaps=planar.balance(v,faces)
            if swaps:print('PLANAR',g,f,swaps,len(faces),flush=True)
        ambient(v,g,f,faces)
        if f=='Desktop':
            assert len(v)==321*181 and len(faces)==320*180*2
        deep_color=f=='Desktop' or f in skin_grain
        peak=65535 if deep_color else 255
        color=np.full((len(v),4),peak,np.uint16 if deep_color else np.uint8)
        color[:,:3]=np.rint(peak*np.clip(v[:,6:9],0,1))
        irradiance=indirect(v,g)
        # Linear smoothing on each face. Don't interpolate occlusion across corners.
        if len(faces)>20 and g in ('Interior','Shell','Roof') and f in ('Matte','Satin','Board','Tile','Travertine','Floor','Quartz'):
            a=faces.ravel();b=np.roll(faces,1,axis=1).ravel()
            w=np.exp(-np.sum((v[a,:3]-v[b,:3])**2,1)/.043)
            totalweight=np.bincount(a,w,minlength=len(v))+np.bincount(b,w,minlength=len(v))
            field=irradiance.astype(float)
            for j in range(2):
                field=(3*field+np.bincount(a,w*field[b],minlength=len(v))+np.bincount(b,w*field[a],minlength=len(v)))/(3+totalweight)
            irradiance=np.rint(field).astype(np.uint8)
        for sel,tris in patches(v,faces,g,f):
            part=v[sel]
            attrs=dict(POSITION=acc(part[:,:3],5126,3,True),NORMAL=acc(part[:,3:6],5126,3),COLOR_0=acc(color[sel],5123 if deep_color else 5121,4))
            attrs['_LAMP']=acc(irradiance[sel],5121,1)
            if f in uvset:attrs['TEXCOORD_0']=acc(part[:,9:11],5126,2)
            if g.startswith('Roman'):attrs['_LIFT']=acc(part[:,9:12],5126,3)
            prim=dict(attributes=attrs,material=matidx(f),indices=acc(tris.ravel(),5123 if len(part)<=65535 else 5125,1))
            node=dict(mesh=push('meshes',dict(primitives=[prim])))
            group['children'].append(push('nodes',node))
            total+=len(tris)
assert sum(m['name']=='Travertine' for m in doc['materials'])==1
assert {'Quartz','Corian','Tile','Earthenware','Oiva'}.issubset(materials)
assert set(skin_grain)<=set(materials),set(skin_grain)-set(materials)
if any(material_id(o.active_material)=='ux-papers' for o in sc.objects):
    assert 'Papers' in materials
    print('PAPER WEB',sum(material_id(o.active_material)=='ux-papers' for o,c in scene_objs),'papers, sRGB 4096',flush=True)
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
