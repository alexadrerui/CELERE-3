import json, numpy as np, sys
exec(open('mu.py').read())
SP=0.04; CELL=0.05
def sample(T):  # points on triangles, about SP apart
  out=[]
  e1=T[:,1]-T[:,0]; e2=T[:,2]-T[:,0]; ar=np.linalg.norm(np.cross(e1,e2),axis=1)/2
  for k in np.unique(np.clip(np.ceil(np.sqrt(2*ar)/SP).astype(int),1,60)):
    idx=np.where(np.clip(np.ceil(np.sqrt(2*ar)/SP).astype(int),1,60)==k)[0]
    g=np.array([[a/k,b/k] for a in range(k+1) for b in range(k+1-a)])
    P=T[idx,0][:,None,:]+g[None,:,0,None]*e1[idx][:,None,:]+g[None,:,1,None]*e2[idx][:,None,:]
    out.append(P.reshape(-1,3))
  return np.vstack(out) if out else np.zeros((0,3))
def keys(P): return np.floor(P/CELL).astype(np.int64)
def covered(Pq,Pref):  # Pq points near any Pref point (within one cell)
  K=keys(Pref); S=set(map(tuple,np.unique(K,axis=0)))
  Kq=keys(Pq); ok=np.zeros(len(Pq),bool)
  off=[(a,b,c) for a in (-1,0,1) for b in (-1,0,1) for c in (-1,0,1)]
  for i,k in enumerate(map(tuple,Kq)):
    for d in off:
      if (k[0]+d[0],k[1]+d[1],k[2]+d[2]) in S: ok[i]=True; break
  return ok
# kit wood
KW=[]; KA=[]
for part in parts():
  T,M=load(part)
  w=np.array(['Wood' in m or 'Bamboo' in m for m in M]); KW.append(T[w])
  KA.append(T)
KW=np.vstack(KW); KA=np.vstack(KA)
d=open(sys.argv[1],'rb').read(); n=(len(d))//37; O=np.frombuffer(d[:n*36],'<f4').reshape(n,3,3).astype(float); OM=np.frombuffer(d[n*36:],np.uint8)
OW=O[OM==7]
print('kit wood tris',len(KW),'ours wood tris',len(OW))
pk=sample(KW); po=sample(OW); pa=sample(O); pka=sample(KA)
print('samples kit',len(pk),'ours',len(po))
miss=~covered(pk,pa)          # kit wood where we have nothing at all
wrongmat=covered(pk,pa)&~covered(pk,po)   # we have something, not wood
extra=~covered(po,pka)       # our wood where the kit has nothing
np.save('wc_miss.npy',pk[miss]); np.save('wc_wrong.npy',pk[wrongmat]); np.save('wc_extra.npy',po[extra])
print('kit wood missing %.1f%%  wrong material %.1f%%   our wood extra %.1f%%'%(100*miss.mean(),100*wrongmat.mean(),100*extra.mean()))
