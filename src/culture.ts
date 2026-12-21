/**
 * 0.24.0 culture core: 10-axis values, heritage, language, REAL_CULTURES naming,
 * Euclidean closeness, founder / contact / isolation / environment dynamics.
 * Master rule `cultureHeritage` off = exact 0.23.2 string tags.
 */
import type { Colony, EarthBloc, GameState } from "./types.js";
import { ruleNum, ruleOn } from "./rules.js";
import { recordEvent, recordIdentity } from "./events.js";
import { hash32 } from "./ideology.js";
import { mulberry32, type Rng } from "./rng.js";
import {
  BLOC_CULTURE, BODY_ETHNONYM, CULTURE_AXIS_COUNT, CULTURE_AXES, CULTURE_MODIFIERS,
  FAMILY_ROOT, MEYER_FACTOR_C, MEYER_FACTOR_H, MEYER_FACTOR_P,
  ORIGIN_FAMILY, ORIGIN_META, REAL_CULTURES,
  type OriginCulture,
} from "./cultureData.js";

/** 0.24.0.1: Earth-like threshold; ethnoLoose uses the tighter ethnoIwDistLoose (colonies rarely pass 0.85). */
export function ethnoDistOf(G: GameState): number {
  return G.rules && ruleOn(G, "ethnoLoose") ? ruleNum(G, "ethnoIwDistLoose") : ruleNum(G, "ethnoIwDist");
}
export function cultureOn(G: GameState): boolean {
  return !!G.rules && ruleOn(G, "cultureHeritage");
}
export function cultureValuesOn(G: GameState): boolean {
  return cultureOn(G) && ruleOn(G, "cultureValues");
}

function clamp100(n: number): number { return Math.max(-100, Math.min(100, n)); }
function gauss(rng: Rng): number {
  // Box-Muller
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function emptyHeritage(): Record<string, number> { return {}; }

export function normalizeHeritage(h: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  let s = 0;
  for (const [k, v] of Object.entries(h)) if (v > 1e-6) { out[k] = v; s += v; }
  if (s <= 0) return out;
  for (const k of Object.keys(out)) out[k] = out[k]! / s;
  return out;
}

export function dominantHeritage(h: Record<string, number> | undefined): string | undefined {
  if (!h) return undefined;
  let best: string | undefined, w = 0;
  for (const [k, v] of Object.entries(h)) if (v > w) { w = v; best = k; }
  return best;
}

function familyOf(origin: string): string { return ORIGIN_FAMILY[origin] ?? origin; }

/** Bhattacharyya coefficient on heritage, treating corporate variants as their parent civilization. */
export function heritageOverlap(a: Record<string, number> | undefined, b: Record<string, number> | undefined): number {
  const fa: Record<string, number> = {}, fb: Record<string, number> = {};
  for (const [k, v] of Object.entries(a ?? {})) fa[familyOf(k)] = (fa[familyOf(k)] ?? 0) + v;
  for (const [k, v] of Object.entries(b ?? {})) fb[familyOf(k)] = (fb[familyOf(k)] ?? 0) + v;
  let h = 0;
  const keys = new Set([...Object.keys(fa), ...Object.keys(fb)]);
  for (const k of keys) h += Math.sqrt((fa[k] ?? 0) * (fb[k] ?? 0));
  return Math.max(0, Math.min(1, h));
}

export function valuesDistance(a: number[], b: number[], iwWeight = 2.5): number {
  let s = 0;
  for (let i = 0; i < CULTURE_AXIS_COUNT; i++) {
    const w = i < 2 ? iwWeight : 1;
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    s += w * w * d * d;
  }
  return Math.sqrt(s);
}

/**
 * Culture closeness in [0, 1]: Euclidean on 10 axes (IW weighted) plus heritage overlap.
 * Not cosine. Defaults: iwWeight 2.5, λ 0.3, τ 86 (same heritage + 20-point RMS ≈ 0.7).
 */
export function cultureCloseness(
  a: { vec?: number[]; heritage?: Record<string, number> },
  b: { vec?: number[]; heritage?: Record<string, number> },
  opts: { iwWeight?: number; lambda?: number; tau?: number } = {},
): number {
  const iw = opts.iwWeight ?? 2.5, lam = opts.lambda ?? 0.3, tau = opts.tau ?? 86;
  const H = heritageOverlap(a.heritage, b.heritage);
  if (!a.vec || !b.vec) return H;
  const d = valuesDistance(a.vec, b.vec, iw);
  const val = Math.exp(-(d * d) / (2 * tau * tau));
  return (1 - lam) * val + lam * H;
}

export function closenessOf(G: GameState, a: Colony, b: Colony): number {
  return cultureCloseness(
    { vec: a.cultureVec, heritage: a.heritage },
    { vec: b.cultureVec, heritage: b.heritage },
    { iwWeight: ruleNum(G, "iwWeight"), lambda: ruleNum(G, "cultLambda"), tau: ruleNum(G, "cultTau") },
  );
}

export function closenessToPatron(G: GameState, c: Colony): number {
  const b = G.blocs.find((x) => x.name === c.patron);
  if (!b?.cultureVec) return c.culture.includes((BLOC_CULTURE[c.patron]?.origin) ?? "") ? 1 : 0;
  return cultureCloseness(
    { vec: c.cultureVec, heritage: c.heritage },
    { vec: b.cultureVec, heritage: b.heritage },
    { iwWeight: ruleNum(G, "iwWeight"), lambda: ruleNum(G, "cultLambda"), tau: ruleNum(G, "cultTau") },
  );
}

export function toRealIW(v: number[]): { survival: number; traditional: number } {
  return { survival: (v[0] ?? 0) / 40, traditional: (v[1] ?? 0) / 40 };
}

export function nearestReal(v: number[], k = 1): { name: string; region: string; dist: number }[] {
  const iw = toRealIW(v);
  const scored = REAL_CULTURES.map((c) => {
    const ds = c.survival - iw.survival, dt = c.traditional - iw.traditional;
    return { name: c.name, region: c.region, dist: Math.sqrt(ds * ds + dt * dt) };
  }).sort((a, b) => a.dist - b.dist || a.name.localeCompare(b.name));
  return scored.slice(0, k);
}

export function cultureModifiers(v: number[]): string[] {
  const mods: string[] = [];
  for (const m of CULTURE_MODIFIERS) {
    const x = v[m.axis] ?? 0;
    if (Math.abs(x) > 50) mods.push(x > 0 ? m.pos : m.neg);
  }
  return [...new Set(mods)].slice(0, 2);
}

export function nameCultureParts(v: number[], ethnoIwDist = 0.85, body?: string, heritage?: Record<string, number>): { name: string; coined: boolean; nearest?: string; dist?: number } {
  const near = nearestReal(v, 1)[0];
  if (near && near.dist <= ethnoIwDist) {
    const mods = cultureModifiers(v);
    const name = mods.length ? `${near.name}-like ${mods.join(" ")}` : `${near.name}-like`;
    return { name, coined: false, nearest: near.name, dist: near.dist };
  }
  return { name: coinedName(v, body, heritage), coined: true, nearest: near?.name, dist: near?.dist };
}

export function nameCulture(v: number[], ethnoIwDist = 0.85, body?: string, heritage?: Record<string, number>): string {
  return nameCultureParts(v, ethnoIwDist, body, heritage).name;
}

function coinedName(_v: number[], body?: string, heritage?: Record<string, number>): string {
  const ethno = (body && BODY_ETHNONYM[body]) || "Solarians";
  const roots = Object.entries(heritage ?? {}).filter(([, w]) => w >= 0.2)
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => FAMILY_ROOT[k] ?? k);
  const uniq = [...new Set(roots)].slice(0, 2);
  const adjMap: Record<string, string> = { Moon: "Lunar", Mars: "Martian", Belt: "Belter", Venus: "Venusian", Mercury: "Mercurian", Jupiter: "Jovian", Saturn: "Saturnian" };
  const adj = body ? (adjMap[body] ?? "") : "";
  if (uniq.length >= 2 && adj) return `${ethno}`; // ethnogenesis name; subtitle uses roots in tooltip
  if (uniq.length === 1 && adj) return `${ethno}`;
  return ethno;
}

/** 0.24.2 (ethnoDistinctNames): heritage-qualified ethnonym with per-body collision disambiguation. */
function coinedNameDistinct(G: GameState, c: Colony, heritage?: Record<string, number>): string {
  if (c.ethnoName) return c.ethnoName;
  const ethno = (c.body && BODY_ETHNONYM[c.body]) || "Solarians";
  const roots = Object.entries(heritage ?? {}).filter(([, w]) => w >= 0.2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([k]) => FAMILY_ROOT[k] ?? k);
  const uniq = [...new Set(roots)].slice(0, 2);
  let cand = ethno;
  if (uniq.length >= 2) {
    cand = `${uniq[0]}-${uniq[1]} ${ethno}`;
  } else if (uniq.length === 1) {
    const r = uniq[0]!;
    cand = r.includes(" ") ? `${r} ${ethno}` : `${r}-${ethno}`;
  }
  const taken = (name: string) => G.colonies.some((o) => o.id !== c.id && (o.ethnoName === name || (o.cultureCoined && o.cultureName === name)));
  if (taken(cand)) {
    const first = c.name.split(/\s+/)[0] || c.id;
    const alt = `${first} ${cand}`;
    cand = taken(alt) ? `${c.name.split(/\s+/).slice(0, 2).join(" ")} ${ethno}` : alt;
  }
  return cand;
}

function realCultureDist(v: number[], countryName: string): number {
  const iw = toRealIW(v);
  const rc = REAL_CULTURES.find((x) => x.name === countryName);
  if (!rc) return Infinity;
  const ds = rc.survival - iw.survival, dt = rc.traditional - iw.traditional;
  return Math.sqrt(ds * ds + dt * dt);
}

function minorityLabels(h: Record<string, number>, lead: string): string[] {
  return Object.entries(h)
    .filter(([k, w]) => k !== lead && w >= 0.15)
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => k);
}

export function syncCultureTags(G: GameState, c: Colony, renameTag: "shift" | "blend" | "import" | "develop" = "shift", extraParents: string[] = [], source?: { colony?: Colony; bloc?: string }): void {
  if (!c.cultureVec) return;
  const dist = ethnoDistOf(G);
  let raw = nameCultureParts(c.cultureVec, dist, c.body, c.heritage);
  // 0.24.1 (ethnoStable): hysteresis — a coined people stays coined until it is back within 0.8× the threshold
  if (!raw.coined && c.cultureCoined && G.rules && ruleOn(G, "ethnoStable") && raw.dist !== undefined && raw.dist > dist * 0.8) {
    raw = nameCultureParts(c.cultureVec, 0, c.body, c.heritage);
  }
  // 0.24.2 (ethnoDistinctNames): heritage-qualified & collision-free coined ethnonym
  if (raw.coined && G.rules && ruleOn(G, "ethnoDistinctNames")) {
    const distinct = coinedNameDistinct(G, c, c.heritage);
    raw = { ...raw, name: distinct };
  }
  // 0.24.2 (cultureNameHold): country-label margin (15%) + hold turns + modifier hold turns
  if (!raw.coined && G.rules && ruleOn(G, "cultureNameHold") && !(c.creole && ruleOn(G, "cultureCreole") && (c.heritage?.[c.creole] ?? 0))) {
    const holdNeed = Math.max(1, Math.round(ruleNum(G, "cultHoldTurns")));
    let chosenNear = raw.nearest;
    const prevNear = c.cultureNearest;
    if (prevNear && chosenNear && chosenNear !== prevNear && renameTag !== "develop") {
      const prevD = realCultureDist(c.cultureVec, prevNear);
      const closer = (raw.dist ?? Infinity) <= prevD * 0.80;
      if (closer) {
        const held = c.cultHoldBase === chosenNear ? (c.cultHoldTurns ?? 0) + 1 : 1;
        c.cultHoldBase = chosenNear;
        c.cultHoldTurns = held;
        if (held >= holdNeed) {
          c.cultHoldBase = undefined;
          c.cultHoldTurns = 0;
        } else {
          chosenNear = prevNear;
        }
      } else {
        c.cultHoldBase = undefined;
        c.cultHoldTurns = 0;
        chosenNear = prevNear;
      }
    } else {
      c.cultHoldBase = undefined;
      c.cultHoldTurns = 0;
    }
    const candMods = cultureModifiers(c.cultureVec);
    let shownMods = c.cultShownMods ?? candMods;
    const candKey = candMods.join(",");
    const curKey = shownMods.join(",");
    if (renameTag === "develop" || candKey === curKey) {
      shownMods = candMods;
      c.cultHoldModsKey = undefined;
      c.cultHoldModsTurns = 0;
    } else {
      const mh = c.cultHoldModsKey === candKey ? (c.cultHoldModsTurns ?? 0) + 1 : 1;
      c.cultHoldModsKey = candKey;
      c.cultHoldModsTurns = mh;
      if (mh >= holdNeed) {
        shownMods = candMods;
        c.cultHoldModsKey = undefined;
        c.cultHoldModsTurns = 0;
      }
    }
    c.cultShownMods = shownMods.slice();
    if (chosenNear) {
      const heldName = shownMods.length ? `${chosenNear}-like ${shownMods.join(" ")}` : `${chosenNear}-like`;
      raw = { ...raw, name: heldName, nearest: chosenNear };
    }
  }
  const parts = creoleName(G, c, raw);
  if (parts.coined && G.rules && ruleOn(G, "ethnoDistinctNames") && !c.ethnoName) {
    c.ethnoName = parts.name;
  }
  const lead = dominantHeritage(c.cultureVec ? c.heritage : undefined) ?? parts.name;
  const tags = [parts.name, ...minorityLabels(c.heritage ?? {}, lead)];
  const before = c.culture.slice();
  const wasCoined = !!c.cultureCoined;
  c.cultureName = parts.name;
  c.cultureNearest = parts.nearest;
  c.cultureCoined = parts.coined;
  c.culture = tags;
  const langSrc = dominantHeritage(c.heritage);
  if (langSrc) c.language = c.language ?? ORIGIN_META[langSrc]?.language ?? langSrc;
  if (before.join("|") !== tags.join("|")) {
    const evTag = (renameTag === "shift" && before[0] === tags[0] && G.rules && ruleOn(G, "lineageTuned")) ? "heritage" : renameTag;
    recordIdentity(G, c, "culture", before, [evTag, ...(parts.coined && !wasCoined ? ["ethnogenesis"] : [])], extraParents.length ? extraParents : (before[0] ? [before[0]] : []), source);
    const repeat = c.ethnoTurn !== undefined && !!G.rules && ruleOn(G, "ethnoStable");
    if (parts.coined && !wasCoined && ruleOn(G, "cultureEthnogenesis") && !repeat) {
      c.ethnoTurn = G.turn;
      recordEvent(G, {
        type: "culture", colonies: [c.id], blocs: c.patron !== "Independent" ? [c.patron] : [],
        tags: ["ethnogenesis"], parents: before[0] ? [before[0]] : [],
        before: { culture: before }, after: { culture: tags },
        text: `${c.name} is no longer like a living Earth society — a new people, the ${parts.name}, from ${before[0] ?? "their origin"}.`,
      });
    }
  }
}

/** 0.24.1: a creole colony keeps its creole name until ethnogenesis coins a new people. */
export function creoleName<T extends { name: string; coined: boolean }>(G: GameState, c: Colony, parts: T): T {
  if (!c.creole || !G.rules || !ruleOn(G, "cultureCreole")) return parts;
  // a coined people can replace the creole name only after the creole has held for 30 turns
  const born = G.creoles?.[c.creole]?.turn ?? -999;
  if (parts.coined && ruleOn(G, "cultureEthnogenesis") && G.turn - born >= 30) return parts;
  if (!(c.heritage?.[c.creole] ?? 0)) return parts;
  return { ...parts, name: c.creole };
}

function officialHeritage(origin: string): Record<string, number> {
  return { [origin]: 1 };
}

export function seedBlocCulture(b: EarthBloc): void {
  const off = BLOC_CULTURE[b.name];
  if (!off) return;
  b.cultureVec = off.vec.slice();
  b.heritage = officialHeritage(off.origin);
  b.language = off.language;
  if (!b.religion) b.religion = off.religion;
  if (!b.religionRite && off.religionRite) b.religionRite = off.religionRite;
}

function correlatedMeyer(rng: Rng, sigma: number, corr: boolean): number[] {
  const d = new Array(CULTURE_AXIS_COUNT).fill(0);
  if (!corr) {
    for (let i = 2; i < CULTURE_AXIS_COUNT; i++) d[i] = gauss(rng) * sigma;
    return d;
  }
  const C = gauss(rng) * sigma, H = gauss(rng) * sigma, P = gauss(rng) * sigma;
  const uniq = sigma * 0.35;
  for (let i = 0; i < CULTURE_AXIS_COUNT; i++) {
    d[i] = (MEYER_FACTOR_C[i] ?? 0) * C + (MEYER_FACTOR_H[i] ?? 0) * H + (MEYER_FACTOR_P[i] ?? 0) * P;
    if (i >= 2) d[i] += gauss(rng) * uniq;
  }
  return d;
}

export function seedColonyCulture(G: GameState, c: Colony, parent?: Colony): void {
  if (!cultureOn(G)) return;
  const off = BLOC_CULTURE[c.patron] ?? (G.rules && ruleOn(G, "ideoNoBlankDefault") ? BLOC_CULTURE[c.originPatron ?? ""] : undefined);
  const srcVec = parent?.cultureVec ?? off?.vec;
  const srcHer = parent?.heritage ?? (off ? officialHeritage(off.origin) : { International: 1 });
  const srcLang = parent?.language ?? off?.language;
  if (!srcVec) return;
  c.cultureVec = srcVec.slice();
  c.heritage = { ...normalizeHeritage(srcHer) };
  c.cultureOrigin = srcVec.slice();
  c.language = srcLang ?? c.language;
  // religion already assigned in 0.23.0 founding; leave it
  if (cultureValuesOn(G)) {
    const rng = mulberry32(hash32(G.seed, c.id, parent?.id ?? c.patron, "cult-founder"));
    const sigIW = ruleNum(G, "founderSigmaIW");
    const sigM = ruleNum(G, "founderSigmaMeyer");
    const rushed = (c.foundTags ?? []).some((t) => t === "wave" || t === "daughter" || t === "pressure");
    const small = !c.developed || Object.values(c.developed).reduce((a, n) => a + (n ?? 0), 0) <= 2;
    const mul = (small || rushed) ? 1.5 : 1;
    const corr = !G.rules || ruleOn(G, "cultureMeyerCorr");
    const kick = correlatedMeyer(rng, sigM * mul, corr);
    kick[0] = gauss(rng) * sigIW * mul;
    kick[1] = gauss(rng) * sigIW * mul;
    for (let i = 0; i < CULTURE_AXIS_COUNT; i++) c.cultureVec[i] = clamp100(Math.round((c.cultureVec[i] ?? 0) + kick[i]!));
  }
  c.cultProsperStreak = 0;
  c.heritageOrigin = dominantHeritage(c.heritage);
  if (parent?.creole) c.creole = parent.creole;
  if (parent?.ethnoName && G.rules && ruleOn(G, "ethnoDistinctNames")) c.ethnoName = parent.ethnoName;
  c.cultShownMods = cultureModifiers(c.cultureVec!);
  c.cultHoldBase = undefined;
  c.cultHoldTurns = 0;
  c.cultHoldModsKey = undefined;
  c.cultHoldModsTurns = 0;
  // first seed: write tags without a lineage event (founding is the root)
  const dist = ethnoDistOf(G);
  let seedRaw = nameCultureParts(c.cultureVec!, dist, c.body, c.heritage);
  if (seedRaw.coined && G.rules && ruleOn(G, "ethnoDistinctNames")) {
    seedRaw = { ...seedRaw, name: coinedNameDistinct(G, c, c.heritage) };
    c.ethnoName = seedRaw.name;
  }
  const parts = creoleName(G, c, seedRaw);
  const lead = dominantHeritage(c.heritage) ?? parts.name;
  c.cultureName = parts.name;
  c.cultureNearest = parts.nearest;
  c.cultureCoined = parts.coined;
  c.culture = [parts.name, ...minorityLabels(c.heritage ?? {}, lead)];
  const langSrc = dominantHeritage(c.heritage);
  if (langSrc) c.language = c.language ?? (ORIGIN_META[langSrc]?.language ?? langSrc);
}

export function ensureCulture(G: GameState): void {
  if (!cultureOn(G)) return;
  for (const b of G.blocs) if (!b.cultureVec) seedBlocCulture(b);
  for (const c of G.colonies) if (!c.cultureVec) seedColonyCulture(G, c);
}

export function inheritCulture(G: GameState, child: Colony, parent: Colony): void {
  if (!cultureOn(G)) return;
  delete child.cultureVec;
  seedColonyCulture(G, child, parent);
}

function addToward(v: number[], src: number[], w: number): void {
  if (w === 0) return;
  for (let i = 0; i < CULTURE_AXIS_COUNT; i++) {
    v[i] = (v[i] ?? 0) + w * ((src[i] ?? 0) - (v[i] ?? 0));
  }
}

function contactPartners(G: GameState, c: Colony): { vec: number[]; heritage?: Record<string, number> }[] {
  const out: { vec: number[]; heritage?: Record<string, number> }[] = [];
  const seen = new Set<string>();
  for (const l of c.logisticsLines) {
    const r = l.route;
    if (!r) continue;
    if (r.sourceKind === "colony") {
      if (seen.has(r.sourceId)) continue;
      seen.add(r.sourceId);
      const o = G.colonies.find((x) => x.id === r.sourceId);
      if (o?.cultureVec) out.push({ vec: o.cultureVec, heritage: o.heritage });
    } else if (r.sourceKind === "earth") {
      const key = `earth:${r.sourceId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const b = G.blocs.find((x) => x.name === r.sourceId || x.name === r.sourceName);
      if (b?.cultureVec) out.push({ vec: b.cultureVec, heritage: b.heritage });
    }
  }
  return out;
}

export function applyCultureImport(G: GameState, actor: Colony, source: { kind: "earth" | "colony"; bloc?: EarthBloc; colony?: Colony }): void {
  if (!cultureOn(G) || !actor.cultureVec) return;
  const srcVec = source.kind === "earth" ? source.bloc?.cultureVec : source.colony?.cultureVec;
  const srcHer = source.kind === "earth" ? source.bloc?.heritage : source.colony?.heritage;
  const srcName = source.kind === "earth" ? (source.bloc?.name ?? "Earth") : (source.colony?.cultureName ?? source.colony?.culture[0] ?? source.colony?.name ?? "a colony");
  if (srcVec && cultureValuesOn(G)) {
    const close = cultureCloseness(
      { vec: actor.cultureVec, heritage: actor.heritage },
      { vec: srcVec, heritage: srcHer },
      { iwWeight: ruleNum(G, "iwWeight"), lambda: ruleNum(G, "cultLambda"), tau: ruleNum(G, "cultTau") },
    );
    addToward(actor.cultureVec, srcVec, 0.08 * close);
  }
  if (srcHer) {
    const her = { ...(actor.heritage ?? {}) };
    for (const [k, w] of Object.entries(srcHer)) her[k] = (her[k] ?? 0) + 0.05 * w;
    actor.heritage = normalizeHeritage(her);
  }
  for (let i = 0; i < CULTURE_AXIS_COUNT; i++) actor.cultureVec![i] = clamp100(Math.round(actor.cultureVec![i]!));
  syncCultureTags(G, actor, "import", [srcName], source.kind === "colony" ? { colony: source.colony } : { bloc: source.bloc?.name });
}

export function applyCultureDevelop(G: GameState, c: Colony): void {
  if (!cultureOn(G) || !c.cultureVec || !cultureValuesOn(G)) return;
  const rng = mulberry32(hash32(G.seed, G.turn, c.id, "cult-develop"));
  const corr = !G.rules || ruleOn(G, "cultureMeyerCorr");
  const kick = correlatedMeyer(rng, ruleNum(G, "founderSigmaMeyer") * 0.8, corr);
  kick[0] = gauss(rng) * ruleNum(G, "founderSigmaIW") * 0.8;
  kick[1] = gauss(rng) * ruleNum(G, "founderSigmaIW") * 0.8;
  for (let i = 0; i < CULTURE_AXIS_COUNT; i++) c.cultureVec[i] = clamp100(Math.round((c.cultureVec[i] ?? 0) + kick[i]!));
  syncCultureTags(G, c, "develop", c.culture[0] ? [c.culture[0]] : []);
}

export function tickCulture(G: GameState, helpers: {
  missingBasals: (c: Colony) => number;
  strain: (c: Colony) => number;
  colonyLevel: (c: Colony) => number;
  atWar: (c: Colony) => boolean;
}): void {
  if (!cultureOn(G) || !cultureValuesOn(G)) {
    if (cultureOn(G)) ensureCulture(G);
    return;
  }
  ensureCulture(G);
  const envOn = !G.rules || ruleOn(G, "cultureEnvironment");
  const contactOn = !G.rules || ruleOn(G, "cultureContact");
  const corr = !G.rules || ruleOn(G, "cultureMeyerCorr");
  const iwW = ruleNum(G, "iwWeight");
  const lam = ruleNum(G, "cultLambda");
  const tau = ruleNum(G, "cultTau");
  const ethno = ruleOn(G, "cultureEthnogenesis");
  for (const c of [...G.colonies].sort((a, b) => a.id.localeCompare(b.id))) {
    if (!c.cultureVec) continue;
    const rng = mulberry32(hash32(G.seed, G.turn, c.id, "cult"));
    const missing = helpers.missingBasals(c);
    const clocks = (c.foodClock ? 1 : 0) + (c.waterClock ? 1 : 0) + (c.oxygenClock ? 1 : 0);
    const hardship = envOn && (missing > 0 || clocks > 0 || helpers.atWar(c) || !!(c.oxygenCrisis));
    const strain = helpers.strain(c);
    if (envOn) {
      if (hardship) {
        c.cultProsperStreak = 0;
        const rate = ruleNum(G, "iwHardship");
        // toward Survival (−) and Traditional (−)
        c.cultureVec[0] = (c.cultureVec[0] ?? 0) - rate;
        c.cultureVec[1] = (c.cultureVec[1] ?? 0) - rate;
      } else if (missing === 0 && strain < 2) {
        c.cultProsperStreak = (c.cultProsperStreak ?? 0) + 1;
        if ((c.cultProsperStreak ?? 0) >= 10) {
          const rate = ruleNum(G, "iwProsperity");
          c.cultureVec[0] = (c.cultureVec[0] ?? 0) + rate;
          c.cultureVec[1] = (c.cultureVec[1] ?? 0) + rate;
        }
      } else {
        c.cultProsperStreak = 0;
      }
      const lean = ruleNum(G, "bodyLean");
      if (c.body === "Moon" && c.cultureOrigin) {
        addToward(c.cultureVec, c.cultureOrigin, lean * 0.25);
      } else if (c.body !== "Moon") {
        c.cultureVec[5] = (c.cultureVec[5] ?? 0) + lean; // leading hierarchical
        c.cultureVec[6] = (c.cultureVec[6] ?? 0) + lean; // deciding top-down
        c.cultureVec[9] = (c.cultureVec[9] ?? 0) - lean; // scheduling linear
        if (c.body === "Mars") c.cultureVec[1] = (c.cultureVec[1] ?? 0) - lean * 0.5;
        if (c.body === "Belt" || c.body === "Mercury" || c.body === "Jupiter" || c.body === "Saturn") {
          c.cultureVec[7] = (c.cultureVec[7] ?? 0) - lean * 0.5; // task-trust
          c.cultureVec[2] = (c.cultureVec[2] ?? 0) - lean * 0.5; // low-context
        }
      }
    }
    const partners = contactPartners(G, c);
    if (contactOn && partners.length) {
      const pull = ruleNum(G, "cultPull");
      for (const p of partners) {
        const close = cultureCloseness({ vec: c.cultureVec, heritage: c.heritage }, p, { iwWeight: iwW, lambda: lam, tau });
        addToward(c.cultureVec, p.vec, pull * close / partners.length);
      }
    }
    if (partners.length <= 1) {
      const lvl = Math.max(1, helpers.colonyLevel(c));
      const sM = ruleNum(G, "cultDriftMeyer") / Math.sqrt(lvl);
      const sI = ruleNum(G, "cultDriftIW") / Math.sqrt(lvl);
      const kick = correlatedMeyer(rng, sM, corr);
      kick[0] = gauss(rng) * sI;
      kick[1] = gauss(rng) * sI;
      for (let i = 0; i < CULTURE_AXIS_COUNT; i++) c.cultureVec[i] = (c.cultureVec[i] ?? 0) + kick[i]!;
    }
    for (let i = 0; i < CULTURE_AXIS_COUNT; i++) c.cultureVec[i] = clamp100(Math.round(c.cultureVec[i]!));
    if (!ethno) {
      // still update near-Earth names; coined names only if ethnogenesis is on
      const parts = nameCultureParts(c.cultureVec, ethnoDistOf(G), c.body, c.heritage);
      if (parts.coined && !(c.creole && ruleOn(G, "cultureCreole") && (c.heritage?.[c.creole] ?? 0))) {
        // stay on the last Earth-like name (nearest country + modifiers) when ethnogenesis is off
        const near = nearestReal(c.cultureVec, 1)[0];
        const mods = cultureModifiers(c.cultureVec);
        const fallback = near ? (mods.length ? `${near.name}-like ${mods.join(" ")}` : `${near.name}-like`) : (c.cultureName ?? c.culture[0] ?? "Unknown-like");
        const tags = [fallback, ...minorityLabels(c.heritage ?? {}, dominantHeritage(c.heritage) ?? fallback)];
        const before = c.culture.slice();
        c.cultureName = fallback;
        c.cultureNearest = near?.name;
        c.cultureCoined = false;
        c.culture = tags;
        if (before.join("|") !== tags.join("|")) recordIdentity(G, c, "culture", before, ["shift"], before[0] ? [before[0]] : []);
        continue;
      }
    }
    syncCultureTags(G, c, "shift");
  }
}

export function cultureRadarSvg(self: number[], size = 260): string {
  const cx = size / 2, cy = size / 2, r = size * 0.34;
  const n = CULTURE_AXIS_COUNT;
  const pt = (i: number, radius: number) => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return [cx + radius * Math.cos(ang), cy + radius * Math.sin(ang)];
  };
  const poly = (vec: number[]) => vec.map((v, i) => {
    const radius = r * ((v + 100) / 200);
    const [x, y] = pt(i, radius);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  const rings = [0.25, 0.5, 0.75, 1].map((s) => {
    const pts = Array.from({ length: n }, (_, i) => pt(i, r * s).map((x) => x.toFixed(1)).join(",")).join(" ");
    return `<polygon points="${pts}" class="ideo-ring"/>`;
  }).join("");
  const spokes = Array.from({ length: n }, (_, i) => {
    const [x, y] = pt(i, r);
    return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="ideo-spoke"/>`;
  }).join("");
  const labels = CULTURE_AXES.map((ax, i) => {
    const [x, y] = pt(i, r + 16);
    const anchor = x < cx - 8 ? "end" : x > cx + 8 ? "start" : "middle";
    const dy = y < cy - 8 ? "-0.2em" : y > cy + 8 ? "0.9em" : "0.35em";
    const short = ax.family === "iw" ? ax.name.replace(" vs ", "/") : ax.name;
    return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" dy="${dy}" class="ideo-label">${short.replace(/&/g, "&amp;")}</text>`;
  }).join("");
  return `<svg class="ideo-radar-svg cult-radar-svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="Culture radar">
    ${rings}${spokes}<polygon points="${poly(self)}" class="ideo-self"/>${labels}
  </svg>`;
}

export { CULTURE_AXES, CULTURE_AXIS_COUNT, REAL_CULTURES, BLOC_CULTURE };
