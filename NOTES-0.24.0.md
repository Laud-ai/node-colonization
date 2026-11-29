# 0.24.0 — Culture core, lineage graph fix, era-axis visibility, radar legend

Culture 2.0, a rebuilt Lineage window, era axes on the ideology radar, and a radar legend. **Culture 2.0 master `cultureHeritage` off (and `ideoEraRadar` off) = exact 0.23.2 behaviour.** Ideology names are still exact INDEX nearest-name (modifier quirk unfixed). Official bloc ideology starts are unchanged. Bloc culture values are Tiago's Gemini calibration, used as given.

## Culture core

| id | default | what it does |
|---|---|---|
| `cultureHeritage` | on | Master. 10-axis values, heritage mix, language, Country-like naming. Off = 0.23.2 string tags and hybrid blends. |
| `cultureValues` | on | Inglehart–Welzel + Erin Meyer vectors and drift. |
| `cultureContact` | on | Receivers move toward trade / relay / Population partners, scaled by closeness (Axelrod). |
| `cultureEnvironment` | on | Hardship pushes IW toward Survival and Traditional; 10 safe low-strain turns push the other way; Moon / Mars / Belt leans. |
| `cultureMeyerCorr` | on | Founder kicks and isolation drift draw 3 latent Meyer factors (context, hierarchy, persuading) plus unique noise. |
| `cultureEthnogenesis` | on | Past `ethnoIwDist` 0.85 (WVS units) from every real country, a coined ethnonym (Areans, Selenites, Belters) and a new-people event. Off = keep Country-like names. |

Closeness is Euclidean on all 10 axes (IW weight 2.5) plus Bhattacharyya heritage overlap (λ 0.3, τ 86). Cosine is not used for culture. Corporate American / Corporate Chinese share a civilization family with American / Chinese. `culture[0]` is the derived name; `culture[1…]` lists minority heritages above 15%. Religions stay as agreed in §4f (founding assignment already shipped in 0.23.0). Assimilation, creoles, dialects, revival and culture↔ideology nudges are left for a later slice.

## Lineage graph (Nov 25 diagnosis)

- Import arrows have their own thin style, labelled *source colony → receiver*.
- Turns are laid out in real time; empty stretches collapse to a short gap with an “omitted” marker.
- Each dropped idea is paired with its replacement (zip). No fake A→C / A→D / B→C / B→D mesh.
- Starting ideas are grouped by founding bloc.
- Lane assignment uses parent barycentres plus a few adjacent-swap passes to cut crossings.
- The window has a legend.
- The selected-colony view is a timeline of that colony's ideology *and* culture beats.
- An ideology (or culture) rename from vector drift is a real branch from its parent name.

## Era-axis visibility and radar legend

- `ideoEraRadar` (default on; off = 12-axis radar as in 0.23.2): the three era-1 axes (Substrate, Identity Boundary, Reproduction) are always drawn, greyed until unlock.
- Unlock still happens on Belt reach or an L5 project. It now also writes a History milestone (`✦ ERA AXES UNLOCKED`) and a turn banner: “Era axes unlocked”.
- Radar legend: Overton window top edge (90th), Overton window bottom edge (10th), patron shape, self.

## Sim checks (`npm run sim:culture`, 5×120)

| Seed | Moon names | Mars names | Belt names | ethnogeneses | n |
|---|---:|---:|---:|---:|---:|
| 7 | 21 | 7 | 0 | 0 | 36 |
| 42 | 17 | 5 | 0 | 0 | 36 |
| 99 | 20 | 11 | 0 | 0 | 39 |
| 256 | 17 | 6 | 0 | 0 | 36 |
| 1024 | 21 | 7 | 1 | 0 | 42 |

Mean |Δv| from each colony's own origin: Moon 19.6, Mars 52.4, Belt 46.7 (Mars and Belt exceed the Moon, as intended). Ethnogeneses 0 per seed (inside the 0–3 band; coined names still fire in unit tests once a vector is past the Earth threshold). Moon name counts sit above the 3–8 proposal band because the 14 official starts stay distinct Country-like names rather than collapsing into hybrids.

## Tests
- `tests/culture024.test.ts`: 127 countries + 14 official vectors; Country-like naming and modifiers; closeness ≈ 0.7 at a 20-point RMS gap (same heritage); opposite profiles are not “close”; corporate/American overlap; T0 seeds; master off = “American”; T100 determinism and several named cultures; coined names past threshold; lineage pairing, collapsed gaps, and colony timeline.
- Existing 0.21.1 lineage tests updated for import arrows. Older 0.21.0 event-log / supply-brake tests and the rename-affinity test pin `cultureHeritage` off.
