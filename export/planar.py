"""Improve interpolation on flat panels before baking light and occlusion."""
import numpy as np

FINISHES = {'Matte','Satin','Oak','Board','BlackBoard','Table','Floor',
            'Travertine','Quartz','Corian','Tile','Earthenware'}


def balance(v, faces):
    """Swap internal diagonals of convex planar quads with a poor aspect ratio.

    A vertex index refers to the complete position / normal / finish / UV tuple.
    Only a reversed, manifold shared edge may flip. Surface boundaries, holes,
    bevels, creases and texture seams remain fixed. No new vertices are needed.
    """
    if len(faces)<2:return 0
    # Use the two coordinates in the sheet. Check the actual coordinates as
    # well as the normals to exclude rounded mouldings with weighted normals.
    p=v[:,:3].astype('f8')
    axis=np.argmax(abs(v[:,3:6]),axis=1)
    row=np.arange(len(v))
    flat=abs(v[row,axis+3])>.99999
    same=np.all(flat[faces],axis=1)&(np.ptp(v[faces,3:9],axis=1).max(1)<1.e-6)
    ids=np.flatnonzero(same)
    plane=axis[faces[ids,0]]
    ids=ids[np.ptp(p[faces[ids],plane[:,None]],axis=1)<1.e-7]
    if len(ids)<2:return 0
    t=faces[ids].copy()
    size=len(v)
    def edge(u,w):
        return np.minimum(u,w).astype('i8')*size+np.maximum(u,w)
    def metric(a,b,c):
        u,v=b-a,c-a
        area=u[:,0]*v[:,1]-u[:,1]*v[:,0]
        return area,abs(area)/np.maximum(1.e-18,((u*u+v*v-u*v).sum(1)))
    def boundary():
        k=edge(t,np.roll(t,-1,axis=1))
        keys,counts=np.unique(k,return_counts=True)
        return keys[counts==1]
    outer=boundary()
    flips=0
    for _ in range(32):
        k=edge(t,np.roll(t,-1,axis=1)).ravel()
        order=np.argsort(k,kind='stable')
        sorted_keys=k[order]
        adjacent=sorted_keys[1:]==sorted_keys[:-1]
        pair=np.flatnonzero(adjacent & ~np.r_[False,adjacent[:-1]] & ~np.r_[adjacent[1:],False])
        i,r=divmod(order[pair],3);j,s=divmod(order[pair+1],3)
        a,b,c=(t[i,(r+l)%3] for l in range(3))
        d=t[j,(s+2)%3]
        # Preserve the winding and prohibit existing diagonal edges.
        active=(a==t[j,(s+1)%3])&(b==t[j,s])&(c!=d)
        active&=((p[a]-p[b])**2).sum(1)>.035**2
        active&=~np.isin(edge(c,d),sorted_keys,kind='sort')
        if not active.any():break
        i,j,a,b,c,d=(x[active] for x in (i,j,a,b,c,d))
        uv=(axis[a,None]+[1,2])%3
        A,B,C,D=(p[x[:,None],uv] for x in (a,b,c,d))
        u,q=metric(A,B,C);w,r=metric(B,A,D)
        x,f=metric(C,A,D);y,h=metric(C,D,B)
        gain=np.minimum(f,h)-np.minimum(q,r)
        good=(u*w>0)&(x*u>0)&(y*u>0)&(gain>1.e-5)
        if v.shape[1]>9:
            # At the intersection of both diagonals the old and new UV
            # mappings must agree (allow the binary texture coordinate grid).
            delta=(v[a,9:]*abs(y[:,None])+v[b,9:]*abs(x[:,None])
                   -v[c,9:]*abs(w[:,None])-v[d,9:]*abs(u[:,None]))
            good&=np.max(abs(delta),axis=1)<.00026*abs(u+w)
        choices=np.flatnonzero(good)
        if not len(choices):break
        # In each round choose disjoint pairs. Prefer the best improvement.
        best=np.zeros(len(t))
        np.maximum.at(best,i[choices],gain[choices])
        np.maximum.at(best,j[choices],gain[choices])
        keep=np.flatnonzero(good&(gain==best[i])&(gain==best[j]))
        _,fi=np.unique(np.r_[i[keep],j[keep]],return_index=True)
        take=keep[np.bincount(fi%len(keep),minlength=len(keep))==2]
        if not len(take):break
        _,first=np.unique(edge(c[take],d[take]),return_index=True)
        take=take[first]
        t[i[take]]=np.stack((c[take],a[take],d[take]),1)
        t[j[take]]=np.stack((c[take],d[take],b[take]),1)
        flips+=len(take)
    if flips:
        assert np.array_equal(outer,boundary()),'Changed planar boundary'
        faces[ids]=t
    return flips
