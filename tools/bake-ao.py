# Bakes ambient occlusion for one hull: in = JSON list of per-mesh triangle soups (ship frame, metres), out = a .js file with the AO atlas and per-corner UVs.
# node tools/export-hull.js dd963 hull.json
# pip install xatlas trimesh embreex numpy pillow scipy ; python3 tools/bake-ao.py hull.json dd963 ao-dd963.js
# Re-bake whenever the hull geometry changes (the game skips a bake whose triangle counts no longer match).
# A new hull also needs its ao-*.js in index.html, android/app/build.gradle and the android workflow paths.
import sys, json, base64, io, numpy as np, xatlas, trimesh
from PIL import Image
from scipy import ndimage
src,name,out=sys.argv[1:]
meshes=json.load(open(src)); counts=[len(m)//9 for m in meshes]
P=np.concatenate([np.array(m,np.float32).reshape(-1,3) for m in meshes])
V,inv=np.unique(np.round(P,2),axis=0,return_inverse=True); F=inv.reshape(-1,3).astype(np.uint32)
atlas=xatlas.Atlas(); atlas.add_mesh(V.astype(np.float32),F)
po=xatlas.PackOptions(); po.resolution=1024; po.padding=3; po.bilinear=True
atlas.generate(pack_options=po); vmap,idx,uv=atlas[0]; W,H=atlas.width,atlas.height
assert len(idx)==len(F)
tri=P.reshape(-1,3,3).astype(np.float64); T=uv[idx]*[W,H]
px=[];py=[];pos=[];nor=[];tri_of=[]
for i,(a,b,c) in enumerate(T):
    den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
    n=np.cross(tri[i,1]-tri[i,0],tri[i,2]-tri[i,0]); L=np.linalg.norm(n)
    if abs(den)<1e-9 or L<1e-9: continue
    x0,y0=np.floor(T[i].min(0)-1).astype(int); x1,y1=np.ceil(T[i].max(0)+1).astype(int)
    X,Y=np.meshgrid(np.arange(max(x0,0),min(x1,W)),np.arange(max(y0,0),min(y1,H))); qx=X.ravel()+.5; qy=Y.ravel()+.5
    w0=((b[1]-c[1])*(qx-c[0])+(c[0]-b[0])*(qy-c[1]))/den; w1=((c[1]-a[1])*(qx-c[0])+(a[0]-c[0])*(qy-c[1]))/den
    w=np.stack([w0,w1,1-w0-w1],1); keep=w.min(1)>-.02
    w=np.clip(w[keep],0,None); w/=w.sum(1,keepdims=True)
    px+=list(X.ravel()[keep]); py+=list(Y.ravel()[keep]); pos+=list(w@tri[i]); nor+=[n/L]*len(w); tri_of+=[i]*len(w)
px=np.array(px);py=np.array(py);pos=np.array(pos);nor=np.array(nor);tri_of=np.array(tri_of)
mesh=trimesh.Trimesh(tri.reshape(-1,3),np.arange(len(tri)*3).reshape(-1,3),process=False)
rt=trimesh.ray.ray_pyembree.RayMeshIntersector(mesh)
N=96; DIST=4.0; rng=np.random.default_rng(1)
def trace(p,n):
    a=np.where(np.abs(n[:,1:2])<.9,[[0,1,0]],[[1,0,0]]); t=np.cross(a,n); t/=np.linalg.norm(t,axis=1,keepdims=True); b=np.cross(n,t)
    occ=np.zeros(len(p)); back=np.zeros(len(p)); turn=rng.random(len(p))*6.2832
    for k in range(N):
        r=np.sqrt((k+.5)/N); ph=k*2.39996+turn
        d=t*(r*np.cos(ph))[:,None]+b*(r*np.sin(ph))[:,None]+n*np.sqrt(1-r*r)
        o=p+n*.04
        hit,ray,loc=rt.intersects_id(o,d,multiple_hits=False,return_locations=True)
        if len(ray):
            dist=np.linalg.norm(loc-o[ray],axis=1); near=dist<DIST
            occ[ray[near]]+=1-(dist[near]/DIST)**2
            back[ray[near]]+=(np.einsum('ij,ij->i',mesh.face_normals[hit[near]],d[ray[near]])>0)
    return occ/N, back/N
# windings are mixed in the hull models: point each face's normal to the side where more rays (unlimited length) escape the ship
def escapes(p,n):
    got=np.zeros(len(p)); rng2=np.random.default_rng(2)
    for k in range(64):
        d=rng2.normal(size=(len(p),3)); d/=np.linalg.norm(d,axis=1,keepdims=True); d*=np.sign(np.einsum('ij,ij->i',d,n))[:,None]
        got+=~rt.intersects_any(p+n*.04,d)
    return got
fid=[]; fp=[]; fn=[]
for i in range(len(tri)):
    c=np.cross(tri[i,1]-tri[i,0],tri[i,2]-tri[i,0]); L=np.linalg.norm(c)
    if L<1e-9: continue
    for w in ([1/3,1/3,1/3],[.7,.15,.15],[.15,.7,.15],[.15,.15,.7]): fid.append(i); fp.append(np.dot(w,tri[i])); fn.append(c/L)
fid=np.array(fid); fp=np.array(fp); fn=np.array(fn)
a=np.bincount(fid,escapes(fp,fn),len(tri)); b=np.bincount(fid,escapes(fp,-fn),len(tri))
flip=(b>a)[tri_of]; nor[flip]*=-1
occ,back=trace(pos,nor)
img=np.ones((H,W)); valid=np.zeros((H,W),bool); ok=back<=.5   # texels buried inside another block take their neighbour's value
img[py[ok],px[ok]]=1-occ[ok]; valid[py[ok],px[ok]]=True
_,(iy,ix)=ndimage.distance_transform_edt(~valid,return_indices=True); img=img[iy,ix]
img=ndimage.gaussian_filter(img,.8)
buf=io.BytesIO(); Image.fromarray((np.clip(img,0,1)*255).astype(np.uint8)).save(buf,'PNG',optimize=True)
q=(uv[idx].reshape(-1,2)*65535).round().astype('<u2')
open(out,'w').write('// baked ambient occlusion (tools/bake-ao.py): atlas + one UV per triangle corner, in mesh traversal order\n(window.AO=window.AO||{}).%s={counts:%s,uv:"%s",png:"data:image/png;base64,%s"};\n'%(name,json.dumps(counts),base64.b64encode(q.tobytes()).decode(),base64.b64encode(buf.getvalue()).decode()))
print(W,H,len(pos),len(tri))
