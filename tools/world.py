"""Generate a synthetic archipelago. Run from the repository root."""
import heapq
import json
from pathlib import Path
import numpy as np
import cv2 as cv

out = Path('data/demo')
rng = np.random.default_rng(271)
H,W = 1500,2000
y,x = np.indices((H,W),dtype='float32')
def noise(scale):
    grid = rng.standard_normal((int(H/scale)+1,int(W/scale)+1),dtype='float32')
    return cv.resize(grid,(W,H),interpolation=cv.INTER_CUBIC)

def fractal(scale,decay=.6):
    return sum(noise(scale/2**i)*decay**i for i in range(7))

u,v = x+fractal(115)*39,y+fractal(110)*33
def ellipse(a,b,w,h,slope=0):
    return 1-((u-a)/w)**2-((v-b-slope*(u-a))/h)**2

shape = np.maximum.reduce([
    ellipse(590,695,270,148,-.42), ellipse(796,547,191,205,.55),
    ellipse(1110,710,362,187,.55), ellipse(1020,887,169,203,-.6),
    ellipse(1410,490,167,91,-.6),ellipse(650,1022,135,78,.25),
    ellipse(1550,1010,90,58,-.8)])
land = shape>0
# Folded ridges and low coastal terraces
belt = np.exp(-((v-600-150*np.sin(u/160)) / 135)**2)
ridges = sum((1-np.minimum(1,abs(noise(67/2**i))))*0.57**i for i in range(7))
z = np.clip(shape*2,0,1)**.7*(.09+.14*shape+.64*belt+.09*noise(99))*((ridges/1.65)**2+.14)
z = np.where(land,np.clip(z,.012,1),0)
# Resolve low spots with a priority flood from the shoreline. Each pixel
# drains to an earlier pixel in the flood, including across flat valleys.
coast = cv.distanceTransform(land.astype("uint8"), cv.DIST_L2, 5)
z *= np.clip(.22+coast/30,0,1)
z += land * (.0035*noise(4)+.002*noise(1))
z = np.where(land,np.clip(z,.004,1),0).astype('float32')
def drainage():
    elevation=cv.GaussianBlur(z,(5,5),1.1).ravel()
    seen=(~land).ravel().copy()
    parent=np.full(H*W,-1,dtype=np.int32)
    order=[]
    q=[]
    for i in np.flatnonzero(coast.ravel()==1):
        seen[i]=True
        heapq.heappush(q,(float(elevation[i]),int(i)))
    while q:
        level,i=heapq.heappop(q)
        order.append(i)
        for offset in (-W-1,-W,-W+1,-1,1,W-1,W,W+1):
            n=i+offset
            if seen[n]:
                continue
            seen[n]=True
            parent[n]=i
            heapq.heappush(q,(max(level+.000015,float(elevation[n])),n))
    flow=np.ones(H*W,np.float32)
    for i in reversed(order):
        if parent[i]>=0:
            flow[parent[i]]+=flow[i]
    return flow.reshape(z.shape)

flow=drainage()
channels=np.clip(np.log2(flow/750)*.33,0,1)
channels=cv.GaussianBlur(channels,(3,3),.55)
z*=1-.18*channels
dy,dx=np.gradient(cv.GaussianBlur(z,(3,3),.7))
relief=z-cv.GaussianBlur(z,(0,0),6)
light=np.clip(.99+3.5*dx+4.8*dy+.74*relief,.44,1.46)
palette = [[235,219,178],[173,195,134],[87,154,114],[52,117,95],[150,151,113],[166,153,134],[230,229,219],[255,255,255]]
rgb = np.stack([np.interp(z,[0,.05,.11,.18,.33,.49,.64,.85],c) for c in zip(*palette)],-1)
rgb *=light[...,None]
rgb+=noise(2)[...,None]*4
rgb=rgb*(1-channels[...,None])+channels[...,None]*[76,175,202]
dist=cv.distanceTransform((~land).astype('uint8'),cv.DIST_L2,5)
shelf=np.exp(-dist/31)
ocean=np.array([245,241,233])+shelf[...,None]*[-115,-35,-17]
ocean+=np.exp(-dist[...,None]/2)*[71,34,10]
rgb=np.where(land[...,None],rgb,ocean)
cv.imwrite(str(out/'map.jpg'),np.clip(rgb[:,:,::-1],0,255).astype('uint8'),[cv.IMWRITE_JPEG_QUALITY,96])
cv.imwrite(str(out/'z.png'),cv.resize((z*238).astype('uint8'),(1001,751)))
seeds = [(522,712),(767,493),(1010,634),(1380,485),(1250,790),(1000,960),(660,1015),(1530,1000)]
def partition(seeds):
    best = np.full(x.shape,np.inf,np.float32)
    ids = np.zeros(x.shape,np.uint8)
    for i,(a,b) in enumerate(seeds):
        cost = (x+.38*(u-x)-a)**2+(y+.38*(v-y)-b)**2
        ids[cost<best] = i
        np.minimum(cost,best,out=best)
    return ids

def polygon(mask):
    contours,_ = cv.findContours(mask.astype('uint8'),cv.RETR_EXTERNAL,cv.CHAIN_APPROX_SIMPLE)
    return [(cv.approxPolyDP(c,.95,True)[:,0]*2).tolist() for c in contours if cv.contourArea(c)>14]

def center(mask):
    d = cv.distanceTransform(mask.astype('uint8'),cv.DIST_L2,5)
    return [int(k)*2 for k in np.unravel_index(d.argmax(),d.shape)[::-1]]

zones = partition(seeds)
geometry = {}
for i in range(len(seeds)):
    mask = land & (zones==i)
    hubs = [center(mask)]
    for _ in range(2):
        a,b = hubs[0]
        d = cv.distanceTransform(mask.astype('uint8'),cv.DIST_L2,5)
        for a,b in hubs:
            d *= np.minimum(1, np.hypot(x-a/2,y-b/2)/max(50,d.max()*2))
        hubs.append([int(k)*2 for k in np.unravel_index(d.argmax(),d.shape)[::-1]])
    cells = partition([(a/2,b/2) for a,b in hubs])
    key = f'r{i+1}'
    geometry[key] = polygon(mask)
    for j in range(3):
        geometry[f'{key}-t{j+1}'] = polygon(mask & (cells==j))
(out/'geometry.json').write_text(json.dumps(geometry,separators=(',',':'))+'\n',encoding='utf8')
