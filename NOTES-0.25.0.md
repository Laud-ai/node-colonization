# 0.25.0 — Colonization wave rebalance

Rebalances early-to-late colonization pacing so USA vs China is a genuine 50/50 opening toss-up, early majors recover instead of fading permanently, and Mars/Belt colonization develops cleanly. Every change sits behind a Rules toggle in **Colonization** (all off = `0.24.2`).

## What changed
- **Fair seeded coin-flip tie-breaks (`fairTieBreak`):** Replaces alphabetical `localeCompare` tie-breaks in `tryFound` and `colonizationPhase` with a deterministic seeded hash tie-break (`hash32`), turning the USA vs China opening from a 2/18 alphabetical bias into a 50/50 toss-up (9/11 across 20 seeds, 40 vs 40 colonies at T10).
- **Twin opening waves (`twinOpening`):** Wave 1 opens competing Moon colonization waves for both USA and China on T1. Wave 2 pairs the two readiest non-starter blocs from *any* alliance (no East/West restriction). Later waves continue forming rival colonial blocs per body.
- **Decaying exhaustion curve (`exhaustionCurve`):** Replaces permanent lifetime `blocFounded` threshold inflation with a decaying exhaustion curve (`e^(-age/60)` per turn) plus `0.5 × own colonies` ongoing administrative load, so early majors slow after a wave and recover over time instead of fading permanently.
- **USA & China gain tech (`uncappedGainTech`):** Removes the uncapped-founder skip in `earthSpontaneous` so USA and China accumulate Earth tech up to cap 12, integrate tech into pressure rate, and pay founding tax cleanly.
- **Rare revolution-triggered revival (`colonialRevival`):** When a former colonial power loses its colonies to revolution (0 colonies held, ≥1 lost to revolution, ≥40 turns since last revival), it has a rare 4%/turn chance to launch a fresh revival wave (`🔥 REVIVAL: ...`, logged as a `wave` event tagged `revival`).
- **1 colony per turn (`oneColonyPerTurn`):** Sets effective growth cooldown and extra-colony cooldown to `0` (at most 1 regular founding per turn; nomad camps remain unrestricted and can still settle multiple camps on the same turn).
- **Independent cooldown parity (`indepSameCooldown`):** Aligns Independent and refugee Independent foundings to use the exact same `foundingCooldownReady` cooldown as Earth blocs.

## Verification
- `npm test`: 257 unit tests passing (`tests/colonize025.test.ts` covers all 7 toggles + off = 0.24.2).
- 20-seed opening split: US 9 / China 11 (T10 colonies 40 vs 40), vs US 2 / China 18 (25 vs 53) in `0.24.2`.
- 8-seed 140-turn balance probe: major founder survival jumps from `1.50/6` to `5.75/6` alive at T140 (`2.3` → `13.9` colonies held), 20 revolution-triggered revivals (`2.50/seed`), and `0.24.2` Overton & Radical Centrism improvements hold.
- Playwright smoke suite green in Chromium (10/10) and Firefox (10/10).
