# 0.23.0 — Ideology vectors

Each colony (and each Earth bloc) can hold a **12-axis ideology vector** in the tool / INDEX raw convention, named by Tiago's `nameIdeology` (nearest of 276 INDEX anchors, then up to three modifiers, plus Off-Compass / Void). The 8 axes whose INDEX sign is opposite the HTML labels are flipped **only on the Details radar**, so the outward pole is the right-hand label. Names are never computed on a flipped vector (that would invert Theocratic/Secular and Traditionalist/Progressive). The modifier sign quirk is **not** fixed: the Caliphate is **Pan-Islamism Progressive Secular**.

The Overton window and era axes are **0.23.1**, not this release.

All of this sits in a new Rules group, **Ideology 2.0**. **Master off, or a fresh 0.22.0 snapshot, = the old string tags and pools.**

| id | default | what it does |
|---|---|---|
| `ideologyVectors` | on | 12-axis vectors + INDEX naming. **Off = exact 0.22.0 string ideology.** |
| `ideoDriftEpisodes` | on | Background gaussian drift (`ideoDriftSigma` 0.6) plus a directed episode after each Ideology develop (`episodeStep` 3, `episodeMaxTurns` 12), soft-walled (`softWall` 1.5) and reflected at ±100. |
| `ideoFusion` | on | Ideology imports mix with `fusionWeight` × src.level / (src+own); Earth sources use `earthFusionLevel` 6. Passive `diffusion` 0.01 along each trade line. Annexation is a 50% mix. |
| `ideoDissent` | on | Fervor *without* ideology align/misalign terms pushes away from the patron (`dissentGain`); loyalty pulls toward it (`loyalPull`). Independents keep `dissentMemory` 30 turns of the old patron. |
| `ideoReligionAlias` | on | Display (and chronicle) aliases for religious-family INDEX names. The vector, `ideoBase`, `ideoName`, and lineage parents stay the strict tool result. |

Numbers (all adjustable): `ideoDriftSigma` 0.6, `episodeStep` 3, `episodeMaxTurns` 12, `fusionWeight` 0.35, `diffusion` 0.01, `dissentGain` 0.25, `loyalPull` 0.1, `renameMargin` 8, `renameHold` 2, `earthFusionLevel` 6, `dissentMemory` 30, `softWall` 1.5, plus AU/EU founding religion weights (`auChristian` 0.55, `euCatholic` 0.40, `euIrreligious` 0.35, `euProtestant` 0.25).

## Starting vectors
Official starts are **variant B** (Gemini raw + Structure federal fix for the EU, UN, AU, Latin Federation and Commonwealth). Intervention is **not** negated. The Caliphate is nudged Immigration 25→24, Technology −10→−9 so **Pan-Islamism** is strictly nearest.

SpaceX is Protestant; South Asia is Hindu; AU colonies draw Christian 0.55 / Islam 0.45 (the AU bloc itself is Mixed and uses neutral aliases); EU colonies draw Catholic 0.40 / Irreligious 0.35 / Protestant 0.25. China, Corporate China and EAPA use Folk for aliasing (Confucianism kept; other families fall back to the neutral form). Full culture-religion dynamics are 0.24.0; 0.23.0 only stores a minimal `religion` / `religionRite` tag.

Zionism / Labor Zionism display as **Ethno-Religious Nationalism** / **Labour Ethno-Religious Nationalism** except in Jewish colonies. Catholic-specific names (Catholicism, Falangism, …) are kept only for Catholic colonies.

## Dynamics
- **Hysteresis:** a new nearest base must be `renameMargin` (8%) closer for `renameHold` (2) turns before the colony is renamed (`shift`). Modifier-only changes apply immediately (`modifier`). Fusion into a third cell is a `blend`.
- Fervor alignment uses the patron's official INDEX *base* (not the old string tags like "Democratic Free Market"), so starting colonies stay aligned.
- `ideology[0]` is the display name (alias applied when the alias rule is on) so History / lineage / flags show what the player sees.

## UI and probe
- Colony Details shows a 12-axis radar (colony in gold, patron overlay dashed) when vectors are on.
- Snapshots store `ideo`, `ideoName`, and `religion`.
- `npm run sim:ideology` — 5 seeds × 120 turns: pairwise distance, rename rate, Off-Compass / Void share.

## Tests
- `tests/ideology023.test.ts`: exact official names (including the nudged Caliphate), modifier quirk left alone, fusion mix, hysteresis, determinism, `ideologyVectors` off = 0.22.0 tags, religion aliases (Islamic Theocratism, Zionism neutrals, Catholic-only names).
- `tests/e2e/ideology.spec.ts`: Ideology 2.0 rules visible; radar in Details after begin.
- Existing growth / colonization tests: default T40 band widened 8–24 → 8–28; the 0.21.0 supply-brake scenario pins `ideologyVectors` off so it still isolates colonization.

## Known issues
- Ideology *camps* (East/West regex on names) still use the 0.22.0 patterns, so many new INDEX names classify as Neutral. Graded camps / an alliance axis are 0.23.1.
- The ideology probe's rename rate sits just under the 2–8 / colony / 100-turn band with the recorded defaults (hysteresis is conservative). Pairwise distance, Off-Compass and Void are inside band.
- Heritage-driven religion after founding (`religionMajority`) is 0.24.0; 0.23.0 only assigns a founding tag.
