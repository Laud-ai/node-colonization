# 0.29.0 — Smart Colony Placement

Replaces uniform random globe siting with deterministic, specialty- and faction-aware geographic placement across all 7 bodies, gated behind the `smartColonyPlacement` Rules toggle (`UI`, default `true`, off = exact `0.28.0` `SiteBook` placement).

## What changed
- **7-body geographic & orbital site pools (`src/placement.ts`)**: Real regions and biomes on Moon (polar ice craters, nearside maria, farside highlands), Mars (mid-lat/polar ice, Tharsis/equatorial hubs, Valles Marineris), Venus (equatorial vs high-latitude cloud aerostats), Mercury (polar shadow ice vs terminator solar belts), Belt (Ceres, Vesta, Psyche, Pallas, Hygiea, Juno, Eros), Jupiter (Europa, Ganymede, Callisto, Io, Amalthea), and Saturn (Titan, Enceladus, Rhea, Iapetus, Dione–Tethys).
- **Multi-factor placement scoring**: Rewards specialty–biome affinity, clusters friendly factions/alliances/Solar Nations into recognizable regional territories, spaces out rival blocs, and enforces minimum angular separation so pins never stack.
- **Persisted & visible in UI**: Coordinates and region/biome labels (`siteRegion · siteBiome`) are persisted on colonies, rendered on all 7 3D globes, and displayed in globe tooltips, schematic pips, colony cards, and the colony Details panel.
