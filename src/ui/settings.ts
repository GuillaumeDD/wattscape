/**
 * Settings from the URL and from browser storage. Both are untrusted (ARCHITECTURE §
 * Security): only a known area code or theme is accepted, anything else is ignored.
 */
import { type Season, SEASONS } from "../scene/season";
import { isEco2mixArea, type Eco2mixArea } from "../data/eco2mix";
import { WEATHER_GROUPS, type WeatherGroup } from "../data/open-meteo";
import { isLocale, type Locale } from "../i18n";
import { DEFAULT_THEME_ID, isThemeId, type ThemeId } from "../render/theme-ids";

const AREA_KEY = "wattscape.area";
const LOCALE_KEY = "wattscape.locale";
const PANEL_KEY = "wattscape.panel";
const LEGEND_KEY = "wattscape.legend";
const THEME_KEY = "wattscape.theme";
const WEATHER_KEY = "wattscape.weather";
const DRIFT_KEY = "wattscape.drift";
const WIND_KEY = "wattscape.wind";

/** `localStorage`, or `undefined` where merely touching it throws (blocked storage). */
export function browserStorage(): Storage | undefined {
  try {
    return localStorage;
  } catch {
    return undefined;
  }
}

/** `?area=28` or `?area=FR`; `undefined` when absent, repeated or not an area. */
export function areaFromQuery(search: string): Eco2mixArea | undefined {
  if (search.length > 2048) return undefined;
  const values = new URLSearchParams(search).getAll("area");
  if (values.length !== 1) return undefined;
  const value = values[0];
  return isEco2mixArea(value) ? value : undefined;
}

/** The area remembered in this browser, if storage works and holds a known code. */
export function savedArea(storage: Pick<Storage, "getItem"> | undefined): Eco2mixArea | undefined {
  try {
    const value = storage?.getItem(AREA_KEY);
    return isEco2mixArea(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

/** Remembers the area code, and nothing else (never the position). */
export function saveArea(storage: Pick<Storage, "setItem"> | undefined, area: Eco2mixArea): void {
  try {
    storage?.setItem(AREA_KEY, area);
  } catch {
    // Storage can be blocked (private mode, settings): the choice then lasts the visit.
  }
}

/** The area to open on: the URL wins, then the remembered choice, then France. */
export function initialArea(
  search: string,
  storage: Pick<Storage, "getItem"> | undefined,
): Eco2mixArea {
  return areaFromQuery(search) ?? savedArea(storage) ?? "FR";
}

/** The language remembered in this browser, if storage works and holds a known one. */
export function savedLocale(storage: Pick<Storage, "getItem"> | undefined): Locale | undefined {
  try {
    const value = storage?.getItem(LOCALE_KEY);
    return isLocale(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

export function saveLocale(storage: Pick<Storage, "setItem"> | undefined, locale: Locale): void {
  try {
    storage?.setItem(LOCALE_KEY, locale);
  } catch {
    // Storage can be blocked (private mode, settings): the choice then lasts the visit.
  }
}

/** `?theme=modern` or `?theme=pixel`; `undefined` when absent, repeated or not a theme. */
export function themeFromQuery(search: string): ThemeId | undefined {
  if (search.length > 2048) return undefined;
  const values = new URLSearchParams(search).getAll("theme");
  if (values.length !== 1) return undefined;
  const value = values[0];
  return isThemeId(value) ? value : undefined;
}

/** The theme remembered in this browser, if storage works and holds a known one. */
export function savedTheme(storage: Pick<Storage, "getItem"> | undefined): ThemeId | undefined {
  try {
    const value = storage?.getItem(THEME_KEY);
    return isThemeId(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

export function saveTheme(storage: Pick<Storage, "setItem"> | undefined, theme: ThemeId): void {
  try {
    storage?.setItem(THEME_KEY, theme);
  } catch {
    // Storage can be blocked (private mode, settings): the choice then lasts the visit.
  }
}

/** The theme to open with: the URL wins, then the remembered choice, then the default (D-079). */
export function initialTheme(
  search: string,
  storage: Pick<Storage, "getItem"> | undefined,
): ThemeId {
  return themeFromQuery(search) ?? savedTheme(storage) ?? DEFAULT_THEME_ID;
}

/** Whether the page's panel was left folded in this browser, if storage says so. */
export function savedPanelFolded(
  storage: Pick<Storage, "getItem"> | undefined,
): boolean | undefined {
  try {
    const value = storage?.getItem(PANEL_KEY);
    return value === "folded" ? true : value === "open" ? false : undefined;
  } catch {
    return undefined;
  }
}

export function savePanelFolded(
  storage: Pick<Storage, "setItem"> | undefined,
  folded: boolean,
): void {
  try {
    storage?.setItem(PANEL_KEY, folded ? "folded" : "open");
  } catch {
    // Storage can be blocked (private mode, settings): the choice then lasts the visit.
  }
}

/**
 * Whether the panel opens folded: as the viewer left it, else folded on a narrow
 * screen (a phone), where it would cover half the map, and open elsewhere.
 */
export function initialPanelFolded(
  storage: Pick<Storage, "getItem"> | undefined,
  narrow: boolean,
): boolean {
  return savedPanelFolded(storage) ?? narrow;
}

/** Whether the legend (B-019) was left folded in this browser, if storage says so. */
export function savedLegendFolded(
  storage: Pick<Storage, "getItem"> | undefined,
): boolean | undefined {
  try {
    const value = storage?.getItem(LEGEND_KEY);
    return value === "folded" ? true : value === "open" ? false : undefined;
  } catch {
    return undefined;
  }
}

export function saveLegendFolded(
  storage: Pick<Storage, "setItem"> | undefined,
  folded: boolean,
): void {
  try {
    storage?.setItem(LEGEND_KEY, folded ? "folded" : "open");
  } catch {
    // Storage can be blocked (private mode, settings): the choice then lasts the visit.
  }
}

/**
 * Whether the legend opens folded to its title, bar and source: as the viewer left
 * it, else folded on a narrow screen (a phone), as the panel is, and open elsewhere.
 */
export function initialLegendFolded(
  storage: Pick<Storage, "getItem"> | undefined,
  narrow: boolean,
): boolean {
  return savedLegendFolded(storage) ?? narrow;
}

/** The earliest and latest instants `?at=` accepts (UTC). */
const AT_EARLIEST = Date.UTC(2000, 0, 1);
const AT_LATEST = Date.UTC(2100, 0, 1);

/**
 * `?at=2026-06-21T21:30Z` (ISO 8601, minutes or seconds, `Z` or an offset): the
 * instant the scene shows, for demos and screenshots; `undefined` when absent,
 * repeated, malformed or outside 2000–2099.
 */
export function atFromQuery(search: string): number | undefined {
  if (search.length > 2048) return undefined;
  const values = new URLSearchParams(search).getAll("at");
  if (values.length !== 1) return undefined;
  // Read field by field rather than by Date.parse, which rolls 30 February over to
  // March in some engines and rejects it in others.
  const m =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:Z|([+-])(\d{2}):(\d{2}))$/.exec(
      values[0] ?? "",
    );
  if (m === null) return undefined;
  const [year, month, day, hour, minute, second, offsetHours, offsetMinutes] = [
    m[1],
    m[2],
    m[3],
    m[4],
    m[5],
    m[6] ?? "0",
    m[8] ?? "0",
    m[9] ?? "0",
  ].map(Number) as [number, number, number, number, number, number, number, number];
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth) return undefined;
  if (hour > 23 || minute > 59 || second > 59 || offsetHours > 14 || offsetMinutes > 59)
    return undefined;
  const offset = (m[7] === "-" ? -1 : 1) * (offsetHours * 60 + offsetMinutes) * 60_000;
  const ms = Date.UTC(year, month - 1, day, hour, minute, second) - offset;
  return ms >= AT_EARLIEST && ms < AT_LATEST ? ms : undefined;
}

/** The recorded steps `?sample=` can show instead of the live data (B-012). */
export const SAMPLES = ["day", "night"] as const;
export type Sample = (typeof SAMPLES)[number];

/**
 * `?sample=day` or `?sample=night`: the plants show a recorded step of every region
 * (2026-11-12, 09:45 or 01:00 UTC) instead of the live one, labelled as sample data,
 * for demos and screenshots; `undefined` when absent, repeated or unknown.
 */
export function sampleFromQuery(search: string): Sample | undefined {
  if (search.length > 2048) return undefined;
  const values = new URLSearchParams(search).getAll("sample");
  if (values.length !== 1) return undefined;
  return SAMPLES.find((s) => s === values[0]);
}

/**
 * `?weather=rain` (any group of WEATHER_GROUPS): the same weather imposed on every
 * region instead of the live one, labelled as such, for demos and screenshots (B-018);
 * `undefined` when absent, repeated or unknown.
 */
export function weatherFromQuery(search: string): WeatherGroup | undefined {
  if (search.length > 2048) return undefined;
  const values = new URLSearchParams(search).getAll("weather");
  if (values.length !== 1) return undefined;
  return WEATHER_GROUPS.find((g) => g === values[0]);
}

/**
 * `?timelapse=day`: the time-lapse (B-014), the day before now (or before `?at=`)
 * replayed in a minute, light and figures together; `undefined` when absent,
 * repeated or anything else.
 */
export function timelapseFromQuery(search: string): "day" | undefined {
  if (search.length > 2048) return undefined;
  const values = new URLSearchParams(search).getAll("timelapse");
  return values.length === 1 && values[0] === "day" ? "day" : undefined;
}

/** `?name=on` or `?name=off`: true or false; `undefined` when absent, repeated or anything else. */
function switchFromQuery(search: string, name: string): boolean | undefined {
  if (search.length > 2048) return undefined;
  const values = new URLSearchParams(search).getAll(name);
  if (values.length !== 1) return undefined;
  return values[0] === "on" ? true : values[0] === "off" ? false : undefined;
}

/** A switch remembered in this browser, if storage works and holds "on" or "off". */
function savedSwitch(
  storage: Pick<Storage, "getItem"> | undefined,
  key: string,
): boolean | undefined {
  try {
    const value = storage?.getItem(key);
    return value === "on" ? true : value === "off" ? false : undefined;
  } catch {
    return undefined;
  }
}

function saveSwitch(storage: Pick<Storage, "setItem"> | undefined, key: string, on: boolean): void {
  try {
    storage?.setItem(key, on ? "on" : "off");
  } catch {
    // Storage can be blocked (private mode, settings): the choice then lasts the visit.
  }
}

/** `?weather=off` or `?weather=on` (B-030); a weather group there is an override instead. */
export function weatherSwitchFromQuery(search: string): boolean | undefined {
  return switchFromQuery(search, "weather");
}

export function savedWeatherOn(storage: Pick<Storage, "getItem"> | undefined): boolean | undefined {
  return savedSwitch(storage, WEATHER_KEY);
}

export function saveWeatherOn(storage: Pick<Storage, "setItem"> | undefined, on: boolean): void {
  saveSwitch(storage, WEATHER_KEY, on);
}

/**
 * Whether the sky's weather shows (clouds, rain, fog; D-072): an imposed weather
 * (`?weather=rain`) does, since it was asked for; else `?weather=off|on`, then the
 * remembered choice, then on.
 */
export function initialWeatherOn(
  search: string,
  storage: Pick<Storage, "getItem"> | undefined,
): boolean {
  if (weatherFromQuery(search) !== undefined) return true;
  return weatherSwitchFromQuery(search) ?? savedWeatherOn(storage) ?? true;
}

/** PROTOTYPE: `?wind=off` or `?wind=on`, for the wind streaks of `?proto=wind`. */
export function windFromQuery(search: string): boolean | undefined {
  return switchFromQuery(search, "wind");
}

export function savedWindOn(storage: Pick<Storage, "getItem"> | undefined): boolean | undefined {
  return savedSwitch(storage, WIND_KEY);
}

export function saveWindOn(storage: Pick<Storage, "setItem"> | undefined, on: boolean): void {
  saveSwitch(storage, WIND_KEY, on);
}

/** Whether the wind streaks show: `?wind=off|on`, then the remembered choice, then on. */
export function initialWindOn(
  search: string,
  storage: Pick<Storage, "getItem"> | undefined,
): boolean {
  return windFromQuery(search) ?? savedWindOn(storage) ?? true;
}

/** `?drift=off` or `?drift=on` (B-036). */
export function driftFromQuery(search: string): boolean | undefined {
  return switchFromQuery(search, "drift");
}

export function savedDriftOn(storage: Pick<Storage, "getItem"> | undefined): boolean | undefined {
  return savedSwitch(storage, DRIFT_KEY);
}

export function saveDriftOn(storage: Pick<Storage, "setItem"> | undefined, on: boolean): void {
  saveSwitch(storage, DRIFT_KEY, on);
}

/** Whether the camera drifts at rest (D-074): `?drift=`, then the remembered choice, then on. */
export function initialDriftOn(
  search: string,
  storage: Pick<Storage, "getItem"> | undefined,
): boolean {
  return driftFromQuery(search) ?? savedDriftOn(storage) ?? true;
}

/**
 * `?screensaver` (no value, or `1`): the page opens in screensaver mode (B-021), with
 * no panel, the cursor hidden when idle and the survey mode playing; false when
 * absent, repeated or anything else.
 */
export function screensaverFromQuery(search: string): boolean {
  if (search.length > 2048) return false;
  const values = new URLSearchParams(search).getAll("screensaver");
  return values.length === 1 && (values[0] === "" || values[0] === "1");
}

/**
 * `?season=winter` (any of SEASONS): the land shows that season whatever the date,
 * labelled as such, for demos and screenshots (B-021); `undefined` when absent,
 * repeated or unknown.
 */
export function seasonFromQuery(search: string): Season | undefined {
  if (search.length > 2048) return undefined;
  const values = new URLSearchParams(search).getAll("season");
  if (values.length !== 1) return undefined;
  return SEASONS.find((s) => s === values[0]);
}

/** PROTOTYPE (2026-12-29): the layers after fr.380kv.eu (src/scene/grid-overlay.ts). */
export const PROTO_LAYERS = ["lines", "borders", "wind"] as const;
export type ProtoLayer = (typeof PROTO_LAYERS)[number];

/**
 * `?proto=lines,borders,wind` (any of them, comma-separated, or `all`): the
 * prototype layers to show; empty when absent, repeated or unknown.
 */
export function protoFromQuery(search: string): ReadonlySet<ProtoLayer> {
  if (search.length > 2048) return new Set();
  const values = new URLSearchParams(search).getAll("proto");
  if (values.length !== 1 || values[0] === undefined) return new Set();
  const asked = values[0] === "all" ? [...PROTO_LAYERS] : values[0].split(",");
  return new Set(PROTO_LAYERS.filter((layer) => asked.includes(layer)));
}
