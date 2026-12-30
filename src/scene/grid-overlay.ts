/**
 * PROTOTYPE (thread « Prototyper lignes, interconnexions et vent », 2026-12-29),
 * after fr.380kv.eu: three layers over the map, each from a named figure.
 *
 * - the 400 kV lines (src/map/power-lines.ts, BD TOPO), with a glow that breathes in
 *   place, faster and brighter the more the region consumes for its habit: it has no
 *   direction, since no source gives the flow of a line;
 * - the exchanges at each border (src/data/borders.ts, éCO2mix national): dots that
 *   cross the border outwards for an export, inwards for an import, more of them for
 *   more MW;
 * - the wind (Open-Meteo, one reading per region): streaks over the region's land
 *   that blow the way its reading says, faster for a stronger wind.
 *
 * Pure: where a dot or a streak is depends on the inputs and the animation time only
 * (no Math.random); its trigonometry only animates (AGENTS.md § Determinism).
 */
import { type Border, type BorderReading } from "../data/borders.ts";
import { REGION_CODES, type RegionCode } from "../data/eco2mix.ts";
import { type WeatherReading } from "../data/open-meteo.ts";
import { regionOfKind } from "../map/grid.ts";
import { CROSSINGS, type Crossing } from "../map/interconnections.ts";
import { type TerrainLayer } from "../map/layers.ts";
import { type RegionalWeather } from "./weather.ts";

/** Which of the three layers show (`?proto=lines,borders,wind`). */
export interface GridOverlay {
  readonly lines: boolean;
  /** The border balances to show, or null: no dots. */
  readonly borders: BorderReading | null;
  readonly wind: boolean;
}

// ---- Lines ------------------------------------------------------------------

/** Seconds a breath of the glow takes at a region's lowest and highest usual consumption. */
export const GLOW_SLOW_S = 6;
export const GLOW_FAST_S = 2.5;

/**
 * How much the lines of a region glow, 0 to 1, at an animation time (seconds), for the
 * level that lights its towns (`townLights`: 0 at the 5th percentile of its
 * consumption, 1 at the 95th).
 */
export function lineGlow(level: number, seconds: number): number {
  if (!Number.isFinite(level)) return 0;
  const l = Math.min(1, Math.max(0, level));
  const period = GLOW_SLOW_S + (GLOW_FAST_S - GLOW_SLOW_S) * l;
  const breath = 0.5 - 0.5 * Math.cos((2 * Math.PI * seconds) / period);
  return (0.35 + 0.6 * l) * breath;
}

// ---- Borders ----------------------------------------------------------------

/** Below this balance, MW, a border shows no dots: nothing worth a motion crosses. */
export const BORDER_QUIET_MW = 50;
/** One dot per this many MW of the balance, rounded up… */
export const BORDER_MW_PER_DOT = 750;
/** …and never more than this many. */
export const BORDER_MAX_DOTS = 6;
/** A dot runs this far either side of the border, km. */
export const BORDER_REACH_KM = 20;
/** Seconds a dot takes to cross from one end to the other. */
export const BORDER_TRIP_S = 3;

/** How many dots a balance shows: 0 when quiet, 1 to BORDER_MAX_DOTS otherwise. */
export function dotsFor(mw: number): number {
  if (!Number.isFinite(mw) || Math.abs(mw) < BORDER_QUIET_MW) return 0;
  return Math.min(BORDER_MAX_DOTS, Math.ceil(Math.abs(mw) / BORDER_MW_PER_DOT));
}

export interface BorderDot {
  readonly border: Border;
  /** Map kilometres. */
  readonly x: number;
  readonly y: number;
  /** 0 to 1: how visible, fading in and out at the ends of the run. */
  readonly alpha: number;
  readonly exporting: boolean;
}

/** The dots of every crossing at an animation time, seconds. */
export function borderDots(reading: BorderReading, seconds: number): BorderDot[] {
  const out: BorderDot[] = [];
  for (const c of CROSSINGS) out.push(...crossingDots(c, reading.mw[c.border], seconds));
  return out;
}

function crossingDots(c: Crossing, mw: number, seconds: number): BorderDot[] {
  const n = dotsFor(mw);
  const exporting = mw < 0;
  const out: BorderDot[] = [];
  for (let k = 0; k < n; k++) {
    const t = (((seconds / BORDER_TRIP_S + k / n) % 1) + 1) % 1;
    // From inside to outside for an export, the other way for an import.
    const along = (exporting ? 2 * t - 1 : 1 - 2 * t) * BORDER_REACH_KM;
    out.push({
      border: c.border,
      x: c.x + c.ux * along,
      y: c.y + c.uy * along,
      alpha: Math.min(1, 4 * t, 4 * (1 - t)),
      exporting,
    });
  }
  return out;
}

// ---- Wind -------------------------------------------------------------------

/** A streak every this many km over the land, on a lattice. */
export const WIND_SPACING_KM = 20;
/** Below this speed, km/h, the air is calm: no streak. */
export const WIND_CALM_KMH = 2;
/** Map km a streak travels per animation second, per km/h of wind. */
export const WIND_KM_PER_S_PER_KMH = 0.15;
/** Seconds a streak lives, fading in and out, before it starts again from its point. */
export const WIND_LIFE_S = 4;

export interface WindSeed {
  readonly region: RegionCode;
  /** Its lattice point, map km. */
  readonly x: number;
  readonly y: number;
  /** 0 to 1, from the point: streaks do not all start together. */
  readonly phase: number;
}

/** A small integer hash (no Math.random). */
function hash(a: number, b: number): number {
  let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return (h ^ (h >>> 12)) >>> 0;
}

const seeds = new WeakMap<TerrainLayer, readonly WindSeed[]>();

/**
 * The lattice points of the 4 km layer over French land of the 12 regions (Corsica
 * has no reading), each nudged inside its lattice square by a hash, so the streaks
 * do not line up.
 */
export function windSeeds(layer: TerrainLayer): readonly WindSeed[] {
  const known = seeds.get(layer);
  if (known !== undefined) return known;
  const out: WindSeed[] = [];
  const { km, columns, rows, kinds } = layer;
  const step = Math.round(WIND_SPACING_KM / km);
  for (let r = 0; r < rows; r += step)
    for (let c = 0; c < columns; c += step) {
      const h = hash(c, r);
      const cc = Math.min(columns - 1, c + (h % step));
      const rr = Math.min(rows - 1, r + ((h >>> 8) % step));
      const region = regionOfKind(kinds[rr * columns + cc] ?? 0);
      if (region === null || !(REGION_CODES as readonly string[]).includes(region)) continue;
      out.push({
        region: region as RegionCode,
        x: (cc + 0.5) * km,
        y: (rr + 0.5) * km,
        phase: ((h >>> 16) & 0xff) / 256,
      });
    }
  seeds.set(layer, out);
  return out;
}

export interface Streak {
  /** Head and tail, map km. */
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly alpha: number;
}

/** Where the wind of a reading blows to, a unit vector (east, south), and its speed. */
export function windVector(
  reading: WeatherReading,
): { ux: number; uy: number; kmh: number } | null {
  const kmh = reading.windSpeedKmh;
  if (!Number.isFinite(kmh) || kmh < WIND_CALM_KMH) return null;
  // From the north (0°) blows to the south: +y on the map.
  const to = ((reading.windFromDeg + 180) * Math.PI) / 180;
  return { ux: Math.sin(to), uy: -Math.cos(to), kmh };
}

/** The streaks of every region with a reading, at an animation time, seconds. */
export function windStreaks(
  layer: TerrainLayer,
  weather: RegionalWeather,
  seconds: number,
): Streak[] {
  const vectors = new Map<RegionCode, { ux: number; uy: number; kmh: number }>();
  for (const region of REGION_CODES) {
    const reading = weather[region];
    const v = reading === undefined ? null : windVector(reading);
    if (v !== null) vectors.set(region, v);
  }
  const out: Streak[] = [];
  for (const seed of windSeeds(layer)) {
    const v = vectors.get(seed.region);
    if (v === undefined) continue;
    const t = (((seconds / WIND_LIFE_S + seed.phase) % 1) + 1) % 1;
    const travel = v.kmh * WIND_KM_PER_S_PER_KMH * WIND_LIFE_S;
    // Centred on its point, so a region's streaks stay over the region.
    const head = (t - 0.5) * travel;
    const length = Math.min(12, Math.max(3, v.kmh * 0.3));
    out.push({
      x0: seed.x + v.ux * head,
      y0: seed.y + v.uy * head,
      x1: seed.x + v.ux * (head - length),
      y1: seed.y + v.uy * (head - length),
      alpha: Math.min(1, 3 * t, 3 * (1 - t)),
    });
  }
  return out;
}
