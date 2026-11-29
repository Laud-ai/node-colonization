# 0.23.2 — Overton window, era axes, camp axis

Solar-wide Overton band, first-era axes, and a vector West–East camp, all behind Ideology 2.0 Rules. **All new toggles off = exact 0.23.1 behaviour.** Names are still exact `nameIdeology` in raw INDEX space (modifier quirk unfixed). Official bloc starting vectors are unchanged.

| id | default | what it does |
|---|---|---|
| `ideoOverton` | on | Solar-wide 10th–90th percentile band per axis, from all colonies plus Earth blocs each weighted `earthWeight` (3). Peace (mean S > 0.6, no major wars) narrows toward 20–80 at `overtonShrink` 0.5 pp/turn; crises widen toward 5–95 at `overtonGrow` 0.5. The resting (or wider) window includes the official envelope, so the 10th–90th of only 14 Earth vectors does not immediately spring-pull official extremes; peace narrowing drops that floor. Stable colonies (S ≥ `stableAt` 0.55) are pulled only *outside* the band (`overtonPull` 0.15 × S), with drift ×0.7. S < `radicalAt` 0.35 ignores the window; off-median axes get `radicalGain` 0.6×(1−S) toward the nearer extreme, and drift ×1.5. In between, neither force. Off = no window (0.23.1). |
| `ideoEraAxes` | on | Unlock is *allowed*. Era stays 0 until any bloc reaches the Belt or starts an L5 project, then era 1 globally (vectors padded to 15). INDEX nearest-name stays on the 12 core axes; era modifiers match the HTML tool. Off = never unlock (0.23.1). |
| `ideoAllianceAxis` | on | East/West camp from the official West-minus-East centroid projection (`campThreshold` 20). West blocs: US, SpaceX, EU, BC; East: China, Corporate China, Russia. Off = 0.22.0 name regex, which misses most INDEX names. |
| `ideoGradedMisalign` | on | Fervor ideology terms scale with distance to the patron official vector. Off = 0.23.1 binary same-base check. |
| `ideoAffinityCosine` | on | Social affinity uses cosine ≥ `affinityCosine` 0.35 instead of a shared display name. Off = 0.23.0/0.23.1 tag match. |

`renameMargin` 8 / `renameHold` 2 were left unchanged: the 5×120 probe landed at **2.54 renames / colony / 100 turns** (target 2–8).

## T100 (Simulate path), default rules

Centre = Pragmatism / Radical Centrism / Centrism. “Bases” = unique `ideoBase` names. 0.23.1 figures are Fix F with the new 0.23.2 flags off.

| Seed | 0.23.1 centre / mean \|v\| / unique / n | 0.23.2 (this release) |
|---|---|---|
| 42 | ~21% / ~129 / ~16 | 10% (3) / 164 / 18 unique / n=30; 3 Off-Compass, 1 Void, era 1; top Chinese Socialism, Pragmatic Liberalism |
| 7 | ~20% / ~127 / ~18 | 13% (4) / 146 / 20 unique / n=30; era 1 |
| 99 | (share ≤40% in tests) | 13% (5) / 153 / 30 unique / n=40; 7 low-S colonies, 6 of them radical |
| 1799045762, default cooldowns | ~4% / ~146 | 15% (5) / 155 / 19 unique / n=34; 4 Off-Compass, era 1 |
| 1799045762, founding cooldown 0 | ~3% / ~146 | 15% (5) / 155 / 19 unique / n=34; 4 Off-Compass |

Centre stays non-dominant. Off-Compass / extreme names show up, especially among unstable (low-S) colonies. Era 1 is unlocked by T100 on these seeds.

`npm run sim:ideology` (5×120): pairwise mean 190 (above the old 40–110 band, as expected after Fix F kept official-length vectors), renames 2.54 OK, Off-Compass 6.1% OK, Void 3.3% (just over the <3% aim).

## Tests
- `tests/ideology0232.test.ts`: percentile; T1 ≥12/14 official blocs inside the band; US/SpaceX/EU West and China/Corporate China/Russia East on the axis; stable in-window no pull / outside-band spring / radical push; era-1 modifiers + Void on era extremes; default T100 centre non-dominant on seeds 42 and 7; forced-unstable radicalisation; new toggles off leave 0.23.1 T0 names and no window.
- `tests/ideology0231.test.ts` pins the 0.23.2 flags off so Fix F regressions stay on 0.23.1 behaviour.
