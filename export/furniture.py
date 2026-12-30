"""Mark independently replaceable furniture, retaining world-space lighting samples."""
from math import degrees

def assemblies(scene, controls):
    groups={}
    tags={}
    roots={obj.name:obj for obj in scene.objects if not obj.parent and obj.type=='EMPTY'}
    def add(key, start, extra=(), pad=0):
        matches=[o for n,o in roots.items() if n.startswith(start)]
        assert len(matches)==1,(key,start)
        root=matches[0]
        x,z,y=root.matrix_world.translation
        a=degrees(root.matrix_world.to_euler().z)
        if key=='GuestTable':a=180
        if key=='PianoSeat':a=-90
        record={'piece':key,'anchor':[round(x,5),round(y+pad,5),round(-z,5),round(a,3)]}
        def tag(obj):
            if obj.type not in ('MESH','CURVE') or obj.hide_render:return
            assert obj not in controls and obj not in tags,obj.name
            lead=any(t in obj.name for t in ('插头','电源线','电线','USB cable and adapter'))
            name=('Lead' if lead else 'Piece')+key
            tags[obj]=name
            groups[name]={'wire':key} if lead else record
        for child in root.children_recursive:tag(child)
        for name in extra:tag(scene.objects[name])
    def loose(begin):
        return [o.name for o in scene.objects if not o.parent and o.name.startswith(begin)]
    add('Ocean','F01  |')
    add('Pebble','F07  |',pad=.016)
    add('Poang','F02  |')
    add('Ottoman','F02b ')
    add('PianoSeat','F05  |')
    for i in range(1,5):add('Hiroshima'+str(i),'餐椅 · 日式曲木 0'+str(i))
    add('Embody','Herman Miller · Embody')
    add('GuestChair','写字椅')
    add('Evedal','F08  |')
    add('Hashira','Hashira · 书房落地灯')
    add('Chimera','Chimera · 主卧窗边')
    add('OakTable','床几 · 浅橡木',loose('主卧床几 ·')+['Everyday · Folded panto spectacles'])
    add('DrumTable','床几 · 圆几',['Everyday · Phone and connector','Everyday · USB cable and adapter'])
    add('GuestTable','B02  |  独立橡木床头柜',loose('次卧床几 ·'))
    add('Aspidistra','客厅 · 一叶兰')
    add('Dracaena','室内树 · 千年木')
    for i in range(1,27):add('Plant%02d'%i,'P42-%02d ·'%i)
    for key,name in [('Olive','餐厅 · 小叶乔木'),('Palm','主卧 · 袖珍椰子'),('Basil','中厨 · 罗勒'),('Fern','书房 · 铁线蕨'),('Peperomia','次卧 · 西瓜皮椒草')]:
        add(key,'植栽25 · '+name)
    return tags,groups
