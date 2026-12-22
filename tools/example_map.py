"""Create entirely synthetic coastlines and a matching DEM for the importer."""
import argparse
import json
from pathlib import Path

import numpy as np
import rasterio
from rasterio.transform import from_bounds
from shapely.geometry import Point, MultiPolygon, box, mapping


def create(folder):
    folder.mkdir(parents=True, exist_ok=False)
    # Fictitious coordinates, two islands and an inland lake.
    def disk(x,y,r):
        return Point(x,y).buffer(r, quad_segs=64)
    west = disk(-2,0,1.85).difference(disk(-2,.85,.28))
    east = MultiPolygon([disk(1.55,.3,1.35),disk(3.2,-1.25,.48)])
    rows = [('north','Pine Vale','west',west.intersection(box(-5,0,0,3))),
            ('west','Pineshade',None,west), ('east','Whitepeak',None,east),
            ('south','Pine Bay','west',west.intersection(box(-5,-3,0,0)))]
    doc = dict(type='FeatureCollection',features=[
        dict(type='Feature',properties=dict(id=k,name=n,parentId=p),geometry=mapping(g))
        for k,n,p,g in rows])
    (folder/'areas.geojson').write_text(json.dumps(doc,ensure_ascii=False),encoding='utf8')
    y,x = np.mgrid[0:600,0:1000]
    x,y = (x+.5)/100-5,3-(y+.5)/100
    def peak(a,b,r):
        return np.exp(-((x-a)**2+(y-b)**2)/r**2)
    z = 3200*peak(1.55,.3,.51)+1800*peak(-2,-.6,.65)+1050*peak(-2.8,.55,.4)
    z += 160*(1+np.sin(15*x+5*np.sin(y*4)))*peak(-2,-.4,1)
    with rasterio.open(folder/'dem.tif','w',driver='GTiff',width=1000,height=600,
                       count=1,dtype='float32',crs='EPSG:4326',nodata=-9999,
                       transform=from_bounds(-5,-3,5,3,1000,600)) as dem:
        dem.write(z.astype('float32'),1)


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder',type=Path)
    create(parser.parse_args().folder)
