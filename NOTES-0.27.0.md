# 0.27.0 — More bodies: Venus, Mercury & outer moons

Expands the solar system from 3 bodies to 7 (**Moon, Mars, Venus, Mercury, Asteroid Belt, Jovian Moons, Saturnian Moons**), all gated behind Rules toggles in the `Colonization` group (`moreBodies: false` reproduces exact `0.26.0` 3-body behaviour).

## What changed
- **4 new bodies in `BODY_SPECS` & `BODY_DEMONYMS`** (`moreBodies`, default on):
  - **Venus** (cloud aerostats): Thrust ≥ 1 from Earth/Moon, parallel inner branch alongside Mars, default cap `12` (`venusColonyCap`), Energy/Science/Terraforming niche, demonym `Venusian`.
  - **Mercury**: Thrust ≥ 2 from Moon/Venus, default cap `10` (`mercuryColonyCap`), rich solar Energy & Resources yields, demonym `Mercurian`.
  - **Jovian Moons (`Jupiter`)**: Thrust ≥ 3 from Mars/Belt (Belt depot `+1`), default cap `12` (`jupiterColonyCap`), Water/Science/Thrust powerhouse, demonym `Jovian`.
  - **Saturnian Moons (`Saturn`)**: Thrust ≥ 4 from Belt/Jovian (Jovian depot `+1` + Jovian staging colony), default cap `10` (`saturnColonyCap`), late-game outer frontier, demonym `Saturnian`.
- **Branching overflow DAG (`nextBodies`)**: `Moon → ["Mars", "Venus"]`, `Venus → ["Mercury", "Mars"]`, `Mars → ["Belt"]`, `Belt → ["Jupiter"]`, `Jupiter → ["Saturn"]` with deterministic seeded tie-breaks so a full Moon drives simultaneous Mars and Venus races (`moreBodies: false` falls back to exact `0.26.0` linear `Moon → Mars → Belt`).
- **3D globes & body selector**: Procedural textures for all 7 bodies including golden-amber Venus clouds, cratered iron-grey Mercury, banded Jupiter with Great Red Spot, and pale-gold Saturn with tilted translucent rings.
- **Compact HUD body-cap pills**: Clickable, horizontally scrollable `Moon 20/20 · Mars 15/18 · …` pills in the top HUD showing active/populated bodies without awkward wrapping on narrow viewports.
- **Solar Nations, ethnogenesis, naming & trade**: Full support across all 7 bodies with zero dangling lineage references.
