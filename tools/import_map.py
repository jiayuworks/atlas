"""Build an Atlas pack from local WGS84 GeoJSON and a georeferenced DEM."""
import argparse
import json
from pathlib import Path
import re
import subprocess
import tempfile

import numpy as np
from PIL import Image
from pyproj import CRS, Transformer
import rasterio
from rasterio.features import geometry_mask
from rasterio.transform import Affine
from rasterio.vrt import WarpedVRT
from rasterio.enums import Resampling
from rasterio.fill import fillnodata
import shapely as sh
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parents[1]
IDENTIFIER = re.compile(r'[A-Za-z][A-Za-z0-9_-]*')


def require(ok, message):
    if not ok:
        raise ValueError(message)


def load(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def key(value):
    require(isinstance(value, (str, int)) and not isinstance(value, bool),
            'Missing or invalid feature ID')
    text = str(value)
    if re.fullmatch('[0-9]+', text):
        text = 'r' + text
    require(IDENTIFIER.fullmatch(text), f'Invalid ID: {text}')
    return text


def features(doc, id_field, parent_field, name_field):
    require(doc.get('type') == 'FeatureCollection' and doc.get('features'),
            'Expected a nonempty GeoJSON FeatureCollection')
    rows = {}
    for f in doc['features']:
        props = f.get('properties') or {}
        uid = key(props.get(id_field, f.get('id')))
        require(uid not in rows, f'Duplicate ID: {uid}')
        parent = props.get(parent_field)
        geom = sh.force_2d(shape(f['geometry']))
        require(geom.geom_type in ('Polygon', 'MultiPolygon') and
                not geom.is_empty and geom.is_valid, f'{uid}: invalid polygon')
        x0, y0, x1, y1 = geom.bounds
        require(-180 <= x0 <= x1 <= 180 and -90 <= y0 <= y1 <= 90,
                f'{uid}: expected WGS84 longitude and latitude')
        rows[uid] = dict(name=props.get(name_field) or uid, geom=geom,
                         parent=None if parent in (None, '') else key(parent))
    for uid, row in rows.items():
        if row['parent']:
            parent = rows.get(row['parent'])
            require(parent and not parent['parent'], f'{uid}: unknown or nested parent')
            require(row['geom'].difference(parent['geom']).area <= row['geom'].area * .001,
                    f'{uid}: outside parent {row["parent"]}')
    return rows


def project(rows):
    west, south, east, north = sh.total_bounds([r['geom'] for r in rows.values()])
    require(east - west < 180 and north - south < 120,
            'Split global or antimeridian-spanning datasets before importing')
    crs = CRS.from_proj4(f'+proj=laea +lat_0={(south+north)/2} '
                         f'+lon_0={(west+east)/2} +datum=WGS84 +units=m')
    forward = Transformer.from_crs(4326, crs, always_xy=True).transform
    projected = {k: sh.transform(sh.segmentize(r['geom'], .1), forward, interleaved=False)
                 for k, r in rows.items()}
    left, bottom, right, top = sh.total_bounds(list(projected.values()))
    unit = max((right-left)/2600, (top-bottom)/1840)
    # Same transform for outlines, label anchors, image pixels and mesh vertices.
    grid = Affine(unit, 0, (left+right)/2 - 2000*unit,
                  0, -unit, (bottom+top)/2 + 1450*unit)
    shapes = {}
    for uid, geom in projected.items():
        canvas = sh.affinity.affine_transform(geom, [1/unit, 0, 0, -1/unit,
                                                     -grid.c/unit, grid.f/unit])
        require(canvas.is_valid, f'{uid}: invalid projected shape')
        parts = list(sh.get_parts(sh.orient_polygons(canvas)))
        anchor = max(parts, key=lambda p: p.area).representative_point()
        rows[uid]['point'] = [anchor.x, anchor.y]
        # Canvas nonzero fill uses opposite winding for interior rings.
        shapes[uid] = [list(ring.coords)[:-1] for part in parts
                       for ring in [part.exterior, *part.interiors]]
    return crs, grid, projected, shapes


def metadata(rows, template):
    if template is None:
        pack = dict(version=1, title='Atlas', badge='Terrain', description='Terrain and boundaries imported from local files.',
                    year=0, calendar='Year', currency='credits', organizations=[], people=[], regions=[])
        for uid, row in rows.items():
            if row['parent']:
                continue
            children = [dict(id=k, name=r['name']) for k, r in rows.items() if r['parent'] == uid]
            pack['regions'].append(dict(id=uid, name=row['name'], subtitle='Overview',
                                        summary=row['name']+' · Terrain and boundaries', children=children,
                                        population=None, gdp=None))
    else:
        pack = load(template)
    used = set()
    for region in pack['regions']:
        for item in [region, *region['children']]:
            uid = item['id']
            require(uid in rows, f'Missing feature for {uid}')
            parent = rows[uid]['parent']
            require(not parent or (item is not region and parent == region['id']),
                    f'{uid}: conflicting parent ID')
            if item is not region and not parent:
                child = rows[uid]['geom']
                require(child.difference(rows[region['id']]['geom']).area <= child.area*.001,
                        f'{uid}: outside template parent')
            item['point'] = rows[uid]['point']
            used.add(uid)
    require(used == rows.keys(), f'Unmatched features: {sorted(rows.keys()-used)}')
    return pack


def terrain(path, crs, grid, land, out):
    def mask(transform, shape):
        return geometry_mask(land, shape, transform, invert=True)
    image_grid = grid * Affine.scale(2)
    inside = mask(image_grid, (1500, 2000))
    require(inside.any(), 'Boundaries are too small for the map')
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR'), rasterio.open(path) as src:
        require(src.driver == 'GTiff' and src.crs and src.count == 1,
                'Expected a single-band georeferenced GeoTIFF')
        with WarpedVRT(src, crs=crs, transform=image_grid, width=2000, height=1500,
                       dtype='float32', nodata=np.nan, resampling=Resampling.bilinear) as vrt:
            dem = vrt.read(1) * src.scales[0] + src.offsets[0]
    valid = np.isfinite(dem)
    fraction = valid[inside].mean()
    require(fraction >= .99, f'DEM covers only {fraction:.2%} of land (minimum 99%)')
    if not valid[inside].all():
        dem = fillnodata(dem, mask=(valid & inside).astype('uint8'), max_search_distance=16)
    require(np.isfinite(dem[inside]).all(), 'Unfilled DEM gaps on land')
    lo, hi = float(dem[inside].min()), float(dem[inside].max())
    z = np.where(inside, (dem-lo)/max(hi-lo, 1e-6), 0).astype('float32')
    # Vertex (i,j) sits at the intersection of four texture pixels.
    samples = np.pad(z, 1).reshape(751, 2, 1001, 2).mean(axis=(1, 3))
    on_land = mask(grid * Affine.translation(-2, -2) * Affine.scale(4), samples.shape)
    Image.fromarray(np.where(on_land, samples*232, 0).round().astype('uint8')).save(out/'z.png')
    palette = [(193,205,145),(115,171,115),(52,120,94),(149,147,111),
               (181,163,144),(231,232,223),(255,255,255)]
    dy, dx = np.gradient(z)
    shade = np.clip((1 + 14*(dx+dy))/np.sqrt(1+380*(dx*dx+dy*dy)), .5, 1.38)
    rgb = np.empty((*z.shape, 3), dtype='uint8')
    for i, colors in enumerate(zip(*palette)):
        channel = np.interp(z, [0,.12,.27,.48,.66,.82,1], colors)
        rgb[:,:,i] = np.where(inside, np.clip(channel*shade, 0, 255), (245,241,233)[i])
    Image.fromarray(rgb).save(out/'map.jpg', quality=95, subsampling=0)
    print(f'DEM coverage {fraction:.2%}, elevation {lo:g} to {hi:g}')


def convert(args):
    name = args.pack
    require(IDENTIFIER.fullmatch(name) and name.lower() != 'demo', 'Use a new pack name')
    target = ROOT/'data'/name
    require(not target.exists(), f'Pack already exists: {name}')
    rows = features(load(args.boundaries), args.id_field, args.parent_field, args.name_field)
    crs, grid, projected, shapes = project(rows)
    pack = metadata(rows, args.template)
    land = [projected[r['id']] for r in pack['regions']]
    with tempfile.TemporaryDirectory(dir=ROOT/'data', prefix='import-') as tmp:
        stage = Path(tmp)
        terrain(args.dem, crs, grid, land, stage)
        for file, obj in [('atlas',pack), ('geometry',shapes)]:
            (stage/(file+'.json')).write_text(json.dumps(obj, ensure_ascii=False,
                allow_nan=False, indent=2 if file=='atlas' else None)+'\n', encoding='utf-8')
        subprocess.run(['node','--input-type=module','-e',
                        'import {readPack} from "./tools/pack.mjs";readPack(process.argv[1])',
                        stage.name], cwd=ROOT, check=True)
        stage.rename(target)
    print(f'{target} · {len(land)} regions · {len(rows)-len(land)} subdivisions')
    print(f'ATLAS_PACK={name} npm run dev')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('pack', help='new directory name under data/')
    parser.add_argument('boundaries', type=Path)
    parser.add_argument('dem', type=Path)
    parser.add_argument('--template', type=Path, help='existing atlas.json to match by ID')
    parser.add_argument('--id-field', default='id')
    parser.add_argument('--parent-field', default='parentId')
    parser.add_argument('--name-field', default='name')
    try:
        convert(parser.parse_args())
    except (ValueError, OSError, KeyError, TypeError, AttributeError, RuntimeError,
            sh.errors.GEOSException, subprocess.CalledProcessError) as exc:
        parser.error(str(exc))
