# 0.23.1 — Ideology centre-collapse hotfix

0.23.0's passive trade-line diffusion (1%/turn toward **every** unique trade partner, Food and Water included) plus a shortening linear fusion mix pulled almost every colony toward the solar mean. In the INDEX, **Radical Centrism is the origin** and **Pragmatism is the next-nearest** (L2 51), so after 100 turns default-seed games were 90–97% those two names.

This hotfix is **Fix F** from the post-0.23.0 diagnosis. Two new Rules (group Ideology 2.0; **both off = exact 0.23.0 behaviour**):

| id | default | what it does |
|---|---|---|
| `ideoDiffusionIdeologyOnly` | on | Passive diffusion runs only on active **Ideology import** routes, and the `diffusion` weight (0.01) is **split** across those partners. Off = 1%/turn toward each unique trade line, as in 0.23.0. |
| `ideoFusionPreserveNorm` | on | Ideology import and annexation mix *direction* but keep the weighted-average vector length, so a US–China blend stays long and distinctive. Off = 0.23.0 linear mix, which shortens opposing vectors toward the origin. |

Drift episodes and dissent are unchanged. Names are still exact `nameIdeology` in raw INDEX space (modifier quirk unfixed). Official bloc starting vectors are unchanged.

## T100 (Simulate path), default rules

| Seed | 0.23.0 centre share / mean \|v\| / unique bases | 0.23.1 (this release) |
|---|---|---|
| 42 | 92% / 66 / few | ~21% / ~129 / ~16; top Effective Accelerationism |
| 7 | 97% / 54 / few | ~20% / ~127 / ~18 |
| 1799045762, default cooldowns | 54% Radical Centrism / 79 | ~4% / ~146 |
| 1799045762, founding cooldown 0 | 49% / 87 / many late colonies | ~3% / ~146 / ~26 official-flavour names |

Radius-preserving fusion *without* the diffusion change still collapses (~96% on seed 42). Both toggles are required.

## Tests
- `tests/ideology0231.test.ts`: preserve-norm mix; T100 centre share and unique bases on seeds 42, 7, 99 and 1799045762 (no cooldown); both toggles off restore the 0.23.0 collapse on seed 42.
