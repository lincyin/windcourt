"""Resolve per-fixture flux offline. The runtime blends four influences per vertex."""
from pathlib import Path
import json
import numpy as np
from scipy import sparse

def rig(original):
    # Align the preview proxy sources with the finished cabinetry. Reuse
    # the spectral and angular calibration of the existing task lights.
    # Last two evening emitters light the same suspended mirror. Preserve
    # existing channel identities and sum both strips onto the same switch.
    mirror=[dict(a) for a in original if a['collection']=='96.4']
    assert len(mirror)==2
    lamps=[dict(a) for a in original if a['collection']!='96.4']
    assert len(lamps)==118
    def line(p,u,d,watts):
        return dict(original[111],p=p,u=u,v=[0,0,0],dir=d,energy=watts,angle=2.49)
    lamps[111]=line([-3.155,1.163,-.181],[.804,0,0],[0,-.907,.421],3.3)
    lamps[100]=line([2.59,1.785,1.308],[1.2,0,0],[0,-.95,-.312],3.4)
    lamps+=[
        line([4.23,2.39,-2.67],[0,0,2.033],[-.707,-.707,0],4.7),
        line([-5.674,1.39,-2.56],[.56,0,0],[0,-1,0],1.88),
        line([-5.674,1.74,-2.56],[.56,0,0],[0,-1,0],2.05),
        line([-3.155,2.046,-.195],[.804,0,0],[0,.96,.28],2.44),
        # The study table lamp has a recessed disk under the chrome cap.
        dict(original[116],p=[-2.515,2.127,3.979],u=[.08,0,0],v=[0,0,.08],
             dir=[0,-1,0],energy=.91,angle=2.42)]
    return [(123,a) for a in mirror]+[(i,a) for i,a in enumerate(lamps) if not a['name'].startswith(('夜间','薄暮'))]+[
        (118,line([4.236,1.205,z],[0,1.19,0],[-.77,0,sign*.638],2.14))
        for z,sign in [(-4.704,1),(-.636,-1)]]+[
        (79,line([-.842,.144,.243],[.344,0,0],[0,-.78,.626],.42)),
        (103,line([-4.532,1.59,-2.235],[0,0,.125],[0,-1,0],.42)),
    ]+[ (99,line([x,1.622,5.865],[0,.69,0],[0,0,-1],1.04)) for x in [-.02,.59]]

def transport(h,idx,gain,direct,log):
    # One stratified vertex per hit, 96 visible samples per patch. Use the
    # same transfer graph three times, with no runtime light/shadow passes.
    count,rays=h.shape
    coeff=np.append(gain[:,0]/rays,np.float32(0))
    tri=np.vstack((idx,np.zeros((1,3),np.int32)))
    graph=[]
    col=(np.arange(rays)%3).astype(np.int32)
    for j in range(0,count,24576):
        faces=h[j:j+24576]
        step=sparse.csr_matrix((coeff[faces].ravel(),tri[faces,col].ravel(),
                    np.arange(len(faces)+1,dtype=np.int32)*rays),shape=(len(faces),count))
        step.eliminate_zeros()
        step.sum_duplicates()
        graph.append(step)
    total=direct.copy()
    last=direct
    for i in range(3):
        layer=np.empty_like(direct)
        off=0
        for g in graph:
            layer[off:off+g.shape[0]]=g @ last
            off+=g.shape[0]
        last=layer
        total+=layer
        log('lamp bounce',i)
    return total

def blend(total,index,A,B,w):
    # Cushion quantisation at shadow boundaries before selecting channels.
    i,j=index[A],index[B]
    g=sparse.csr_matrix((w,(i,j)),shape=(len(total),len(total)))
    g+=g.T.tocsr()
    g.setdiag(g.diagonal()+2.8)
    g.data/=np.repeat(np.asarray(g.sum(axis=1)).ravel(),np.diff(g.indptr))
    return g@(g@total)

def encode(total,p,jobs,index,sources,aliases,log):
    count=len(total)
    keys=np.zeros((count,4),'u1')
    weights=keys.copy()
    for j in range(0,count,32768):
        a=total[j:j+32768]
        order=np.argpartition(a,-4,axis=1)[:,-4:]
        b=np.take_along_axis(a,order,axis=1)
        ids=np.take_along_axis(order,np.argsort(-b,axis=1),axis=1)
        b=np.take_along_axis(a,ids,axis=1)
        b/=np.maximum(b.sum(1,keepdims=True),1.e-15)
        # Integral cumulative rounding keeps the four weights exactly unitary.
        q=np.diff(np.rint(255*np.cumsum(b,axis=1)),axis=1,prepend=0).astype('u1')
        ids[q==0]=0
        keys[j:j+len(a)]=ids
        weights[j:j+len(a)]=q
    log('switch coverage',[(int(k),int(n)) for k,n in zip(*np.unique(keys[:,0],return_counts=True))])
    keys,weights=keys[index],weights[index]
    # Assign lenses and diffusers to their actual emitter, never to the
    # strongest reflected neighbour. Use distance to a line for long strips.
    for _,material,group,sl in jobs:
        if material not in ('Downlight','Light','Opal'):continue
        best=np.full(sl.stop-sl.start,1.e7)
        which=np.full(len(best),127,'u1')
        for k,a in sources:
            if material=='Downlight' and group=='Interior':
                if k not in (113,114):continue  # paired lenses beneath the hood
            elif (k<55)!=(material=='Downlight'):continue
            v=p[sl]-a['p']
            if a['type']=='AREA':
                u=np.array(a['u'])
                v-=np.clip(v@u/(u@u+1.e-12),-1,1)[:,None]*u
            d=(v*v).sum(1)
            choose=d<best
            which[choose]=aliases.get(str(k),k)
            best[choose]=d[choose]
        log('lenses',material,group,np.unique(which).tolist(),'max',round(float(np.sqrt(best.max())),3))
        keys[sl]=0;keys[sl,0]=which
        weights[sl]=0;weights[sl,0]=255
    return keys,weights

def deck_samples(doc,buf,get,log):
    """Insert coplanar samples on the basin wings before calculating light.
    Splitting every long shared edge at its midpoint keeps the two sides
    identical. Retain normals, original deck outline and corner bevels.
    """
    for obj in doc['meshes']:
        for item in obj['primitives']:
            if doc['materials'][item['material']]['name']!='Corian':continue
            a=item['attributes']
            points=get(a['POSITION']).copy()
            faces=get(item['indices']).reshape(-1,3).copy()
            if np.ptp(points[:,0])<.6:continue
            coords=list(points)
            edges={}
            work=[tuple(face) for face in faces]
            done=[]
            while work:
                face=work.pop()
                if min(coords[i][1] for i in face)<.8395:
                    done.append(face)
                    continue
                lengths=[sum((coords[face[k]]-coords[face[k-1]])**2) for k in range(3)]
                k=int(np.argmax(lengths))
                if lengths[k]<.056**2:
                    done.append(face)
                    continue
                u,v,t=face[k-1],face[k],face[(k+1)%3]
                key=tuple(sorted((u,v)))
                if key not in edges:
                    edges[key]=len(coords)
                    coords.append((coords[u]+coords[v])*.5)
                h=edges[key]
                work.extend(((u,h,t),(h,v,t)))
            log('deck sampling',len(points),len(coords))
            assert len(coords)<65535
            arrays={i:get(i).copy() for i in a.values()}
            def mount(i,array):
                buf.extend(b'\0'*(-len(buf)%4))
                acc=doc['accessors'][i]
                view=doc['bufferViews'][acc['bufferView']]
                view.update(byteOffset=len(buf),byteLength=array.nbytes)
                buf.extend(array.tobytes())
                acc['count']=len(array)
                if 'max' in acc:
                    acc['max']=array.max(axis=0).tolist()
                    acc['min']=array.min(axis=0).tolist()
            mount(item['indices'],np.asarray(done,dtype=faces.dtype).reshape(-1,1))
            for key,i in a.items():
                old=arrays[i]
                data=np.empty((len(coords),old.shape[1]),dtype='f')
                data[:len(old)]=old
                for (u,v),h in edges.items():
                    data[h]=(data[u]+data[v])*.5
                if key=='NORMAL':data/=np.maximum(1.e-7,np.linalg.norm(data,axis=1,keepdims=True))
                if old.dtype.kind=='u':data=np.rint(data)
                mount(i,data.astype(old.dtype))
