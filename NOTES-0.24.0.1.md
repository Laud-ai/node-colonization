# 0.24.0.1 — Lineage and radar polish, Void and ethnogenesis tune

A small polish release before 0.24.1. **`ideoVoidStrict` off and `ethnoLoose` off = exact 0.24.0 behaviour.** The UI fixes below are display-only.

## Lineage window
- Omitted-turn markers are one line (`⋮ T13`, `⋮ T2–T9`; tooltip says “omitted”) with a faint dashed guide across the tree. They no longer wrap into the next turn label. A single skipped turn reads `T13`, not `T13–T13`.
- Idea boxes fit the window: lanes shrink to the window body (down to 124 px, then the tree scrolls sideways), names wrap to two lines with an ellipsis, and the tree reflows when the browser or the floating window is resized.

## Ideology radar
- The Overton window is drawn whenever it exists (from the first turn on): a shaded ring between the bottom (10th) and top (90th) edges, in the radar's display convention (flipped axes swap low/high).
- The legend uses two rows, so the Overton edges no longer sit on top of Patron / Self.

## Naming tune (Rules)
| id | default | what it does |
|---|---|---|
| `ideoVoidStrict` | on | “Void” needs `voidMinExtreme` (7) core axes past ±75 instead of the tool's 6. Off-Compass is unchanged. Off = 0.24.0. |
| `voidMinExtreme` | 7 | Used when the toggle is on. |
| `ethnoLoose` | on | Coined peoples use `ethnoIwDistLoose` (0.28) instead of `ethnoIwDist` (0.85). Colonies' IW positions stayed within 0.32 of some real country at T120, so 0.24.0 never coined a people. Off = 0.24.0. |
| `ethnoIwDistLoose` | 0.28 | Used when the toggle is on. |

## Sim checks
- `npm run sim:ideology`: Void 3.7% → **1.6%** (target <3%); Off-Compass 8.5% → 11.5% (target <15%).
- `npm run sim:culture`: ethnogeneses 0 → **1.8 per seed** (target 0–3); Moon / Mars / Belt drift unchanged (19.6 / 53.5 / 46.7).
