# Build an Atlas map from GeoJSON and elevation data

The local importer turns a boundary file and an elevation raster into a [data pack](data-pack.md). Python is only needed for map preparation. You can run the default demo and open the offline page without it.

## Try a synthetic map

Run these commands from the project root in a macOS or Linux shell. The importer has been tested with Python 3.14. On Windows, activate the environment with `.venv\Scripts\Activate.ps1` and set `$env:ATLAS_PACK = "islands"` in PowerShell before running npm commands.

```sh
npm ci
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r tools/requirements.txt
python tools/example_map.py data/sample-input
python tools/import_map.py islands data/sample-input/areas.geojson data/sample-input/dem.tif
ATLAS_PACK=islands npm run dev
```

The example uses mathematical surfaces for peaks and circles for islands and a lake. Try clicking the lake on the western island, the small island to the southeast and Pine Bay. The small island belongs to Whitepeak. The lake does not select a land region. This example omits people and statistics.

Stop the development server and build the offline copy.

```sh
ATLAS_PACK=islands npm run build
```

Open `build-local/islands/offline/index.html`. The importer creates new directories only. To repeat the import, choose a fresh pack name and reuse the same two input files.

## Import your own files

Place trusted source files under `data/inputs/`. Git ignores this directory by default. Keep the development server local and keep private inputs and compiled files out of public repositories.

```sh
python tools/import_map.py mymap data/inputs/areas.geojson data/inputs/heights.tif
```

| Input | Requirements |
|---|---|
| Boundaries | UTF-8 GeoJSON FeatureCollection with WGS84 coordinates in longitude, latitude order. Each feature must be a valid Polygon or MultiPolygon. Holes are supported |
| Elevation | A single-band GeoTIFF with a coordinate reference system and affine transform. Set NoData for missing values. Merge tiles into one raster before import |
| Optional metadata | Supply `--template path/to/atlas.json` to reuse an existing set of profiles and statistics |

The importer reads `properties.id`, falling back to the feature's `id`. The display name comes from `properties.name` and defaults to the ID. Set `properties.parentId` on districts to identify the parent region. Omit it or use null on top-level regions. Put parents and districts in the same file in any order.

Use field options if your file follows a different convention.

```sh
python tools/import_map.py mymap2 data/inputs/areas.geojson data/inputs/heights.tif \
  --id-field code --name-field label --parent-field parent \
  --template data/local/atlas.json
```

- Each ID must be unique and start with an ASCII letter, followed by ASCII letters, digits, underscores or hyphens. The importer prefixes numeric IDs with `r`. Use strings to preserve leading zeros, so `"007"` becomes `r007`.
- Atlas supports regions and their immediate children. At most 0.1% of a child's planar area in longitude and latitude coordinates may lie outside its parent. Resolve overlaps between siblings before importing. The importer does not repair topology or clip overlaps.
- With a template, every region and district must have exactly one matching feature. Extra features and missing IDs stop the import. The template supplies names, order, hierarchy, statistics and people. Any parent IDs in GeoJSON must agree. The importer recalculates map anchors.
- Without a template, the generated `atlas.json` contains region and district records. Edit it to add a reporting year, units, statistics and people. Regions without statistics are excluded from rankings.

## Projection and limits

The importer centers a Lambert azimuthal equal-area projection on the boundary extent. It fits the outlines into a 4000 × 3000 logical canvas with room for the camera. Each anchor lies inside the largest polygon of its feature.

Bilinear resampling aligns the terrain to the same projection. The texture has 2000 × 1500 pixels and the mesh has 1001 × 751 vertices. The importer normalizes land elevation, assigns colors and adds hill shading. The resulting relief is illustrative. It cannot provide absolute elevations or identify vegetation.

At least 99% of land samples must have valid elevations. The importer attempts to fill small gaps within 16 texture pixels and stops if gaps remain. Check the raster extent, coordinate system, NoData value and coastal coverage if an import fails. Atlas validates the files in a temporary directory before moving them to the destination.

For best results use a single region or neighboring regions. Split maps spanning 180° or more of longitude, 120° or more of latitude or crossing the antimeridian. Small islands can fall below the mesh resolution. Simplify dense polygons while preserving topology to reduce the file size.

## Regression tests

Install the project and importer dependencies and Chrome. Run `python tests/import_map_test.py -v` to verify peak alignment, lake and island selection, district positioning, template matching, insufficient coverage and protection against overwriting an existing pack.
