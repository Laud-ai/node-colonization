# 0.24.1 — Culture dynamics: assimilation, creoles, dialects, revival, culture↔ideology

The dynamic half of the culture proposal (v2 §3b.6–9, §3c). **All six new toggles off = exact 0.24.0.1 behaviour** (checked: the culture probe with them off reproduces the 0.24.0.1 numbers exactly). Colonization waves are untouched.

## Rules (group Culture 2.0)
| id | default | what it does |
|---|---|---|
| `cultureAssimilation` | on | A colony under a foreign ruler shifts its heritage toward the ruler's origin. Foreign ruler = annexed by another bloc, or the subject of an Independent liege with a different heritage. Rate is `assimRate` (0.02) × (1 + ruler Immigration / 100), ×0.3 under a Multiculturalist ruler (Immigration < −40). The language follows the majority heritage. The religion follows any heritage at `religionMajority` (40%). |
| `cultureCreole` | on | Two heritages of different families, each ≥ `creoleShare` (30%) for `creoleTurns` (15), with contact to one of them, fuse into a named creole such as “Lunar Solar-Indo Creole”. It becomes a derived origin with its own language; the religion is Syncretic (“Solar-Indo syncretic”) when the parents' religions differ. The colony keeps the creole name for 30 turns before a coined people can replace it. It does not happen while an Assimilationist ruler (Immigration > 40) is one of the two parents: that ruler absorbs the mix instead. |
| `cultureDialect` | on | A language with no speakers among the colony's contacts for `dialectTurns` (40), once the colony is `dialectDist` (35) from its founding values, becomes a body dialect: Lunar English, Martian Mandarin. |
| `cultureRevival` | on | When a colony develops Culture (or holds a developed Culture node), its founding heritage is below `revivalBelow` (35%), and it is resentful — fervor at least `revivalFervor` (0.5) × the independence threshold, or still under the ruler that is assimilating it — heritage and values swing back by `revivalStrength` (0.15). It is tagged Revivalist for 10 turns; `revivalCooldown` is 20 turns. |
| `cultureIdeologyLink` | on | Small two-way nudges (`cultureToIdeo` 0.03, `ideoToCulture` 0.01, fractional carries so rounding does not swallow them). Hierarchical / top-down culture → Autocratic; Survival → Traditionalist + Security; Traditional → Religious; linear-time low-context → Free market (weaker). In reverse: Autocratic → hierarchical / top-down; Traditionalist or Religious → Traditional; Security → Survival. |
| `ethnoStable` | on | A coined people keeps its name until it is back within 0.8× the Earth-like distance, and the new-people event fires once per colony (0.24.0.1 could flicker and repeat it). |

## Where it shows
- **Lineage (Culture):** a creole is a blend node (dashed purple edges from both parents) with a **creole** badge. Ethnogenesis nodes get a **new people** badge. The legend explains both.
- **History:** assimilation start and majority, language and religion shifts, creole births, dialects and revivals each have their own sentence, colour-coded.
- **Culture panel:** language with “dialect of …”, creole / Revivalist badges, “assimilating under …”, syncretic religion name.

## Sim checks (`npm run sim:culture`, 5 seeds × 120 turns)
- Assimilation: 123 starts (each annexation or ruler change), 11 majority flips, a mean of 28.3 turns to majority (target about 25 under an Assimilationist ruler). Unit test: majority by turn 25 at Immigration +60; under 15% at −60.
- Creoles: 7, out of 10 colonies holding a lasting two-heritage mix at T120 (target 30–70% of lasting mixed colonies; this end-of-game measure is rough).
- Dialects 21, revivals 12, language shifts 12, religion shifts 15.
- Ethnogeneses 3.0 per seed (target 0–3). Drift from origin: Moon 19.9, Mars 54.0, Belt 41.8.
- `npm run sim:ideology`: renames 2.24 per colony per 100 turns (target 2–8), Off-Compass 11.6%, Void 2.1% (target <3%). Pairwise distance is still out of band, as it was before this release.
