/**
 * PROTOTYPE (thread « Prototyper lignes, interconnexions et vent », 2026-12-29).
 * Feeds the layers after fr.380kv.eu (`?proto=`): the border balances, live from
 * éCO2mix national every 15 minutes while the tab is visible, or the recorded step of
 * `?sample=`. A reading dated more than 15 minutes after the clock is not shown, an
 * answer that lands once the tab is hidden is dropped, and a failed call shows no
 * dots (never a guessed balance).
 */
import { type Clock } from "../clock/clock";
import { type BorderReading, fetchBorders, parseBorders } from "../data/borders";
import { type GridOverlay } from "../scene/grid-overlay";
import { type ProtoLayer, type Sample } from "./settings";

const REFRESH_MS = 15 * 60 * 1000;
const FUTURE_MS = 15 * 60 * 1000;

export function startProtoGridFeed(
  layers: ReadonlySet<ProtoLayer>,
  sample: Sample | undefined,
  clock: Clock,
  fetchFn: typeof fetch,
  show: (overlay: GridOverlay | undefined) => void,
): void {
  if (layers.size === 0) return;
  const overlay = (borders: BorderReading | null): GridOverlay => ({
    lines: layers.has("lines"),
    borders: borders !== null && borders.timeMs - clock.now() <= FUTURE_MS ? borders : null,
    wind: layers.has("wind"),
  });
  show(overlay(null));
  if (!layers.has("borders")) return;
  if (sample !== undefined) {
    const load =
      sample === "day"
        ? import("../../tests/fixtures/eco2mix/2026-11-12-national-0945z.json")
        : import("../../tests/fixtures/eco2mix/2026-11-12-national-0100z.json");
    void load.then(
      (module) => {
        const parsed = parseBorders(module.default);
        show(overlay(parsed.ok ? parsed.reading : null));
      },
      () => {
        show(overlay(null));
      },
    );
    return;
  }
  let last: BorderReading | null = null;
  const refresh = (): void => {
    if (document.hidden) return;
    void fetchBorders(fetchFn).then((result) => {
      if (document.hidden) return;
      // A failed call keeps no stale balance on screen past its next refresh.
      last = result.ok ? result.reading : null;
      show(overlay(last));
    });
  };
  refresh();
  setInterval(refresh, REFRESH_MS);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refresh();
  });
}
