/**
 * PROTOTYPE (thread « Prototyper lignes, interconnexions et vent », 2026-12-29).
 * Where the scene shows the exchanges at each border: the points where a 400 kV line
 * of BD TOPO (src/map/power-lines.ts) ends within 4 km of foreign land, found by a
 * script over the baked lines on 2026-12-29 (map kilometres, rounded to 0.5 km), and
 * the way out of France there. A border's balance (src/data/borders.ts) is shown at
 * each of its crossings: éCO2mix gives no figure per line.
 *
 * Left out: the line end near Basel (47.65° N, 7.47° E), which could lead to Germany
 * or to Switzerland. Great Britain has no land line: its point is in the Strait of
 * Dover, 51.0° N, 1.5° E (provisional: where the links land is not sourced yet).
 */
import { type Border } from "../data/borders.ts";

export interface Crossing {
  readonly border: Border;
  /** Map kilometres (src/map/grid.ts). */
  readonly x: number;
  readonly y: number;
  /** The way out of France, a unit vector in map kilometres (east, south). */
  readonly ux: number;
  readonly uy: number;
}

const S = Math.SQRT1_2;

export const CROSSINGS: readonly Crossing[] = [
  // Great Britain, across the strait (provisional point).
  { border: "gb", x: 528, y: 22, ux: 0, uy: -1 },
  // Spain: the Basque coast and the Roussillon.
  { border: "es", x: 280, y: 875.5, ux: 0, uy: 1 },
  { border: "es", x: 601.5, y: 982.5, ux: 0, uy: 1 },
  // Italy: the Tarentaise and the Maurienne.
  { border: "it", x: 940.5, y: 614, ux: 1, uy: 0 },
  { border: "it", x: 946.5, y: 667, ux: 1, uy: 0 },
  // Switzerland: Geneva and the Jura.
  { border: "ch", x: 876.5, y: 550.5, ux: 1, uy: 0 },
  { border: "ch", x: 954, y: 418, ux: 1, uy: 0 },
  // Belgium: Lille, the Ardennes, Longwy.
  { border: "debe", x: 662, y: 61.5, ux: S, uy: -S },
  { border: "debe", x: 779.5, y: 128, ux: S, uy: -S },
  { border: "debe", x: 856.5, y: 191, ux: 0, uy: -1 },
  // Germany: the Saar and the Rhine.
  { border: "debe", x: 924, y: 214.5, ux: S, uy: -S },
  { border: "debe", x: 991.5, y: 366, ux: 1, uy: 0 },
  { border: "debe", x: 994, y: 354.5, ux: 1, uy: 0 },
];
