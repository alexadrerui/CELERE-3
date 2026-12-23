# The pieces of a kit item, measured on the kit's own mesh (reference/kb3d/mesh, local only), for the workbench's
# obbItem: each connected piece (per material) as an oriented box, a flat piece by its outline (split when its outline
# is hollow), a disc, a ring, a turned piece or a curved piece swept along its centre line. Only these measurements go
# into the code, never the kit's triangles.
#   python tools/kitlab/kit_pieces.py <Part,Part,...> <out.json>      (the Musician's frame; KIT_ASSET=<asset> for another)
import json, os, numpy as np
R='D:/VSCode/atlantis/reference/kb3d/mesh/'; j=json.load(open(R+'index.json')); A=os.environ.get('KIT_ASSET','BldgMdMusician_A')  # (KIT_ASSET: another asset's frame, its own centre)
B=np.array([e['box'] for k,e in j.items() if k.startswith(A+'/') and k!=A+'/']); CX=(B[:,0,0].min()+B[:,1,0].max())/2; CY=(B[:,0,1].min()+B[:,1,1].max())/2
def load(part, mat=None):
  e=j[A+'/'+part]; d=open(R+e['file'],'rb').read(); n=e['tris']
  P=np.frombuffer(d[:n*36],dtype='<f4').reshape(n,3,3).astype(np.float64); m=np.frombuffer(d[n*36:n*37],dtype=np.uint8)
  T=np.stack([-(P[:,:,0]-CX)*2.4, P[:,:,2]*2.4, (P[:,:,1]-CY)*2.4],-1)
  if mat is None: return T, np.array(e['mats'])[m]
  return T[m==e['mats'].index(mat)]
def parts(): return [k.split('/')[1] for k in j if k.startswith(A+'/') and k!=A+'/']
def cut(T, h, ax=1):  # segments where the plane coord[ax]=h crosses the triangles
  s=T[:,:,ax]-h; segs=[]; idx=[]
  for t in range(len(T)):
    a=s[t]; pts=[]
    for i,k in ((0,1),(1,2),(2,0)):
      if a[i]*a[k]<0: pts.append(T[t,i]+(T[t,k]-T[t,i])*a[i]/(a[i]-a[k]))
    if len(pts)==2: segs.append(pts); idx.append(t)
  return np.array(segs), idx

import sys, numpy as np
MATS=None  # (--mats Wood,Bamboo: only materials whose name has one of these)
BOX=None  # (--box x0,y0,z0,x1,y1,z1: only the triangles whose centre is in it)
def comps(part, minext=0.05):
  T,M=load(part); out=[]
  if BOX is not None:
    cc_=T.mean(1); kk=((cc_>=BOX[:3])&(cc_<=BOX[3:])).all(1); T=T[kk]; M=M[kk]
  if MATS:
    kk=np.array([any(s in m for s in MATS) for m in M]); T=T[kk]; M=M[kk]
  for m in sorted(set(M)):
    idx=np.where(M==m)[0]; V=np.round(T[idx].reshape(-1,3),4); _,inv=np.unique(V,axis=0,return_inverse=True); inv=inv.reshape(-1,3)
    lab=np.arange(inv.max()+1)
    while True:   # (connected pieces: each vertex takes the least label among its triangles' vertices, until nothing changes)
      m3=lab[inv].min(1); nl=lab.copy(); np.minimum.at(nl,inv.ravel(),np.repeat(m3,3)); nl=nl[nl]
      if (nl==lab).all(): break
      lab=nl
    lab=lab[inv[:,0]]
    for L in np.unique(lab):
      W=T[idx[lab==L]].reshape(-1,3); ext=W.max(0)-W.min(0)
      if np.linalg.norm(ext)<minext: continue
      C=W-W.mean(0); ev,vv=np.linalg.eigh(C.T@C)
      out.append((m[9:], (lab==L).sum(), W.mean(0), W.min(0), W.max(0), vv[:,0]))
  return out

# each item's components as oriented boxes, flat prisms (their outline), discs, rings or turned tubes
import sys, json
def cls(m):
  if 'Metal' in m: return 'K' if 'Black' in m else 'G'
  if 'Rope' in m or 'Wicker' in m: return 'R'
  if 'Plaster' in m or m in ('Mud','MudDamage'): return 'Q'  # (plaster, mud)
  if 'NBrick' in m or 'SandStone' in m or 'StoneTrim' in m or 'StoneCoal' in m: return 'Q'  # (stone, brick, coal)
  if m.startswith('Fur'): return 'H'  # (furs)
  if 'PRed' in m: return 'J'  # (wood painted red)
  if 'Terracotta' in m: return 'V'  # (terracotta tiles)
  if 'Copper' in m: return 'G'
  if 'FabricB' in m: return 'H'  # (hide)
  if 'FabricTentBlue' in m: return 'Fb'
  if 'FabricTentA' in m: return 'Fw'
  if 'FabricTentB' in m: return 'Fr'
  if 'FabricTentC' in m or 'TentPatternC' in m: return 'Fe'
  if 'TentPatternB' in m: return 'Ft'
  if 'Fabric' in m or 'Carpet' in m or 'Tent' in m: return 'F'
  if 'Jugs' in m: return 'J'
  return 'W'
def hull(P):
  P=sorted(set(map(tuple,np.round(P,3))))
  if len(P)<3: return P
  cr=lambda o,a,b:(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])
  lo=[];hi=[]
  for p in P:
    while len(lo)>=2 and cr(lo[-2],lo[-1],p)<=0: lo.pop()
    lo.append(p)
  for p in reversed(P):
    while len(hi)>=2 and cr(hi[-2],hi[-1],p)<=0: hi.pop()
    hi.append(p)
  return lo[:-1]+hi[:-1]
def simplify(H,tol=0.012):  # drop the point that deviates least, one at a time, while it is under tol
  H=[np.array(p,float) for p in H]
  def dev(i):
    a,b,c=H[i-1],H[i],H[(i+1)%len(H)]; u=b-a; v=c-a; return abs(u[0]*v[1]-u[1]*v[0])/(np.linalg.norm(v)+1e-9)
  while len(H)>3:
    d=[dev(i) for i in range(len(H))]; k=int(np.argmin(d))
    if d[k]>=tol: break
    H.pop(k)
  return [tuple(map(float,p)) for p in H]
def roundish(P):  # its cross-section round, not square: the farthest point at each angle about the long axis nearly the same
  ang=np.arctan2(P[:,1],P[:,0]); r=np.hypot(P[:,0],P[:,1]); b=np.floor((ang+np.pi)/(np.pi/8)).astype(int); mx=[r[b==i].max() for i in range(16) if (b==i).any()]
  return len(mx)>=12 and max(mx)/max(min(mx),1e-6)<1.18
def sweep(V,c,A,P,n=14,force=False):  # slices along the long axis: each its centre and half widths across (axes 0, 1); None if straight
  t=P[:,2]; L=t.max()-t.min(); S=[]
  for i in range(n+1):
    q=t.min()+L*i/n; w=np.abs(t-q)<=L/n*0.6+1e-6
    if not w.any(): continue
    Q=V[w]; cc=Q.mean(0); d=(Q-cc)@A.T; S.append([cc, (d[:,0].max()-d[:,0].min())/2, (d[:,1].max()-d[:,1].min())/2])
  C=np.array([s_[0] for s_ in S]); a,b=C[0],C[-1]; u=(b-a)/(np.linalg.norm(b-a)+1e-9); dev=np.linalg.norm((C-a)-np.outer((C-a)@u,u),axis=1).max()
  wid=np.median([max(s_[1],s_[2]) for s_ in S])
  if dev<0.6*wid and not force: return None
  return [[np.round(s_[0],3).tolist(),round(float(max(s_[1],0.006)),3),round(float(max(s_[2],0.006)),3)] for s_ in S]
def fill(Tk,lo,hi,c,A,P):  # how much of its outline (in its own plane) the piece covers
  ins=((Tk>=lo-1e-6)&(Tk<=hi+1e-6)).all((1,2)); Q=(Tk[ins]-c)@A.T
  a=np.abs((Q[:,1,1]-Q[:,0,1])*(Q[:,2,2]-Q[:,0,2])-(Q[:,2,1]-Q[:,0,1])*(Q[:,1,2]-Q[:,0,2])).sum()/2/2
  H=np.array(hull((P[:,1:]))); x,y=H[:,0],H[:,1]; ha=abs(np.dot(x,np.roll(y,1))-np.dot(y,np.roll(x,1)))/2
  return a/max(ha,1e-9)
def split_flat(Tk,lo,hi,c,A,off):
  ins=((Tk>=lo-1e-6)&(Tk<=hi+1e-6)).all((1,2)); Q=(Tk[ins]-c)@A.T-off; Q2=Q[:,:,1:]; G=Q2.mean(1)
  area=lambda q: np.abs((q[:,1,0]-q[:,0,0])*(q[:,2,1]-q[:,0,1])-(q[:,2,0]-q[:,0,0])*(q[:,1,1]-q[:,0,1]))/2
  rng=np.random.default_rng(0); best=None; bestf=-1
  for kk in (2,3,4,5,6):
    if kk>len(G): break
    cen=G[rng.choice(len(G),kk,replace=False)]
    for it in range(25):
      lab=np.argmin(((G[:,None,:]-cen[None])**2).sum(-1),1); cen=np.array([G[lab==i].mean(0) if (lab==i).any() else cen[i] for i in range(kk)])
    parts=[]; ok=True; fs=[]
    for i in range(kk):
      q=Q2[lab==i]
      if not len(q): continue
      H=np.array(hull(q.reshape(-1,2))); x,y=H[:,0],H[:,1]; ha=abs(np.dot(x,np.roll(y,1))-np.dot(y,np.roll(x,1)))/2
      f=area(q).sum()/2/max(ha,1e-9)
      if f<0.55: ok=False
      fs.append(f)
      parts.append([list(map(float,p)) for p in simplify([tuple(p) for p in H])])
    if ok: return parts
    if fs and min(fs)>bestf: bestf=min(fs); best=parts
  ext=np.ptp(Q2.reshape(-1,2),0)
  return None  # (no split fills well: a frame round a hole)
def grid(V,cc,A,n=14):  # [u0, u1, v0, v1, rows of offsets along axis 0 (null where none)] over axes 1, 2
  P=(V-cc)@A.T; u0,u1=P[:,1].min(),P[:,1].max(); v0,v1=P[:,2].min(),P[:,2].max(); G=[]
  for i in range(n+1):
    row=[]
    for k in range(n+1):
      u=u0+(u1-u0)*i/n; v=v0+(v1-v0)*k/n; w=(np.abs(P[:,1]-u)<(u1-u0)/n*0.75)&(np.abs(P[:,2]-v)<(v1-v0)/n*0.75)
      row.append(round(float(np.median(P[w,0])),3) if w.sum()>=2 else None)
    G.append(row)
  return [round(float(u0),3),round(float(u1),3),round(float(v0),3),round(float(v1),3),G]
def sail(Sm,cc,A,n=14):  # four corners (the extremes along its two diagonals in its plane), a grid between them, each point onto the cloth
  P=((Sm-cc)@A.T)[:,1:]; i0=np.argmax((P**2).sum(1)); i2=np.argmax(((P-P[i0])**2).sum(1)); e=P[i2]-P[i0]; side=(P[:,0]-P[i0,0])*e[1]-(P[:,1]-P[i0,1])*e[0]
  i1=np.argmax(side); i3=np.argmin(side); C4=[Sm[i0],Sm[i1],Sm[i2],Sm[i3]]  # (the two farthest apart, then the farthest from their line on each side; a triangle repeats one)
  G=[]
  for i in range(n+1):
    row=[]
    for k in range(n+1):
      u,v=i/n,k/n; q=(1-u)*(1-v)*C4[0]+u*(1-v)*C4[1]+u*v*C4[2]+(1-u)*v*C4[3]
      row.append(np.round(Sm[np.argmin(((Sm-q)**2).sum(1))],3).tolist())
    G.append(row)
  return G
def rects(Tk,lo,hi,c,A,off,cs=0.06):  # the piece's cover in its plane on a grid of cs, rows merged into runs, runs stacked into rectangles
  ins=((Tk>=lo-1e-6)&(Tk<=hi+1e-6)).all((1,2)); Q=((Tk[ins]-c)@A.T-off)[:,:,1:]
  u0,v0=Q[:,:,0].min(),Q[:,:,1].min(); nu=int(np.ceil((Q[:,:,0].max()-u0)/cs))+1; nv=int(np.ceil((Q[:,:,1].max()-v0)/cs))+1; G=np.zeros((nu,nv),bool)
  uc=u0+(np.arange(nu)+0.5)*cs; vc=v0+(np.arange(nv)+0.5)*cs; UU,VV=np.meshgrid(uc,vc,indexing='ij')
  for q in Q:
    a,b,d=q; i0=max(0,int((min(a[0],b[0],d[0])-u0)/cs)); i1=min(nu,int((max(a[0],b[0],d[0])-u0)/cs)+1); j0=max(0,int((min(a[1],b[1],d[1])-v0)/cs)); j1=min(nv,int((max(a[1],b[1],d[1])-v0)/cs)+1)
    if i1<=i0 or j1<=j0: continue
    X=UU[i0:i1,j0:j1]; Y=VV[i0:i1,j0:j1]; s1=(b[0]-a[0])*(Y-a[1])-(b[1]-a[1])*(X-a[0]); s2=(d[0]-b[0])*(Y-b[1])-(d[1]-b[1])*(X-b[0]); s3=(a[0]-d[0])*(Y-d[1])-(a[1]-d[1])*(X-d[0])
    G[i0:i1,j0:j1]|=((s1>=0)&(s2>=0)&(s3>=0))|((s1<=0)&(s2<=0)&(s3<=0))
  out=[]; used=np.zeros_like(G)
  for i in range(nu):
    j=0
    while j<nv:
      if G[i,j] and not used[i,j]:
        j1=j
        while j1+1<nv and G[i,j1+1] and not used[i,j1+1]: j1+=1
        i1=i
        while i1+1<nu and G[i1+1,j:j1+1].all() and not used[i1+1,j:j1+1].any(): i1+=1
        used[i:i1+1,j:j1+1]=True; out.append([round(float(u0+i*cs),3),round(float(u0+(i1+1)*cs),3),round(float(v0+j*cs),3),round(float(v0+(j1+1)*cs),3)]); j=j1+1
      else: j+=1
  return out
def shell(C,Tk):  # a hollow piece: its triangles by plane, each plane a thin plate of rectangles
  N=np.cross(Tk[:,1]-Tk[:,0],Tk[:,2]-Tk[:,0]); ar=np.linalg.norm(N,axis=1); ok=ar>1e-9; Tk=Tk[ok]; N=N[ok]/ar[ok,None]; ar=ar[ok]/2
  d=(N*Tk[:,0]).sum(1); keys={}
  for i in range(len(Tk)):
    key=(tuple(np.round(N[i]*6).astype(int)),int(round(d[i]/0.06)))
    keys.setdefault(key,[]).append(i)
  out=[]
  for key,ids in keys.items():
    ids=np.array(ids)
    if ar[ids].sum()<0.04: continue
    n=N[ids].mean(0); n/=np.linalg.norm(n); u=np.cross(n,[0,1,0] if abs(n[1])<0.9 else [1,0,0]); u/=np.linalg.norm(u); v=np.cross(n,u)
    A=np.array([n,u,v]); P=Tk[ids].reshape(-1,3); c=P.mean(0); Q=(P-c)@A.T; off=(Q.min(0)+Q.max(0))/2; off[0]=0
    ol=outline(Tk[ids],c,A,off)
    cc=c+off@A
    if ol: out.append([C,'L',np.round(cc,3).tolist(),np.round(A,4).tolist(),[0.01],*ol])
    else:
      R=rects(Tk[ids],P.min(0),P.max(0),c,A,off)
      if R: out.append([C,'R',np.round(cc,3).tolist(),np.round(A,4).tolist(),[0.01],R])
  return out

def chainloop(S,ALL=False):  # a closed cut's segments (ends within a mm) in order round it: its biggest closed loop; None if none closes
  E=S.reshape(-1,2); K=[tuple(np.round(e/0.001).astype(int)) for e in E]; adj={}; P={}
  for i in range(len(S)):
    a,b=K[2*i],K[2*i+1]
    if a==b: continue
    adj.setdefault(a,[]).append((b,i)); adj.setdefault(b,[]).append((a,i)); P[a]=S[i,0]; P[b]=S[i,1]
  used=set(); loops_=[]
  for s0 in adj:
    for _ in range(4):
      cur=s0; L=[]; ok=False; prev=None
      for _ in range(len(S)+1):
        nx=[x for x in adj[cur] if x[1] not in used and x[0]!=prev]
        if not nx: break
        b,i=nx[0]; used.add(i); L.append(P[cur]); prev,cur=cur,b
        if cur==s0: ok=True; break
      if ok and len(L)>=3: loops_.append(np.array(L))
      if not ok: break
  if ALL: return loops_
  return None if not loops_ else max(loops_,key=lambda L: abs(_area([tuple(q) for q in L])))
def minwidth(H):  # a convex outline's least width (over its edges' directions)
  H=np.asarray(H); w=9.0
  for i in range(len(H)):
    e=H[(i+1)%len(H)]-H[i]; l=np.linalg.norm(e)
    if l<1e-9: continue
    nrm=np.array([-e[1],e[0]])/l; d=(H-H[i])@nrm; w=min(w,d.max()-d.min())
  return w
def polycen(H):  # a polygon's area centroid
  H=np.asarray(H,float); x,y=H[:,0],H[:,1]; x1,y1=np.roll(x,-1),np.roll(y,-1); cr=x*y1-x1*y; A_=cr.sum()/2
  if abs(A_)<1e-12: return H.mean(0)
  return np.array([((x+x1)*cr).sum(),((y+y1)*cr).sum()])/(6*A_)
def rayring(H,cq,angs):  # a convex outline where rays from cq at these angles leave it
  H=np.asarray(H,float); out=[]
  for a_ in angs:
    d=np.array([np.cos(a_),np.sin(a_)]); best=0.0
    for j in range(len(H)):
      p_,q_=H[j],H[(j+1)%len(H)]; e=q_-p_; det=d[0]*(-e[1])-d[1]*(-e[0])
      if abs(det)<1e-14: continue
      r_=p_-cq; t_=(r_[0]*(-e[1])-r_[1]*(-e[0]))/det; u_=(d[0]*r_[1]-d[1]*r_[0])/det
      if t_>0 and -1e-9<=u_<=1+1e-9: best=max(best,t_)
    out.append(cq+d*best)
  return np.array(out)
def slices(C,Tk,c,A,strict=False):  # (strict: closed sections only, well followed: for what is left of a bundle) ; a piece (or a bundle of boards in one mesh) as solid members: cut across its length every few cm, each closed cut (one board's section) followed from cut to cut, each member lofted through its measured sections (convex outlines)
  N=np.cross(Tk[:,1]-Tk[:,0],Tk[:,2]-Tk[:,0]); ar=np.linalg.norm(N,axis=1); ok=ar>1e-12; Tk=Tk[ok]
  if len(Tk)<8: return None
  P3=(Tk-c)@A.T; t=P3[:,:,2]; t0,t1=t.min(),t.max(); L=t1-t0; D=max(0.015,min(0.08,L/40)); Qs=np.arange(t0+D/2,t1-D/4,D)
  if len(Qs)<2: return None
  def groups(q):  # the cut at t=q, its segments chained end to end (1 mm): each closed group one member's section
    s=t-q; segs=[]
    for i in np.where((s.min(1)<0)&(s.max(1)>0))[0]:
      a_=s[i]; pp=[]
      for u,w in ((0,1),(1,2),(2,0)):
        if a_[u]*a_[w]<0: pp.append(P3[i,u,:2]+(P3[i,w,:2]-P3[i,u,:2])*a_[u]/(a_[u]-a_[w]))
      if len(pp)==2: segs.append(pp)
    if not segs: return []
    S=np.array(segs); n=len(S); lab=np.arange(n); E=S.reshape(-1,2); kk={}; ii=[]; jj=[]; mt=np.zeros(len(E),bool)
    for e_,p_ in enumerate(np.floor(E/0.001).astype(np.int64)):   # (ends within a mm: the same point)
      for dx in (0,1):
        for dy in (0,1):
          q_=(p_[0]-dx,p_[1]-dy)
          if q_ in kk: ii.append(e_//2); jj.append(kk[q_]//2); mt[e_]=True; mt[kk[q_]]=True
      kk[(p_[0],p_[1])]=e_
    ii=np.array(ii,int); jj=np.array(jj,int)
    while True:
      nl=lab.copy(); np.minimum.at(nl,ii,lab[jj]); np.minimum.at(nl,jj,lab[ii])
      if (nl==lab).all(): break
      lab=nl
    out=[]
    parts_=[]
    for g in np.unique(lab):
      Sg=S[lab==g]; Ls=chainloop(Sg,True) if len(Sg)>=6 else []
      Ls=[L for L in Ls if abs(_area([tuple(q) for q in L]))>4e-5]
      if len(Ls)>=2 and sum(poly_perim(L) for L in Ls)>=0.85*np.linalg.norm(Sg[:,1]-Sg[:,0],axis=1).sum():   # (two boards touching in one cut: each its own)
        for L in Ls: parts_.append((g,np.stack([L,np.roll(L,-1,0)],1),True))
      else: parts_.append((g,Sg,False))
    for g,Sg,spl in parts_:
      H=simplify(hull(Sg.reshape(-1,2)),0.002)
      if len(H)<3 or poly_area(H)<4e-5: continue
      Hn=np.array(H); E0=Hn; E1=np.roll(Hn,-1,0); dd=E1-E0
      bd=lambda p_: np.linalg.norm(p_[:,None,:]-(E0[None]+np.clip(((p_[:,None,:]-E0[None])*dd[None]).sum(-1)/np.maximum((dd*dd).sum(-1),1e-12)[None],0,1)[...,None]*dd[None]),axis=-1).min(1)
      ln=np.linalg.norm(Sg[:,1]-Sg[:,0],axis=1); on=(bd(Sg[:,0])<0.004)&(bd(Sg[:,1])<0.004)&(bd(Sg.mean(1))<0.004)
      cv=ln[on].sum()/max(poly_perim(H),1e-9); op=False if spl else (~mt.reshape(-1,2)[lab==g]).sum()>=2
      lp=None
      if not (op and minwidth(Hn)<0.03):   # (a closed cut: its own outline in order (its biggest loop, most of the cut); kept where it is really concave (a groove between two boards))
        lp=chainloop(Sg)
        if lp is not None and poly_perim(lp)<0.85*ln.sum(): lp=None
        if lp is not None:
          lp=simplify([tuple(q) for q in lp],0.002)
          if len(lp)<4 or bd(np.array(lp)).max()<0.003 or abs(_area(lp))<0.6*poly_area(H): lp=None   # (its outline leaves the hull by 3 mm or more somewhere: a groove)
          else:
            lp=np.array(lp if _area(lp)>0 else lp[::-1]); cv=1.0
      out.append([Hn, Hn.mean(0), (min(1.0,cv/0.55) if not strict else 0.0) if op and minwidth(Hn)<0.03 else (min(1.0,cv/0.75) if op else cv), op and minwidth(Hn)<0.03, lp])   # (open, not thin: a board lying on another, the face between them left out: its hull closes it)   # (an open cut (a face only, a board's relief on a panel), thin: its hull the board's relief)
    return out
  G=[groups(q) for q in Qs]; chains=[]; open_={}
  for k in range(len(Qs)):
    cand=[]
    for gi,g in enumerate(G[k]):   # (a group goes on with the member before it whose section it overlaps and most resembles; each once)
      for ci,(pk,pg) in open_.items():
        if not (_inpoly(tuple(g[1]),[tuple(p) for p in pg[0]]) or _inpoly(tuple(pg[1]),[tuple(p) for p in g[0]])): continue
        ra=poly_area(g[0])/max(poly_area(pg[0]),1e-9)
        if not 0.6<ra<1.67: continue
        cand.append((abs(np.log(ra))+np.linalg.norm(g[1]-pg[1])/max(np.sqrt(poly_area(pg[0])),1e-3),gi,ci))
    cand.sort(); tg=set(); tc=set(); nxt={}
    for cost,gi,ci in cand:
      if gi in tg or ci in tc: continue
      tg.add(gi); tc.add(ci); chains[ci].append((Qs[k],G[k][gi])); nxt[ci]=(k,G[k][gi])
    for gi,g in enumerate(G[k]):
      if gi not in tg: chains.append([(Qs[k],g)]); nxt[len(chains)-1]=(k,g)
    open_=nxt
  out=[]; V2=P3.reshape(-1,3); used=np.zeros(len(Tk),bool); Cm=P3.mean(1)
  vid=np.unique(np.floor(V2/0.0005).astype(np.int64),axis=0,return_inverse=True)[1].reshape(-1,3); vt={}   # (the kit's own mesh: which faces share a corner)
  for ti_,row in enumerate(vid):
    for v_ in row: vt.setdefault(int(v_),[]).append(ti_)
  def reach(q,H,sg):   # (an end: the kit's points beyond the cut at q that its own faces reach from this member's section, through faces that share corners: not a neighbour's that only lines up with it)
    s_=(t-q)*sg; cq_=np.array(H).mean(0); sz_=np.ptp(np.array(H),0).min()/2+1e-6; Hx=[tuple(cq_+(p_-cq_)*(1+0.006/sz_)) for p_ in H]
    seed=[i for i in np.where((s_.min(1)<=0)&(s_.max(1)>0))[0] if _inpoly(tuple(P3[i,:,:2].mean(0)),Hx)]
    ok_=(s_.max(1)>0)&(s_.min(1)<=D*2.5); seen=set(seed); st=list(seed)
    while st:
      i=st.pop()
      for v_ in vid[i]:
        for j in vt[int(v_)]:
          if j not in seen and ok_[j]: seen.add(j); st.append(j)
    m=np.zeros(len(V2),bool)
    for i in seen: m[i*3:i*3+3]=True
    return m
  ma=[np.median([poly_area(g[0]) for _,g in ch]) for ch in chains]; big=max(ma) if ma else 0
  for ci_,ch in enumerate(chains):
    ar_=np.array([poly_area(g[0]) for _,g in ch])
    if ma[ci_]<0.15*big and (len(ch)<8 or ar_.std()>0.4*ar_.mean()): continue   # (a sliver of a bundle's fused faces, not a board)
    good=ar_>=0.7*ma[ci_]
    if good.sum()>=max(2,0.5*len(ch)) and not good.all():   # (a board partly fused into another (its cut there broken): its whole section carried on along its line)
      tq_=np.array([q for q,_ in ch]); cg=np.array([ch[i][1][1] for i in range(len(ch))]); co=np.polyfit(tq_[good],cg[good],1) if good.sum()>=2 else None
      gi_=np.where(good)[0]
      for i in np.where(~good)[0]:
        if (i<gi_[0] or i>gi_[-1]) and ch[i][1][2]>=0.95 and not ch[i][1][3]: continue   # (past its last whole cut, its cut closed all round: its end narrowing (a mitred end at a hip, a tapered tip), kept as measured; an open cut there (its end under the next board) is carried over)
        j=int(np.where(good)[0][np.argmin(np.abs(np.where(good)[0]-i))]); sh=np.polyval(co[:,0],tq_[i])-np.polyval(co[:,0],tq_[j]), np.polyval(co[:,1],tq_[i])-np.polyval(co[:,1],tq_[j])
        Hn=ch[j][1][0]+np.array(sh); ch[i]=(ch[i][0],[Hn,Hn.mean(0),ch[j][1][2],ch[j][1][3],None])
    cov=np.median([g[2] for _,g in ch])
    if cov<(0.75 if strict else 0.7) or len(ch)<(3 if strict else 2): continue   # (an inside face's cut, a crossing board cut along it, or a section the hull does not follow: not a member here)
    def take(ch=ch):
      tq_=np.array([q for q,_ in ch]); w=(Cm[:,2]>=tq_[0]-D*0.75)&(Cm[:,2]<=tq_[-1]+D*0.75)
      for i in np.where(w&~used)[0]:   # (the kit's faces this member takes: within its length, inside its section there (6 mm spare))
        g=ch[int(np.argmin(np.abs(tq_-Cm[i,2])))][1]; H=g[0]; cc_=g[1]; sz=np.ptp(H,0).min()/2+1e-6
        if _inpoly(tuple(Cm[i,:2]),[tuple(cc_+(p_-cc_)*(1+0.006/sz)) for p_ in H]): used[i]=True
    Q=[0,len(ch)-1]
    def ext(H): return np.r_[H.min(0),H.max(0)]
    def refine(a,b):
      if b-a<2: return
      m=(a+b)//2; wa=(ch[m][0]-ch[a][0])/(ch[b][0]-ch[a][0])
      if np.abs((1-wa)*ext(ch[a][1][0])+wa*ext(ch[b][1][0])-ext(ch[m][1][0])).max()>0.004 or abs(len(ch[a][1][0])-len(ch[b][1][0]))>0: Q.append(m); refine(a,m); refine(m,b)
    refine(0,len(ch)-1); Q=sorted(set(Q))
    cc_=[ch[i][1][4] for i in range(len(ch))]; ns_=[len(x_) for x_ in cc_ if x_ is not None]; cave=False
    if ns_:
      md=max(set(ns_),key=ns_.count); ok_=[i for i in range(len(ch)) if cc_[i] is not None and len(cc_[i])==md]
      cave=len(ok_)>=0.6*len(ch)   # (concave along most of it, one outline: lofted as it is; where its cut is broken, the nearest good one carried over)
    if cave:
      Q=sorted(set(Q)|{ok_[0],ok_[-1]}); cc_=[cc_[i] if i in ok_ else cc_[min(ok_,key=lambda j: abs(j-i))]+(ch[i][1][1]-ch[min(ok_,key=lambda j: abs(j-i))][1][1]) for i in Q]
      for ii_,i in enumerate(Q): ch[i]=(ch[i][0],[cc_[ii_]]+list(ch[i][1][1:]))
    K=max(len(ch[i][1][0]) for i in Q)
    def match(H):
      H=[np.array(p) for p in H]
      while len(H)<K:
        i=max(range(len(H)),key=lambda i: np.linalg.norm(H[(i+1)%len(H)]-H[i])); H.insert(i+1,(H[i]+H[(i+1)%len(H)])/2)
      return np.array(H)
    if not cave:   # (convex sections: each sampled by rays from its centre at every angle where any of them has a corner: every measured corner kept, the same ray joining the same side from section to section (padding by the longest edge slid between faces and twisted the loft))
      Hs=[np.array(ch[i][1][0]) for i in Q]; Cs=[polycen(H) for H in Hs]
      ang=np.sort(np.concatenate([np.arctan2(H[:,1]-cq[1],H[:,0]-cq[0]) for H,cq in zip(Hs,Cs)])); keep=[ang[0]]
      for a_ in ang[1:]:
        if a_-keep[-1]>0.02: keep.append(a_)
      if len(keep)>1 and keep[0]+2*np.pi-keep[-1]<=0.004: keep.pop()
      R=[rayring(H,cq,keep) for H,cq in zip(Hs,Cs)]
      while len(R[0])>4:   # (a ray where every section runs straight on (within half a mm): dropped, the least needed first)
        n_=len(R[0]); dev=np.zeros(n_)
        for r_ in R:
          a0=np.roll(r_,1,0); a1=np.roll(r_,-1,0); e=a1-a0; l=np.linalg.norm(e,axis=1)+1e-12
          dev=np.maximum(dev,np.abs(e[:,0]*(r_[:,1]-a0[:,1])-e[:,1]*(r_[:,0]-a0[:,0]))/l)
        j=int(np.argmin(dev))
        if dev[j]>0.002: break
        R=[np.delete(r_,j,0) for r_ in R]
      K=len(R[0])
    else:
      R=[match(ch[i][1][0]) for i in Q]
    tq=[ch[i][0] for i in Q]
    if len(R)==1: R=[R[0],R[0]]; tq=[tq[0]-D/2,tq[0]+D/2]
    if cave:
      for i in range(1,len(R)):
        best=min(range(K),key=lambda k: np.linalg.norm(np.roll(R[i],-k,0)-R[i-1],axis=1).sum()); R[i]=np.roll(R[i],-best,0)
    rings=[]
    for i in range(len(R)):
      tt=np.full(K,tq[i])
      if i in (0,len(R)-1):   # (an end: each corner on to the kit's own corner within the cut spacing (a slanted end kept), or half a spacing on)
        far=i>0 and i==len(R)-1; sg=1 if far else -1; rc_=reach(tq[i],R[i],sg); w=((V2[:,2]-tq[i])*sg>0)&((V2[:,2]-tq[i])*sg<=D*2.5)&rc_   # (within two and a half cuts: a tip that tapers past the last cut; only its own faces' points)
        cq_=R[i].mean(0); Hx=[tuple(cq_+(p_-cq_)*1.0)+() for p_ in R[i]]; sz_=np.ptp(R[i],0).max()
        w2=((V2[:,2]-tq[i])*sg>0)&((V2[:,2]-tq[i])*sg<=D*2.5)&rc_; w2[w2]=np.array([_inpoly(tuple(q_),[tuple(cq_+(p_-cq_)*(1+0.004/max(sz_,1e-6))) for p_ in R[i]]) for q_ in V2[w2,:2]],bool) if w2.any() else w2[w2]
        for j in range(K):
          dd=np.linalg.norm(V2[w,:2]-R[i][j],axis=1) if w.any() else np.array([])
          near=dd<0.012 if len(dd) else None
          if len(dd) and near.any(): tt[j]=V2[w][near,2].max() if far else V2[w][near,2].min()
          elif w2.any():   # (a tapered end (a strip thinning to its tip): the corner on to the nearest of the kit's points beyond, within its section)
            d2=np.linalg.norm(V2[w2,:2]-R[i][j],axis=1); k2=int(np.argmin(d2))
            tt[j]=V2[w2][k2,2] if d2[k2]<=0.6*sz_ else tq[i]+sg*D/2
          else: tt[j]=tq[i]+sg*D/2
        if DBG: print('end',far,'tq %.3f D %.3f'%(tq[i],D),'reach',int(rc_.sum()),'near',int(w.sum()),'tt',np.round(tt-tq[i],3).tolist())
      rings.append(np.round(c+R[i][:,0:1]*A[0]+R[i][:,1:2]*A[1]+tt[:,None]*A[2],4).tolist())
    if all(g[3] for _,g in ch) and abs(tq[-1]-tq[0])<0.3 and max(np.ptp(r_,0).max() for r_ in R)<0.15: take(); continue
    Ploc=np.array([np.c_[R[i],np.full(K,tq[i])] for i in range(len(R))]).reshape(-1,3); lo3=P3.reshape(-1,3).min(0)-0.015; hi3=P3.reshape(-1,3).max(0)+0.015
    if (Ploc<lo3).any() or (Ploc>hi3).any(): continue   # (a section that slid out past the piece (an open face cut along itself): not a member)   # (a paper-thin scrap (an end-grain face on a board's end): the board's own end closes it)
    take()
    if cave: out.append([C,'X',[0,0,0],[],[0],rings,[_earclip([tuple(p_) for p_ in R[0]]),_earclip([tuple(p_) for p_ in R[-1]])]]); continue   # (concave: our triangles of its ends)
    out.append([C,'X',[0,0,0],[],[0],rings])   # (its ends: convex, closed by our fan)
  return out, used
def layers(C,Tk,c,A):  # a flat panel in relief (a framed back: the frame proud, the panel sunk, both sides): its faces by depth on each side, each depth's own outline (holes kept) built out from the panel's middle to that depth
  N=np.cross(Tk[:,1]-Tk[:,0],Tk[:,2]-Tk[:,0]); ar=np.linalg.norm(N,axis=1); ok=ar>1e-12; Tk=Tk[ok]; N=N[ok]/ar[ok,None]; ar=ar[ok]/2
  d=N@A[0]; dep=(Tk.mean(1)-c)@A[0]; out=[]; got=0; tot=ar[np.abs(d)>0.9].sum()
  if tot<0.5*ar.sum(): return None
  for s in (1,-1):
    sel=np.where(d*s>0.9)[0]
    if not len(sel): continue
    o=np.argsort(dep[sel]); z=dep[sel][o]; cut=np.where(np.diff(z)>0.002)[0]+1; G_=np.split(sel[o],cut); big_=max(ar[g_].sum() for g_ in G_)
    for grp in G_:
      if ar[grp].sum()<0.002: continue
      if abs(float(np.median(dep[grp])))<0.008 and ar[grp].sum()<0.3*big_: got+=ar[grp].sum(); continue   # (a film a few mm from the middle (a face where the piece meets what it lies on): built, it would lie on the other piece's face and flicker)
      z0=float(np.median(dep[grp])); P=(Tk[grp].reshape(-1,3)-c)@A.T; off=(P.min(0)+P.max(0))/2; off[0]=0
      A2=A.copy(); A2[0]=A[0]*s
      ol=outline(Tk[grp],c,A2,off if s>0 else off*np.array([1,1,1]))
      if not ol: continue
      ht=abs(z0)/2; cc=c+off@A+A[0]*z0/2
      out.append([C,'L',np.round(cc,4).tolist(),np.round(A2,5).tolist(),[round(max(ht,0.0015),4)],*ol]); got+=ar[grp].sum()
  if got<0.93*tot: return None
  return out
def solids(C,Tk,depth=0):  # a piece as solid members (slices), the faces they leave (a board across them) taken again along their own length
  N=np.cross(Tk[:,1]-Tk[:,0],Tk[:,2]-Tk[:,0]); ar=np.linalg.norm(N,axis=1)/2; Tk=Tk[ar>5e-13]; ar=ar[ar>5e-13]; tot=ar.sum()
  if len(Tk)<8: return [], 0.0
  V=Tk.reshape(-1,3); c=V.mean(0); ev,vv=np.linalg.eigh((V-c).T@(V-c)); A=vv.T
  best=None
  for ai,A_ in enumerate((A,A[[0,2,1]])):   # (across its length first; a slotted panel may be better cut along its other way (closed sections only))
    r=slices(C,Tk,c,A_,False)
    if r is None: continue
    g_=ar[r[1]].sum()
    if best is None or g_>best[0]+0.02*tot: best=(g_,r)
    if g_>=0.97*tot: break
  if best is None: return [], 0.0
  out,used=best[1]; got=best[0]; rest=Tk[~used]
  if depth<3 and len(rest)>=8 and ar[~used].sum()>0.02*tot:
    K_=np.round(rest.reshape(-1,3),4); _,inv=np.unique(K_,axis=0,return_inverse=True); inv=inv.reshape(-1,3); lab=np.arange(inv.max()+1)
    while True:
      m3=lab[inv].min(1); nl=lab.copy(); np.minimum.at(nl,inv.ravel(),np.repeat(m3,3)); nl=nl[nl]
      if (nl==lab).all(): break
      lab=nl
    lt=lab[inv[:,0]]
    for L in np.unique(lt):
      sub=rest[lt==L]
      if len(sub)<8: continue
      o2,g2=solids(C,sub,depth+1); out+=o2; got+=g2
  return out, got
SOLID = False  # (long pieces that are not round as solids by their sections)
DBG = False
PLANKS = False  # (flat boards by their face outline first: a door's leaf, its planks' cut ends as the kit cuts them)
BOARDS = False  # (set for buildings: their warped planks are boards; the props' curved pieces (harps, chair legs) are not)

def _area(L): x=np.array([p[0] for p in L]); y=np.array([p[1] for p in L]); return (np.dot(x,np.roll(y,-1))-np.dot(y,np.roll(x,-1)))/2
def _inpoly(p,L):
  c=False; n=len(L)
  for i in range(n):
    a=L[i]; b=L[(i+1)%n]
    if (a[1]>p[1])!=(b[1]>p[1]) and p[0]<a[0]+(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1]+1e-300): c=not c
  return c
def _segx(a,b,c,d):
  def o(p,q,r): return (q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0])
  return (o(a,b,c)*o(a,b,d)<-1e-12) and (o(c,d,a)*o(c,d,b)<-1e-12)
def _earclip(P):  # P: list of (u,v) CCW, may have repeated points from bridges; returns triangles (index triples into P)
  idx=list(range(len(P))); tris=[]
  def cross(a,b,c): return (P[b][0]-P[a][0])*(P[c][1]-P[a][1])-(P[b][1]-P[a][1])*(P[c][0]-P[a][0])
  def inside(p,a,b,c):
    d1=cross(a,b,p) if False else (P[b][0]-P[a][0])*(p[1]-P[a][1])-(P[b][1]-P[a][1])*(p[0]-P[a][0])
    d2=(P[c][0]-P[b][0])*(p[1]-P[b][1])-(P[c][1]-P[b][1])*(p[0]-P[b][0])
    d3=(P[a][0]-P[c][0])*(p[1]-P[c][1])-(P[a][1]-P[c][1])*(p[0]-P[c][0])
    return d1>1e-12 and d2>1e-12 and d3>1e-12
  guard=0
  while len(idx)>3 and guard<100000:
    guard+=1; n=len(idx); found=False
    for i in range(n):
      a,b,c=idx[i-1],idx[i],idx[(i+1)%n]
      if cross(a,b,c)<=1e-12: continue
      if any(inside(P[j],a,b,c) for j in idx if j not in (a,b,c) and P[j]!=P[a] and P[j]!=P[b] and P[j]!=P[c]): continue
      tris.append([a,b,c]); idx.pop(i); found=True; break
    if not found:  # (degenerate: drop the flattest vertex)
      k=min(range(n),key=lambda i: abs(cross(idx[i-1],idx[i],idx[(i+1)%n]))); idx.pop(k)
  if len(idx)==3: tris.append(idx[:])
  return tris
def trapezoids(rings):  # a region (loops, even-odd) as strips between its vertices' heights: in each, the spans inside it, each span a trapezoid (two triangles)
  E=[(r[i],r[(i+1)%len(r)]) for r in rings for i in range(len(r)) if abs(r[i][1]-r[(i+1)%len(r)][1])>1e-12]
  ys=sorted(set(round(p[1],7) for r in rings for p in r)); pts=[]; tris=[]
  for y0,y1 in zip(ys,ys[1:]):
    if y1-y0<1e-9: continue
    ym=(y0+y1)/2; X=[]
    for a,b in E:
      if (a[1]<=ym)!=(b[1]<=ym):
        f=lambda y: a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]); X.append((f(ym),f(y0),f(y1)))
    X.sort()
    for i in range(0,len(X)-1,2):
      l,r=X[i],X[i+1]; k=len(pts); pts+=[(l[1],y0),(r[1],y0),(r[2],y1),(l[2],y1)]
      tris+=[[k,k+1,k+2],[k,k+2,k+3]]
  return pts,tris
def outline(Tk,c,A,off,tol=0.008):  # the piece's face outline in its own plane: loops (holes kept), simplified; and our triangulation of it
  N=np.cross(Tk[:,1]-Tk[:,0],Tk[:,2]-Tk[:,0]); ar=np.linalg.norm(N,axis=1); ok=ar>1e-12
  d=(N[ok]/ar[ok,None])@A[0]; Tf=Tk[ok]
  up=ar[ok][d>0.7].sum(); dn=ar[ok][d<-0.7].sum(); sel=(d>0.7) if up>=dn else (d<-0.7)
  if sel.sum()==0: return None
  F=Tf[sel]; K=np.round(F.reshape(-1,3),4); keys,inv=np.unique(K,axis=0,return_inverse=True); inv=inv.reshape(-1,3)
  from collections import Counter
  E=Counter()
  for t in inv:
    for a,b in ((t[0],t[1]),(t[1],t[2]),(t[2],t[0])): E[(min(a,b),max(a,b))]+=1
  nb={}
  for (a,b),n in E.items():
    if n==1: nb.setdefault(a,[]).append(b); nb.setdefault(b,[]).append(a)
  Q=((keys-c)@A.T-off)[:,1:]; usedE=set(); loops=[]
  import math
  for s in list(nb):
    for first in nb[s]:
      if (min(s,first),max(s,first)) in usedE: continue
      L=[s]; prev,cur=s,first; usedE.add((min(s,first),max(s,first))); ok=True
      while cur!=s:
        L.append(cur)
        din=Q[cur]-Q[prev]; best=None
        for x in nb[cur]:
          if (min(cur,x),max(cur,x)) in usedE or (x==prev and len(nb[cur])>1): continue
          do=Q[x]-Q[cur]; ang=math.atan2(din[0]*do[1]-din[1]*do[0], din[0]*do[0]+din[1]*do[1])
          if best is None or ang<best[0]: best=(ang,x)   # (the rightmost turn: one region's boundary, never crossing itself)
        if best is None: ok=False; break
        prev,cur=cur,best[1]; usedE.add((min(prev,cur),max(prev,cur)))
        if len(L)>100000: ok=False; break
      if ok and len(L)>=3: loops.append([tuple(map(float,Q[i])) for i in L])
  loops=[simplify(L,tol) for L in loops]; loops=[L for L in loops if len(L)>=3 and abs(_area(L))>1e-4]
  if not loops: return None
  # outers (even depth) CCW, holes CW; each outer with the holes inside it
  def crosses(L,M):
    for i in range(len(L)):
      a,b=L[i],L[(i+1)%len(L)]
      for j in range(len(M)):
        if _segx(a,b,M[j],M[(j+1)%len(M)]): return True
    return False
  def inside(L,M): return all(_inpoly(p,M) for p in L) and not crosses(L,M)   # (a hole: wholly inside, crossing nothing)
  depth=[sum(inside(L,M) for M in loops if M is not L) for L in loops]
  outers=[L if _area(L)>0 else L[::-1] for L,dp in zip(loops,depth) if dp%2==0]
  holes=[L if _area(L)<0 else L[::-1] for L,dp in zip(loops,depth) if dp%2==1]
  pts=[]; tris=[]; rings=[]
  for O in outers:
    H=[h for h in holes if inside(h,O)]; P=list(O); edges=[(O[i],O[(i+1)%len(O)]) for i in range(len(O))]+[(h[i],h[(i+1)%len(h)]) for h in H for i in range(len(h))]
    for h in sorted(H,key=lambda h:-max(p[0] for p in h)):
      hi=max(range(len(h)),key=lambda i:h[i][0]); hp=h[hi]
      cand=sorted(range(len(P)),key=lambda i:(P[i][0]-hp[0])**2+(P[i][1]-hp[1])**2)
      j=next((i for i in cand if not any(_segx(hp,P[i],a,b) for a,b in edges)), cand[0])
      P=P[:j+1]+h[hi:]+h[:hi+1]+[P[j]]+P[j+1:]
    base=len(pts); T=_earclip(P); pts+=P; tris+=[[a+base,b+base,c+base] for a,b,c in T]
    rings.append([[round(u,4),round(v,4)] for u,v in O])
    for h in H: rings.append([[round(u,4),round(v,4)] for u,v in h])
  P2=np.array(pts).reshape(-1,2); T2=np.array(tris).reshape(-1,3)
  ta=0 if not len(T2) else np.abs((P2[T2[:,1],0]-P2[T2[:,0],0])*(P2[T2[:,2],1]-P2[T2[:,0],1])-(P2[T2[:,2],0]-P2[T2[:,0],0])*(P2[T2[:,1],1]-P2[T2[:,0],1])).sum()/2
  ra=sum(abs(_area(O)) for O in outers)-sum(abs(_area(h)) for h in holes)
  if abs(ta-ra)>0.02*abs(ra)+1e-3:   # (the holes' bridges failed: cut it into strips between its corners' heights instead (even-odd), exact)
    pts,tris=trapezoids(outers+holes); P2=np.array(pts).reshape(-1,2); T2=np.array(tris).reshape(-1,3)
    ta=0 if not len(T2) else np.abs((P2[T2[:,1],0]-P2[T2[:,0],0])*(P2[T2[:,2],1]-P2[T2[:,0],1])-(P2[T2[:,2],0]-P2[T2[:,0],0])*(P2[T2[:,1],1]-P2[T2[:,0],1])).sum()/2
    fa=np.linalg.norm(np.cross(F[:,1]-F[:,0],F[:,2]-F[:,0]),axis=1).sum()/2   # (against the kit's own faces' area: the loops' nesting may be wrong, even-odd is not)
    if abs(ta-fa)>0.02*fa+1e-3: return None   # (its triangles don't fill its outline: not used)
    return [[round(u,4),round(v,4)] for u,v in pts], tris, rings
  return [[round(u,4),round(v,4)] for u,v in pts], tris, rings
def cloth_faces(Tk,ang=40):
  N=np.cross(Tk[:,1]-Tk[:,0],Tk[:,2]-Tk[:,0]); ar=np.linalg.norm(N,axis=1); ok=ar>1e-12; Tk=Tk[ok]; N=N[ok]/ar[ok,None]; ar=ar[ok]
  cs=np.cos(np.radians(ang)); groups=[]
  for i in np.argsort(-ar):
    n=N[i]
    for g in groups:
      if abs(g[0]@n)>cs: g[1].append(i); break
    else: groups.append([n,[i]])
  out=[]
  for n,ids in groups:
    if ar[ids].sum()<0.02: continue
    bary=np.array([[x,y,1-x-y] for x in np.linspace(0,1,7) for y in np.linspace(0,1,7) if x+y<=1]); Sm=np.einsum('kj,njd->nkd',bary,Tk[ids]).reshape(-1,3)
    c=Sm.mean(0); ev,vv=np.linalg.eigh((Sm-c).T@(Sm-c)); A=vv.T
    out.append([np.round(c,3).tolist(),np.round(A,4).tolist(),grid(Sm,c,A,10)])
  return out
def tri_area(Tk): return float(np.linalg.norm(np.cross(Tk[:,1]-Tk[:,0],Tk[:,2]-Tk[:,0]),axis=1).sum()/2)
def poly_area(H): H=np.array(H); x,y=H[:,0],H[:,1]; return abs(np.dot(x,np.roll(y,1))-np.dot(y,np.roll(x,1)))/2
def poly_perim(H): H=np.array(H); return float(np.linalg.norm(np.roll(H,-1,0)-H,axis=1).sum())
def fits(model_area, Tk): return tri_area(Tk) >= 0.7*model_area   # (a solid that the kit's piece really fills; an open or hollow assembly does not)
def pieces(part, minext=0.05):
  T,M=load(part); out=[]
  if BOX is not None:
    cc_=T.mean(1); kk=((cc_>=BOX[:3])&(cc_<=BOX[3:])).all(1); T=T[kk]; M=M[kk]
  if MATS:
    kk=np.array([any(s in m for s in MATS) for m in M]); T=T[kk]; M=M[kk]
  for m,n,cen,lo,hi,ax in comps(part, 0.015):
    k=(M=='KB3D_AOE_'+m); V=T[k].reshape(-1,3); V=V[((V>=lo-1e-6)&(V<=hi+1e-6)).all(1)]
    c=V.mean(0); ev,vv=np.linalg.eigh((V-c).T@(V-c)); A=vv.T
    P=(V-c)@A.T; mn,mx=P.min(0),P.max(0); cc=c+((mn+mx)/2)@A; h=(mx-mn)/2; P=P-(mn+mx)/2
    s=h; C=cls(m)
    if max(h)*2<(0.015 if C in ('K','G') else 0.05): continue   # (a nail's head is small but seen)
    if BOARDS and C[0]=='F' and s[2]<=1.5 and s[2]>0.4 and n>60 and s[0]>0.12*s[2]:   # a folded cloth (an awning, a curtain): split by facing, a height grid over each
      gs=cloth_faces(T[k][((T[k]>=lo-1e-6)&(T[k]<=hi+1e-6)).all((1,2))])
      if gs: out.extend([[C,'G',g[0],g[1],g[2]] for g in gs]); continue
    if C[0]=='F' and s[2]>1.5 and s[0]<0.3*s[2]:   # a big cloth: a grid of heights over its plane, measured
      ins=((T[k]>=lo-1e-6)&(T[k]<=hi+1e-6)).all((1,2)); bary=np.array([[x,y,1-x-y] for x in np.linspace(0,1,9) for y in np.linspace(0,1,9) if x+y<=1])
      Sm=np.einsum('kj,njd->nkd',bary,T[k][ins]).reshape(-1,3)  # (points over its triangles, not only their corners: a cloth's triangles are big)
      g=grid(Sm,cc,A); nul=sum(v is None for r in g[4] for v in r)/sum(len(r) for r in g[4])
      if nul<0.2: out.append([C,'G',np.round(cc,3).tolist(),np.round(A,4).tolist(),g]); continue
      out.append([C,'M',[0,0,0],np.round(A,4).tolist(),sail(Sm,cc,A)]); continue  # (a sail: its own four corners, the grid between them laid on it)
    if (s[1]/max(s[2],1e-9)>0.85 and s[0]>=0.3*s[2] and roundish(P[:,[1,2,0]])) or (C[0]=='F' and abs(A[0][1])>0.9 and s[1]/s[2]>0.8 and s[0]>=0.45*s[2]):   # round and squat (a pouf): turned about its short axis
      t0=P[:,0]; r=np.hypot(P[:,1],P[:,2]); ang=np.floor((np.arctan2(P[:,2],P[:,1])+np.pi)/(np.pi/8)).astype(int); prof=[]
      for q in np.linspace(t0.min(),t0.max(),9):
        w=np.abs(t0-q)<(t0.max()-t0.min())/14
        mxs=[r[w&(ang==i)].max() for i in range(16) if (w&(ang==i)).any()]
        prof.append([round(float(np.median(mxs)) if mxs else 0.01,3),round(float(q),3)])  # (the median over its sides of the farthest reach: tassels and a cushion leaning on it don't count)
      out.append([C,'U',np.round(cc,3).tolist(),np.round(A,4).tolist(),prof]); continue
    if SOLID and C[0] not in 'FQR' and (s[0]>=0.0075 or s[2]>2.5*s[1]) and not (s[2]>2.5*s[1] and roundish(P)) and not (s[1]/max(s[2],1e-9)>0.88 and s[0]<0.3*s[2] and roundish(P[:,[1,2,0]])) and not (s[1]<0.3*s[2] and s[0]>0.6*s[1] and roundish(P)):   # (round pieces (a pole, a disc, a hoop) stay turned)
      Tsel=T[k][((T[k]>=lo-1e-6)&(T[k]<=hi+1e-6)).all((1,2))]
      if (s[0]<0.03 and s[0]<0.1*s[1] and s[2]<2.5*s[1]) or (PLANKS and s[0]<0.04 and s[0]<0.25*s[1]):   # (a thin, broad panel in relief (a framed chair back): by its layers, when they take it; --planks: a door's planks too, their cut ends (slanted, ragged) by their own outline)
        ly=layers(C,Tsel,c,A)
        if ly: out.extend(ly); continue
      x,got=solids(C,Tsel)
      if got>=0.75*tri_area(Tsel): out.extend(x); continue   # (its faces nearly all taken by solid members)
    if SOLID and C[0] not in 'FQR' and s[0]<0.35*s[1] and not (s[1]/max(s[2],1e-9)>0.88 and s[0]<0.3*s[2] and roundish(P[:,[1,2,0]])):   # (flat, not taken as members: its own outline, holes and all (a chair's slotted back))
      ol=outline(T[k][((T[k]>=lo-1e-6)&(T[k]<=hi+1e-6)).all((1,2))],c,A,(mn+mx)/2)
      if ol: out.append([C,'L',np.round(cc,3).tolist(),np.round(A,4).tolist(),[round(float(max(s[0],0.004)),3)],*ol]); continue
    flatfull = s[0]<0.35*s[1] and fill(T[k],lo,hi,c,A,P)>0.5   # (a board: flat and filling its outline; warped a little is still a board)
    sw=sweep(V,c,A,P) if s[2]>2.5*s[1] and not (flatfull and BOARDS) else None
    if sw is not None and BOARDS and not roundish(P):   # (a building's warped board or squared beam: its faces where they are, not a rounded sweep)
      out.extend(shell(C,T[k][((T[k]>=lo-1e-6)&(T[k]<=hi+1e-6)).all((1,2))])); continue
    if sw is not None:   # long and curved: swept along its own centre line
      out.append([C,'S',[0,0,0],np.round(A,4).tolist(),sw]); continue
    if s[1]/max(s[2],1e-9)>0.88 and s[0]<0.3*s[2] and roundish(P[:,[1,2,0]]):   # round and flat: a disc or a ring
      r=np.hypot(P[:,1],P[:,2]); ri=np.percentile(r,2)
      if ri>0.6*r.max(): out.append([C,'O',np.round(cc,3).tolist(),np.round(A,4).tolist(),[round(float(s[0]),3),round(float(ri),3),round(float(r.max()),3)]])
      else: out.append([C,'D',np.round(cc,3).tolist(),np.round(A,4).tolist(),np.round(h,3).tolist()])
    elif s[0]<0.35*s[1] and fill(T[k],lo,hi,c,A,P)>(0.85 if BOARDS else 0.5):   # (buildings: a panel with a window in it is no board)   # flat, and its outline full of it: a prism of its outline
      H=simplify(hull(P[:,1:])); Tsel=T[k][((T[k]>=lo-1e-6)&(T[k]<=hi+1e-6)).all((1,2))]
      if BOARDS and not fits(2*poly_area(H)+poly_perim(H)*2*s[0], Tsel): out.extend(shell(C,Tsel)); continue   # (open or hollow: plane by plane)
      out.append([C,'P',np.round(cc,3).tolist(),np.round(A,4).tolist(),[round(float(s[0]),3)],[list(map(float,p)) for p in H]])
    elif s[0]<0.35*s[1]:   # flat but hollow in its outline (an L, a frame): split into parts that each fill their outline
      sp=split_flat(T[k],lo,hi,c,A,(mn+mx)/2)
      if sp is None:
        ol=outline(T[k][((T[k]>=lo-1e-6)&(T[k]<=hi+1e-6)).all((1,2))],c,A,(mn+mx)/2)
        if ol: out.append([C,'L',np.round(cc,3).tolist(),np.round(A,4).tolist(),[round(float(s[0]),3)],*ol])  # (round a hole: its measured outline, holes and all)
        elif BOARDS: out.extend(shell(C,T[k][((T[k]>=lo-1e-6)&(T[k]<=hi+1e-6)).all((1,2))]))  # (its outline would not close: plane by plane, each face where it is)
        else: out.append([C,'R',np.round(cc,3).tolist(),np.round(A,4).tolist(),[round(float(s[0]),3)],rects(T[k],lo,hi,c,A,(mn+mx)/2)])  # (its outline would not close: cells)
      else:
        for Hc in sp: out.append([C,'P',np.round(cc,3).tolist(),np.round(A,4).tolist(),[round(float(s[0]),3)],Hc])
    elif s[1]<0.3*s[2] and s[0]>0.6*s[1] and roundish(P):   # long and round: turned along its length
      t=P[:,2]; r=np.hypot(P[:,0],P[:,1]); prof=[]
      for q in np.linspace(t.min(),t.max(),9):
        w=np.abs(t-q)<(t.max()-t.min())/14
        prof.append([round(float(r[w].max()) if w.any() else 0.01,3),round(float(q),3)])
      out.append([C,'T',np.round(cc,3).tolist(),np.round(A,4).tolist(),prof])
    elif C[0]!='F' and h[2]>1.0 and n>24: out.extend(shell(C,T[k][((T[k]>=lo-1e-6)&(T[k]<=hi+1e-6)).all((1,2))]))  # (a big hollow piece, walls round rooms: plane by plane, their holes open)
    else:
      Tsel=T[k][((T[k]>=lo-1e-6)&(T[k]<=hi+1e-6)).all((1,2))]
      if BOARDS and C[0]!='F' and not fits(8*(h[0]*h[1]+h[1]*h[2]+h[0]*h[2]), Tsel): out.extend(shell(C,Tsel)); continue   # (not a box: plane by plane)
      out.append([C,'C' if C[0]=='F' else 'B',np.round(cc,3).tolist(),np.round(A,4).tolist(),np.round(h,3).tolist()])  # (cloth: a soft cushion)
  # (pieces lying on a disc, within it: the disc's own planks, cut round by it in the kit: left to the disc)
  D=[p for p in out if p[1]=='D']
  def onDisc(p):
    for d in D:
      a=np.array(d[3][0]); dc=np.array(d[2]); v=(np.array(p[5]).reshape(-1,3).mean(0) if p[1]=='X' else np.array(p[2]))-dc
      if p is not d and abs(v@a)<0.12 and np.linalg.norm(v-(v@a)*a)<max(d[4][1],d[4][2]): return True
    return False
  out=[p for p in out if p[1]=='D' or not onDisc(p)]
  return buried(out)
def _inloft(P,r):  # which points lie inside a lofted member (its rings in order; each span between two rings a straight blend)
  m=np.zeros(len(P),bool)
  for s in range(len(r)-1):
    a,b=r[s],r[s+1]; c0,c1=a.mean(0),b.mean(0); d=c1-c0; L2=d@d
    if L2<1e-10: continue
    t=(P-c0)@d/L2; k=np.where((t>=0)&(t<=1)&~m)[0]
    if not len(k): continue
    e=d/np.sqrt(L2); u=np.cross(e,[0,1,0] if abs(e[1])<0.9 else [1,0,0]); u/=np.linalg.norm(u); v=np.cross(e,u)
    ring=a[None]*(1-t[k])[:,None,None]+b[None]*t[k][:,None,None]; D_=ring-P[k][:,None,:]; X=D_@u; Y=D_@v
    X2=np.roll(X,-1,1); Y2=np.roll(Y,-1,1); cr=(Y>0)!=(Y2>0); xs=X+(X2-X)*(-Y)/np.where(Y2==Y,1,Y2-Y)
    m[k]=((cr&(xs>0)).sum(1)%2)==1
  return m
def buried(out, frac=0.8):  # a member lying (nearly) all inside another member: a fragment of the cut, its faces inside the other's (they overlap and flicker): left out
  X=[(i,[np.array(r,float) for r in p[5]]) for i,p in enumerate(out) if p[1]=='X']
  bb={i:(np.vstack(r).min(0),np.vstack(r).max(0)) for i,r in X}; vol={i:float(np.prod(bb[i][1]-bb[i][0]+1e-3)) for i,r in X}; drop=set()
  for i,r in X:
    P=[]
    for s in range(len(r)-1):
      for t in (0.1,0.3,0.5,0.7,0.9):
        ring=r[s]*(1-t)+r[s+1]*t; c=ring.mean(0); P+=[c]+[c+(q-c)*0.7 for q in ring[::max(1,len(ring)//6)]]
    P=np.array(P); ins=np.zeros(len(P),bool); small=np.linalg.norm(bb[i][1]-bb[i][0])<0.7; fr=frac
    for j,rj in X:
      if j==i or j in drop or vol[j]<vol[i] or (bb[j][0]>bb[i][1]+1e-3).any() or (bb[j][1]<bb[i][0]-1e-3).any(): continue
      m_=_inloft(P,rj); ins|=m_
      if small and vol[i]<0.15*vol[j] and m_.mean()>0: fr=min(fr,0.4)   # (a small sliver at a lap, half in the board it lies on: a scrap of the cut, its faces folding over the board's)
      if ins.mean()>=fr: break
    if ins.mean()>=fr: drop.add(i)
  return [p for i,p in enumerate(out) if i not in drop]
if __name__=='__main__':
  BOARDS = '--boards' in sys.argv; SOLID = '--solid' in sys.argv; PLANKS = '--planks' in sys.argv; DBG = '--dbg' in sys.argv
  if '--mats' in sys.argv: MATS=sys.argv[sys.argv.index('--mats')+1].split(',')
  if '--box' in sys.argv: BOX=np.array([float(v) for v in sys.argv[sys.argv.index('--box')+1].split(',')])
  res={p:pieces(p) for p in sys.argv[1].split(',')}
  json.dump(res,open(sys.argv[2],'w')); from collections import Counter; print({k:dict(Counter(x[1] for x in v)) for k,v in res.items()})
