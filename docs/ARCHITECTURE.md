# Architecture

How Wattscape is built. What it does and why is in [`PRD.md`](PRD.md); how we work is
in [`../AGENTS.md`](../AGENTS.md). Statements marked **provisional** are design
choices not yet proven by code or measurement; **unverified** marks facts about an
external system that we have not yet checked against the system itself.

## Stack

- **TypeScript** (strict) compiled and bundled by **Vite**; tests with **Vitest**,
  browser tests with **Playwright**; **ESLint** + **Prettier**. Same versions and
  configuration as Return of the Runners, to share habits.
  - TypeScript is held below 6.1: typescript-eslint 8.x supports TypeScript < 6.1.
    Dependabot ignores newer TypeScript until typescript-eslint supports it.
  - `@types/node` stays on the major version of the Node we run (22, `.nvmrc`).
- **No runtime dependency.** The scene is drawn by our own code into an RGBA pixel
  buffer (see § Rendering), so it renders identically in Node (tests) and in the
  browser.
- **Static site** on GitHub Pages. The browser talks to two keyless public APIs
  (§ Data sources) and nothing else.

## Module layout

Provisional; each folder lands with the backlog item that needs it.

| Path          | Role                                                                                       | Touches the DOM, clock or network? |
| ------------- | ------------------------------------------------------------------------------------------ | ---------------------------------- |
| `src/main.ts` | Boot: wires the clock, data, camera, renderer and UI                                       | yes                                |
| `src/clock/`  | The only reader of wall-clock time; time-lapse and fixed time (`?at=`) for demos and tests | clock                              |
| `src/geo/`    | Regions, offline position → area lookup, map projection                                    | no                                 |
| `src/data/`   | éCO2mix and Open-Meteo clients: URL building, strict parsers, refresh and staleness        | network (fetchers only)            |
| `src/sky/`    | Sun and moon position, moon phase, light keyframes                                         | no                                 |
| `src/map/`    | The baked map of France (land, sea, regions, relief, plant sites) and its grid             | no                                 |
| `src/scene/`  | The scene model (what a frame shows), the camera (zoom, pan, flights, drift), the tour     | no                                 |
| `src/world/`  | Seeded PRNG; placement of plants, towns, trees and landmarks                               | no                                 |
| `src/render/` | Themes (how a scene looks), palette, dithering, sprites drawn in code, `Surface`           | no (the canvas blit is in `ui/`)   |
| `src/i18n/`   | FR and EN catalogs (`fr.json`, `en.json`), language detection                              | no                                 |
| `src/ui/`     | Canvas blit and scaling, input (zoom, pan, keys), legend, captions, settings               | DOM                                |
| `tools/`      | Scripts run by hand: fixture recording, map baking, mockups, screenshots                   | files                              |
| `tests/`      | Unit tests, recorded API fixtures, frame-hash snapshots                                    | —                                  |

Everything outside `clock/`, `data/` fetchers and `ui/` is pure: same inputs, same
output. That is what makes frames reproducible (§ World generation).

## Data sources

Which sources we use, and under which licence, is decided in the register
[`SOURCES.md` § 1](SOURCES.md#1-data-register) (GO / NO-GO with a comment for each); only
**GO** sources appear here.

| Source                   | Endpoint                                                                              | Used for                                           | Refresh |
| ------------------------ | ------------------------------------------------------------------------------------- | -------------------------------------------------- | ------- |
| éCO2mix regional (DS-01) | `odre.opendatasoft.com/api/explore/v2.1/catalog/datasets/eco2mix-regional-tr/records` | regional mix, consumption, exchanges, load factors | 15 min  |
| éCO2mix national (DS-02) | same API, dataset `eco2mix-national-tr`                                               | national view                                      | 15 min  |
| Open-Meteo (DS-03)       | `api.open-meteo.com/v1/forecast?current=…`                                            | current weather                                    | 15 min  |

The time-lapse (B-014) reads DS-01 too, once, through the same dataset's
`exports/json` endpoint (§ Camera and controls).

The CSP's `connect-src` lists exactly `https://odre.opendatasoft.com` and
`https://api.open-meteo.com`. The map's sources (DS-04, DS-05, DS-11) and the plants'
(DS-07, DS-04) are read once, by hand, when the map is baked (§ Map); the browser
never calls them.

> 💡 **éCO2mix** is RTE's public view of the French grid: RTE runs the high-voltage
> network and publishes, every 15 minutes, how much each technology produces and how
> much is consumed, nationally and per region. **ODRÉ** (Open Data Réseaux Énergies)
> is the open-data portal that serves it through an API.

### éCO2mix: how a reading reaches the scene

Every 15 minutes, while the tab is visible, the browser asks ODRÉ for the latest
published step of the area (`src/data/eco2mix.ts`). Nothing else sits in between:
no backend, no key, no cookie.

```mermaid
sequenceDiagram
    autonumber
    participant RTE as RTE (telemetry)
    participant ODRE as ODRÉ API<br/>odre.opendatasoft.com
    participant App as Wattscape (browser)
    participant Scene as Scene

    RTE->>ODRE: publishes each 15-min step, ~1 h late (regional)<br/>~20 min late (national)
    Note over ODRE: one row per area and step,<br/>steps still to come have every figure null
    App->>ODRE: GET …/eco2mix-regional-tr/records<br/>where code_insee_region = "28" and consommation is not null<br/>order_by date_heure desc, limit 1
    alt answer ok (HTTP 200, ≤ 64 KB, within 30 s)
        ODRE-->>App: { results: [ one row ] }
        App->>App: strict parser: shape, area, 15-min UTC step,<br/>each figure finite, in range, right sign
        alt every figure valid
            App->>App: freshness against the clock:<br/>fresh, stale (> 3 h) or future (> 15 min ahead)
            App->>Scene: reading (MW per source, load factors,<br/>exchanges, pumping, batteries) + its time
        else one figure invalid
            App->>Scene: unavailable (reason)
        end
    else network error, timeout, HTTP error, too large, not JSON
        App->>Scene: unavailable (reason)
    else area changed or tab hidden meanwhile
        App->>App: aborted: dropped, not shown as an outage
    end
```

The plants ask for more (B-012, D-025): the latest step of **every region at once**
(`eco2mixRegionsUrl`: the 24 newest rows of the regional dataset, two steps' worth;
the regions published each step together when checked, at 09:45 and 01:00 UTC on
2026-11-12), so that each plant follows its own region's figures, whatever the view,
the national one included. `parseEco2mixRegions` keeps one step: the one with the
most valid regions, the newest among equals, so that a step still being published
region by region does not leave most regions out; a region whose row is missing or
invalid at that step is left out, so its plants are idle, while the others still
show theirs; two rows for one region in one step, or more than 24 rows, make the
whole answer unavailable. `src/ui/plant-feed.ts` asks every 15 minutes while the
page is visible, stops when it is hidden, drops an answer that lands after that,
keeps the last good step when a refresh fails (and redraws nothing then) and tries
again a minute later. The page says where the plants' figures come from and their
time: "relevé de 10:45", an older reading with its date, sample data, a reading later
than the time shown (`?at=`), or unavailable.

What one step says: the area's consumption is met by its own production, plus
what it imports, minus what its pumps and batteries draw. The sign of each field
is the one the API sends; the balance closes to a few MW (§ caveats below).

```mermaid
flowchart LR
    subgraph IN["Supply (MW)"]
        P["Production per source ≥ 0<br/>thermique · nucleaire · eolien<br/>solaire · hydraulique · bioenergies"]
        D["destockage_batterie ≥ 0"]
        E["ech_physiques<br/>positive = import, negative = export"]
    end
    subgraph OUT["Use (MW)"]
        C["consommation, positive"]
        S["pompage ≤ 0<br/>stockage_batterie ≤ 0"]
    end
    P --> B(("consommation =<br/>production + ech_physiques<br/>+ pompage + stockage_batterie<br/>+ destockage_batterie"))
    D --> B
    E --> B
    B --> C
    B -. "drawn by pumps and batteries<br/>(negative sign in the API)" .-> S
```

### éCO2mix: fields and caveats

Checked against the API itself on 2026-11-11: the datasets' field list and
descriptions (S-003, S-009), recorded answers committed in
`tests/fixtures/eco2mix/` (`tools/record-eco2mix.ts`), and every published step of
both datasets from 2026-09-01 to 2026-11-11 run through the parser
(`tools/check-eco2mix.ts`; the ~60 MB export it reads is not committed). The client is
`src/data/eco2mix.ts`; it asks for the latest row with a non-null `consommation`.

| API field (type as sent)                                                | Meaning                                                                   |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `date_heure` (text, `2026-11-11T07:45:00+00:00`)                        | Start of the 15-minute step, UTC                                          |
| `code_insee_region` (text) / `perimetre` (`"France"`)                   | The area of the row                                                       |
| `consommation` (number)                                                 | Consumption, MW                                                           |
| `thermique` (number, regional only)                                     | Fossil thermal, MW; nationally the scene sums `gaz` + `fioul` + `charbon` |
| `nucleaire`, `eolien`, `solaire`, `hydraulique`, `bioenergies` (number) | Production, MW                                                            |
| `ech_physiques` (number)                                                | Net physical exchanges, MW: **positive = import, negative = export**      |
| `pompage` (text regionally, number nationally)                          | Pumped-storage pumps, MW, **≤ 0**                                         |
| `stockage_batterie` / `destockage_batterie` (text regionally)           | Battery charge (≤ 0) and discharge (≥ 0), MW                              |
| `tch_*` (number or `null`, regional only)                               | **Load factor** per technology, %                                         |
| `tco_*` (number, regional only)                                         | Coverage rate (production / consumption, %); not used, it reaches 598 %   |

Caveats (provenance in brackets):

- **Sign of `ech_physiques`:** "exportateur si négatif, importateur si positif"
  (field description, S-003, S-009). The balance confirms it: consumption =
  production + `ech_physiques` + `pompage` + `stockage_batterie` +
  `destockage_batterie`, to a mean of 4 MW or less and a maximum of 21 MW in every
  region over 82 224 steps; with the opposite sign the error would be twice the
  exchange. Nationally the same balance holds to 10 MW on average, but 58 of 6 855
  steps are off by more than 100 MW (up to 3.2 GW, around midday on sunny days of
  September): unexplained, and not a sign issue (tools/check-eco2mix.ts,
  2026-11-11).
- **Numbers sent as text:** `pompage` and the battery columns regionally,
  `hydraulique_fil_eau_eclusee` nationally, are JSON strings such as `"-50"` (field
  types in S-003, S-009, and the fixtures). The parser accepts a plain integer or
  decimal string there.
- **Missing values:** the spec's "ND", "-" and "DC" markers (S-007) never appear in
  the API over the 10 weeks checked: every published step has every figure. A step
  not yet published has every figure `null` (recorded fixture
  `…-regional-empty-step`). A technology absent from a region is sent as **0 MW
  with a `null` load factor**: `nucleaire = 0` and `tch_nucleaire = null` in every
  step of Île-de-France, Bourgogne-Franche-Comté, Pays de la Loire, Bretagne and
  Provence-Alpes-Côte d'Azur. The scene therefore tells "no such plant" (load
  factor `null`) from "plant idle" (load factor 0). Any other `null`, string or
  out-of-range value makes the whole reading "unavailable", never 0.
- **Load factor above 100 %:** `tch_hydraulique` reaches 125 % and
  `tch_bioenergies` 114 % (2026-09-01 to 2026-11-11), presumably because the
  capacity reference lags new installations (not confirmed). The parser accepts
  0–200 %; the scene clamps (B-012).
- **No load factors nationally:** the national dataset has no `tch_*` column
  (S-009). The national view animates each plant by its own region's load factor
  instead (D-025), so it needs no installed capacities.
- **Delay:** at 08:48 UTC on 2026-11-11 the latest regional step was 07:45 UTC
  (63 min old) and the latest national one 08:30 UTC (18 min). The datasets keep
  about 10 weeks: from 2026-08-31 22:00 UTC that day (S-003, S-009). A reading is
  labelled stale after 3 hours (`STALE_AFTER_MS`, provisional); a step more than
  15 minutes ahead of the clock counts as unavailable. A request is given up after
  30 s, and an answer over 64 KB is rejected.
- **Revisions:** a published step can still change: Île-de-France at 07:45 UTC read
  7 757 MW at 08:48 and 7 758 MW at 08:54 (2026-11-11). Month M is replaced by
  consolidated data mid-M+1 (S-004). A recorded fixture is dated, never refreshed.
- The onshore/offshore wind split is national only (S-009). The battery columns,
  "not available" regionally in the file specification (S-007), are filled in the
  regional API (S-003).
- Corsica is not in the regional dataset (12 regions, S-003): Corsica gets the
  national view.
- **CORS:** answers carry `Access-Control-Allow-Origin: *`, so the browser can call
  the API directly (2026-11-11).
- **Rate limits:** answers carry `X-RateLimit-Dataset-Limit: 50000` per month and
  `X-RateLimit-Limit: 10000000` per day (2026-11-11, S-004). One viewer refreshing
  every 15 minutes makes about 3 000 calls a month; never poll faster, and stop when
  hidden.
- **Flaky connection from the cloud sessions:** about one connection in three to
  ODRÉ was reset through the session proxy on 2026-11-11; the recording tools
  retry. Whether browsers see this is unknown.

### Open-Meteo

Checked against the API itself on 2026-11-11: answers recorded at three landmarks in
`tests/fixtures/open-meteo/` (`tools/record-open-meteo.ts`), and the API's own list
of weather codes (S-010). The client is `src/data/open-meteo.ts`.

- **Query:** `current=temperature_2m,weather_code,cloud_cover,precipitation,snowfall,snow_depth,wind_speed_10m,wind_direction_10m,is_day`
  and `timeformat=unixtime`, at the position rounded to 0.1° (`roundPosition`; the
  URL prints exactly one decimal).
- **Answer:** `latitude`/`longitude` of the model's grid point, not the position
  asked (49.4, 1.1 → 49.4017, 1.0999; the Mont Blanc summit → a point at 2 308 m);
  `elevation`, the point's height in metres (12 at Rouen, 2 308 there, in the
  recorded answers; kept from -100 to 5 000 m, for the snow on the ground);
  `current_units`; `current` with `time` (seconds, UTC, start of a 15-minute
  interval: `interval` = 900) and one number per field. The parser checks each unit
  (°C, %, mm, cm, m, km/h, °, wmo code), so a change of unit cannot pass as a value,
  and rejects a grid point more than 0.5° away from the position asked.
- **Units and meaning** (S-010): `precipitation` (mm) and `snowfall` (cm) are sums
  over the preceding hour for hourly data; over which window for `current` (15
  minutes or an hour) is **unverified**, so no formula may rely on it yet;
  `snow_depth` is snow on the ground in **metres**;
  `cloud_cover` is total cover in %; `wind_direction_10m` is where the wind blows
  from; `is_day` is 1 in daylight at the grid point.
- **Errors:** `{"error": true, "reason": "…"}` with HTTP 400 for a bad query, 429
  when the daily quota is spent (recorded). The quota is per address: 10 000 calls a
  day (`X-RateLimit-Limit`, `X-RateLimit-Window: 86400`). The cloud sessions share
  their address and often get 429; a viewer's browser has its own.
- **CORS:** `Access-Control-Allow-Origin: *` (2026-11-11).
- **Freshness:** a reading is labelled stale after 1 hour (four missed refreshes,
  `WEATHER_STALE_AFTER_MS`, D-069); one more than 15 minutes ahead of the
  clock counts as unavailable. Requests share the éCO2mix client's rules
  (`src/data/fetch-json.ts`): 30 s timeout, size cap, abort.
- **How a reading reaches the scene** (B-018): `src/ui/weather-feed.ts` asks for
  the 12 regions' points (§ Privacy, D-063) and the 5 mountain ranges' (`MASSIFS`,
  Q-45), one call each, every 15 minutes while the tab is visible: 1 632 calls a
  day for a viewer watching all day, under the quota of 10 000. One call a point,
  and not one call for all seventeen, because the answer to a multi-point query has
  not been recorded yet (the cloud's quota was spent on 2026-11-18). A failed call
  keeps its point's last good reading; the failed calls alone are tried again after
  1 minute, then 2, 4, 8 and at most 15.
  The answers that land within a second of each other reach the scene together
  (one redraw), so a slow call, up to the 30 s timeout, holds back no other: in the
  cloud session of 2026-11-18, the last of the 12 answers took over 4 s.
  An answer that lands after the tab was hidden, or after its region's point
  changed (the viewer located, or picked an area by hand), is dropped. The scene
  (`Scene.weather`, `src/scene/weather.ts`) shows a fresh or stale reading, never
  one dated more than 15 minutes after the clock (`?at=` in the past, the
  time-lapse): the page note then says so. The note gives the oldest shown
  reading's time, so it never makes the weather look fresher than it is.
- **Weather override** (`?weather=clear|cloudy|fog|drizzle|rain|snow|storm`): the
  same weather on every region and range, for demos and screenshots, and no call
  at all; at sea level, so `?weather=snow` lays snow on all the land. Not
  a reading: its values are typed by hand in `src/scene/weather.ts` (a WMO code of
  the group, cloud cover 0 % clear and 100 % otherwise, a wind of 20 km/h from the
  west), and the page note says that it is imposed, not live.
- **Weather off** (B-030, D-072): the panel's switch, or `?weather=off` (or `on`),
  remembered in `localStorage` (the URL wins, then the remembered choice, then
  on; an imposed `?weather=rain` shows even over a remembered off). Off, the
  themes draw no clouds, shadows, rain, snowfall, fog or lightning
  (`Scene.weatherHidden`); the readings go on being fetched, for the snow on the
  ground, which stays. The page note says the weather is hidden, and, while snow
  lies, where it comes from and its time.
- **Weather codes:** the API sends a subset of WMO code table 4677 (S-010). One
  invalid field, or a code outside this table, makes the whole reading
  "unavailable" (D-010).

| WMO codes (S-010)                              | Group     |
| ---------------------------------------------- | --------- |
| 0 clear sky, 1 mainly clear                    | `clear`   |
| 2 partly cloudy, 3 overcast                    | `cloudy`  |
| 45 fog, 48 depositing rime fog                 | `fog`     |
| 51, 53, 55 drizzle; 56, 57 freezing drizzle    | `drizzle` |
| 61, 63, 65 rain; 66, 67 freezing rain          | `rain`    |
| 80, 81, 82 rain showers                        | `rain`    |
| 71, 73, 75 snowfall; 77 snow grains            | `snow`    |
| 85, 86 snow showers                            | `snow`    |
| 95, 97 thunderstorm; 96, 99 thunderstorm, hail | `storm`   |

## Privacy

- The browser's Geolocation API is called only when the user presses "Use my
  location" (no prompt on load).
- The position is used for: (1) the offline area lookup (§ Geolocation); (2) the
  weather query, **rounded to 0.1°** (about 10 km). It is never stored, logged,
  put in the URL or sent elsewhere. What is remembered in `localStorage` is the area
  code, the language, the theme, whether the panel is folded, and whether the
  weather, the wind (prototype) and the idle drift are on, nothing else.
- The scene takes one weather reading per region (D-063): at the viewer's rounded
  position for the region it lies in, at the regional prefecture
  (`referencePoint`), rounded too, for every other region and for every region
  once an area is picked by hand (`src/ui/weather-feed.ts`). The 5 mountain
  ranges' points are fixed (Q-45). The snow a region's reading lays depends on its
  point's height, never on where the point is, so the map does not show the
  viewer's position.
- The position is rounded to 0.1° as soon as it arrives (`src/ui/area-picker.ts`);
  the raw value is never kept.

### Geolocation

`src/geo/regions.ts` reads the region of the position's cell in the **fine grid of
the baked map** (1 km cells, § Map), offline. Only + and × turn a position into a
cell, so every engine picks the same one; a lookup decodes only the rows it reads
and keeps nothing. Outside France, a position within **22 km** (true distance) of
the centre of a French cell (`NEAR_FRANCE_KM`, 12 nautical miles, the breadth of
the territorial sea) takes the region of the nearest one: a beach or a boat off the
coast, GPS error, a town across a border (Geneva, Basel, Luxembourg, Monaco: the
measured list is in D-015); farther away it is abroad and gets the national view
(D-015).

Measured with `tools/check-regions.ts` against the full-precision official outlines
(IGN ADMIN EXPRESS COG, S-013), not the generalised ones the map is baked from
(2026-11-11):

- every prefecture (S-006) lies inside its own département and region, and in a
  cell of its region;
- **0.33 % of the mainland's area** maps to a neighbouring region (65 of 20 000
  random points), all within **0.55 km** of a regional border: the size of a cell.
  The nearest-prefecture rule it replaces (D-011) put 8.0 % of the area in the wrong
  region, Mont-Saint-Michel in Bretagne among them.

Corsica, and the sea within 22 km of it inside Corsica's bounding box, get the
national view (no regional data, S-003); Sardinia is abroad. The UI (`src/ui/area-picker.ts`)
offers the region list and a "Use my location" button; the URL setting `?area=`
(`src/ui/settings.ts`) wins over the remembered area, which wins over France. On
refusal, without the Geolocation API, or with no answer within 60 s (the prompt
may never call back), the viewer stays on the area they are on. Abroad or in
Corsica the view switches to France for the visit without overwriting the
remembered region. An answer that arrives after the viewer picked an area by hand
is dropped; the button can always be pressed again. Region
names are the official French names in every language (D-011).

### Debug page

`debug.html` (linked from the credits as "Live data", public by D-013) lists every live figure the
scene uses (B-007): each éCO2mix and Open-Meteo field under its API name, the
dataset or the rounded point it comes from, the time it describes, its age and
freshness ("up to date", "stale", or "dated in the future", whose figures are then
not shown), and the sun and moon computed for now. A failed source shows its
reason ("timeout", "HTTP 429", …), never a value. It reads the area like the main
page (`?area=`, then the remembered choice, then France), without ever writing
it, and takes the weather and
the sun at the region's reference point, rounded to 0.1°: the viewer's position is
not kept between pages. The national view has no reference point, so it shows no
weather and no sun. Data is fetched again every 15 minutes while the page is
visible, and not at all while it is hidden. Changing the area, pressing Refresh or
hiding the page cancels the load in flight; a late answer from it is dropped. The listing itself is a pure function
(`src/ui/live-figures.ts`), tested on the recorded fixtures.

## Map

The map is **baked by hand** by `tools/bake-map.ts` from three GO sources (§ Data
sources: DS-04, DS-05, DS-11) into a committed file, `src/map/france.ts` (about
125 KB, ASSETS entry); `tools/preview-map.ts` draws it as a flat PNG to check a
bake. The browser never downloads map data: the CSP is unchanged.

- **Projection:** equirectangular, longitude scaled by cos 46.5° (computed by a
  Taylor series, `cosDeg`), 111.2 km per degree of latitude. A cell is true to scale
  north–south; east–west it is 9 % too wide in the north (51° N) and 9 % too narrow
  in Corsica (41.3° N), as cos(latitude)/cos 46.5° says; the 2:1 tiles of § Art direction come on top. A Lambert-93
  projection could replace it without touching the renderer.
- **Grid** (`src/map/grid.ts`): north-west corner 51.2° N, 5.4° W; 1 152 × 1 104 cells
  of 1 km (the **fine grid**), grouped 4 × 4 into 288 × 276 cells of 4 km (the
  **coarse grid**). It covers mainland France and Corsica with a margin.
- **Fine grid:** the region at the centre of each cell, foreign land, or sea. The
  region lookup (§ Geolocation) reads only the regions; the close view draws land
  and sea from it. Baked from the generalised outlines of ADMIN EXPRESS COG CARTO,
  read from IGN's WFS (S-013), and Natural Earth's countries (S-015) for foreign land.
- **Coarse grid:** sea, foreign land, or a region. A cell is land when at least 8 of
  its 16 fine cells are land (French, or a neighbouring country in Natural Earth's
  1:10m countries, S-015); it is French when French cells outnumber foreign ones,
  and then takes the region holding most of them (ties go to the lowest region
  code).
- **Relief:** each French coarse cell gets an elevation class (0 to 15, lower bounds
  0, 50, 100, 200, 300, 400, 600, 800, 1 000, 1 300, 1 600, 2 000, 2 400, 2 800,
  3 200, 3 600 m) from the **mean** of 64 altitudes sampled every 500 m from IGN BD
  ALTI through IGN's WMS (raw 32-bit floats, S-014). BD ALTI covers France only
  (−99 999 elsewhere): sea and foreign land are class 0. The highest cell (class 14,
  3 349 m) is on the French side of the Mont Blanc massif; the summit's own cell is
  mostly Italian, so it is foreign land.
- **1 km relief** (D-018, D-021): each French fine cell gets an elevation class, on
  the same 16 classes, from the mean of its 4 samples (the same 500 m samples as the
  4 km relief); sea and foreign land are class 0. It lives in its own file,
  `src/map/relief.ts` (232 KB, 86 KB compressed), which the browser loads, as a
  separate chunk from the site itself, only when the camera comes close or the
  viewer has a region; decoded, the 1 km layer takes about 5 MB (its rivers
  included) and 70 ms in Node, once.
  Its 4 × 4 means agree with the 4 km relief within 2 classes (tests).
- **Encoding:** one line per grid row: run-length encoded values (`a12c40` = 12 cells
  of value 0, then 40 of value 2) for the kinds and the 1 km relief, one hexadecimal
  digit per cell for the 4 km relief. The decoder throws on a malformed row; the
  tests decode the committed files.
- **Re-baking:** the regions come from the WFS layer `LATEST`, the countries from a
  pinned commit of Natural Earth; the date of the bake and the WFS time stamp are
  written in the file's header. Region borders have not changed since 2016, so a
  re-bake should only move a few cells (a second bake the same day gave identical
  grids). The day of the bake (`MAP_BAKED_ON`) is shown in the credits, as Licence
  Ouverte asks for the date of the data.
- Real places (plants, landmarks, towns) are stored as latitude/longitude and
  projected the same way.
- **Plant sites** (B-012, D-024): `tools/bake-plants.ts` bakes `src/map/plants.ts`
  (308 sites, 26 KB) from the national registry of installations at 31/12/2024
  (DS-07, S-016). A site is the units of one technology in one commune. For the
  **major sources**, every unit in service of 10 MW or more: per region, every
  nuclear site and the largest hydro and thermal ones (at most 8; at least 50 MW
  for hydro, 100 MW for thermal). For the **diffuse sources** (B-017, D-041), every
  unit in service on land, of any size: a region shows one site per 250 MW of its
  wind, per 250 MW of its solar and per 50 MW of its bioenergy capacity (rounded,
  one at least), at the communes that hold the most, so the map tells where each is
  harvested: 27 wind sites in Hauts-de-France (6 858 MW) and 1 in
  Provence-Alpes-Côte d'Azur (96 MW); 19 solar sites in Nouvelle-Aquitaine
  (4 873 MW) and 1 in Normandie (289 MW). In all, 95 wind sites on land for
  the 23 570 MW of the 12 regions, 78 solar ones for 19 617 MW and 50 bioenergy
  ones for 2 545 MW (`DIFFUSE_MW`); the sites themselves hold 5 341, 3 469 and
  1 354 MW of them. The registry has no coordinates (PRD Q-15). Each site stands, in this
  order (B-017, D-036): at the nearest BD TOPO zone « Centrale électrique » within
  15 km of its town hall whose name holds its plant's name, read in the units'
  `nominstallation` (« … CENTRALE HYDRAULIQUE DE BATHIE (LA)-7 » → « Centrale
  Électrique de la Bâthie »; a zone with no `nature_detaillee` is taken unless its
  name tells another technology; not for wind and solar, whose names are too
  common); else at the centre of the largest zone of its kind in its commune (by
  `nature_detaillee`, DS-13, S-018); else, for hydro, at the nearest named BD TOPO
  dam within 15 km that holds its plant's name (« Barrage du Chastang »); else at
  the chef-lieu of its commune (IGN, DS-04, S-013). Each is moved onto the nearest
  1 km cell of its region within 5 km when it falls on the sea or across a border
  (D-032); a place with no such cell gives way to the next in the order. On the second
  bake of 2026-11-13: 204 sites by BD TOPO, all 18 nuclear ones, 1 to 5 km from their
  town hall; 101 at their town hall, mostly biomass (46) and wind (32) farms, and
  among them 14 hydro, thermal and biomass plants of 100 MW or more that BD TOPO does
  not name (PRD Q-23). The known weak points are in `docs/PLANTS.md` (D-037). The
  offshore wind farms in service (Fécamp, Saint-Nazaire, Saint-Brieuc; G-007) are the registry's units that share a farm's
  name, at the centre of its BD TOPO turbines at sea (`OFFSHORE_FARMS`), driven by
  the region where they land. Left out: Corsica and overseas, not in the regional
  éCO2mix; Faraman's floating turbines (25 MW), not yet in BD TOPO. A site with no
  place on its region (a commune IGN no longer lists, a chef-lieu 5 km or more out
  of the region) is left out, and for a diffuse source gives way to the region's
  next commune; none on this bake. A nuclear site draws cooling towers if it is in the list of
  `tools/bake-plants-rules.ts` (11 sites, from general knowledge, confirmed by Guillaume, D-027). In 2026-11 the
  registry counts 18 nuclear sites, 61 370 MW, as the tests check.
- **Rivers** (B-023, D-039): `tools/bake-rivers.ts` bakes the named watercourses
  of BD TOPO's layer `cours_d_eau` (DS-13, S-018) as lines, each projected, thinned
  to 0.3 km (Douglas–Peucker) and rounded to 0.1 km. BD TOPO gives a long river as
  several watercourses (« la Loire », « Fleuve la Loire »): those of one name that
  touch are joined. A river's **reach** is the number of 1 km cells it crosses,
  close to its length; of its lines, only those that cross a cell no longer line
  crosses are kept, which drops the side arms within a kilometre of the main
  course. Kept: the rivers of reach 100 or more, canals and aqueducts left out (by
  their name). On the bake of 2026-11-13: 647 watercourses read, 92 rivers kept
  (14 canals and aqueducts and 2 unnamed watercourses left out), 3.5 million points
  thinned to 15 228. The 17 **great rivers**, of reach 300 or more (the Loire,
  1 106, to the Durance, 309), are in `src/map/rivers.ts` (40 KB, 16 KB
  compressed), in the main bundle; the 75 others in `src/map/rivers-fine.ts`
  (64 KB, 25 KB compressed), a separate chunk loaded with the 1 km relief. Each
  layer marks the cells its rivers cross (`src/map/river-lines.ts`: Bresenham's
  line between the cells of a line's points, integers only), on French land only:
  the great rivers on the 4 km layer (2 004 cells), all of them on the 1 km layer
  (18 702 cells). The theme draws a river cell in the shallow sea's colour, over
  the ground and through the towns (never over a chef-lieu's cell, whose lamp always
  shows), at least a pixel wide so that it shows on the national view; where cells
  share a pixel, a town shows over the water beside it. With the rivers, two runs of
  `tools/perf.ts frames` (2026-11-13) gave 17 to 21 ms at p95 for the flight and 18
  to 22 ms for the wheel zoom, inside the budget of § Performance; the steady
  views are unchanged. A river is scenery: no figure drives it.
- **Ranges of consumption** (B-014): `tools/bake-consumption.ts` bakes
  `src/map/consumption.ts`, each region's 5th and 95th percentiles of
  `consommation` over twelve months (2025-09-01 to 2026-09-01), from RTE's
  consolidated and definitive regional éCO2mix (DS-12, S-017), which ODRÉ computes
  in one request. Percentiles, not the minimum and maximum: the data holds a few
  absurd steps (Île-de-France at 0 MW, Centre-Val de Loire at 12 354 MW, four times
  its usual peak), which they ignore. Re-baked once a year, when RTE publishes a new
  year as definitive.

## World generation

- `src/world/prng.ts`: a small seeded PRNG (e.g. mulberry32), seeded per map cell
  from (global seed, cell x, cell y), so any part of the world can be generated alone
  and always identically.
- Placement decides **what** is where (trees, houses, wind turbines, solar fields)
  with integer and rational arithmetic only; transcendental functions are allowed
  for **how** things move (a turbine's angle), never for placement.
- Diffuse sources (wind, solar, bioenergy) are placed with a number of sites per
  region proportional to its installed capacity per technology, at the communes
  that hold the most of it (DS-07, baked; § Map, "Plant sites", D-041): real places,
  so no draw of the PRNG is needed.

## Data-to-scene mapping

The acceptance criterion for the scene (AGENTS.md § Faithfulness). Every row names
its figure and its formula. Each plant is driven by its **activity**, the load
factor of its technology in its own region, `tch_* / 100` clamped to 0–1 (the API
sends up to 125 %), from the latest step of every region (D-025;
`src/scene/scene.ts`, `src/render/art/plants.ts`). **Provisional** (D-026): tuned on
the two recorded steps of 2026-11-12 (`tests/fixtures/eco2mix/2026-11-12-all-regions*`:
nuclear 50–97 %, wind 2–44 %, solar 0 at night and up to 18 % that morning), to be
checked against real screens.

| On screen                           | Figure            | Formula (provisional)                                                            |
| ----------------------------------- | ----------------- | -------------------------------------------------------------------------------- |
| Steam puffs over cooling towers     | `tch_nucleaire`   | height 3 + 9·a px, a puff every 3 / (0.4 + 0.6·a) s per tower; none at 0         |
| Nuclear plants without towers       | `tch_nucleaire`   | dome beacon: 0.25 + 0.5·a blinks/s (B-038); lit windows at night, round(3·a)/3   |
| Wind turbine rotors                 | `tch_eolien`      | 0.5·a turn a second (blades pass at 1.5·a Hz); 1–3 turbines by MW, 5 at sea      |
| Solar fields                        | `tch_solaire`     | glints on a·33 % of the panel cells, a new draw every 0.5 s (so none at night)   |
| Dams                                | `tch_hydraulique` | ceil(3·a) streams of water falling down the face                                 |
| Thermal plant chimneys              | `tch_thermique`   | smoke 2 + 7·a px high, a puff every 3 / (0.3 + 0.7·a) s                          |
| Bioenergy plants                    | `tch_bioenergies` | a small smoke, 2 + 4·a px high; its window lit at night when a ≥ 0.5             |
| Town windows lit; power lines later | `consommation`    | l = (c − p5) / (p95 − p5), clamped 0–1; lamps on 4 + 12·l of 16 town pixels      |
| Legend: stacked bar and figures     | MW per source     | shares; France: the 12 regions summed; `ech_physiques` > 0 import, < 0 export    |
| Clouds and their shadows            | `cloud_cover`     | a cloud per 38 km lattice point with chance min(0.75, 0.95·cover); dim if > 70 % |
| Rain, drizzle, snow, fog, lightning | `weather_code`    | its group (§ Open-Meteo): streaks, flakes, banks on low ground, a bolt every 6 s |
| Clouds drifting                     | `wind_*_10m`      | mean wind of the readings shown, in 5 km/h steps; the clouds move with it        |
| Neon: a plant's outline brightness  | `tch_*` (a)       | its source's colour × (0.35 + 0.65·a); 0.35 with no figure: dim, never dark      |

The three themes draw these rows from the same figures with the same formulas; the
modern one (`src/render/art/modern-plants.ts`) draws a puff as a soft spot trailing
two fainter ones, and the blades of a farm that does not turn stand still, one up.

A missing figure shows the element **idle**: no motion, no glow, never a guessed
value (in the neon theme its outline stays dim, as at rest). That is a region without a reading (not loaded, unavailable, late for the
newest step), a reading dated more than 15 minutes in the future, or a technology
éCO2mix gives no load factor for (`null`). The page note says why ("données
indisponibles"); each plant's caption (B-020) says it too. A stale reading (over
3 hours) still drives the plants and is labelled as stale.

The **legend** (B-019, `src/ui/legend.ts`) shows the step the plants show, for the
area in view (the tour's while it runs): each source's MW as éCO2mix gives it and
its share of the six together, the consumption, and `ech_physiques` as an import
(> 0) or an export (< 0), with the reading's time, « ancien » past 3 hours, and an
« exemple » or « accéléré » label for a sample or the time-lapse. France has no row
of its own in that request (D-025): its legend is the **sum of the 12 regions** (D-085),
shown only when all 12 published the step, never a partial sum, and says so. The
sum agrees with the national row (DS-02) within 37 MW per field at the 8 steps
checked on 2026-11-22 (S-029; so the national row leaves Corsica out too). Without a figure (loading,
unavailable, a step after the time shown, a region left out of the step) it shows
none, and says why. It fades away after 8 s without a move of the mouse or a key,
`H` hides or shows it, and the screensaver mode leaves it out (PRD § 4.8). A button
folds it to its title, bar and source, as the viewer chose last, else folded on a
phone (Guillaume, 2026-11-22); the pointer goes through the rest of it to the map.

### Prototype: lines, borders and wind (2026-12-29, not on `main`)

After [380kv.eu](https://fr.380kv.eu/) (S-030), three layers behind `?proto=lines`,
`borders`, `wind` or `all`, drawn by the modern theme only (`src/scene/grid-overlay.ts`,
`src/render/modern-theme.ts`); without `?proto=` nothing changes, frames included.

| On screen                  | Figure                          | Formula (provisional)                                                        |
| -------------------------- | ------------------------------- | ---------------------------------------------------------------------------- |
| 400 kV lines on the ground | none: BD TOPO, baked (S-032)    | drawn still, dark by day, pale at night; they claim no figure                |
| The lines' glow, breathing | `consommation` of the region    | l as the towns' lamps; (0.35 + 0.6·l) at its peak, every 6 − 3.5·l s         |
| Dots crossing a border     | `ech_comm_*` (DS-02, S-033)     | ceil(\|MW\| / 750) dots, at most 6, none under 50; out = export, in = import |
| Streaks over a region      | `wind_*_10m` of its own reading | a streak per 20 km of its land, 0.15 km/s per km/h, none under 2 km/h        |

- RTE's datasets on ODRÉ no longer carry the lines' geometry (S-031); BD TOPO does.
- A border's balance is **commercial**, and shown at each of its crossings
  (`src/map/interconnections.ts`: where a baked 400 kV line ends within 4 km of
  foreign land), not split between them: éCO2mix gives no figure per line. Great
  Britain's point, in the Strait of Dover, is provisional.
- The glow breathes in place, with no direction: éCO2mix gives no flow per line. A
  region without a consumption figure has no glow.
- The wind has its own switch, apart from the weather's (Guillaume, 2026-12-30): in
  the panel with `?proto=wind` under the modern theme, or `?wind=off` (or `on`),
  remembered in `localStorage` (the URL wins). With the weather hidden and the wind
  shown, the page note keeps the readings' source and time.
- The wind is the region's own reading, never interpolated between regions; the
  sea and Corsica show none.
- Cost, measured with `tools/perf.ts frames --theme modern --query weather=clear[&proto=all]`
  in Chromium, the two runs one after the other on 2026-12-29: France still by day
  60 → 109 ms/s (p95 1.0 → 8.6 ms), Normandie at night 46 → 106 ms/s; the motion
  redraws the whole frame ten times a second. Over the steady-state budget: to
  bring down later (B-044, Guillaume, 2026-12-30). With the glow, France still by day
  on 2026-12-30, 5 s twice each: 61–62 ms/s without the layers, 99–114 with the
  lines alone, 108–114 with all, 87–100 with all but the wind.

## Sky, light and weather

- **Sun** (`src/sky/sun.ts`): NOAA's solar position algorithm (S-008) gives the
  apparent elevation (with NOAA's refraction fit), the geometric elevation and the
  azimuth for a place and instant. Checked against Astronomy Engine (S-012) at 5
  landmarks × 4 dates (equinoxes, solstices 2026) × 12 hours: azimuth and, with the
  sun up, elevation agree within 0.01°. Below the horizon the two differ by up to
  0.55°, only because their refraction conventions differ there; twilight
  thresholds use the geometric elevation, which refraction does not touch. It is
  also checked against a transcription of NOAA's own code (S-008) on 20,000 random
  instants and places: the two agree within 10⁻⁹° (D-012).
- **Moon** (`src/sky/moon.ts`): phase from the mean synodic month (29.530588861
  days) since Meeus's mean new moon of 2000-01-06. Against every quarter of
  2026–2030 from S-012, the worst gap is 0.8 day, within the 1-day target; the lit
  fraction follows from the phase. Position in the sky: simplified ephemeris, later
  (provisional).
- **Determinism:** both use `Math.sin` and friends. That is allowed because the sky
  only animates the scene (light, sky colour, the moon's drawing); it never decides
  what the world contains (§ World generation).
- **Light keyframes** (`src/sky/light.ts`) by geometric solar elevation: night
  (< −12°), blue hour (−12° to −4°), golden hour (−4° to 6°), day (≥ 6°). The sky
  gradient, zenith to horizon, has its own keyframes (−12°: skyNight to skyNight;
  −4°: skyNight to skyBlueHour; 0°: skyBlueHour to skyGolden; 6°: skyDay), each end
  dithered from one keyframe's colour to the next, so the sky never jumps. Emissive
  pixels show once the sun is below the horizon (< 0°), when the land is a full step
  dark. The land's **darkness** is counted in palette steps
  (`DARKER`, § Art direction), linear between keyframes: 0 at 6° and above, 1 at
  0°, 1.5 at −4°, 2 at −12° and below (provisional: 2 steps keep the land readable
  at night). A fractional step is drawn by dithering between the two whole steps,
  so the land stays in palette. A `NaN` elevation, or a `NaN` darkness, reads as
  night.
- **Weather layers** (B-018, direction A, D-064; its values confirmed, D-069):
  clouds float over the map with their shadows on the ground; rain, snow, fog
  banks and lightning over them. The same shapes in both themes; pixel art draws
  them in palette colours and dithers, the modern theme blends them smooth.
  - **Weather grid** (`weatherGrid`, `src/scene/clouds.ts`): each 4 km cell takes
    the reading of its region; a sea cell, the nearest region's within 10 cells
    (40 km) of the coast; abroad, the open sea and Corsica (no reading of its own:
    éCO2mix and the weather points cover the 12 mainland regions) take none. Cover
    and fog are blurred over 4 cells, so a region's sky fades into the next instead
    of ending at its border.
  - **Clouds** (`cloudsOver`): puffs on a lattice of 38 km (wider when zoomed out,
    so they stay a few pixels across: × the level of 1, 1.5, 2, 3, 4, 6 nearest
    0.9 / scale, 3 on the national view; a few levels only, so the clouds stay put
    on the ground while the camera zooms, and change at a level's edge), each lattice point
    forming a cloud with chance min(0.75, 0.95 · cover), a second one past 50 % of
    cover; never all the sky (`MAX_CHANCE` 0.75), so the map shows through even
    overcast. A cloud is 4 to 6 round lobes, their size by an integer hash and the
    cover. The lattice drifts with the **mean wind** of the readings shown (each
    reading blowing to the nearest of 8 compass points, the mean rounded to 5
    km/h), so every cloud moves together, a cell a minute at most (the scene's
    time is taken by the minute, `CLOUD_STEP_MS`). The cloud's look by its group:
    white when fair, grey for rain, drizzle and snow, dark for a storm. A cloud
    lets the map show through (Q-43, D-065): 75 % opaque at its heart in the
    modern theme; in pixel art, a quarter of its body's pixels left out on a
    pattern anchored to the ground, its rims whole.
  - **Shadow:** each cloud's shape, cast 3 to 10 pixels to the south-east (with the
    light from the north-west, § Art direction), darker by one palette step (pixel
    art) or a dark blend (modern). An overcast sky (cover over 70 %) dims the land a
    little more, a storm twice as much.
  - **Fog** (`fogAt`): only when a region's reading is `fog`, only on land, and more
    on low ground (the 4 km relief's class), in banks about 40 km by 16; none on
    the mountains nor at sea.
  - **Rain, drizzle, snow:** short slanted streaks and slow flakes, by an integer
    hash of their lane and row, between the clouds only (under one, the rain is
    hidden); denser in a storm than in rain, sparser in drizzle; a streak stops at
    the border of a region without rain.
  - **Lightning:** in a storm, a bolt every 6 s for 0.3 s, from the middle of the
    lowest row of one of the storm clouds on the view down to the ground.
  - Town lamps, plants and landmarks are never hidden by the weather, so the
    figures they show stay on screen: the lamps shine through the clouds, the
    shadows and the fog (in the modern theme, as much as they glow), and the plants
    and landmarks stand over them, as they were drawn without it.
  - A frame animates for the weather only when something falls on its view.
  - A region without a reading (not loaded, unavailable, ahead of the clock) draws
    no weather at all, never a guessed sky; the page note says why (§ Open-Meteo).
  - **Determinism:** where a cloud, a drop or a fog bank stands is decided by
    integer hashes and + − × / only, the wind's drift included (the 8 compass
    points' steps are exact, no sine), so Node and Chromium draw the same clouds.
- **Seasons** (B-022, D-008; pixel art's direction B, D-067): `src/scene/season.ts`.
  - **Keyframes:** each season at its fullest on the 15th of January, April, July
    and October (UTC date of the clock). Between two keyframes, the land turns
    over 42 days centred on their middle (1 March, 30 May, 30 August, 30 November),
    a share from 0 to 1 kept to steps of 1/32, so it is redrawn about once a day
    at most. In a leap year the keyframes from March on fall a day earlier.
  - **Patches:** a point of the map turns once the share passes its own threshold,
    a smooth noise over about 60 km flattened by its own quantiles (`turnAt`): the
    change spreads across the map by patches at an even pace, never on one day for
    all. Pixel art picks one season per cell; the
    modern theme blends the two across a soft edge (`turnedAt`).
  - **Pixel art:** the three green bands below the rock (below 300 m, 300 to
    800 m, 800 to 1 300 m) take the season's colours: dull, grass, forest in
    winter; fresh, meadow, grass in spring; meadow, grass, forest in summer; the
    same in autumn. And each season scatters its marks, one ground pixel in a few
    by a hash anchored to the ground (`SEASON_DOTS`): frost in winter, blossom in
    spring, ripe crops in summer, ploughed soil and gold and rust leaves in autumn;
    only in France or the region in focus, never on the veiled land around.
  - **Modern theme:** one tint ramp by altitude per season (`MODERN_SEASON_TINTS`):
    grey-green in winter, fresh in spring, the summer's as before, russet in
    autumn; the rock and the snow above 1 300 m alike in all.
  - **Confirmed** (D-069): the dates, the colours and the marks' density, to look
    at again on the deployed build. Vineyards, crops and lavender with their own
    calendar wait, as Growth G-019.
- **Snow on the ground** (B-022, D-068): `src/scene/snow.ts`, from the readings'
  `snow_depth` (any snow reported, 0.005 m and up) and their point's `elevation`.
  - **Five more weather points**, in the mountain ranges (`MASSIFS`, on 0.1°): the
    Alps (45.5, 6.6; 1 676 m), the Pyrenees (42.8, 0.0; 1 445 m), the Massif
    central (45.2, 2.8; 1 228 m), the Jura (46.5, 6.1; 1 081 m) and the Vosges
    (48.1, 7.0; 986 m), heights by the API (asked 2026-11-20, S-027). The
    prefectures, in the plains, see snow a few days a year; the ranges hold it
    all winter.
  - **Inferred, and said so:** a region's point under snow lays snow on its
    region's land at its height or above; a range's point, on the land at its
    height or above that its ground reaches without coming down below it (a
    breadth-first search from the point, so the Pyrenees do not take the Alps'
    snow), French land only, across regions. The search starts at the point's
    cell; only if that cell's mean is lower than the point, at the cells within
    8 km that are high enough. "At its height" is by elevation
    class. The page note says the snow is inferred whenever a reading reports
    some (`weatherSnowInferred`), while the panel is open: folded, the note keeps
    to the sources and their time (B-039, `src/ui/weather-note.ts`).
  - **Drawn:** pixel art paints the cell in the peaks' white (`snow`), shaded and
    veiled as the land; the modern theme blends the land's tint to the peaks'
    white, with a soft edge over 3 × 3 cells (`softSnow`), never abroad. Over the season's colours; the
    permanent snow above 2 400 m stays.
  - **Cost:** the cover is worked out once per set of readings and layer: 0.6 to
    0.7 ms on the 4 km layer and about 5 ms on the 1 km one with snow on every
    range and a region (Node, 2026-11-20); `?weather=snow`, all the land under
    snow, takes about 60 ms once on the 1 km layer.
  - **Confirmed** (D-069): the points, the rule by elevation class, and the white.
  - **Determinism:** where a patch turns and where a mark falls is decided by
    integer hashes and + − × / only; the date by `Date.UTC`, which is exact.

## Art direction

Direction A, the isometric map (drawn north up, D-017), was chosen by Guillaume on 2026-11-11 (PRD Q-1). The
palette, the night and the dusk below were validated with the mockups of B-010
(D-019); the 1 km terrain was confirmed (D-023); the zoom and the level of detail
(D-020, D-021) and the plants' sprites (B-012, D-026) are **proposed** until Guillaume
validates them on the deployed build.

- **Projection:** 2:1 tiles (a tile is twice as wide as it is tall), north up, the
  map seen from the south (D-017); light from the north-west, no perspective.
- **Resolution:** the scene is drawn at low resolution into a pixel buffer, then
  scaled by an **integer** factor to the screen (nearest-neighbour): about 270
  buffer pixels on the window's shorter side, so a factor of 3 to 6 on common
  screens (`bufferSize`, `src/ui/controls.ts`; 480 × 270 on a 1080p screen).
- **Zoom (D-020):** the scale, in buffer pixels per kilometre, is continuous, from
  0.15 to 8. A cell spans the pixels between floor(edge × scale) of its two edges, so
  every pixel stays one palette colour and tiles differ by at most a pixel while the
  zoom moves. A cell narrower or flatter than a pixel draws only what still shows:
  its town and a rising relief (the next cell covers its ground), so the work
  follows the pixels and no town drops out at any zoom (tested). The camera is rounded to whole pixels and
  every pattern (dithering, lamps, crossfade) is anchored to the ground, so a pan
  moves the picture by whole pixels, without a shimmer, even at dusk (tested).
- **Level of detail (D-021):** the 4 km layer below 0.5 pixel per km (France), the
  1 km layer from 0.7 (every region, as the app frames it on a landscape screen), and
  in between a crossfade by ordered dithering (`detail`, 0–16), which also eases in
  over half a second when the 1 km relief arrives while the camera is already close.
- **Palette** (`src/render/palette.ts`, validated, D-019): 33 fixed colours:
  muted land, sea blues, a sky ramp, a lamp yellow, three cloud greys (B-018), six
  colours of the seasons (B-022), and **one signature colour per
  source**, also used in the legend. Each colour names the palette colour it
  becomes one step darker (`DARKER`): land darkens towards the sea's blues, as under
  moonlight, and never into a source's colour, so that colour keeps its meaning at
  night. The test card (`tools/preview-palette.ts`,
  `docs/screenshots/step-2-test-card.png`) shows them all.

  | Group   | Colours (hex)                                                                                                                               |
  | ------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
  | Sea     | seaDeep `1b2a4a`, sea `24406a`, seaShallow `2f5d8a`, foam `9fc0d2`                                                                          |
  | Land    | forest `2f4a35`, grass `557545`, meadow `86985c`, field `b8a263`, sand `dcca9c`, soil `6e523a`, rock `8b8680`, snow `eef0ee`, roof `a44f3d` |
  | Sky     | skyNight `0e1122`, skyBlueHour `333466`, skyGolden `e39a6a`, skyDay `9cc6e2`                                                                |
  | Emitted | lamp `ffdc73`                                                                                                                               |
  | Clouds  | cloud `c9cdd3`, cloudDark `757b88`, cloudStorm `4e5260`                                                                                     |
  | Seasons | dull `747755`, frost `c8d2d0`, fresh `8cb052`, blossom `e8c0cc`, leafGold `c99a3c`, leafRust `9e5630`                                       |

  | Source    | Signature colour    | Why                           |
  | --------- | ------------------- | ----------------------------- |
  | Nuclear   | yellow `f2c14e`     | the usual colour in grid maps |
  | Hydro     | blue `3f8fd8`       | water                         |
  | Wind      | teal `82d8c6`       | air                           |
  | Solar     | orange `f08622`     | sun                           |
  | Thermal   | brown-grey `8c7666` | smoke, fossil                 |
  | Bioenergy | green `6fb04a`      | biomass                       |

- **Shapes:** flat colours, a 1-pixel darker edge instead of black outlines, no
  anti-aliasing; gradients (sky, fog, water depth) only by 4×4 ordered (Bayer)
  dithering between two palette colours (`src/render/dither.ts`): 17 mix levels,
  and over any 4×4 block exactly `level` pixels take the second colour.
- **Night:** the scene is drawn with the day palette, darkened by the light tint,
  then emissive pixels (windows, beacons, illuminated landmarks, lit plumes) are
  drawn on top, untinted.
- **Sprites** are drawn in code (`src/render/art/`), from simple primitives (spans,
  rectangles, polygons, small pixel maps written as strings) and seeded noise; no
  image files (ASSETS.md).
- **Plants** (B-012, `src/render/art/plants.ts`): one sprite per source, in the
  palette with the source's signature colour as an accent, 6 to 15 pixels wide, its
  foot on its cell's top face and drawn with the terrain, at the end of its row, so
  the relief in front hides it. Nuclear: two cooling towers and the reactor's dome,
  or, without towers, the dome and the turbine hall; wind: one to three turbines;
  solar: a field of panels; hydro: a dam; thermal: a hall and its chimney;
  bioenergy: a shed with a small chimney. Full sprites from 0.7 pixel per km; below,
  on the national view, a 3-pixel marker of the source's colour for the sites of
  1 000 MW or more (the nuclear sites and the largest dams), the towers' steam
  still rising. A nuclear site without towers has no steam to show: a beacon on its
  dome, in the source's colour by day and a lamp at night, blinks while it works
  (full sprites only; B-038). Between 0.7 and 1.2 only the major sites of 50 MW or more show; a
  diffuse site on land shows from 0.7 whatever its size, their number telling the
  region's capacity (D-041). Two
  plants closer than 8 pixels across or 4 down would overlap: the smaller one is
  left out. Their motion is drawn on top (§ Rendering and loop).
- **Motion:** slow and sparse; nothing blinks faster than about 2 Hz; with
  `prefers-reduced-motion`, no camera drift and half-speed animation.

### Scene and themes (B-010, B-011)

The scene model (`src/scene/scene.ts`) says what a frame shows: its size, the
camera, the light, the region in focus, the terrain layers, the level of detail and
the towns. A **theme** (`src/render/theme.ts`) turns it into pixels: the pixel-art
theme (`src/render/pixel-theme.ts`), and the modern one (`src/render/modern-theme.ts`,
§ The modern theme), the default since D-079, which came without touching the
model but for the rivers' lines, added to a layer (`TerrainLayer.courses`), and the
neon one (`src/render/neon-theme.ts`, § The neon theme). The
viewer chooses in the panel or by `?theme=pixel` or `?theme=neon` (`src/ui/settings.ts`; the names
are in `src/render/theme-ids.ts`), and the choice is remembered in `localStorage`:
a stored choice wins over the default, a stored `pixel` too (D-079).
A theme says how many output pixels it draws per scene pixel (`density`: 1 for
pixel art; the modern one halves its own while the camera moves, D-056); the scene, its camera, the marks and the inputs stay in scene pixels,
so the framing, the captions and the controls are the same under all three. The step-2 mockups
(`docs/screenshots/step-2-mockup-*.png`) were drawn by the first version of this
theme; `tools/screenshots.ts` writes the step-3 frames (`step-3-*.png`): France,
Normandie and Auvergne-Rhône-Alpes as the app frames them, the Mont Blanc massif
close up, by day, at the golden hour and at night, and the flight from France to
Normandie; and the plants (`step-3-plants-*.png`, B-012) from the two recorded steps
of 2026-11-12, by day and at night: France, Normandie, Auvergne-Rhône-Alpes, the
Rhône valley and the Seine-Maritime coast, and four moments of their motion; and
the rivers (`step-4-rivers-*.png`, B-023): France, the same two regions and the
Loire close up. The map is drawn north up (D-017): 2:1 tiles, the map seen from the
south.

How the terrain draws, aiming at calm, elegant pixel art (Guillaume, 2026-11-11):

- each cell is a tile raised by 4 km of width per 1 000 m, on both layers; its
  south face is a **cliff**, one palette step darker, only where the land drops by
  250 m or more to the cell in front of it, or to the sea; a gentler step keeps the
  ground's colour (D-022); the plains stay flat, the mountains rise;
- one flat ground colour per altitude band, like a relief map's tints: meadow below
  300 m, grass, forest from 800 m, rock from 1 300 m, snow from 2 400 m; no
  per-cell texture;
- hill shading with one light from the north-west: a cell 250 m or more below the
  cell 4 km to its north-west is one step darker, on both layers, so the 1 km layer
  shades whole slopes rather than every bump (D-022);
- sea in three flat bands by distance to the coast: up to 4 km, up to 20 km, beyond;
- foreign land, and the other regions on a region view, one step darker by day;
  this veil fades as night falls, so that the land around never reads as sea;
- towns are the 5 397 communes of 2 000 inhabitants or more (DS-04, baked by
  `tools/bake-towns.ts` into `src/map/towns.ts`, D-031): each covers population /
  4 000 km², never more than its commune's area, in whole cells of French land
  nearest its chef-lieu (`townCellCount`, `townCells`), so at 4 km only towns of
  32 000 or more show and at 1 km all of them; neighbouring towns merge, a coastal
  town spreads along the coast; a chef-lieu off French land moves to the first land
  cell within 8 km. A town cell's top face is roofs by day, lamps once the sun is
  below the horizon, more of them the more the region consumes, and none without a
  figure: unlit roofs, as in Corsica, which the regional éCO2mix leaves out (§
  Data-to-scene mapping);
- past the grid's west, east and south edges the edge cells go on (sea, the
  neighbours' land), so a wide view never shows the board's edge; north of the grid
  is the sky.

BD ALTI covers France only, so the land abroad is flat: at the borders of the Alps
and the Pyrenees, French mountains end in a cliff (PRD Q-11).

### The modern theme (B-026)

Asked by Guillaume on 2026-11-12 (G-011): a second look, « minimaliste, élégant,
apaisant », after his game Return of the runners (S-026). Two mockups were shown on
2026-11-14 (`docs/screenshots/step-6-mockup-*.png`): A, a shaded relief in
continuous tints, and B, flat layers stacked like cut paper. Guillaume chose A the
same day (PRD Q-33, D-055); what follows is **proposed** until he has seen it on
the deployed build. `tools/screenshots.ts` writes its frames
(`step-6-modern-*.png`). It is the default theme since 2026-11-21 (Guillaume, D-079,
revising D-055): a first visit opens in it, so its cost at rest (§ Performance,
D-061) is the one a laptop on battery meets first.

- **Same view:** north up, 2:1, the relief raised by the same 250 m per kilometre of
  width, and the pixel-art theme's own offsets, so a camera frames the same ground
  and the picture moves when that one's would.
- **Resolution:** the map takes 2 output pixels per scene pixel (960 × 540 on a
  1080p screen), more in a small window, up to the device's pixels, while it stays
  under 600 000 pixels (`modernDensity`, `modernMapDensity`): it costs about 35 ns
  a pixel (§ Performance), and it is soft, so more pixels would show little.
- **Sharp frame** (D-058): where the map has 2 and the screen 4 or more per scene
  pixel (a 1080p screen), the frame has 4 (1920 × 1080). The map, drawn at 2, is
  spread over it smoothly by `spread` (each pixel read between the four nearest,
  in whole numbers), and the plants and the landmarks are then drawn at the
  frame's own pixels: they are small, a tower of 9 × 13 scene pixels, and at 2
  their details blurred (`docs/screenshots/step-8-modern-sharp-*.png`). Elsewhere
  the canvas scales the frame up smoothly (`#scene.smooth`), as before; while the
  camera moves the frame is the map's, halved (D-056).
- **Plate** (B-028): when the camera has only panned since the last frame (the
  idle drift, a drag), the ground is drawn once into a plate larger than the frame
  by 24 scene pixels east and west and 12 north and south (more than the drift's
  reach), its colours before the vignette and its depths, and the next frames crop
  it: the vignette and the sky (screen-fixed) are laid at each crop, the rivers,
  the landmarks and the plants drawn on it as before. Every pixel is the one a full
  draw gives (a test pans through a plate and draws each frame in full). A plate
  at 2 pixels per scene pixel on a full HD screen holds about 15 MB (colours in
  64-bit floats, so that the vignette rounds as in a full draw); one per layer, two
  in the crossfade.
- **Relief:** the altitude of each cell (its class's floor) is smoothed by two
  [1 2 1] passes and read between cells (bilinear). Each row of the ground is drawn
  from the front to the back under a horizon per column, so a mountain hides what
  is behind it, and each pixel is drawn once.
- **Land:** a tint by altitude, linear between keys (`MODERN_TINTS`: greens up to
  800 m, greys from 1 300 m, near white from 2 400 m), times a hill shading from
  the north-west read over 4 km on both layers. Abroad and outside the region in
  focus the land is paler and greyer by day; as the sun sets the veil turns to a
  shade, in eight steps, because a pale veil would outshine the region at night.
- **Sea:** a gradient by distance to the coast (a 3-4 chamfer distance, so the
  bands follow the coast in curves), pale along the shore. The coast is cut where
  the land's mask, read between cells, crosses a half: sharp at any zoom.
- **Towns:** a warm wash by day; at night, a glow added over the light, around each
  town of a region with a figure, stronger the more the region consumes (the same
  `lampLevels` as pixel art: § Data-to-scene mapping); none without a figure.
- **Rivers:** their lines (`courses`), on French land, one to two pixels wide,
  hidden by the relief in front.
- **Light:** the land's colour times one factor per channel: white by day, warm at
  sunset, blue at night (`modernLight`), continuous in the darkness of § Sky, light
  and weather. The sky is a gradient between the same three moments, with stars at
  night; the land melts into it over 140 km at the map's north edge; a vignette
  darkens the corners by up to 30 %.
- **Plants** (B-027, D-057): their own drawings (`src/render/art/modern-plants.ts`),
  shapes filled through a brush that smooths their edge over one output pixel:
  cooling towers narrow at the waist with a plume, reactors under a dome, turbines
  with a tapered mast and three blades, a slanted solar array, a dam, a hall with
  its stack. Lit from the north-west, a soft shadow at the foot, hidden where the
  relief in front covers them. Each stays within the box of its pixel-art sprite,
  so the marks and the captions are the same, and moves by the same figures and
  formulas (§ Data-to-scene mapping). On the national view, a dot of the source's
  colour.
- **Landmarks:** their own drawings too (`src/render/art/modern-landmarks.ts`), by
  lots (B-027), with the brush and the shapes of the plants
  (`src/render/art/shapes.ts`), each within the box of its pixel-art sprite and
  under the same limits of `docs/POI.md`: the Eiffel Tower lit plainly, by as many
  lamps as its sprite and no beam; the lighthouses generic. The first lot: Étretat,
  Le Havre's cranes, Fécamp's harbour light, the Mont-Saint-Michel, Rouen
  cathedral, the Eiffel Tower and the lighthouse at sea
  (`docs/screenshots/step-8-modern-landmarks.png`), drawn a second time on
  2026-11-16, further from their sprites, when the first read as a rough port of
  the pixel art (Guillaume). The second lot, the north and the east: the twin slag
  heaps of Loos-en-Gohelle, Lille's belfry, Amiens, Strasbourg and Chartres
  cathedrals, the Haut-Kœnigsbourg and Chambord
  (`docs/screenshots/step-9-modern-landmarks.png`). The third lot, the west: the
  castle of the dukes of Brittany, the Carnac stones, Guérande's salt marshes, the
  Dune du Pilat, Fort Boyard, the Place de la Bourse (its buildings, not the water
  mirror) and the Cité de Carcassonne
  (`docs/screenshots/step-10-modern-landmarks.png`). The fourth lot, the centre and
  the south-east: the Hospices de Beaune, the Citadel of Besançon, the Pont du
  Gard, Fourvière, the Puy de Dôme (its volcanoes, no mast), Notre-Dame de la Garde
  and the Calanques (`docs/screenshots/step-11-modern-landmarks.png`): every
  landmark has its own drawing, so the smoothed pixel-art sprites that stood in
  for them are no longer drawn.
- **Determinism:** additions, multiplications, divisions, floors and square roots
  only (IEEE 754 rounds those exactly) for the still frame; no `Math.sin`, `exp` or
  `hypot`. Only the turning blades take a sine, as in pixel art: an animation, not
  what the world contains. Its frames are hashed in Node and in Chromium like the
  others.

### The neon theme (B-041)

A third theme, futuristic and minimal (PRD G-024): the same scene as lines of light
over a dark relief (`src/render/neon-theme.ts`, `?theme=neon`). Three directions
were drawn on mockups with their cost measured on a prototype (2026-11-22,
`docs/screenshots/step-21-neon-mockup-*.png`); Guillaume chose A, lines of light
(PRD Q-68, D-084). What follows was proposed, then confirmed by Guillaume (Q-71 to Q-73, D-087), drawn
by `tools/screenshots.ts` (`step-22-neon-*.png`).

- **Same view and density** as the modern theme: the same offsets, 2 output pixels
  per scene pixel for the map, spread to the sharp 4 on a full HD screen, halved
  while the camera moves (`modernDensity`); so the marks and the captions are the
  modern theme's, at the same places (a test compares them).
- **Ground:** dark, a little lighter on land, with the modern theme's hill shading,
  the area in focus brighter; dusk blue by day, near black at night (`neonNight`,
  from the darkness of § Sky, light and weather). The land melts into the sky over
  140 km at the map's north edge, as in the modern theme. The sky is a gradient from
  dark to violet near the horizon, with stars at night.
- **Lines of light,** each glow a function of a distance worked out where its pixel
  is drawn (`neonGlow`: a core and a halo falling as 1 / (1 + 4 (d / h)²)), never a
  blur of the frame:
  - the coast, cyan: the signed distance to it, a 3-4 chamfer distance between
    cells (`coastDistance`) on each side, read between cells;
  - the border of the region in focus (of France on the national view), magenta:
    the chamfer distance to the cells of the area that touch land out of it;
  - contour lines, violet, at altitudes between two of the map's classes, never on
    a class's floor, which is a plateau (`NEON_CONTOURS_NEAR`, and fewer on the
    national view, `NEON_CONTOURS_FAR`); about a pixel wide, from the slope of the
    altitude read between cells;
  - the rivers (`courses`), blue, as in the modern theme but glowing, on French
    land only, hidden by the relief in front, never over the sky.
  - every line goes on the top pixel of each column's run of ground, so a steep
    face is not smeared; past the grid's edges the edge cells go on, as in the
    other themes, but their lines fade over 15 km, so the grid's edge draws no
    straight line.
- **Towns:** at night, an amber glow around each town of a region with a figure,
  stronger the more the region consumes (the same `lampLevels`, § Data-to-scene
  mapping); none by day, none without a figure.
- **Plate:** as the modern theme's (B-028), the ground and the rivers drawn once
  larger than the frame and cropped while the camera only pans; the sky, fixed to
  the screen, is drawn after the crop. Every pixel is the one a full draw gives (a
  test pans through a plate and draws each frame in full).
- **Plants and landmarks** (B-042): the modern theme's drawings, drawn by the neon
  brush (`neonToolsOf`) as outlines of light from the same distance to each shape's
  edge, with a halo; the light adds to the ground under it. A plant is in its
  source's colour (`NEON_SOURCES`), as bright as its activity (§ Data-to-scene
  mapping), a landmark in one lavender. Lamps (lit windows, beacons) are drawn
  solid, shadows and see-through shades are left out, and a puff of steam or smoke
  is a faint glow of the plant's colour. Hidden by the relief in front, as in the
  modern theme.
- **Abroad:** the coast is dimmer outside the area in focus, and no contour line is
  drawn on land within about two cells of where the relief data stops (BD ALTI
  covers France only), so the cliff at the border draws no hatching. Where a
  column's run of ground is taller than a scene pixel (a cliff), its lines are
  spread, dim, over the whole run.
- **Weather** (B-043, D-086, direction A, contours; `src/render/neon-weather.ts`):
  the same clouds, fog, rain, snow and lightning, from the same figures (§
  Data-to-scene mapping), drawn as light. A cloud is a line of light along its
  edge, from its depth in the mask (`cloudLine`), in its group's colour (fair
  white, rain blue, storm violet), over a light veil that dims the map by at most
  a fifth; fog lies as scan lines of violet light, one scene row in three; rain
  falls as streaks of blue light, snow as dots with a faint ring, both between the
  clouds only; a bolt is drawn the same way, white. The light adds to the frame.
- **Seasons and snow** (B-043): the season is the colour of the contour lines,
  winter ice blue, spring green, summer the theme's violet, autumn amber
  (`NEON_SEASON_LINES`), turning by patches as the modern theme's tints do (§
  Seasons). Snow on the ground (`snowCoverOf`) lightens the land's ground and
  whitens its contour lines, also with the sky's weather hidden (D-072). The
  colours were confirmed by Guillaume (Q-74 to Q-76, D-087).
- **Determinism:** as the modern theme's, additions, multiplications, divisions,
  floors and square roots only for the still frame. Its frames are hashed in Node
  and in Chromium like the others.

### Camera and controls (B-011)

`src/scene/camera.ts` is pure; `src/ui/scene-view.ts` wires it to the page.

- **Framing:** an area is framed whole with a 6 % margin and room above for the
  highest relief (`fitBox`); the centre stays within France plus 60 km.
- **Controls:** the wheel zooms around the cursor (about ×1.2 a notch, at most ×2
  an event), two fingers pinch around their midpoint, a drag pans, a double-click or
  a double-tap zooms ×2 on the point (a tap: under 300 ms and 10 px of movement; a
  double-tap: two taps within 300 ms and 24 px). `+`/`−` zoom, the arrows and WASD
  (ZQSD on a French keyboard, by key position) pan by 15 % of the view, `Home` flies
  back to the viewer's area (and ends the survey), `P` plays or pauses the survey,
  `Space` turns the idle drift off or on (once per press).
  Keys typed into the region list are left to it, and so are Enter and Space on a
  button or a link; other keys reach the map after a click on a button. Any input
  takes the camera from where it is on screen, mid-flight, drifting or on tour.
- **Flights:** a change of area, a key or a double-click flies the camera, 0.6 to
  3 s, the scale moving evenly in log space. On load, a viewer with a region sees
  France for 1.5 s, then flies to it, unless they took the camera first (PRD Q-12).
- **Survey mode** (B-032, D-073; `src/scene/survey.ts`, `src/ui/survey-bar.ts`): a
  tour of the 12 regions clockwise from the north, each bordering the next
  (Hauts-de-France, Grand Est, Bourgogne-Franche-Comté, Auvergne-Rhône-Alpes, PACA,
  Occitanie, Nouvelle-Aquitaine, Pays de la Loire, Bretagne, Normandie,
  Centre-Val de Loire, Île-de-France), then France, round and round. It starts one
  stop after the area shown, from the camera on screen. Each region is framed as
  the app frames it and held still for 40 s (France 60 s): no drift on tour. The
  flights between stops are slow and rise a little (van Wijk and Nuij's smooth path,
  ρ = 1.2, at most 7 % above the farther stop between regions), eased, 6 to 12 s; a
  lap lasts about 10 min 40 s (flights 102 s of it, at 480 × 270). The region in
  focus is the stop the tour flies to. A pause slows the tour to a stop over 1.2 s,
  and Play speeds it up again as smoothly (the tour runs on its own clock, the
  integral of a speed ramping between 0 and 1); with `prefers-reduced-motion`,
  flights are cuts and the ramps go. An input (a drag, the wheel, a key, not a tap)
  takes the camera and pauses the tour; Play then flies back to its stop. Stop and
  `Home` end it and fly home slowly, along the same kind of path; picking an area
  ends it too, but not an area found from the position, which may land late: the
  tour goes on, and Stop flies there. A resize reframes the stop at once during a
  stay, the time spent there kept. `P` held down changes the mode once. The controls (Play or Pause, Stop, the area shown) sit bottom right
  above the credits, and fade away while the tour plays, 4 s after the last move of
  the mouse or key, until the next one.
- **Screensaver mode** (B-021, `src/ui/screensaver.ts`): the map alone. Its button
  (next to the survey's) or `F` enters it and asks for the full screen; `?screensaver`
  opens the page in it, without full screen, which a browser grants only to a press
  (`F` then adds it). It hides the panel, the credits and the captions; the survey's
  controls show only while the mouse moves; the cursor hides after 3 s without a
  move. Where the figures come from (the plants' and the weather's notes, and an
  imposed season's) stays on screen, small and faint, so that every animated
  figure stays traceable. It starts the survey (D-073) and asks for a screen wake
  lock while the tab shows (asked again on `visibilitychange`). `Escape`, the
  button, or leaving the full screen ends it; the survey plays on. Without the
  Fullscreen API it still hides the interface; without the Wake Lock API the screen
  may sleep. `Home` has a button too, in Stop's place while the tour is off (D-006).
  `?season=winter` (or spring, summer, autumn) imposes a season whatever the date,
  labelled on the page like an imposed weather.
- **Idle drift:** 20 s after the last input, the camera drifts on a slow ellipse
  around where it stopped (4 % of the view's width, one loop in 4 minutes, under 2
  pixels a second), fading in over 10 s. None with `prefers-reduced-motion`, where
  flights become cuts. The viewer turns it off (B-036, D-074) with the panel's
  switch, `?drift=off` (or `on`) or `Space`, remembered in `localStorage` (the URL
  wins, then the remembered choice, then on): the camera then stays where it is on
  screen, mid-drift too, and moves only on input; a still scene wakes once a minute,
  for the light.
- **Light:** one light for the view, from the sun at its centre (`viewLight`),
  every frame, its darkness rounded to a sixteenth of a step so the picture changes
  only when the light visibly does.
  `?at=` (ISO 8601 with a zone, e.g. `?at=2026-06-21T21:30Z`, 2000–2099;
  `src/ui/settings.ts`) fixes the time, for demos and screenshots; with it, a live
  reading dated after that time shows nothing (it would be in the future).
  `?sample=day` or `?sample=night` shows a recorded step of every region instead of
  the live one (2026-11-12, 09:45 or 01:00 UTC), labelled "données d'exemple" on the
  page.
- **Time-lapse** (B-014, `?timelapse=day`): the day before now, or before `?at=`,
  replayed in a minute, over and over (`replayClock`, `src/clock/clock.ts`). The
  light follows the replayed time every frame, and the plants and the towns follow
  the step RTE published for it: one request, at load, for every region's steps of
  that day and the hour before (`eco2mixHistoryUrl`: the export endpoint, which is
  not capped at 100 rows; about 1 200 rows, 830 KB of JSON, 120 KB compressed),
  then the latest step at or before the replayed time (`src/ui/replay-feed.ts`).
  The page labels it "Accéléré" with the step's date and time. Before the day's
  first step, or if the request fails, the plants and the towns are idle.

- **Panel** (B-025, D-052): the page's text sits in a panel over the scene, which a
  "−" button folds to its title and the figures' note (where they come from, and
  their time, stay on screen), and a "+" opens again. It opens as the viewer left it
  (`localStorage`), else folded on a narrow screen (under 40 rem wide or 30 rem high:
  a phone), where it would cover half the map, and open elsewhere. Measured in
  Chromium, on a Pixel 7 emulation and a 1280 × 720 window. Below the style list,
  two switches (the weather, B-030; the idle drift, B-036), and a plain link to the
  code repository (B-031), repeated at the end of the credits (B-040),
  `rel="noopener noreferrer"`: nothing is fetched from it,
  and the CSP is unchanged (`tests/page.test.ts`).

### Landmarks

Which landmarks are drawn, and why, is decided in the register
[`POI.md`](POI.md) (GO / NO-GO with a comment for each, D-004). Only **GO** landmarks
are drawn; each is drawn in code from public views of the site, never traced from a
photo.

The first three (B-015, `src/map/landmarks.ts`, `src/render/art/landmarks.ts`), at
positions read in IGN BD TOPO (DS-13, S-018): Étretat's needle and arch, white chalk
in the foam (P-001, at « Porte d'Aval »); two ship-to-shore cranes over a row of
containers at Port 2000, Le Havre, a red light on each at night (P-002); Fécamp's
jetty and a generic lighthouse, its lantern lit at night (P-005). Like the plants,
they stand on their cell's top face, drawn with the terrain at the end of their row
so the relief in front hides them, at full sprite size only (0.7 pixel per km and
up).

Then one landmark or more in every region (B-016, D-045), each at the point BD TOPO
names (layer `toponymie`, S-023): the Mont-Saint-Michel (P-006), the Eiffel Tower, a
dark lattice with plain lights at night and no beam (P-008, P-009), the twin slag
heaps of Loos-en-Gohelle (P-012), Strasbourg cathedral and its single spire (P-015),
Chambord's roofs (P-018), the glazed roof of the Hospices de Beaune (P-020), the
castle of Nantes (P-022), Carnac's rows of stones (P-025), the Dune du Pilat
(P-026), the Pont du Gard (P-029), Fourvière (P-035) and Notre-Dame de la Garde
(P-036). A landmark that stands in a town is drawn in a colour that reads on the
roofs (dark, white or pale). The Mont Blanc (P-033) has no sprite: the relief
already draws its snow.

The second lot (D-048), at points of the same layer: Rouen cathedral, its cast-iron
spire dark, with the Gros-Horloge's arch and gold dial west of it in the same sprite
(P-041, P-042: 0.28 km apart, too close for two); Lille's belfry (P-013); Amiens
cathedral (P-014); Haut-Kœnigsbourg on its wooded hill (P-016); Chartres and its two
different spires (P-019); Besançon's citadel (P-021); Fort Boyard in the sea
(P-027); the Place de la Bourse along the Garonne (P-028); the two rings of walls of
Carcassonne (P-030). A sprite keeps its size in pixels at every zoom, so a landmark
within 2 km of one already drawn waits for a way to tell them apart: the Palais
Bénédictine (P-004, 0.3 km from Fécamp's lighthouse) and the Arc de Triomphe (P-011,
1.7 km from the Eiffel Tower).

The third lot (D-049), natural sites and generic scenes: Guérande's salt marshes
(P-023); a generic lighthouse on a rock at sea, lit at night, at the place of the
Phare de la Vieille off the Pointe du Raz (P-024); the Puy de Dôme, a grassy cone
over the forest (P-034); the Calanques at Sormiou (P-037). The Pic du Midi (P-031),
like the Mont Blanc, is drawn by the relief. The Champagne vineyards (P-017) and the
lavender fields (P-038) wait for the seasons (B-022): their colours change with the
months, and the palette has no lavender yet.

**Captions** (B-016, B-020). Every landmark drawn has a caption in
`src/map/landmark-captions.ts`: its name and one line on what it is, in French and
English, each citing the `S-` entries its facts come from (mostly the French
Wikipedia, S-024); a line with no source found is marked `provisional` and listed in
its PR. Every plant drawn, sprite or national marker, has one too, built from the
data: its technology, its usual name for a large plant (`src/map/plant-names.ts`, from
the registry, D-053) and its commune (or offshore farm), its installed capacity (DS-07;
for wind, solar and bioenergy on land, every unit of the commune), and the figure
that drives it: its technology's load factor in its region, as éCO2mix gives it
(over 100 % too, where the sprite is clamped), with the reading's time; or, when
there is none, why it is idle. éCO2mix gives no figure per plant, so the caption
names the region the figure is for. A frame tells which landmarks and plants it
drew and the box of each still body (`Drawn.marks`, in buffer pixels, the lowest
last, in front); `src/ui/captions.ts` finds the one under the
pointer (the front-most, within 1 pixel for a mouse, 4 for a finger) and places the
caption above it, or below near the top, inside the window. The mouse shows a
caption while it rests on the sprite; a tap shows it for 8 s, and a tap elsewhere
hides it. The caption follows its sprite when the camera moves, and goes when the
sprite leaves the frame. It is written with `textContent` and lets the pointer
through, so it never takes a drag. Keyboard users have no way to it yet. Measured in
Chromium only.

## Rendering and loop

- The renderer draws into a `Surface` (`src/render/surface.ts`: an RGBA
  `Uint8ClampedArray` with width and height). In the browser, `ui/` blits it with
  `putImageData` into a canvas scaled by CSS with `image-rendering: pixelated`
  (smoothly for the modern theme, whose surface is the scene's size times its
  density); in tests, the same buffer is hashed (FNV-1a over the size and the bytes,
  `hashSurface`). A theme's `animate` may return the boxes it drew the motion in:
  between two redraws the page then copies and puts those boxes only, not the
  whole frame at each step.
- **Frame hashes:** `tests/fixtures/frames/hashes.json` records the hash of each
  reference frame of `e2e/reference-frames.ts` (the test card, France, Normandie,
  Auvergne-Rhône-Alpes, the Mont Blanc massif and a crossfade, in pixel art and in
  the modern theme, and Normandie at its sharp density). Node checks them in
  the unit tests, and Chromium in `e2e/frame-hash.spec.ts` (`npm run e2e`: Vite
  builds `e2e/*.html` into `dist-e2e/`, Playwright opens them);
  `e2e/scene.spec.ts` drives the scene with the mouse and the keys. Firefox and
  WebKit join with B-021. A drawing change updates the hashes in the same commit,
  re-recorded by `tools/record-frames.ts`.
- A frame is drawn whole, and only when something drawn changes (the camera by a
  pixel, the level of detail, the light, the size): a still or drifting scene costs
  almost nothing. Measured in Node at 480 × 270: 3.5 ms for France, 3 ms for
  Normandie, 8 ms for Auvergne-Rhône-Alpes, 10 ms during a crossfade, which lasts
  about half a second (2026-11-12; in Chromium, § Performance).
- **Motion** (B-012): the theme draws the still frame (terrain, towns, the plants'
  bodies) once per change, and returns what moves (`Drawn`). Ten times a second,
  while a plant works on screen, the still frame is copied and the plants' motion
  drawn over it, at an animation time from the animation clock (half speed with
  `prefers-reduced-motion`): about 0.05 ms at 480 × 270 in Node, against 5 to 10 ms
  for a still frame (2026-11-12). With every plant idle, or none on screen
  that moves, nothing is redrawn. The motion is drawn over the relief in front,
  which is rarely in the way; and a rotor's angle is its speed times the animation
  time, so a new reading can turn it at once to another angle, at most every 15
  minutes. During a crossfade the plants stand once, on the layer that shows the
  most, over the dissolve.
- `requestAnimationFrame`, capped at 30 fps (PRD Q-7); paused when the tab is hidden
  (Page Visibility API), which also pauses data refreshes; asleep while nothing
  moves, until the drift starts, the light changes or an input comes.

## Performance

Measured by `tools/perf.ts` on the built site served by `vite preview` (B-013,
2026-11-12), in headless Chromium on a shared 2.1 GHz Xeon vCPU of the cloud
session: not a laptop, so the figures are an order of magnitude, to compare one
change with the next. A 1920 × 1080 window draws a 480 × 270 buffer (factor 4).
Frame time is the main-thread time of one animation-frame callback that draws
(`putImageData` included); busy time is the main thread's whole work per second,
from the DevTools metrics.

| View (`tools/perf.ts frames`)       | Frame p50 | Frame p95 | Max   | Busy         |
| ----------------------------------- | --------- | --------- | ----- | ------------ |
| France, still (markers move)        | 0.3 ms    | 0.6 ms    | 4 ms  | 9–16 ms/s    |
| Normandie, plants moving, day/night | 0.3 ms    | 0.8 ms    | 3 ms  | 12–15 ms/s   |
| Idle drift (Normandie)              | 0.3 ms    | 2.4 ms    | 4 ms  | 16–21 ms/s   |
| Drag pan (Normandie)                | 1.9 ms    | 3.1 ms    | 6 ms  | 63–77 ms/s   |
| Flight France ↔ Normandie           | 5.3 ms    | 22 ms     | 47 ms | 151–162 ms/s |
| Wheel zoom in and out (worst case)  | 5.8 ms    | 18 ms     | 24 ms | 155–182 ms/s |

Budget (D-028):

- **Steady state** (still, plants moving, idle drift: what a screensaver does for
  hours): ≤ 3 ms per frame at p95 and ≤ 30 ms of main-thread work per second
  (3 % of a core). Met.
- **Camera moving** (flight, wheel, pinch, drag: seconds at a time): ≤ 25 ms per
  frame at p95, inside the 33 ms of a frame at 30 fps, so motion stays smooth. Met;
  the 8 ms first planned is not, which Guillaume
  accepted (PRD Q-17). On the evening of 2026-11-13 the same shared machine ran
  slower: `main` gave 21 ms for the flight and 24 to 25 ms for the wheel zoom at
  p95, and the diffuse sites of D-041 22 to 24 ms and 25 to 27 ms, within the noise
  of two runs each; the worst case sits at the budget's edge, to be measured again
  on a quiet machine (B-024).
- **Memory** flat over hours (`tools/perf.ts soak <minutes>`): the live page left
  alone in Normandie, drifting with its plants moving, for 115 minutes
  (2026-11-12): JS heap after a forced collection 2.04 to 2.11 MB, 185 DOM nodes
  and 13 listeners from start to end, 17 to 27 ms of work per second. Met. A leak
  shows only over several refreshes (every 15 minutes): a soak runs an hour at
  least.
- **Network:** no more than 2 requests every 15 minutes (the time-lapse: one, at
  load). Met: the same soak made 8
  requests, one every 15 minutes, all to `odre.opendatasoft.com`.

**The modern theme** (B-026), same tool with `--theme modern`, same machine, on
2026-11-14, one run each, pixel art measured just before it: a 1920 × 1080 window
draws 960 × 540 pixels (2 per scene pixel).

| View                          | Pixel art p95 | Modern p50 | Modern p95 | Modern busy  |
| ----------------------------- | ------------- | ---------- | ---------- | ------------ |
| France, still                 | 0.4–0.5 ms    | 0.9–1.0 ms | 1.4–1.7 ms | 18–25 ms/s   |
| Normandie, plants moving      | 0.4–0.5 ms    | 1.0–1.1 ms | 1.3–1.5 ms | 20–24 ms/s   |
| Idle drift (Normandie)        | 2.0–2.1 ms    | 0.9–1.0 ms | 21–22 ms   | 52–54 ms/s   |
| Drag pan (Normandie)          | 2.3–2.4 ms    | 21 ms      | 32–38 ms   | 347–357 ms/s |
| Flight France ↔ Normandie     | 17–18 ms      | 20–22 ms   | 48–54 ms   | 402–430 ms/s |
| Wheel zoom in and out (worst) | 18 ms         | 22–23 ms   | 45–51 ms   | 527–533 ms/s |

Against the budget: a still scene and moving plants are within it; the idle drift
is not (a whole frame, about 20 ms, each time the camera moves by a scene pixel:
52 to 54 ms of work per second for 30), and a moving camera is not either (about
twice the 25 ms at p95; the blend between the two layers draws both, 48 ms in
Node). The first frame of the 1 km layer costs about 220 to 260 ms in Node, once
(its smoothed relief, its distances to the coast and its colours), and a change
of region, of the towns' light or of the veil at dusk about 45 ms (the land's
texture). In Node, where the time goes at 960 × 540: the
terrain 17 to 20 ms (about 35 ns a pixel, half of it the walk and the write of
the pixels, a sixth the reading of the colours), the rivers 2 to 6 ms.

Since Guillaume's answer to Q-34 (D-056), the modern theme draws at half its
density while the camera flies, crossfades or follows an input, and for 150 ms
after (`SETTLE_MS`): 480 × 270 pixels in that window, softer, then the full frame
again. Measured on 2026-11-15, same tool, one run by day and one at night:

| View                          | Modern p50 | Modern p95 | Modern busy  |
| ----------------------------- | ---------- | ---------- | ------------ |
| Idle drift (Normandie)        | 0.8 ms     | 28–29 ms   | 45–47 ms/s   |
| Drag pan (Normandie)          | 8.2–8.5 ms | 13–15 ms   | 160–174 ms/s |
| Flight France ↔ Normandie     | 9.1–9.3 ms | 24–28 ms   | 217–226 ms/s |
| Wheel zoom in and out (worst) | 11–13 ms   | 23–26 ms   | 233–264 ms/s |

A drag is within the 25 ms; the flight and the wheel sit at its edge (the frames
at p95 are those of the blend between the two layers, and the full frame that ends
a movement). The idle drift keeps the full frame, since it never stops, and stays
over its 30 ms/s: B-028 drew it from a plate, below.

With the plants' own drawings (B-027), measured on 2026-11-16, same tool, one run
by day and one at night: Normandie with its plants moving takes 1.2 to 1.3 ms at
p50, 1.7 to 1.8 ms at p95 and 19 to 25 ms of work per second, within the budget.
In Node at 960 × 540, the plants and the landmarks of a region take 1 to 5 ms of a
frame of about 20 ms, and a step of their motion 0.5 to 0.8 ms.

The sharp frame (D-058), measured on the evening of 2026-11-16, same tool, one run
by day and one at night, against the commit before it measured the same hour (the
machine ran slower than on the days above):

| View                          | Before: p95, busy      | Sharp: p50, p95, busy          |
| ----------------------------- | ---------------------- | ------------------------------ |
| France, still                 | 1.2–1.3 ms, 24–25 ms/s | 0.6 ms, 0.8–0.9 ms, 32–35 ms/s |
| Normandie, plants moving      | 2.0 ms, 30–31 ms/s     | 2.6–2.8 ms, 3.7 ms, 55 ms/s    |
| Idle drift (Normandie)        | 24–31 ms, 57–60 ms/s   | 0.4 ms, 32–35 ms, 62–65 ms/s   |
| Drag pan (Normandie)          | 14–16 ms, 186–217 ms/s | 7.8–8.5 ms, 14–16 ms, 182–206  |
| Flight France ↔ Normandie     | 30 ms, 255–261 ms/s    | 9.8–10 ms, 30 ms, 271–273 ms/s |
| Wheel zoom in and out (worst) | 26–27 ms, 270–277 ms/s | 11–13 ms, 24 ms, 246–263 ms/s  |

A moving camera is unchanged: its frames are the map's, halved, as before. At rest
the sharp frame is **over the budget**: with the plants moving, 3.7 ms a frame at
p95 for 3 and 55 ms of work per second for 30, which Guillaume accepted for now
(PRD Q-37, 2026-11-17; to be brought down: B-029). Two costs,
measured apart. The motion is drawn on four times the pixels: a step takes 1.9 to
2.1 ms in Node for 0.6 to 1.0. And a canvas is handed whole to the browser each
time any part of it changes: with the same drawing and no `putImageData` at the
steps, the work falls from 55 to 34 to 36 ms/s (and from 32–35 to 14–17 for France,
still), so about 20 ms/s go to handing over 1920 × 1080 pixels ten times a second,
twice what 960 × 540 took. Two other ways were built and measured the same evening
and dropped: a second canvas over the map for what stands on it (53 to 58 ms/s with
the plants moving, and as much handed over), and a small canvas for each moving
plant over a still frame (100 to 106 ms/s: the layout of thirty canvases at each
step costs more than it saves). Spreading the map takes about 10 ms of a still
frame in Node (22 byte by byte, before two bytes were summed at a time), once per
redraw: the idle drift, already over (B-028), pays it at each of its frames.

B-029, measured on 2026-11-18 with the same tool. Two changes that keep every pixel
(the reference frames unchanged): a filled shape can say, row by row, where in its
box it lies (`span`), so that a slanted line, a turbine's blade, is measured over a
short run of each row and not over its whole box; and a spot, a puff of a plume,
is measured over its ellipse's run of each row; the frame's row and column under
each pixel drawn are worked out once. A step of the motion falls from about 1.7 to
1.4 ms in Node, and in Chromium:

| View (sharp frame)       | Before: p50, p95, busy   | After: p50, p95, busy   |
| ------------------------ | ------------------------ | ----------------------- |
| France, still            | 0.4–0.5, 0.7 ms, 27 ms/s | 0.5, 0.8 ms, 28–30 ms/s |
| Normandie, plants moving | 2.2–2.3, 3.4–3.6, 46–47  | 1.8, 2.5–2.9 ms, 37–42  |

Still **over the budget** with the plants moving, which Guillaume accepted on
2026-11-18 (PRD Q-39, D-060), closing B-029. A trace of that view before
these changes (DevTools timeline, 5 s) showed where the time goes: about 27 ms/s
in the animation frames, the script, and 15 ms/s in the commit that hands the canvas over, nearly all of it
`Canvas2DResourceProvider::ProduceCanvasResource`, a copy of the whole canvas at
each step that changed it. That copy is the headless Chromium's, which draws the
canvas without a GPU; with one it may cost much less, unmeasured here. France,
still, where only the national view's plumes move, already spends 27 to 30 ms/s:
the floor of a canvas of 1920 × 1080 handed over ten times a second.

B-028, measured on 2026-11-18 with the same tool: the idle drift redrew the whole
frame, about 40 ms in Node (the ground 16, `spread` 7), at each pixel it moved. From
a plate (§ The modern theme), a frame of the drift takes about 28 ms in Node: the
crop and its vignette 8, `spread` 10, the rivers 3, what stands on the map 3.

| View (sharp frame)     | Before: p95, busy    | Plate: p95, max, busy       |
| ---------------------- | -------------------- | --------------------------- |
| Idle drift (Normandie) | 31–32 ms, 55–57 ms/s | 20–21 ms, 73–86 ms, 52–54   |
| Drag pan (Normandie)   | 12–13 ms, 149–153    | 10–14 ms, 49–68 ms, 115–116 |

The max is the plate's own frame, once per pan. The drift stays **over the
budget**: it runs with the plants moving, which took 43 to 44 ms/s in the same run
(37 to 42 in B-029's: the machine varies; D-060), and adds about 10 of its own.
Accepted on 2026-11-18 (PRD Q-40, D-061), closing B-028; the vignette laid in
CSS over the canvas, which would spare the crop its vignette, waits in Growth
(G-017).

**The survey mode** (B-032), same tool, 2026-11-21, one run per theme (pixel art,
then modern), each row by day and at night: the first flight of the tour from
Normandie to Centre-Val de Loire (8.5 s, its speed's ramp included), then its stay
there, 2 s after landing (8 s, the plants of Centre-Val de Loire moving).

| View (`frames`)                   | Pixel art: p95, busy | Modern: p95, busy |
| --------------------------------- | -------------------- | ----------------- |
| Flight France ↔ Normandie (B-011) | 42–46 ms, 339–360    | 35–37 ms, 294–310 |
| Survey flight (6–12 s)            | 13–16 ms, 204–218    | 15–17 ms, 365–367 |
| Survey stay (Centre-Val de Loire) | 15–23 ms, 39–46      | 11–12 ms, 79–82   |

A slow flight costs less per frame than a quick one (each frame moves the view by
less), but draws every frame of its 6 to 12 s. Over a lap (102 s of flights for
540 s of stays, at 480 × 270), the tour would cost about 70 ms/s in pixel art and
125 in the modern theme, worked out from these rows, not measured over a lap: over
the steady state's 30 ms/s, as the modern theme's idle drift already is (D-061).
Accepted for now, the levers noted for the optimization work (D-075, G-026), with
B-024's measures on a quiet machine.

Where the time goes, from `node --cpu-prof` on the flight's frames: the 1 km layer
between scales 0.55 and 1.35, where a cell is thinner than a pixel and a frame
walks 300 000 to 500 000 cells for 130 000 pixels (10 to 20 ms in Node), and the
crossfade, which draws both layers (12 ms). Three changes that keep every pixel
were measured on 160 flight frames and dropped, the gain too small for the code
(2026-11-12): skipping the cells the row in front covers (−4 %), painting the
ground front to back with a horizon per column, each pixel once (−3 %), walking
only the columns at least a pixel wide (0 %). The cost follows the cells walked;
only a coarser layer between 0.5 and 1.4 would cut it, which changes the picture
(not wanted for now, Q-17).

**The neon theme** (B-041), same tool with `--theme neon`, on 2026-11-22, one run
by day and one at night, the modern theme measured just before it in the same
session; its plants and landmarks are still the modern theme's drawings:

| View                          | Modern: p95, busy      | Neon: p50, p95, busy           |
| ----------------------------- | ---------------------- | ------------------------------ |
| France, still                 | 0.8–0.9 ms, 30–32 ms/s | 0.6 ms, 0.8–0.9 ms, 28–33 ms/s |
| Normandie, plants moving      | 3.2–3.4 ms, 45 ms/s    | 2.0–2.1 ms, 3.0–3.5 ms, 42–48  |
| Idle drift (Normandie)        | 18–19 ms, 57–66 ms/s   | 0.3–0.4 ms, 13 ms, 55–56 ms/s  |
| Drag pan (Normandie)          | 14–16 ms, 131–147 ms/s | 1.2–1.3 ms, 18–20 ms, 107–110  |
| Flight France ↔ Normandie     | 32–34 ms, 260–291 ms/s | 16 ms, 44–48 ms, 386–392 ms/s  |
| Wheel zoom in and out (worst) | 25–28 ms, 246–278 ms/s | 14–15 ms, 30 ms, 333–335 ms/s  |

The survey mode: its flight 21 ms at p95 and 440 to 453 ms/s (modern: 13 to 14 ms,
292 to 324), its stay 16 to 18 ms and 88 to 95 ms/s (modern: 10 to 13 ms, 84 to 86).
At rest the neon theme costs what the modern one does, over the 30 ms/s of the
steady state as the modern one already is (D-061); its plate makes the drift and a
drag cheaper. A moving camera costs more: about 1.3 times the modern theme's work
per second, and the flight's frames at p95 near 45 ms, over the 25 ms of D-028,
where the modern theme sits at 32 to 34 the same day. Where the extra time goes is
not profiled yet: that is for the optimisation over the three themes (D-083), with
B-024's measures on a real machine.

**With the neon plants and landmarks** (B-042), same tool on 2026-11-22, two runs
of each theme alternated in one session (modern, neon, modern, neon):

| View                          | Modern: p95, busy      | Neon: p95, busy        |
| ----------------------------- | ---------------------- | ---------------------- |
| Normandie, plants moving      | 2.9–4.0 ms, 43–52 ms/s | 5.8–7.1 ms, 61–69 ms/s |
| Idle drift (Normandie)        | 20–23 ms, 57–67 ms/s   | 14–15 ms, 53–61 ms/s   |
| Flight France ↔ Normandie     | 30–35 ms, 266–296 ms/s | 52–57 ms, 419–432 ms/s |
| Wheel zoom in and out (worst) | 22–27 ms, 245–287 ms/s | 37–40 ms, 385–394 ms/s |
| Survey stay                   | 10–11 ms, 85–88 ms/s   | 23–35 ms, 112–128 ms/s |

A step of the plants' motion costs about 1.8 times the modern theme's (p95), so the
view with plants moving costs some 18 ms/s more: the outline is worked out over the
shape's box widened by its halo (1.2 scene pixels each side), where the modern brush
stops at the edge. Still and drifting views cost what they did. Not profiled yet:
for the optimisation over the three themes (D-083).

## Internationalization

- `src/i18n/`: one JSON catalog per language (FR, EN) with the same keys, checked by
  a test and by the type checker (`satisfies`); French is the default and the
  fallback; the choice is remembered in `localStorage`; numbers and times formatted with `Intl` in the active language.
- Region and landmark names are proper nouns kept in French in both languages.
- The landmarks' captions are content, not interface: they live with their sources in
  `src/map/landmark-captions.ts`, French and English side by side, checked by
  `tests/captions.test.ts` (every landmark has both, plain text, two lines at most).

## Security

- **Untrusted input:** API responses and URL settings. Parsers live in `src/data/`
  and `src/ui/settings.ts`; they accept only the documented shape, finite numbers in
  range (|MW| ≤ 200 000, load factors 0–200 %), bounded strings, known area codes, a
  `?at=` read field by field and checked against the calendar, `?sample=` among
  `day` and `night` only (a recorded step, loaded as a chunk from the site itself),
  `?theme=` and the remembered theme among `pixel` and `modern` only,
  `?drift=` and the remembered weather and drift switches among `on` and `off`
  only, `?weather=` among those two and the weather groups,
  `?timelapse=` `day` only, and its answer a bare array of at most 1 212 rows and
  2 MB, each row through the same parser as the live step;
  they never throw past
  the boundary: a bad response is "data unavailable", a bad setting is ignored.
- No `innerHTML`, `eval` or `new Function` anywhere (lint rules); captions use
  `textContent`.
- **CSP** (in `index.html`):
  `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src https://odre.opendatasoft.com https://api.open-meteo.com; object-src 'none'; base-uri 'self'; form-action 'none'`.
  The dev server alone adds `'self' ws:` to `connect-src` for live reload
  (`vite.config.ts`); the build ships the CSP unchanged.

## Build, CI and deploy

- `npm run build` → `dist/`, served from `/wattscape/` on GitHub Pages
  (`https://guillaumedd.github.io/wattscape/`).
- CI (`.github/workflows/ci.yml`) on every PR and push to `main`: `npm ci`,
  typecheck, lint, test, build, `npm audit --omit=dev`; the frame hashes in
  Chromium (`npm run e2e`, Playwright's own Chromium); gitleaks over the full
  history. Deploy (`deploy.yml`) on push to `main`. Actions pinned by SHA.

## Browser quirks

All **unverified** until measured in Chromium, Firefox and WebKit (AGENTS.md §5):

- Geolocation needs a secure context (GitHub Pages is HTTPS; `localhost` counts).
  Browsers may remember a refusal, so the app must offer the region list without
  asking again.
- The Screen Wake Lock API is missing in some browsers and is released when the tab
  is hidden: request it again on `visibilitychange` (done, B-021). Whether a lock is
  granted is not checked by the tests: headless browsers may refuse it.
- The Fullscreen API is limited on iPhone Safari; the scene must work without it.
  The screensaver mode (B-021) is checked in Chromium, Firefox and WebKit by
  `e2e/screensaver.spec.ts` (`playwright.config.ts` runs that file in the three
  engines): entering with `F`, the full screen, `Escape`, the hidden cursor.
  Measured there (CI, 2026-11-21): in full screen, Firefox can take `Escape` as
  its own way out, and the page learns of it only on `fullscreenchange`; until
  then it still sees the full screen, so an `F` pressed at once leaves the mode
  instead of entering it (#66). WebKit ignores a `wakeLock` stub defined on
  `navigator` itself; one on `Navigator.prototype`, as a getter, holds (#63).
  The end of a full screen can reach the page after a quick `F` has asked for a
  new one (Chromium under load, CI on #68): while a request is pending, the mode
  ignores a `fullscreenchange` to no full screen, and leaves a full screen granted
  after it ended.
- The controls (B-011) were measured in Chromium only (`e2e/scene.spec.ts`): wheel,
  drag, keys, double-click. Pinch and double-tap use Pointer Events and
  `touch-action: none`; some browsers also send `dblclick` after a double-tap, which
  the view ignores. Firefox, WebKit and real touch screens are unverified.
