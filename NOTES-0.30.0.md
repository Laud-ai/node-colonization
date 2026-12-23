# 0.30.0 — Realistic Sim Mode

Adds **Realistic Sim Mode** alongside standard **Random Mode** (`realisticMode` Rules toggle, default `false` for exact `0.29.0` Random parity), with a one-click **Sim Mode: Random | Realistic** toggle in the lobby setup bar and a `REALISTIC` HUD badge during play.

## What changed
- **Patterned Earth bloc profiles (`src/realisticMode.ts`)**: All 14 Earth blocs draw starting and rerolled excess nodes from domain-authentic aerospace/economic profiles (e.g., US/SpaceX: Thrust/Science/Logistics; China/Corporate China: Production/Resources/Thrust; EU: Science/Energy/Logistics; Russia: Resources/Thrust/Production; Middle East: Energy/Resources; Latin America/Africa: Resources/Water/Food; UN: Ideology/Science/Logistics) with deterministic seeded variation.
- **Physical body specialty & need niches**: Colonies founded in Realistic Mode (including Turn 1 Moon starters) weight specialties by each body's real physical niche (Moon ice/resources/logistics, Mars habitats/water/science, Venus cloud energy/science, Mercury solar/resources, Belt resources/water, Jovian/Saturnian icy moons) and draw requirements from realistic life-support & industrial dependency pools.
- **Lobby & HUD**: Prominent **Sim Mode: Random | Realistic** segmented control in the setup bar synced bidirectionally with `rules.realisticMode`, plus a `REALISTIC` indicator badge in the play topbar.
