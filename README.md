# Wattscape

A browser screensaver of France's live electricity mix, in a calm modern style or in
pixel art, centered on your region: its power plants move with the grid's real
numbers (RTE éCO2mix), under the real sky (sun, moon and weather).

**Open it:** <https://guillaumedd.github.io/wattscape/> · live figures:
[Live data](https://guillaumedd.github.io/wattscape/debug.html)

> A personal toy project, made for fun and learning. It is not affiliated with,
> endorsed by or connected to EDF or RTE.

Work in progress. Start with:

- [`docs/PRD.md`](docs/PRD.md): what we build, and the open questions;
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): how it is built;
- [`docs/DECISIONS.md`](docs/DECISIONS.md): the decisions made so far;
- [`docs/POI.md`](docs/POI.md) and [`docs/SOURCES.md`](docs/SOURCES.md): which
  landmarks and data sources are in or out, and why;
- [`AGENTS.md`](AGENTS.md): how we work.

Inspired by [Infinite Jungle](https://github.com/0xfe/jungle),
[Electricity Maps](https://app.electricitymaps.com/) and [380kv.eu](https://380kv.eu/)
(its [map of France](https://fr.380kv.eu/): the main lines, the borders, the wind).

## License

Code: [GPL-3.0-or-later](LICENSE). Art drawn in code: CC BY-SA 4.0 (see
[`ASSETS.md`](ASSETS.md)). Data: RTE éCO2mix via ODRÉ (Licence Ouverte 2.0), weather by
[Open-Meteo](https://open-meteo.com/) (CC BY 4.0). Map: regions, towns and relief from
[IGN](https://geoservices.ign.fr/) ADMIN EXPRESS and BD ALTI, rivers and places of
plants and landmarks from IGN BD TOPO (Licence Ouverte 2.0),
neighbouring countries from [Natural Earth](https://www.naturalearthdata.com/) (public
domain).
