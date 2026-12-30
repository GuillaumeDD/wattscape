/**
 * The scene model (B-011): everything a frame shows, independent of how it is drawn.
 * A theme (src/render/theme.ts) turns a scene into pixels; the pixel-art theme is
 * the first, and a second one can come later without touching the model (PRD
 * G-011). Pure: a scene is plain data, built from the map, the camera and the light.
 */
import {
  type Eco2mixReading,
  freshness,
  REGION_CODES,
  type RegionCode,
  type RegionalReadings,
  type Source,
} from "../data/eco2mix.ts";
import { type CellRegion, positionOfKm } from "../map/grid.ts";
import { type TerrainLayer } from "../map/layers.ts";
import { type Landmark } from "../map/landmarks.ts";
import { type PlantSite } from "../map/plants.ts";
import { URBAN_DENSITY } from "../map/town-rules.ts";
import { TOWNS_PACKED } from "../map/towns.ts";
import { ditherLevel } from "../render/dither.ts";
import { type Light, lightAt } from "../sky/light.ts";
import { sunPosition } from "../sky/sun.ts";
import { type Camera } from "./camera.ts";
import { type RegionalWeather } from "./weather.ts";
import { type SeasonState } from "./season.ts";
import { type GridOverlay } from "./grid-overlay.ts";

/** A town: a commune of 2 000 inhabitants or more, at its chef-lieu (B-015, D-031). */
export interface Town {
  /** Map kilometres (src/map/grid.ts), to 0.1 km. */
  readonly x: number;
  readonly y: number;
  /** INSEE population. */
  readonly population: number;
  /** The commune's cadastral area, km². */
  readonly areaKm2: number;
}

/** A plant as the scene shows it: where, and how hard it works (ARCHITECTURE § Data-to-scene mapping). */
export interface ScenePlant {
  readonly site: PlantSite;
  /**
   * The load factor of its technology in its region, 0 to 1 (`tch_*` / 100, clamped:
   * the API sends up to 125 %), or null when there is no figure to show (no reading,
   * a reading dated in the future, or no such capacity in éCO2mix): the plant is then
   * drawn idle, with no motion and no glow, never with a guessed value.
   */
  readonly activity: number | null;
  /**
   * The figure behind it, for its caption (B-020): the load factor of its technology
   * in its region as éCO2mix gives it, % (null when éCO2mix gives none), and the time
   * of that reading; null when no reading is shown.
   */
  readonly figure: { readonly loadFactorPct: number | null; readonly timeMs: number } | null;
}

export interface Scene {
  /** Size of the pixel buffer the scene is drawn into. */
  readonly width: number;
  readonly height: number;
  readonly camera: Camera;
  readonly light: Light;
  /** The region the viewer chose, set apart from the others; null on the national view. */
  readonly focus: CellRegion | null;
  /** The 4 km layer, always there. */
  readonly coarse: TerrainLayer;
  /** The 1 km layer, once loaded; null until then. */
  readonly fine: TerrainLayer | null;
  /**
   * How much of the 1 km layer shows over the 4 km one: a dither level, 0 (none) to 16
   * (all). Between the two, a crossfade by ordered dithering, so detail never pops.
   */
  readonly detail: number;
  readonly towns: readonly Town[];
  /** The plants that may show, with their activity; the theme picks by size and scale. */
  readonly plants: readonly ScenePlant[];
  /** How lit each region's towns are at night (`townLights`). */
  readonly townLights: TownLights;
  /** The landmarks that may show (GO in docs/POI.md), drawn at full sprite size only. */
  readonly landmarks: readonly Landmark[];
  /**
   * Each region's current weather (src/scene/weather.ts); a region without a reading
   * to show is absent, and shows none.
   */
  readonly weather: RegionalWeather;
  /**
   * The viewer turned the weather off (B-030, D-072): no clouds, rain or fog; the
   * snow on the ground, from the same readings, still lies. Absent: the weather shows.
   */
  readonly weatherHidden?: boolean;
  /** The clock's time, ms: the clouds drift with the wind (src/scene/clouds.ts). */
  readonly timeMs: number;
  /** The season of the clock's date, and how far the land has turned (src/scene/season.ts). */
  readonly season: SeasonState;
  /**
   * PROTOTYPE (2026-12-29): the 400 kV lines, the border exchanges and the wind
   * (src/scene/grid-overlay.ts), drawn by the modern theme only. Absent: none.
   */
  readonly gridOverlay?: GridOverlay;
}

/**
 * How lit the towns of each region are at night, 0 to 1: where its consumption stands
 * in its typical range. A region without a figure is absent, and its towns show no
 * lamps (ARCHITECTURE § Data-to-scene mapping).
 */
export type TownLights = Readonly<Partial<Record<RegionCode, number>>>;

/** A region's typical consumption, MW: its 5th and 95th percentiles over a year. */
export interface ConsumptionRange {
  readonly p5: number;
  readonly p95: number;
}

/** Below this scale (pixels per km) the 4 km layer shows alone. */
export const DETAIL_FROM_SCALE = 0.5;
/** From this scale up, the 1 km layer shows alone. */
export const DETAIL_FULL_SCALE = 0.7;

/** The level of detail a scale asks for (0–16), linear between the two scales above. */
export function detailForScale(scale: number): number {
  return ditherLevel((scale - DETAIL_FROM_SCALE) / (DETAIL_FULL_SCALE - DETAIL_FROM_SCALE));
}

let towns: readonly Town[] | null = null;

/** The baked towns (src/map/towns.ts), largest first, decoded once. */
export function bakedTowns(): readonly Town[] {
  if (towns !== null) return towns;
  towns = TOWNS_PACKED.split(";").map((entry) => {
    const [x = 0, y = 0, population = 0, hectares = 0] = entry.split(" ").map(Number);
    return { x: x / 10, y: y / 10, population, areaKm2: hectares / 100 };
  });
  return towns;
}

/**
 * How many cells of `km` kilometres a town covers: its population at URBAN_DENSITY,
 * never more than its commune's area, rounded to the nearest cell; and at least one
 * when its population alone would round to one, so a dense suburb on a small commune
 * still shows. At 4 km, towns under 32 000 inhabitants cover none and do not show; at
 * 1 km, every town shows.
 */
export function townCellCount(town: Town, km: number): number {
  const cell = km * km;
  const built = town.population / URBAN_DENSITY;
  const cells = Math.floor(Math.min(built, town.areaKm2) / cell + 0.5);
  return cells === 0 && built >= cell / 2 ? 1 : cells;
}

/**
 * The light of a view at an instant: from the sun at the view's centre (one light for
 * the whole view, ARCHITECTURE § Camera and controls), its darkness rounded to a
 * sixteenth of a step, the dithering's own resolution, so that the picture changes
 * only when the light visibly does. A view off the globe reads as night.
 */
export function viewLight(camera: Camera, timeMs: number): Light {
  const at = positionOfKm(camera.x, camera.y);
  const sun = sunPosition(timeMs, at.latitude, at.longitude);
  const light = lightAt(sun?.geometricElevationDeg ?? Number.NaN);
  return { ...light, darkness: Math.round(light.darkness * 16) / 16 };
}

/** The figure that drives a source's plants: its regional load factor (`tch_*`). */
export function activityOf(reading: Eco2mixReading | undefined, source: Source): number | null {
  const pct = reading?.loadFactorPct[source];
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return null;
  return Math.min(1, Math.max(0, pct / 100));
}

/**
 * Every plant with the activity its region's latest reading gives it. A reading dated
 * in the future (a wrong clock, or a bad answer) shows nothing; a stale one still
 * shows, labelled as such by the page (ARCHITECTURE § Data sources).
 */
export function scenePlants(
  sites: readonly PlantSite[],
  readings: RegionalReadings | null,
  nowMs: number,
): ScenePlant[] {
  return sites.map((site) => {
    const reading = readings?.byRegion[site.region];
    const shown =
      reading !== undefined && freshness(reading, nowMs) !== "future" ? reading : undefined;
    const pct = shown?.loadFactorPct[site.source];
    return {
      site,
      activity: activityOf(shown, site.source),
      figure:
        shown === undefined
          ? null
          : {
              loadFactorPct: pct !== null && pct !== undefined && Number.isFinite(pct) ? pct : null,
              timeMs: shown.timeMs,
            },
    };
  });
}

/**
 * Where a reading's consumption stands in its region's typical range: 0 at the 5th
 * percentile or below, 1 at the 95th or above, linear in between; null without a
 * figure, or with a range that is not one.
 */
export function townLightOf(
  reading: Eco2mixReading | undefined,
  range: ConsumptionRange | undefined,
): number | null {
  const mw = reading?.consumptionMw;
  if (mw === undefined || range === undefined || !Number.isFinite(mw)) return null;
  const { p5, p95 } = range;
  if (!Number.isFinite(p5) || !Number.isFinite(p95) || !(p95 > p5)) return null;
  return Math.min(1, Math.max(0, (mw - p5) / (p95 - p5)));
}

/**
 * The towns' light of every region from its latest reading, with the same rule as
 * the plants: a reading dated in the future shows nothing, a stale one still shows.
 */
export function townLights(
  readings: RegionalReadings | null,
  ranges: Readonly<Partial<Record<RegionCode, ConsumptionRange>>>,
  nowMs: number,
): TownLights {
  const lights: Partial<Record<RegionCode, number>> = {};
  for (const region of REGION_CODES) {
    const reading = readings?.byRegion[region];
    if (reading === undefined || freshness(reading, nowMs) === "future") continue;
    const light = townLightOf(reading, ranges[region]);
    if (light !== null) lights[region] = light;
  }
  return lights;
}
