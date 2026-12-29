/**
 * PROTOTYPE (thread « Prototyper lignes, interconnexions et vent », 2026-12-29).
 * Draws the three layers inspired by fr.380kv.eu (src/scene/grid-overlay.ts) in the
 * modern theme, at the sharp density, into docs/screenshots/proto-grid-*.png:
 *
 *   node --experimental-strip-types tools/proto-grid-shots.ts [out-dir]
 *
 * The plants and the borders are recorded steps of 2026-11-12 (DS-01, DS-02): 09:45
 * UTC by day, 01:00 UTC at night. The wind is IMPOSED, not a reading: the cloud
 * session had spent Open-Meteo's daily quota (HTTP 429, 2026-12-29); each region gets
 * a hand-typed wind below, so that the shots show winds that differ by region.
 */
import { parseBorders } from "../src/data/borders.ts";
import { type RegionCode } from "../src/data/eco2mix.ts";
import { type WeatherReading } from "../src/data/open-meteo.ts";
import { coarseLayer } from "../src/map/layers.ts";
import { type CellRegion, kmOf } from "../src/map/grid.ts";
import { drawModernScene, MODERN_SHARP_DENSITY } from "../src/render/modern-theme.ts";
import { createSurface } from "../src/render/surface.ts";
import { areaBox, type Camera, fitBox } from "../src/scene/camera.ts";
import { type RegionalWeather, overrideWeather } from "../src/scene/weather.ts";
import { referenceScene, WEATHER_TIME_MS } from "../e2e/reference-frames.ts";
import dayBorders from "../tests/fixtures/eco2mix/2026-11-12-national-0945z.json" with { type: "json" };
import nightBorders from "../tests/fixtures/eco2mix/2026-11-12-national-0100z.json" with { type: "json" };
import { writePng } from "./png.ts";

const OUT = process.argv[2] ?? "docs/screenshots";
const WIDTH = 480;
const HEIGHT = 270;
const coarse = coarseLayer();

/** Imposed winds, km/h and the direction they blow from (NOT readings). */
const WINDS: Readonly<Record<RegionCode, readonly [number, number]>> = {
  "11": [18, 250],
  "24": [22, 240],
  "27": [14, 200],
  "28": [38, 270],
  "32": [30, 260],
  "44": [16, 220],
  "52": [34, 250],
  "53": [45, 260],
  "75": [26, 290],
  "76": [40, 320],
  "84": [8, 180],
  "93": [55, 330],
};

function imposedWind(): RegionalWeather {
  const base = overrideWeather("clear", WEATHER_TIME_MS)["11"];
  if (base === undefined) throw new Error("no override");
  const out: Partial<Record<RegionCode, WeatherReading>> = {};
  for (const [region, [kmh, from]] of Object.entries(WINDS) as [
    RegionCode,
    readonly [number, number],
  ][])
    out[region] = { ...base, windSpeedKmh: kmh, windFromDeg: from };
  return out;
}

const views: [string, CellRegion | null, Camera][] = [
  ["france", null, fitBox(areaBox(coarse, null), WIDTH, HEIGHT)],
  ["normandie", "28", fitBox(areaBox(coarse, "28"), WIDTH, HEIGHT)],
  ["auvergne-rhone-alpes", "84", fitBox(areaBox(coarse, "84"), WIDTH, HEIGHT)],
  ["alpes-frontiere", "84", { ...kmOf(45.7, 6.6), scale: 1.6 }],
];

const borders = (night: boolean) => {
  const parsed = parseBorders(night ? nightBorders : dayBorders);
  if (!parsed.ok) throw new Error(parsed.reason);
  return parsed.reading;
};

for (const [name, focus, camera] of views)
  for (const [time, elevation] of [
    ["jour", 35],
    ["nuit", -20],
  ] as const) {
    const night = elevation < 0;
    for (const [variant, seconds] of [
      ["a", 0.4],
      ["b", 1.9],
    ] as const) {
      if (variant === "b" && name !== "france") continue;
      const scene = {
        ...referenceScene(focus, camera, elevation),
        weather: imposedWind(),
        timeMs: WEATHER_TIME_MS,
        gridOverlay: { lines: true, borders: borders(night), wind: true },
      };
      const out = createSurface(WIDTH * MODERN_SHARP_DENSITY, HEIGHT * MODERN_SHARP_DENSITY);
      const drawn = drawModernScene(scene, out);
      drawn.animate(out, seconds);
      const file = `${OUT}/proto-grid-${name}-${time}${variant === "b" ? "-t1.9" : ""}.png`;
      writePng(file, out);
      console.log(file);
    }
  }
