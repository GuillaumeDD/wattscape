/**
 * PROTOTYPE (thread « Prototyper lignes, interconnexions et vent », 2026-12-29).
 * The 400 kV lines of the baked map (`src/map/power-lines.ts`): how they are packed,
 * and unpacked once. Integers from the packed file to the points, like the rivers
 * (src/map/river-lines.ts), so every engine reads the same lines.
 */
import { POWER_LINES_PACKED } from "./power-lines.ts";

/** Packed positions are tenths of a map kilometre (src/map/grid.ts). */
export const POWER_LINE_UNITS_PER_KM = 10;

/** Unpacks one line: x0 y0 then the steps to each next point. Throws on a bad entry. */
export function unpackPowerLine(packed: string): Int32Array {
  if (!/^-?\d+( -?\d+)*$/.test(packed)) throw new Error("power line: malformed entry");
  const steps = packed.split(" ").map(Number);
  if (steps.length < 4 || steps.length % 2 !== 0) throw new Error("power line: odd entry");
  const out = new Int32Array(steps.length);
  for (let k = 0; k < steps.length; k++)
    out[k] = k < 2 ? (steps[k] ?? 0) : (out[k - 2] ?? 0) + (steps[k] ?? 0);
  return out;
}

let lines: readonly Int32Array[] | null = null;

/** The baked 400 kV lines, decoded once. */
export function powerLines(): readonly Int32Array[] {
  lines ??= POWER_LINES_PACKED.map(unpackPowerLine);
  return lines;
}
