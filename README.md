![Atlas — Build a 3D atlas with your own data](docs/media/banner.jpg)

# Atlas

[Live demo](https://jiayuworks.github.io/atlas/) · [Download offline](https://github.com/jiayuworks/atlas/releases/latest/download/Atlas.html) · [Build your own map](docs/import.md) · [MIT](LICENSE)

[![Build and tests](https://github.com/jiayuworks/atlas/actions/workflows/ci.yml/badge.svg)](https://github.com/jiayuworks/atlas/actions/workflows/ci.yml)

Explore a 3D map, compare districts, and follow people's careers across regions. Atlas runs in a browser using a local data pack. The included archipelago has eight regions, 24 towns, 32 organizations and 64 people. All places, terrain, people and statistics in the demo are fictional.

![Searching for Starfall and following Milo across the islands](docs/media/tour.gif)

| [Terrain](preview.png) | [People](docs/media/people.jpg) |
|---|---|
| ![Overhead map](preview.png) | ![Organization directory](docs/media/people.jpg) |
| [Career route](docs/media/route.jpg) | [Economy in dark mode](docs/media/economy.jpg) |
| ![Career timeline](docs/media/route.jpg) | ![Income and industry chart](docs/media/economy.jpg) |

## Open the demo

Open the [live map](https://jiayuworks.github.io/atlas/) or download `Atlas.html` from [Releases](https://github.com/jiayuworks/atlas/releases) and open it in a WebGL 2 browser. This file contains a snapshot of the demo and works offline. You can explore the entire map without installing dependencies or importing data.

To run the source, use Node.js 22.18 or later in the 22.x series, or Node.js 24 or later, and a browser with WebGL 2. The first install requires an internet connection.

```sh
npm ci
npm run dev
```

The default pack is `data/demo`. Python is optional.

## Take a two-minute tour

1. Search for **Starfall**. Open **Overview** to see GDP, population and key people.
2. In **People**, select Milo at the Starfall Survey Office. Pause, resume or replay the route. Select a career entry to visit that region and press Esc to return to Milo.
3. Open **Economy** for six years of GDP, the industry mix and public finances. Switch to **Population** to compare districts.
4. In **Districts**, sort by population, GDP or GDP per capita. Select a row to highlight the district. Search also accepts names of people and towns.

Use the settings button to choose a theme and toggle terrain, borders and labels. Drag the compass to rotate or tilt the view. You can also right-drag the map and pinch to zoom.

## Use your own data

- **Start with the demo map.** Create a local pack and edit `data/local/atlas.json`. Add `--empty` to the creation command to clear statistics and people. See the [data pack guide](docs/data-pack.md) for field definitions, units and examples.
- **Use different terrain.** The [import guide](docs/import.md) covers GeoJSON boundaries, GeoTIFF elevation and a synthetic test map. You can start with terrain alone and add profiles and statistics later.

On macOS or Linux, run these commands to check and preview the local pack.

```sh
npm run create:pack -- local
ATLAS_PACK=local npm run validate
ATLAS_PACK=local npm run dev
```

Customize the title, logo, accent color and theme in your pack. Atlas supports two geographic levels, regions and districts. Custom packs and builds stay outside the tracked demo by default. An exported page contains the complete selected dataset, so share it only with its intended audience.

## Build and verify

```sh
npm run build
npm test
npm run test:layout
npm run test:swap
```

The default build writes a static site to `dist/` and a self-contained page to `offline/index.html`. The tests use an installed copy of Chrome to exercise offline startup, region selection, people, routes, search, responsive layouts and pack isolation. Run `npm run check:english` to check the text of the distribution.

## Project guide

- `src/terrain.js` builds the Three.js mesh, orthographic camera and selection shaders. The logical canvas is 4000 × 3000 with its origin at the upper left. The height grid is 1001 × 751.
- `src/main.js` handles camera controls, terrain picking, search and route playback. `src/details.js` renders profiles and regional comparisons.
- `src/world.js` joins regions, organizations, people and events by ID. `src/schema.js` validates the data.
- `tools/world.py` uses a fixed seed to generate the fictional coastline, mountain ridges, decorative streams and districts. The streams are illustrative. To regenerate the map, install NumPy and opencv-python in a separate Python environment and run `python3 tools/world.py` from the project root. This overwrites the three map files in `data/demo`.

## License

The application, generated demo and artwork are available under the [MIT License](LICENSE). Built pages include the Atlas and Three.js license notices. You are responsible for the rights to any data or artwork you add.
