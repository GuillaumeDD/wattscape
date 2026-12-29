/**
 * PROTOTYPE (thread « Prototyper lignes, interconnexions et vent », 2026-12-29).
 * The exchanges at each border, from the national éCO2mix real-time dataset (DS-02,
 * S-009, S-033): `ech_comm_*`, the **commercial** balance with each neighbour (what was
 * traded), « exportateur si négatif, importateur si positif » (field descriptions,
 * read 2026-12-29). Not the physical flow: éCO2mix gives that only in total
 * (`ech_physiques`), never per border.
 */
import { fetchJson, Invalid, isRecord, type Result, safely } from "./fetch-json.ts";

/** The five balances éCO2mix gives, one per neighbour or zone. */
export const BORDERS = ["gb", "es", "it", "ch", "debe"] as const;
export type Border = (typeof BORDERS)[number];

const FIELDS: Readonly<Record<Border, string>> = {
  gb: "ech_comm_angleterre",
  es: "ech_comm_espagne",
  it: "ech_comm_italie",
  ch: "ech_comm_suisse",
  debe: "ech_comm_allemagne_belgique",
};

export interface BorderReading {
  /** Start of the 15-minute step, ms since the epoch. */
  readonly timeMs: number;
  /** Commercial balance per border, MW: positive = France imports, negative = it exports. */
  readonly mw: Readonly<Record<Border, number>>;
  /** Net physical exchanges of France, MW, same sign. */
  readonly physicalMw: number;
}

/** No interconnection of France carries more than this; anything beyond is not ours. */
const MAX_ABS_MW = 30_000;
const ISO_STEP = /^\d{4}-\d{2}-\d{2}T\d{2}:(00|15|30|45):00(\+00:00|Z)$/;

function figure(row: Record<string, unknown>, key: string): number {
  const value = row[key];
  if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > MAX_ABS_MW)
    throw new Invalid(`${key}: not a figure`);
  return value;
}

/** Parses one row of the national dataset. Never throws. */
export function parseBorderRow(row: unknown): Result<BorderReading> {
  return safely(() => {
    if (!isRecord(row)) throw new Invalid("not a row");
    if (row.perimetre !== "France") throw new Invalid("perimetre: not France");
    const time = row.date_heure;
    if (typeof time !== "string" || !ISO_STEP.test(time))
      throw new Invalid("date_heure: bad format");
    const timeMs = Date.parse(time);
    if (!Number.isFinite(timeMs)) throw new Invalid("date_heure: not a date");
    const mw = {} as Record<Border, number>;
    for (const border of BORDERS) mw[border] = figure(row, FIELDS[border]);
    return { timeMs, mw, physicalMw: figure(row, "ech_physiques") };
  });
}

/** Parses a records answer (its first row). Never throws. */
export function parseBorders(body: unknown): Result<BorderReading> {
  if (!isRecord(body) || !Array.isArray(body.results))
    return { ok: false, reason: "not a records answer" };
  return parseBorderRow(body.results[0]);
}

const API = "https://odre.opendatasoft.com/api/explore/v2.1/catalog/datasets";

/** The latest published national step that has its exchanges. */
export function bordersUrl(): string {
  const params = new URLSearchParams({
    where: "consommation is not null and ech_comm_italie is not null",
    order_by: "date_heure desc",
    limit: "1",
  });
  return `${API}/eco2mix-national-tr/records?${params.toString()}`;
}

export function fetchBorders(
  fetchFn: typeof fetch,
  signal?: AbortSignal,
): Promise<Result<BorderReading>> {
  return fetchJson(bordersUrl(), 64 * 1024, parseBorders, fetchFn, signal);
}
