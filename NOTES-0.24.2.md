# 0.24.2 — Ideology & culture tuning

Fixes the seven ideology, culture, and lineage issues surfaced in the 140-turn seed `3075406719` playtest. Every change sits behind a Rules toggle (all off = `0.24.1`).

## What changed
- **Overton crisis exit & outside-band check (`ideoOvertonTuned`):**
  - System-wide Overton crisis now requires widespread turmoil (≥ 15% of colonies on multi-turn survival clocks, multiple wars/revolutions in a turn, or mean stability < 0.35) instead of any single colony's 1-turn clock.
  - When peace returns (mean stability ≥ 0.50), the Overton window narrows back toward the peace band (20th–80th) instead of staying stuck at crisis width (5th–95th).
  - Colonies are flagged outside the Overton window only when ≥ 2 axes exceed the band by > 5 points or 1 axis exceeds it by > 15 points (stopping false flags from 1-point excursions).
  - *Bridge into `0.25.0`:* stopping permanent Overton crisis curbs ideology-side dissent/radicalisation spirals; full colonization wave & major-founder rebalancing lands in `0.25.0`.
- **Ideology modifier & culture label hysteresis (`ideoModHold` / `modHoldTurns`, `cultureNameHold` / `cultHoldTurns`):**
  - Ideology modifiers and Off-Compass/Void prefixes require `modHoldTurns` (default 4) consecutive turns plus a 5-point deadband before renaming (keeping the modifier sign quirk intact).
  - Nearest-country culture labels require 20% closer IW distance and `cultHoldTurns` (default 4) consecutive turns (and culture modifiers hold for `cultHoldTurns`), cutting country-label churn sharply.
- **No blank "Radical Centrism" default (`ideoNoBlankDefault`):**
  - Nomad camps and refugee Independent foundings now inherit their origin colony's ideology (perturbed by hardship) and culture/language instead of defaulting to an all-zero Radical Centrism vector and blank culture.
  - Surviving nomad camps keep their vector ideology instead of overwriting to a legacy `"Localism"` tag.
- **Distinct ethnogenesis names (`ethnoDistinctNames`):**
  - Coined new-people names now include heritage roots (e.g. `Sino-Selenites`, `Anglo-East Asian Selenites`) and disambiguate per-body collisions, with daughters inheriting their parent's coined name.
- **Assimilation completion & annex religion logging (`cultureAssimTuned`):**
  - Suppresses negligible `< 0.5%/turn` Multiculturalist assimilation noise, boosts real occupation assimilation (`1.8×` + continuity bonus after 5 turns) so majorities complete, and logs a proper `culture` (`religion`, `annex`) event whenever annexation overwrites a colony's religion.
- **Ideology lineage blends/imports & clean layout (`lineageTuned`):**
  - Ideology trade fusion emits `import` and `blend` lineage events (carrying the blend parent across rename hold turns).
  - Culture lineage only links lead→lead shifts (no more false shift edges from minority heritage tags crossing 15%).
  - Lineage layout enforces ≥ 1.0 row vertical clearance per lane so same-turn and half-turn boxes never overlap.

## Verification
- `npm test`: 249 unit tests passing (`tests/tuning0242.test.ts` covers all 7 toggles + off = 0.24.1).
- 3-seed 140-turn probe (`3075406719`, `1337`, `202604`) confirms Overton narrows in peace, modifier & culture churn drops 38–66%, Radical Centrism defaults drop to 0, ethnogenesis names differentiate cleanly, assimilation finishes with logged religion events, and ideology lineage records blends/imports.
- Playwright smoke suite green in Chromium and Firefox.
