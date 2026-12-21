# Node Colonization `0.26.0` — Body Colony Limits & Solar Nations

All new behaviour sits behind Rules toggles in group **Colonization** (all off reproduces `0.25.0`).

## What changed
- **Data-driven per-body colony limits (`bodyColonyLimits`, `moonColonyCap=20`, `marsColonyCap=18`, `beltColonyCap=14`):** `BODY_SPECS` and `BODY_PROGRESSION` in `src/nation.ts` define per-body caps and progression order (`Moon → Mars → Belt`), ready for `0.27.0` bodies (Venus, Mercury, outer moons) without refactoring. Enforced strictly across all founding paths (waves, pressure, daughters, tech-cap, Independents, refugee Independents, nomad camps).
- **Full-body overflow redirection (`bodyOverflowRedirect`):** When a body hits its colony limit, founding attempts and active/revival colonization waves redirect along `BODY_PROGRESSION` to the next unlocked body with open slots (`🌊 WAVE OVERFLOW:`).
- **Affinity-based Solar Nations (`solarNations`):** Independent colonies on mature or saturated bodies with strong cultural, ideological, and/or trade affinity federate into named **Solar Nations** (`src/solarNations.ts`) with dynamic names derived from body + dominant ideology/culture. Supports later accessions (`🏛 SOLAR ACCESSION:`), capital succession, chronicle events (`🏛 SOLAR NATION:`), and clean UI badges without breaking colony↔colony trade lines or leaving dangling lineage references.
