/**
 * PROTOTYPE (2026-12-29): the layers after fr.380kv.eu — the border balances'
 * parser, the dots and streaks, the baked 400 kV lines and `?proto=`.
 */
import { describe, expect, it } from "vitest";
import { parseBorderRow, parseBorders } from "../src/data/borders.ts";
import { type WeatherReading } from "../src/data/open-meteo.ts";
import { FINE_COLUMNS, FINE_ROWS } from "../src/map/grid.ts";
import { coarseLayer } from "../src/map/layers.ts";
import {
  POWER_LINE_UNITS_PER_KM,
  powerLines,
  unpackPowerLine,
} from "../src/map/power-line-rules.ts";
import { CROSSINGS } from "../src/map/interconnections.ts";
import {
  BORDER_MAX_DOTS,
  borderDots,
  dotsFor,
  windSeeds,
  windStreaks,
  windVector,
} from "../src/scene/grid-overlay.ts";
import { overrideWeather } from "../src/scene/weather.ts";
import { protoFromQuery } from "../src/ui/settings.ts";
import day from "./fixtures/eco2mix/2026-11-12-national-0945z.json";
import night from "./fixtures/eco2mix/2026-11-12-national-0100z.json";

const row = (): Record<string, unknown> => ({ ...(day.results[0] as Record<string, unknown>) });

describe("border balances (éCO2mix national, recorded 2026-12-29)", () => {
  it("reads the day step's five balances and the physical total", () => {
    const parsed = parseBorders(day);
    expect(parsed.ok && parsed.reading).toEqual({
      timeMs: Date.parse("2026-11-12T09:45:00+00:00"),
      mw: { gb: 620, es: 800, it: -2823, ch: -2015, debe: -2935 },
      physicalMw: -6740,
    });
  });
  it("reads the night step", () => {
    const parsed = parseBorders(night);
    expect(parsed.ok && parsed.reading.mw).toEqual({
      gb: -1951,
      es: 1198,
      it: -4200,
      ch: -2015,
      debe: -4133,
    });
  });
  it.each([
    ["a missing balance", { ech_comm_italie: undefined }],
    ["a balance as text", { ech_comm_italie: "-2823" }],
    ["a null balance", { ech_comm_suisse: null }],
    ["an absurd balance", { ech_comm_espagne: 1e9 }],
    ["another perimeter", { perimetre: "Bretagne" }],
    ["a bad time", { date_heure: "2026-11-12T09:44:00+00:00" }],
  ])("rejects %s", (_, change) => {
    expect(parseBorderRow({ ...row(), ...change }).ok).toBe(false);
  });
  it("rejects an answer that is not a records answer", () => {
    expect(parseBorders([]).ok).toBe(false);
    expect(parseBorders({ results: [] }).ok).toBe(false);
  });
});

describe("border dots", () => {
  it("shows none under 50 MW, one per 750 MW, at most six, none for NaN", () => {
    expect([0, 49, -49, 50, 750, 751, -3000, 1e5, Number.NaN].map(dotsFor)).toEqual([
      0,
      0,
      0,
      1,
      1,
      2,
      4,
      BORDER_MAX_DOTS,
      0,
    ]);
  });
  it("runs out of France for an export and into it for an import", () => {
    const reading = { timeMs: 0, mw: { gb: 0, es: 800, it: -800, ch: 0, debe: 0 }, physicalMw: 0 };
    const along = (border: "es" | "it", t: number): number => {
      const c = CROSSINGS.find((x) => x.border === border);
      const d = borderDots(reading, t).find((x) => x.border === border);
      if (c === undefined || d === undefined) throw new Error("no dot");
      return (d.x - c.x) * c.ux + (d.y - c.y) * c.uy;
    };
    expect(along("it", 1.2)).toBeGreaterThan(along("it", 0.3)); // export: outwards
    expect(along("es", 1.2)).toBeLessThan(along("es", 0.3)); // import: inwards
  });
  it("gives the same dots at the same time", () => {
    const parsed = parseBorders(day);
    if (!parsed.ok) throw new Error(parsed.reason);
    expect(borderDots(parsed.reading, 2.5)).toEqual(borderDots(parsed.reading, 2.5));
  });
});

describe("wind streaks", () => {
  const reading = (kmh: number, from: number): WeatherReading => {
    const base = overrideWeather("clear", 0)["11"];
    if (base === undefined) throw new Error("no override");
    return { ...base, windSpeedKmh: kmh, windFromDeg: from };
  };
  it("blows the way the reading says: a wind from the north blows south", () => {
    const v = windVector(reading(20, 0));
    expect(v?.uy).toBeCloseTo(1);
    expect(v?.ux).toBeCloseTo(0);
    expect(windVector(reading(20, 270))?.ux).toBeCloseTo(1);
  });
  it("shows no streak in calm air", () => {
    expect(windVector(reading(1, 90))).toBeNull();
  });
  it("draws streaks only over the regions with a reading", () => {
    const layer = coarseLayer();
    const only = windStreaks(layer, { "28": reading(30, 270) }, 1);
    const seeds = windSeeds(layer).filter((s) => s.region === "28");
    expect(only.length).toBe(seeds.length);
    expect(windStreaks(layer, {}, 1)).toEqual([]);
  });
  it("gives the same streaks at the same time", () => {
    const layer = coarseLayer();
    const weather = { "53": reading(45, 260) };
    expect(windStreaks(layer, weather, 3.3)).toEqual(windStreaks(layer, weather, 3.3));
  });
});

describe("the baked 400 kV lines", () => {
  it("unpacks a line from its first point and steps", () => {
    expect([...unpackPowerLine("10 20 3 -4 -1 0")]).toEqual([10, 20, 13, 16, 12, 16]);
    expect(() => unpackPowerLine("10 20 3")).toThrow();
    expect(() => unpackPowerLine("10 x")).toThrow();
  });
  it("has every point on the map", () => {
    const lines = powerLines();
    expect(lines.length).toBeGreaterThan(1000);
    for (const line of lines)
      for (let k = 0; k < line.length; k += 2) {
        const x = (line[k] ?? -1) / POWER_LINE_UNITS_PER_KM;
        const y = (line[k + 1] ?? -1) / POWER_LINE_UNITS_PER_KM;
        expect(x >= 0 && x < FINE_COLUMNS && y >= 0 && y < FINE_ROWS).toBe(true);
      }
  });
});

describe("?proto=", () => {
  it.each([
    ["", []],
    ["?proto=all", ["lines", "borders", "wind"]],
    ["?proto=wind,lines", ["lines", "wind"]],
    ["?proto=moon", []],
    ["?proto=lines&proto=wind", []],
  ])("%s", (search, layers) => {
    expect([...protoFromQuery(search)]).toEqual(layers);
  });
});
