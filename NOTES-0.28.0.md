# 0.28.0 — Schematic Solar Map & Solar Logistics

Adds an interactive **Schematic Solar System Map** (`System` view) alongside the 7 procedural 3D globes and renames the app title and headers to **Solar Logistics**.

## What changed
- **`schematicSolarMap` Rules toggle** (`UI`, default `true`, legacy `false`): toggles the `System` orbital view (off reproduces `0.27.0` globes only).
- **Interactive SVG Schematic Solar Map (`src/ui/solarSchematic.ts`)**:
  - Displays orbital tracks from Sun → Mercury → Venus → Earth/Moon → Mars → Asteroid Belt → Jupiter → Saturn (automatically adapting to Moon/Mars/Belt when `moreBodies` is off).
  - Clickable planet discs open each body's 3D globe; clickable colony pips inspect that colony and focus its 3D globe.
  - Displays cap-fill progress arcs, terraforming rings, Solar Nation sovereignty halos (`UiSnapshot.solarNationBodies`), and curved inter-body logistics/trade arcs (`UiSnapshot.interBodyRoutes`) scaled by route volume.
- **Solar Logistics rename**: Updated visible app `<title>` and topbar/lobby headers to **Solar Logistics** while keeping repository paths and package names intact.
