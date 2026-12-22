# Atlas data packs · Version 1

A pack is a folder with two JSON files and two images. Atlas reads everything locally, without a database, web service or API key. The [demo pack](../data/demo) contains fictional data.

## Choose a starting point

- Run `npm run create:pack -- local` after installing dependencies to copy the complete demo.
- Add `--empty` to keep the fictional map, names and descriptions while removing people, organizations and numeric indicators.
- For your own boundaries and elevation, follow the [import guide](import.md).

The command refuses to overwrite an existing folder. The [metadata schema](../schemas/atlas.schema.json) and [geometry schema](../schemas/geometry.schema.json) are associated with pack files in VS Code. Use the validator as well to catch missing references and mismatched IDs.

## Customize the interface

Set `title` in `atlas.json` to change the name. Add a square `logo.png` of at most 512 KiB beside it to replace the default mark. The following optional fields go at the top level of the same JSON file.

| Field | Example | Meaning |
|---|---|---|
| `accent` | `"#146BD2"` | Six-digit hex color for controls and map selection |
| `appearance` | `"system"` | Default theme. Also accepts `"light"` and `"dark"`. Settings remember the reader's choice by title when storage is available. |
| `outlines` | `[[[400,500],[600,650],[780,580]]]` | Independent open lines in map coordinates. Each line needs at least two points. |

## Try a small edit

From the project root on macOS or Linux, install dependencies and copy the example.

```sh
npm ci
npm run create:pack -- local
```

In `data/local/atlas.json`, change Milo's name to Aster. Keep the ID. Update `title`, `badge` and `description` to identify your pack and its sources.

```sh
ATLAS_PACK=local npm run validate
ATLAS_PACK=local npm run dev
```

Search for Starfall and open Aster's profile. Refresh after editing JSON. Restart the server to switch packs. To generate the offline file, run `ATLAS_PACK=local npm run build`.

In PowerShell, set `$env:ATLAS_PACK = "local"` before running npm commands. Run `Remove-Item Env:ATLAS_PACK` to restore the default.

| Pack | Static site | Offline page |
|---|---|---|
| Default demo | `dist/` | `offline/index.html` |
| Custom local | `build-local/local/dist/` | `build-local/local/offline/index.html` |

Pack names start with an ASCII letter and can contain ASCII letters, digits, underscores and hyphens. Git ignores custom pack directories and build output by default. Keep private material out of the tracked demo and screenshots. Git ignore rules do not control access. Keep the development server on a trusted machine. Anyone with the build can read the selected pack, so review the data and artwork before sharing it.

## Metadata in atlas.json

Use [the complete example](../data/demo/atlas.json) as a starting point. Text fields are plain text. IDs follow the same naming rules as pack folders and must be unique across all entities. Names and array positions can change without breaking references.

| Field | Meaning |
|---|---|
| `version` | Integer 1 |
| `title`, `badge`, `description` | Page title and brand, overview badge and text in the About dialog |
| `currency`, `calendar`, `year` | Currency label, calendar label and integer reporting year |
| `regions` | At least one region with `id`, `name`, `subtitle`, `summary` and the fields below |
| `organizations` | Array of objects with `id`, `name` and a top-level `regionId`. May be empty |
| `people` | Array of objects with `id`, `name`, `role`, `bio`, `organizationId` and `history`. May be empty |

| Region field | Meaning |
|---|---|
| `children` | Array of districts with `id`, `name` and `point`. May be empty |
| `point` | Anchor for region labels and routes. Defaults to the first child's anchor. Required for a region with no children |
| `population` | Current population in units of 10,000 residents. For example, 29 means 290,000 residents |
| `gdp` | Two or more positive annual totals in units of 100 million currency units. Enter consecutive years in ascending order ending at `year`. For example, 95 means 9.5 billion |

Atlas calculates growth, rankings and per capita GDP. To hide statistics, set both `population` and `gdp` to `null` and omit `populationHistory`. Rankings include only regions with statistics.

## People and career routes

A person's `organizationId` identifies the current organization and home region. The directory groups people by organization in file order. The first two people in each region appear on its overview. Search covers every person, region and district.

This example uses existing demo region and organization IDs and a new person ID.

```json
{
  "id": "navigator01",
  "name": "Aster",
  "role": "Navigator",
  "bio": "Tracks tides between the islands.",
  "organizationId": "r3-survey",
  "history": [
    { "year": 129, "regionId": "r1", "label": "Tide observer" },
    { "year": 132, "regionId": "r3", "label": "Tide chart editor" }
  ]
}
```

Each history entry refers to a top-level region. Sort entries by start year. Entries in the same year retain their array order. Each stage ends at the next entry's year, with the last stage ending at the reporting year. Entries cannot start after the reporting year. An empty array shows the profile without a route.

Select an entry to visit its region. The map connects region anchors in sequence. These lines only illustrate the order of the recorded locations.

## Optional details

Omit a field to hide its corresponding section. Existing packs can continue to display a map without people or statistics.

| Object | Field | Format |
|---|---|---|
| Region | `populationHistory` | At least two positive annual population values in units of 10,000 residents. The last must match `population` |
| Region | `finance` | Nonnegative `revenue` and `spending` for the reporting year in units of 100 million |
| Region | `industries` | Array of `name` and `share` pairs. Percentages must add up to 100 |
| District | `population`, `gdp` | Current totals in the same units as the parent. Supplying both enables GDP per capita |
| District | `specialty` | Main industry |
| Organization | `mission` | Responsibilities |
| Person | `specialty` | Area of expertise |
| History entry | `organization` | Display name of the organization at that time, independent of the current organization ID |

Districts can be sorted by GDP, population or GDP per capita in descending order. Districts missing the selected measure appear last and remain selectable.

## Map files

All three files use the same extent. Logical x runs from 0 to 4000 to the right and y from 0 to 3000 downward. All points use this coordinate system. Leave a margin around the map for the default view centered near [2000, 1450]. The [import tool](import.md) can project and align boundaries and elevation data.

- `geometry.json` maps each region and district ID to an array of polygon rings. Each ring contains at least three [x, y] pairs and closes automatically. Multiple exterior rings represent islands. Reverse the winding of interior rings to make holes under the nonzero fill rule. For example, `{"r1":[[[400,500],[600,500],[500,700]]]}` defines one triangular region. IDs must match the metadata exactly.
- `map.jpg` is the terrain texture. A 2000 × 1500 JPEG works well.
- `z.png` is a 1001 × 751 height grid. Use opaque 8-bit grayscale. The renderer reads the red channel from 0 at the lowest elevation to 255 at the highest.

## Validation

Startup and builds check files, IDs, references, years, numeric ranges, coordinates and basic image headers. The first error includes its location. For example, `people[2].history[0].regionId` refers to the first event for the third person.

The pack validator does not check self-intersections, point containment, terrain alignment, full image decoding or factual accuracy. Atlas currently supports two levels of geography.
