# PRD — Wattscape

_France's electricity, live, as a pixel-art screensaver._

## 1. Vision

A calm, beautiful scene to leave running on a screen, that teaches without lecturing.
You open a link; the map of France appears in minimal pixel art, centered on your
region. Its power plants are alive with the grid's real numbers: cooling towers steam
as hard as the reactors are running right now, wind turbines turn as fast as the wind
farms produce, dams spill, solar fields glint while the sun shines, town windows light
up with the evening peak. The sky follows the real sun and the real weather. Zoom out
and you see the whole country's mix; zoom in and you see your region's landmarks
(the Eiffel Tower, the cliffs of Étretat, the port of Le Havre…) next to the plants
that power them.

Inspired by [Infinite Jungle](https://mo.town/jungle/index.html) (S-002) for the mood
and craft, and by [Electricity Maps](https://app.electricitymaps.com/) (S-001) for the
idea that the grid can be seen.

## 2. Users

- **Viewers:** Guillaume, family and friends, then anyone curious. The scene runs on
  an idle screen (laptop, TV, office display), so it is watched for seconds at a time,
  often from a distance, and must read at a glance.
- **Learners:** the same people, when something on screen makes them ask "why is the
  nuclear plant quieter tonight?". The answer must be one tap away, never in the way.

## 3. Goals and non-goals

### Goals

- **True:** every moving part reflects a live, sourced figure (AGENTS.md §1).
- **Beautiful:** minimal, elegant pixel art; a scene people leave on for its own sake.
- **Local:** centered on the viewer's region, with its own landmarks and plants.
- **Alive:** day and night from the real sun, weather from the real sky, and the
  four seasons.
- **Explorable:** a continuous zoom between the whole of France and one region.
- Zero install: one link, a static site, works offline with sample data.

### Non-goals

- A dashboard or an analysis tool (Electricity Maps and RTE éCO2mix already are).
- Forecasts, history charts, prices, CO₂ accounting beyond what éCO2mix publishes.
- Plant-by-plant production in the first version (see Growth G-003).
- Overseas France and Corsica at regional detail: éCO2mix's regional real-time data
  covers the 12 mainland regions only (S-007); they get the national view.
- Accounts, a backend, analytics, ads.

## 4. Functional requirements

### 4.1 Location

- On first visit, ask for the browser's position, with one sentence saying why and
  what is (not) done with it (ARCHITECTURE § Privacy).
- The position maps to a mainland region **offline**; outside mainland France, in
  Corsica, or when the user declines, the scene opens on the national view.
- The user can pick another region at any time (region list, or zoom and pan); the
  choice is remembered in the browser and can be set in the URL (`?area=28`).

### 4.2 Live grid data

- Source: RTE éCO2mix real-time data, published by ODRÉ (S-003, S-004): consumption,
  production by source (nuclear, hydro, wind, solar, thermal, bioenergy), pumping,
  net exchanges, load factors, every 15 minutes, per region and for France.
- Refresh every 15 minutes while visible; pause when the tab is hidden.
- Show the time of the reading ("RTE éCO2mix, 08:45"). A reading older than 2 hours
  is shown as stale.
- When the API is down: keep the last reading with its age; with none, use built-in
  sample data, **labelled as sample** on screen.

### 4.3 The scene and the zoom

- The world is the map of France, drawn in pixel art (projection and style: §7 and
  ARCHITECTURE § Art direction).
- **Zoom** is continuous, from the whole of France to one region, by mouse wheel,
  pinch, `+`/`−`, and double-click/tap on a region:
  - **France level:** the 12 regions, each showing its dominant sources; the national
    mix in the legend; the grid's big flows between regions (Growth G-002).
  - **Region level:** the region's major power plants at their real places, its
    landmarks (§4.4), towns and terrain; the regional mix in the legend.
  - Between the two, detail fades in and out smoothly (level of detail), never pops.
- **Pan** by drag, arrows or WASD; the camera drifts slowly on its own after a few
  seconds of inactivity, like a screensaver; the viewer can switch the drift off
  (Guillaume, 2026-11-21; B-036, D-074).
- **Survey mode:** play, pause and stop; slow, soft flights from region to region,
  then over France, under discreet controls (Guillaume, 2026-11-21; G-022, B-032).
  It starts with Play, and by itself in screensaver mode; stop flies home. It is
  the only tour, in place of Q-6's idle tour, which was never built (Q-60, D-073).
- **Home button:** one button (and the `Home` key) flies back to the viewer's own
  position (or home region) from anywhere, at any zoom (Q-6).

### 4.4 Landmarks (POIs)

- Each region shows 2 to 4 salient, instantly recognisable landmarks, drawn in code,
  at their real place (register: [`POI.md`](POI.md), GO / NO-GO; candidates are checked
  against §6 before drawing).
- Landmarks are context, not data: they never carry a figure, but they can react to
  the time and weather (lit at night, a lighthouse beam, boats in a port).

### 4.5 Power plants and the data-to-scene mapping

- Major plants are placed at their real location (nuclear sites, large dams, large
  thermal plants, offshore wind farms); diffuse sources (onshore wind, solar,
  bioenergy) stand where the most of them is installed, their number in proportion
  to the region's installed capacity (D-041); small hydro is not drawn.
- Each source has one animation driven by one documented figure (ARCHITECTURE §
  Data-to-scene mapping), e.g. the steam plume of cooling towers follows the regional
  nuclear load factor.
- Consumption is shown by towns: lit windows and the pulse of power lines follow the
  region's consumption relative to its typical range.

### 4.6 Day and night

- The sky, the light and the shadows follow the real position of the sun for the
  place and time (twilights included); the moon shows its real phase.
- At night, towns light up (driven by consumption), landmarks are illuminated, solar
  fields go dark.

### 4.7 Weather

- Live current weather from Open-Meteo (S-005), one reading per region: at the
  viewer's position (rounded) for the viewer's region, at its prefecture for every
  other, so the national view shows each region's own sky (Q-41, D-063): cloud
  cover, rain, snow, fog, thunderstorm, wind.
- The weather is drawn (Q-42, D-064): clouds with their shadows, drifting with the
  wind, rain, snow, fog banks and lightning, in both themes; it explains the data:
  clouds over the solar fields. Wind bending the trees when the turbines spin
  waits in Growth (G-018).

### 4.7b Seasons

- The land follows the season of the date at the viewer's place: winter, spring,
  summer, autumn, with gradual transitions over a few weeks, never a jump on a fixed
  day (D-008).
- Each season changes the land palette and the life on it: bare trees and frost in
  winter, blossom and fresh greens in spring, ripe fields and dry grass in summer,
  red and gold leaves and ploughed fields in autumn. Vineyards, crops and lavender
  follow their own calendar.
- Drawn (Q-44): the land's colours change with the season in both themes, and pixel
  art scatters each season's marks (frost, blossom, ripe crops, turning leaves).
- Snow on the ground comes from the live weather (snow depth where available), not
  from the calendar alone: a snowless winter stays green-brown. Drawn (Q-45): five
  more weather points in the mountain ranges; where a point reports snow, the ground
  at its height or above is drawn under snow, in its range for a range's point, in
  its region for a region's. Inferred from one reading, and the page says so.
- Seasons also show in the data, and the scene must not fight it: long nights and
  lit towns in winter (higher consumption), strong solar in summer.

### 4.8 Learning layer

- A discreet legend: the area's mix (stacked bar), consumption, imports/exports, and
  the time of the reading. Hidden after a few seconds of inactivity; it folds to
  its title, bar and source (Guillaume, 2026-11-22).
- Hover or tap on a plant or landmark: a short caption (name, what it is, the live
  figure it shows). Every caption fact is sourced (AGENTS.md §5).
- The legend and captions never cover the scene for long; the screensaver mode shows
  no UI but where the figures come from, small and faint, so that they stay
  traceable (B-021, D-076).

### 4.9 Screensaver controls

- Screensaver mode (B-021): full screen (`F`, button; `?screensaver` opens it without
  the full screen, which only a press can ask for), cursor hidden when idle, the
  survey mode playing, a Wake Lock request to keep the screen on while in the mode
  (if the browser supports it); `Escape` leaves it. `?season=` imposes a season,
  labelled, for demos and screenshots.
- Keys: zoom, pan, `R` next region, `H` hide/show the legend, `?` help, `Space`
  pause the drift, `P` play or pause the survey mode, `Home` end it (B-032).
  Settings: time-lapse (to watch a day in a minute, with the day's real figures:
  `?timelapse=day`, B-014), weather override and fixed data, for demos and
  screenshots (also as URL settings).
- Weather on or off, in the panel and by `?weather=off`, remembered: off hides the
  clouds, rain and fog; the ground snow stays, so its readings go on (Guillaume,
  2026-11-21; G-020, B-030, D-072).
- The idle drift on or off, in the panel, by `?drift=off` and by `Space`,
  remembered: off, the camera moves only on input (Guillaume, 2026-11-21; G-025,
  B-036, D-074).
- A link to the code repository in the panel (Guillaume, 2026-11-21; G-021, B-031),
  and at the end of the credits (Guillaume, 2026-11-22; B-040).
- `prefers-reduced-motion`: no camera drift, slow animations.
- The page's panel (title, region, language) folds to its title, so a phone shows
  the map (Guillaume, 2026-11-14; B-025).
- Two visual themes, chosen in the panel (« Style ») or by `?theme=`, and
  remembered: the pixel art, and a modern one, smooth, « minimaliste, élégant,
  apaisant » (Guillaume, 2026-11-12; G-011, B-026), the default since D-079
  (Guillaume, 2026-11-21; G-027, B-037), a stored choice kept. Only the drawing
  changes: the camera, the data, the captions and the light are the same.

### 4.10 Localization

- French (default) and English, chosen from the browser's language and switchable.

## 5. Non-functional requirements

- **Targets:** current Chrome, Firefox, Safari and Edge on desktop; mobile browsers
  as a bonus (touch zoom and pan work, no layout breaks).
- **Smooth and frugal:** steady frame rate at the chosen cap on a mid-range laptop,
  low CPU, memory flat over hours (budget: ARCHITECTURE § Performance).
- **Static site** on GitHub Pages; no backend, no API key, no cookies.
- **Resilient:** any API failure degrades to stale or sample data, never to a blank
  or frozen screen.
- **Privacy by design:** the position never leaves the browser except, rounded to
  about 10 km, to the weather API.

## 6. Content and licensing

- Code: **GPL-3.0-or-later**. Project art (sprites drawn in code, screenshots):
  **CC BY-SA 4.0**, listed in `ASSETS.md`.
- No third-party images, sprites or fonts unless CC0 / CC BY / CC BY-SA, with an
  `ASSETS.md` entry.
- **Data:** only open data that is GO in
  [`SOURCES.md` § 1](SOURCES.md#1-data-register), with the attribution each licence
  asks for in the app's credits. Wattscape stays non-commercial (no ads, no subscription), as Open-Meteo's free tier requires.
- **Landmarks:** only public-domain works and natural or generic sites, each GO in
  [`POI.md`](POI.md) before it is drawn (D-004). French freedom of panorama is
  narrow, so recent works (and the Eiffel Tower's light show) stay out.

## 7. Art direction (direction A chosen: Q-1)

Two directions fit the brief; the zoom between France and a region (§4.3) decides
between them.

- **A. Isometric map of France (chosen, Guillaume, 2026-11-11).** France as a pixel-art relief model,
  seen from above at an angle in 2:1 tiles, like a board game or a tabletop diorama;
  drawn north up rather than turned 45° (D-017).
  Zoomed out, a small, elegant map with each region tinted; zoomed in, terrain tiles,
  towns, plants and landmarks as small iso sprites. The zoom is natural, plants sit at
  their real place, and Infinite Jungle shows the style holds up. Cost: we need the
  real shapes of France (coast, regions, relief) baked into tiles, and iso sprites are
  harder to draw.
- **B. Side-scrolling panorama.** An endless horizontal landscape of the region, in
  parallax layers, like a vintage railway poster. Easier to draw, very readable from
  afar, but places are not where they are and the "zoom" can only switch between a
  national and a regional landscape.

Shared principles for either (details: ARCHITECTURE § Art direction):

- **Minimal:** a small fixed palette (about 24 colours), flat shapes, hard pixel
  edges, no anti-aliasing, gradients only by ordered dithering.
- **Colour carries meaning:** each source has one signature colour used for its plants
  and in the legend (nuclear, hydro, wind, solar, thermal, bioenergy); the land
  stays muted so that the energy stands out.
- **Light carries time:** one global light tint (night, blue hour, golden hour, day)
  plus emissive pixels (windows, beacons, plumes lit from below) drawn on top at night.
- **The land carries the season:** one land palette per season, blended cell by
  cell over weeks (§4.7b).
- **Integer scaling** of a low-resolution canvas: crisp pixels at any screen size.
- **Calm, made for contemplation** (Guillaume, 2026-11-12), in every visual theme:
  slow motion, soft contrast, light kept for the energy and the towns.

## 8. Roadmap

Each step ends with a playable deployed build and a questionnaire of open choices.

1. **Step 0 — Skeleton:** repo, tooling, CI, Pages deploy, CSP, i18n (B-001 to B-003).
2. **Step 1 — Data:** location → area, éCO2mix and Open-Meteo clients with recorded
   fixtures, sun and moon, a debug view of the live figures (B-004 to B-007).
3. **Step 2 — Art direction:** mockups of the chosen direction at day and night for
   two regions, a palette, the six source sprites; Guillaume validates (B-008 to
   B-010).
4. **Step 3 — First region:** map, zoom and pan, plants driven by live data, day and
   night, for Normandie, detailed first in Seine-Maritime (Le Havre, Fécamp, Étretat,
   the Paluel and Penly nuclear plants, the Fécamp offshore wind farm), and the
   national view (B-011 to B-015).
5. **Step 4 — All regions:** landmarks and plants for the 12 regions, idle tour
   (B-016 to B-017).
6. **Step 5 — Weather, seasons and learning layer:** weather effects, seasons,
   legend, captions, screensaver mode (B-018 to B-022).

Steps 5 to 7 ran in a different cut (captions, the modern theme, then weather and
seasons); B-021 and B-019 landed after them. What comes next is proposed, with its
order, in
[`BACKLOG.md` § Next steps](BACKLOG.md#next-steps-proposed-2026-11-21-for-guillaume-to-order-prd-q-58)
(Q-58), revised after wave 2 (Q-67, D-083).

## 9. Growth

The feature funnel: ideas land here first, then graduate to `docs/BACKLOG.md`.

| Id    | Idea                                                                                   | Status   |
| ----- | -------------------------------------------------------------------------------------- | -------- |
| G-001 | Département-level zoom, below regions                                                  | proposed |
| G-002 | Physical flows between regions and with neighbouring countries, drawn as moving pulses | proposed |
| G-003 | Plant-by-plant production (RTE "production par groupe") for the large units            | proposed |
| G-004 | CO₂ intensity of the area as a subtle tint of the sky or a smog layer                  | proposed |
| G-005 | Ambient sound (wind, rain, a hum that follows consumption), muted by default           | proposed |
| G-006 | A "day in a minute" replay of today's data                                             | proposed |
| G-007 | Offshore wind farms drawn at sea (Saint-Nazaire, Fécamp, Saint-Brieuc…)                | done     |
| G-008 | Pumped-storage plants (STEP) pumping water uphill at night, from the `pompage` figure  | proposed |
| G-009 | Installable PWA, and a real OS screensaver wrapper                                     | proposed |
| G-010 | Seasonal touches (snow on the Alps in winter, vineyards in autumn colours)             | planned  |
| G-011 | A modern visual theme (smooth, layered), chosen by the user (Guillaume, 2026-11-12)    | done     |
| G-012 | Relief of the neighbouring countries, so the Alps do not end in a cliff at the border  | planned  |
| G-013 | A soak of 4 hours or more, in one stretch (Guillaume, 2026-11-12; B-035)               | planned  |
| G-014 | Warm water shimmering on the sea off the coastal nuclear plants (PRD Q-16, Q-20)       | proposed |
| G-015 | The main rivers of France on the map (Guillaume, 2026-11-13; B-023, D-039)             | done     |
| G-016 | Sharp frame in budget: measure on a GPU, then fewer steps or coarser motion (D-060)    | proposed |
| G-017 | Idle drift in budget: the vignette laid in CSS over the canvas (D-061)                 | proposed |
| G-018 | Wind bending the trees when the turbines spin (§ 4.7; B-018 drifts only the clouds)    | proposed |
| G-019 | Vineyards, crops and lavender on their own calendar (Q-55, D-069)                      | proposed |
| G-020 | Weather on or off, chosen by the viewer (Guillaume, 2026-11-21; B-030)                 | done     |
| G-021 | A link to the code repository in the page (Guillaume, 2026-11-21; B-031)               | done     |
| G-022 | Survey mode: play, pause, stop, slow flights (Guillaume, 2026-11-21; B-032)            | done     |
| G-023 | The wholesale electricity price, if an open, keyless source is GO                      | proposed |
| G-024 | A futuristic, minimal neon theme, lines of light (Guillaume, 2026-11-21; Q-68, B-041)  | done     |
| G-025 | The idle drift switched off by the viewer (Guillaume, 2026-11-21; B-036)               | done     |
| G-026 | Survey lap in budget: longer stays, fewer frames in slow flights (D-075)               | proposed |
| G-027 | The modern theme by default (Guillaume, 2026-11-21; B-037)                             | done     |
| G-028 | Towerless nuclear plants: running told from stopped (Guillaume, 2026-11-21; B-038)     | done     |
| G-029 | The 400 kV lines on the map, from BD TOPO (Guillaume, 2026-12-29, after 380kv.eu)      | proposed |
| G-030 | The exchange at each border, drawn as dots that cross it (2026-12-29; part of G-002)   | proposed |
| G-031 | Wind streaks over each region, from its own reading (Guillaume, 2026-12-29)            | proposed |
| G-032 | The grid's frequency as its pulse, if an open, keyless source is GO (after 380kv.eu)   | proposed |
| G-033 | Each metropolis lit by its own live consumption (éCO2mix métropoles, ODRÉ)             | proposed |
| G-034 | The 400 kV lines breathing with their region's consumption (Guillaume, 2026-12-30)     | proposed |

## 10. Open questions

Each with a recommendation; answers are recorded here with their date, and the
decisions they make are logged in [`DECISIONS.md`](DECISIONS.md).

| Id   | Question                                                        | Recommendation                                                                                       | Answer                                                                |
| ---- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Q-1  | Art direction: isometric map (A) or side panorama (B)?          | A, because the France ↔ region zoom needs a real map                                                 | A; mockups validated (Guillaume, 2026-11-11, D-019)                   |
| Q-2  | Docs and code in English (like Return of the Runners)?          | Yes; the app itself defaults to French                                                               | Yes (Guillaume, 2026-11-11)                                           |
| Q-3  | Licence: GPL-3.0-or-later code, CC BY-SA 4.0 art?               | Yes, same as Return of the Runners (already in `LICENSE`)                                            | Yes (Guillaume, 2026-11-11)                                           |
| Q-4  | Landmarks: only public-domain works, tower lit without sparkle? | Yes (§6); recent works such as the Viaduc de Millau are left out                                     | Yes, and trace each decision (Guillaume, 2026-11-11)                  |
| Q-5  | First region for step 3?                                        | Normandie: coast, cliffs, a port, three nuclear sites, offshore wind; it exercises the most features | Normandie, Seine-Maritime first (Guillaume, 2026-11-11)               |
| Q-6  | Idle tour rhythm                                                | Stay on the home region; every 5 minutes, a 1-minute flight elsewhere                                | Yes, plus a home button and a tour off switch (Guillaume, 2026-11-11) |
| Q-7  | Frame rate cap                                                  | 30 fps: pixel art barely gains from more, and it halves the battery cost                             | Yes (Guillaume, 2026-11-11)                                           |
| Q-8  | Mockups: true isometric (map turned 45°) or north up?           | North up: France stays recognisable at a glance, from afar                                           | North up (Guillaume, 2026-11-11)                                      |
| Q-9  | Region level: 4 km cells, or a finer 1 km relief?               | 1 km: at 4 km a region looks blocky (Normandie mockups)                                              | 1 km (Guillaume, 2026-11-11)                                          |
| Q-10 | 1 km terrain: cliffs at 250 m drops only, shading over 4 km?    | Yes: every 100 m step drew a dark line on the plains (D-022, step-3 screenshots)                     | Yes (Guillaume, 2026-11-12, D-023)                                    |
| Q-11 | Relief abroad, so border mountains do not end in a cliff?       | Yes, after Normandie (B-015): a GO source in SOURCES § 1 first (G-012)                               | Yes, after B-015 (Guillaume, 2026-11-12, D-023)                       |
| Q-12 | On load: show France for 1.5 s, then fly to the region?         | Yes: it says where the region is, and it is short                                                    | Yes (Guillaume, 2026-11-12, D-023)                                    |
| Q-13 | Double-click: zoom ×2 there, or fly to the region clicked?      | Zoom ×2 there: it works at every zoom; a region is one pick in the list away                         | Zoom ×2 there (Guillaume, 2026-11-12, D-023)                          |
| Q-14 | Cooling towers at the 11 sites listed (from memory)?            | Yes until a source says otherwise; Tricastin, Saint-Alban, Blayais and the coast have none           | Yes; offshore wind too, Fécamp first (Guillaume, 2026-11-12, D-027)   |
| Q-15 | Plants at their commune's town hall, a few km off?              | Yes for now: the registry has no coordinates; exact sites with B-017 if a shift shows                | Yes (Guillaume, 2026-11-12, D-027)                                    |
| Q-16 | Nuclear plants without towers: only lit windows at night?       | Yes; a warm-water shimmer on the sea in front can come with Normandie (B-015)                        | Yes (Guillaume, 2026-11-12, D-027)                                    |
| Q-17 | Moving camera: accept ~20 ms frames, or add a 2 km layer?       | Accept: smooth at 30 fps, seconds at a time; a 2 km layer changes the picture (D-028)                | Accept (Guillaume, 2026-11-12, D-028)                                 |
| Q-18 | Towns: communes of 2 000+, drawn at 4 000 people per km²?       | Yes: true sizes, one rule for both views; INSEE urban units later if blobs read badly (D-031)        | Yes (Guillaume, 2026-11-13, D-034)                                    |
| Q-19 | Offshore farms turned by their region's wind load factor?       | Yes: RTE splits onshore and offshore nationally only; revisit if a regional figure comes             | Yes (Guillaume, 2026-11-13, D-034)                                    |
| Q-20 | Warm-water shimmer off Paluel, Penly, Flamanville now?          | Later (G-014): which side the sea lies needs data per site; lit windows suffice for now              | Later, as G-014 (Guillaume, 2026-11-13, D-034)                        |
| Q-21 | Sites with no BD TOPO zone stay at their town hall?             | Yes: 131 of 307, mostly biomass (52) and wind (40) farms; B-017 can revisit                          | Yes (Guillaume, 2026-11-13, D-034)                                    |
| Q-22 | Étretat, the cranes, the lighthouse: do they read as such?      | Yes at a region's scale (about 2 px per km); refine with B-016 if one does not                       | Yes (Guillaume, 2026-11-13, D-034)                                    |
| Q-23 | 14 large plants BD TOPO does not name stay at their town hall?  | Yes: a GO source of coordinates first (e.g. Wikidata, CC0), if a shift shows on screen               | Yes (Guillaume, 2026-11-14, D-044)                                    |
| Q-24 | Rivers from BD TOPO (DS-13), kept and drawn as D-039 says?      | Yes: the source is GO already for plants, same licence; 17 great rivers on France, 92 from close     | Yes (Guillaume, 2026-11-13, D-040)                                    |
| Q-25 | One site per 250 MW of wind or solar, 50 MW of bioenergy?       | Yes: 95 wind, 78 solar and 50 bioenergy sites, as many as before, now where the capacity is (D-041)  | Yes (Guillaume, 2026-11-14, D-044)                                    |
| Q-26 | The 19 landmarks proposed GO in POI.md on 2026-11-13 (D-042)?   | Yes: authors dead for 70 years or more (S-019), or too old; two or more GO in each region            | Yes; alternatives for the NO-GO (Guillaume, 2026-11-14, D-043)        |
| Q-27 | GO on the 70-year rule alone for authors dead in 1942–1947?     | Yes, unsure: war-time extensions were not examined (Eiffel Tower, Lille, Haut-Kœnigsbourg, Fécamp)   | Yes (Guillaume, 2026-11-14, D-043)                                    |
| Q-28 | Restorers known from general knowledge only: draw anyway?       | Source them in Mérimée before drawing (Mont-Saint-Michel, Carcassonne, Beaune, Haut-Kœnigsbourg)     | Source them in Mérimée first (Guillaume, 2026-11-14, D-043)           |
| Q-29 | Rouen cathedral and the Gros-Horloge GO for Normandie (D-043)?  | Yes: medieval, and a clock of the 14th century (S-020); the spire's author is to source in Mérimée   | Yes (Guillaume, 2026-11-14, D-043)                                    |
| Q-30 | Do the twelve landmarks of D-045 read well, dark at night?      | Yes: one or more per region; lit monuments would imitate lighting designs, often protected (P-009)   | Yes (Guillaume, 2026-11-14, D-047)                                    |
| Q-31 | Gros-Horloge drawn with Rouen; P-004, P-011 wait (D-048)?       | Yes: sprites keep their size at every zoom; two this close draw on top of each other                 | Yes (Guillaume, 2026-11-14, D-050)                                    |
| Q-32 | Lighthouse off the Pointe du Raz; vines, lavender wait (D-049)? | Yes: the Raz is a well-known headland; vines and lavender need the seasons (B-022)                   | Yes (Guillaume, 2026-11-14, D-050)                                    |
| Q-33 | Modern theme: shaded relief (A) or stacked flat layers (B)?     | A: the calmest, and it reads in the mountains as in the plains; B gets busy in the Alps (D-055)      | A (Guillaume, 2026-11-14, decision card; D-055)                       |
| Q-34 | Modern theme: accept slower frames while the camera moves?      | Accept for now: still frames are in budget; moving ones are about twice D-028's 25 ms (D-055)        | Fewer pixels while it moves (Guillaume, 2026-11-15, D-056)            |
| Q-35 | The tagline says « en pixel art »: keep it under both themes?   | Keep: it names the project's first look; or drop the words if it reads wrong under the modern one    | Reword (Guillaume, 2026-11-15, D-056)                                 |
| Q-36 | Modern theme sprites: enlarged, smoothed, or drawn anew?        | Drawn anew: fine shapes sit best on the shaded relief; smoothing alone changes little (D-057)        | Drawn anew (Guillaume, 2026-11-16, decision card; D-057)              |
| Q-37 | Modern theme: keep the sharp frame, over the budget at rest?    | Keep: asked for (D-058); 55 ms/s for 30 with the plants moving; B-029 looks for less                 | Keep, optimise later (Guillaume, 2026-11-17, decision card; D-058)    |
| Q-38 | Landmarks drawn without a source: keep the five shapes?         | Keep: details of silhouette (Pilat, Boyard, Nantes, Beaune, Besançon; D-059)                         | Keep all (Guillaume, 2026-11-18; D-059)                               |
| Q-39 | Sharp frame still over budget after B-029: how to go on?        | Measure on a GPU first: the rest may be headless Chromium's; or accept, fewer steps, coarser         | Accept, close B-029 (Guillaume, 2026-11-18, decision card; D-060)     |
| Q-40 | Idle drift over budget after its plate (B-028): how to go on?   | Accept: it adds ~10 ms/s to the plants' 43; a CSS vignette changes the picture                       | Accept, close B-028 (Guillaume, 2026-11-18, decision card; D-061)     |
| Q-41 | Where is the weather the map shows taken?                       | One point per region: its prefecture, or the viewer's rounded position; each region its own sky      | One per region (Guillaume, 2026-11-18, decision card; D-063)          |
| Q-42 | Weather drawing: clouds with shadows (A), or shadows only (B)?  | A: reads at once as a sky, for about B's cost; the plants stay visible between the clouds            | A (Guillaume, 2026-11-19, decision card; D-064)                       |
| Q-43 | Clouds: translucent, and how much?                              | Light: 75 % opaque (modern), a quarter dithered away (pixel art); the map and lit towns show through | Light (Guillaume, 2026-11-19, decision card; D-065)                   |
| Q-44 | Seasons in pixel art: colours only (A), or with marks (B)?      | B: frost, blossom, crops and leaves tell the season at a glance                                      | B (Guillaume, 2026-11-19, decision card; D-067)                       |
| Q-45 | Snow on the ground: where, from one reading per region?         | Add 5 mountain points (Alps, Pyrenees, Massif central, Jura, Vosges), 20 km around each              | Mix (Guillaume, 2026-11-20, in the thread; D-068)                     |
| Q-46 | Weather reading labelled old after 1 hour?                      | Keep: four missed refreshes; the page says so                                                        | Yes (Guillaume, 2026-11-20; D-069)                                    |
| Q-47 | Clouds: 38 km lattice, at most 75 % of the sky?                 | Keep: the map shows through even overcast                                                            | Yes (Guillaume, 2026-11-20; D-069)                                    |
| Q-48 | Shadows 3-10 px to the south-east; dim under overcast?          | Keep: light from the north-west; a storm dims twice as much                                          | Yes (Guillaume, 2026-11-20; D-069)                                    |
| Q-49 | Fog in banks, on land below 600 m only?                         | Keep: fog lies in the valleys and plains                                                             | Yes (Guillaume, 2026-11-20; D-069)                                    |
| Q-50 | Rain and snow density by group; a bolt every 6 s?               | Keep                                                                                                 | Yes (Guillaume, 2026-11-20; D-069)                                    |
| Q-51 | One mean wind for all the clouds, to 8 compass points?          | Keep: clouds do not tear at the borders                                                              | Yes (Guillaume, 2026-11-20; D-069)                                    |
| Q-52 | No weather abroad nor in Corsica?                               | Keep: no reading there                                                                               | Yes (Guillaume, 2026-11-20; D-069)                                    |
| Q-53 | Seasons at their fullest on the 15th; a 6-week turn?            | Keep                                                                                                 | Yes (Guillaume, 2026-11-20; D-069)                                    |
| Q-54 | Pixel art's season colours and marks (about 1 ms)?              | Keep; revisit on the deployed build                                                                  | Yes (Guillaume, 2026-11-20; D-069)                                    |
| Q-55 | Vineyards, crops and lavender on their own calendar?            | Growth, not this step (G-019)                                                                        | Growth (Guillaume, 2026-11-20; D-069)                                 |
| Q-56 | Snow: the 5 range points, by elevation class, inferred?         | Keep: the page says the snow is inferred                                                             | Yes (Guillaume, 2026-11-20; D-069)                                    |
| Q-57 | Bring a branch up to date by merging main (D-066)?              | Confirm: a merge rewrites no published history                                                       | Confirmed (Guillaume, 2026-11-20; D-069)                              |
| Q-58 | Next steps: in which order (BACKLOG § Next steps)?              | Three threads: small settings (B-030, B-031, B-034), survey then screensaver, measures               | Three threads (Guillaume, 2026-11-21, decision card; D-071)           |
| Q-59 | Weather off: stop the weather calls too, and so the snow?       | Yes: off means no call to Open-Meteo; ground snow comes from the same readings                       | Keep the ground snow (Guillaume, 2026-11-21, decision card; D-072)    |
| Q-60 | Survey mode instead of the idle tour of Q-6 (D-006)?            | Yes: one tour, started by Play, and by itself in screensaver mode; stop flies home                   | One tour (Guillaume, 2026-11-21, decision card; D-073)                |
| Q-61 | Survey lap over the 30 ms/s budget: accept, or measure levers?  | None given: accept it, or measure the levers first (PR #62)                                          | Note them for the optimization work (Guillaume, 2026-11-21; D-075)    |
| Q-62 | Screensaver mode: keep the source notes, small and faint?       | Yes: every figure stays traceable (AGENTS.md § 1)                                                    | Yes, to judge in use (Guillaume, 2026-11-21; D-076)                   |
| Q-63 | Modern by default: does a stored « pixel » choice stay?         | Yes: a stored choice was made by hand; only visitors who never chose switch (B-037)                  | Yes, kept (Guillaume, 2026-11-21, decision card; D-079)               |
| Q-64 | Towerless nuclear on or off: the region's figure, or per unit?  | The region's figure now, said in the caption; per unit (DS-08) checked later, as G-003 (B-038)       | The region's figure (Guillaume, 2026-11-21, decision card; D-080)     |
| Q-65 | Where do B-037 and B-038 go in the waves?                       | Wave 2, one thread, B-037 then B-038 on one branch, beside the legend; both before B-033             | Wave 2, one thread (Guillaume, 2026-11-21, decision card; D-081)      |
| Q-66 | Towerless nuclear running: which sign, on the board of four?    | A gauge on the roof: no motion, cheap, the figure itself (B-038)                                     | A beacon on the dome (Guillaume, 2026-11-22, decision card; D-082)    |
| Q-67 | After wave 2: the neon theme before the optimisation?           | Neon (mockups, cost measured) and legend at once; Mac measures any time; then optimise all themes    | Neon and legend first (Guillaume, 2026-11-22, decision card; D-083)   |
| Q-68 | Neon theme: which direction, on the three mockups?              | A, lines of light: the modern theme's shapes outlined; cheapest of the three, plants moving          | A, lines of light (Guillaume, 2026-11-22, decision card; D-084)       |
| Q-69 | Legend for France: the 12 regions summed, or the national row?  | The sum: one request, the plants' step, every mode; within 37 MW of the national row (S-029)         | The sum (Guillaume, 2026-11-22, decision card; D-085)                 |
| Q-70 | Neon weather and seasons: which direction, on the board?        | A, contours: clouds outlined, rain as streaks, the season on the contour lines; costs no more        | A, contours (Guillaume, 2026-11-22, decision card; D-086)             |
| Q-71 | Neon palette: cyan coast, magenta border, violet contours?      | Keep, with amber lamps, a dusk-blue ground by day, black at night (D-084)                            | Yes (Guillaume, 2026-11-28; D-087)                                    |
| Q-72 | Neon plants in their source's colour, landmarks in lavender?    | Keep: nuclear yellow, hydro blue, wind cyan, solar orange, thermal red, bio green                    | Yes (Guillaume, 2026-11-28; D-087)                                    |
| Q-73 | Neon plant brightness 0.35 + 0.65·a, 0.35 with no figure?       | Keep: a missing figure reads dim, never as a stop (B-042)                                            | Yes (Guillaume, 2026-11-28; D-087)                                    |
| Q-74 | Neon seasons: ice blue, green, violet, amber contour lines?     | Keep; look at them again on the deployed build (D-086)                                               | Yes (Guillaume, 2026-11-28; D-087)                                    |
| Q-75 | Neon clouds outlined by group, a veil of a fifth; fog lines?    | Keep: fair white, rain blue, storm violet; fog on 1 scene row in 3                                   | Yes (Guillaume, 2026-11-28; D-087)                                    |
| Q-76 | Neon snow: a lighter ground and white contour lines?            | Keep: also with the weather hidden (D-072)                                                           | Yes (Guillaume, 2026-11-28; D-087)                                    |
| Q-77 | Faint light on the Italian border cliff: accept for now?        | Accept: the relief data stops there; fix it if it shows on a real screen                             | Accepted (Guillaume, 2026-11-28; D-087)                               |
| Q-78 | Neon motion about 1.8 times the modern theme's: accept?         | Accept until the optimisation over the three themes (D-083)                                          | Accepted (Guillaume, 2026-11-28; D-087)                               |
