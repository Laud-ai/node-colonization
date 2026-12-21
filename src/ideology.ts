/**
 * 0.23.0 Ideology vectors — naming, aliasing, hysteresis, drift, fusion, dissent.
 * All of this is gated by rule `ideologyVectors` (and sub-toggles). Off = 0.22.0 string tags.
 * Names are computed in the tool's raw INDEX convention (never flip before nameIdeology).
 */
import type { Colony, EarthBloc, GameState } from "./types.js";
import { recordEvent, recordIdentity } from "./events.js";
import { ruleNum, ruleOn } from "./rules.js";
import { mulberry32 } from "./rng.js";
import {
  AXIS_COUNT, AXIS_IDS, AXES, BLOC_IDEOLOGY, ERA_AXES, FAMILY_BY_BASE, INDEX, INDEX_VEC, NO_ALIAS_BASES,
  type BlocIdeoDef, type Religion, type ReligionRite,
} from "./ideologyData.js";
import {
  applyOvertonForces, colonyStability, cosine, eraAxisCount, eraModifiers, ideologyCampVector,
  maybeUnlockEra, padEraAxes, updateOverton,
} from "./ideologyOverton.js";

export function ideologyVectorsOn(G: GameState): boolean {
  return !!G.rules && ruleOn(G, "ideologyVectors");
}

export function hash32(...parts: (string | number)[]): number {
  let h = 2166136261;
  for (const p of parts) {
    const s = String(p);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h ^= 0x9e3779b9;
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function clamp100(x: number): number {
  return x < -100 ? -100 : x > 100 ? 100 : x;
}

export function vecObj(a: number[]): Record<string, number> {
  const o: Record<string, number> = {};
  for (let i = 0; i < AXIS_COUNT; i++) o[AXIS_IDS[i]!] = a[i] ?? 0;
  return o;
}

export function dist2(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < AXIS_COUNT; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    s += d * d;
  }
  return s;
}

export function dist(a: number[], b: number[]): number {
  return Math.sqrt(dist2(a, b));
}

/** Exact Tiago HTML nearestBase: strict min squared Euclidean on the 12 core axes, first-best on ties. */
export function nearestBase(v: number[]): { base: string; dist2: number; dist: number } {
  let best = "Unknown";
  let bestD = Infinity;
  for (const ideo of INDEX) {
    const d = dist2(v, ideo.a);
    if (d < bestD) { bestD = d; best = ideo.n; }
  }
  return { base: best, dist2: bestD, dist: Math.sqrt(bestD) };
}

/**
 * Exact HTML nameIdeology (era 0). Modifier sign quirk is intentionally unfixed.
 * Off-Compass / Void count uses the 12 core values only (no era keys).
 */
export function nameIdeology(v: number[], era = 0, voidMin = 6): string {
  const parts = nameIdeologyParts(v, era, voidMin);
  return parts.prefix + parts.base + (parts.mods.length ? " " + parts.mods.join(" ") : "");
}

/** 0.24.0.1: Void needs `voidMin` extreme axes (6 = tool; 7 with ideoVoidStrict). */
export function voidMinOf(G: GameState): number {
  return G.rules && ruleOn(G, "ideoVoidStrict") ? Math.round(ruleNum(G, "voidMinExtreme")) : 6;
}

export function nameIdeologyParts(v: number[], era = 0, voidMin = 6): { prefix: string; base: string; mods: string[] } {
  const { base } = nearestBase(v);
  const o = vecObj(v);
  const mods: string[] = [];
  if (Math.abs(o.technology || 0) > 55) mods.push((o.technology || 0) > 0 ? "Accelerationist" : "Bioconservative");
  if (Math.abs(o.morality || 0) > 55) mods.push((o.morality || 0) > 0 ? "Traditionalist" : "Progressive");
  if (Math.abs(o.religion || 0) > 60) mods.push((o.religion || 0) > 0 ? "Theocratic" : "Secular");
  mods.push(...eraModifiers(v, era));
  const unique = [...new Set(mods)].slice(0, 3);
  let extreme = 0;
  const nExt = Math.max(AXIS_COUNT, Math.min(v.length, eraAxisCount(era)));
  for (let i = 0; i < nExt; i++) if (Math.abs(v[i] ?? 0) > 75) extreme++;
  let prefix = "";
  if (extreme >= voidMin) prefix = "Void ";
  else if (extreme >= 4) prefix = "Off-Compass ";
  return { prefix, base, mods: unique };
}

export function aliasBaseName(base: string, religion: Religion | undefined, rite?: ReligionRite): string {
  if (!religion || NO_ALIAS_BASES.has(base)) return base;
  const fam = FAMILY_BY_BASE[base];
  if (!fam) return base;
  if (religion === "Irreligious" || religion === "Mixed" || religion === "Syncretic") {
    return fam.specialNeutral?.[base] ?? fam.neutral;
  }
  const keep = fam.keep[base];
  if (keep === "all") return base;
  if (keep) {
    const relOk = !keep.religions || keep.religions.includes(religion);
    const riteOk = !keep.rites || (religion === "Christian" && rite && keep.rites.includes(rite));
    if (relOk && (!keep.rites || riteOk)) return base;
  }
  if (fam.specialNeutral?.[base] && religion !== "Jewish") return fam.specialNeutral[base]!;
  const variant = fam.variants[religion];
  if (variant) return variant;
  return fam.specialNeutral?.[base] ?? fam.neutral;
}

export function displayIdeologyName(
  v: number[],
  religion: Religion | undefined,
  rite: ReligionRite | undefined,
  aliasOn: boolean,
  era = 0,
  voidMin = 6,
): string {
  const parts = nameIdeologyParts(v, era, voidMin);
  const base = aliasOn ? aliasBaseName(parts.base, religion, rite) : parts.base;
  return parts.prefix + base + (parts.mods.length ? " " + parts.mods.join(" ") : "");
}

export function officialPatronBase(patron: string): string | undefined {
  const def = BLOC_IDEOLOGY[patron];
  if (!def) return undefined;
  return nearestBase(def.ideo).base;
}

export function officialPatronVector(patron: string): number[] | undefined {
  return BLOC_IDEOLOGY[patron]?.ideo.slice();
}

function drawMixedReligion(seed: number, colonyId: string, weights: { religion: Religion; rite?: ReligionRite; w: number }[]): { religion: Religion; rite?: ReligionRite } {
  const u = hash32(seed, colonyId, "religion") / 4294967296;
  let acc = 0;
  for (const w of weights) {
    acc += w.w;
    if (u < acc) return { religion: w.religion, rite: w.rite };
  }
  const last = weights[weights.length - 1]!;
  return { religion: last.religion, rite: last.rite };
}

export function religionForFounding(G: GameState, patron: string, colonyId: string): { religion: Religion; rite?: ReligionRite } {
  const def = BLOC_IDEOLOGY[patron];
  if (!def) return { religion: "Irreligious" };
  if (def.mixed && def.mixed.length) {
    const weights = def.mixed.map((w) => {
      if (patron === "African Union" && w.religion === "Christian") {
        return { ...w, w: ruleNum(G, "auChristian") || w.w };
      }
      if (patron === "European Union") {
        if (w.rite === "Catholic") return { ...w, w: ruleNum(G, "euCatholic") || w.w };
        if (w.religion === "Irreligious") return { ...w, w: ruleNum(G, "euIrreligious") || w.w };
        if (w.rite === "Protestant") return { ...w, w: ruleNum(G, "euProtestant") || w.w };
      }
      return w;
    });
    // renormalize in case rules changed
    const sum = weights.reduce((s, w) => s + w.w, 0) || 1;
    return drawMixedReligion(G.seed, colonyId, weights.map((w) => ({ ...w, w: w.w / sum })));
  }
  return { religion: def.religion, rite: def.rite };
}

function copyVec(v: number[]): number[] {
  return v.slice(0, AXIS_COUNT).map((x) => clamp100(Math.round(x)));
}

function syncDisplay(G: GameState, c: Colony): void {
  if (!c.ideo) return;
  const aliasOn = ruleOn(G, "ideoReligionAlias");
  const era = G.ideoEra ?? 0;
  const modHold = !!G.rules && ruleOn(G, "ideoModHold");
  if (modHold && c.ideoBase && c.ideoShownMods !== undefined && c.ideoShownPrefix !== undefined) {
    const base = c.ideoBase;
    const suffix = c.ideoShownMods.length ? " " + c.ideoShownMods.join(" ") : "";
    c.ideoName = c.ideoShownPrefix + base + suffix;
    const shownBase = aliasOn ? aliasBaseName(base, c.religion as Religion | undefined, c.religionRite as ReligionRite | undefined) : base;
    const shown = c.ideoShownPrefix + shownBase + suffix;
    if (c.ideology.length === 0) c.ideology = [shown];
    else c.ideology[0] = shown;
    return;
  }
  const shown = displayIdeologyName(c.ideo, c.religion as Religion | undefined, c.religionRite as ReligionRite | undefined, aliasOn, era, voidMinOf(G));
  c.ideoName = nameIdeology(c.ideo, era, voidMinOf(G));
  c.ideoBase = nearestBase(c.ideo).base;
  if (c.ideology.length === 0) c.ideology = [shown];
  else c.ideology[0] = shown;
}

export function seedBlocIdeology(b: EarthBloc): void {
  const def = BLOC_IDEOLOGY[b.name];
  if (!def) return;
  b.ideo = copyVec(def.ideo);
  b.ideoBase = nearestBase(b.ideo).base;
  b.ideoName = nameIdeology(b.ideo);
  b.religion = def.religion;
  b.religionRite = def.rite;
}

export function seedColonyIdeology(G: GameState, c: Colony, parent?: Colony): void {
  if (!ideologyVectorsOn(G) || c.ideo) return;
  if (parent?.ideo) {
    c.ideo = copyVec(parent.ideo);
    c.ideoOrigin = copyVec(parent.ideoOrigin ?? parent.ideo);
    c.religion = parent.religion;
    c.religionRite = parent.religionRite;
  } else {
    const def: BlocIdeoDef | undefined = BLOC_IDEOLOGY[c.patron];
    let src = def?.ideo ?? officialPatronVector(c.originPatron ?? "");
    if (!src && G.rules && ruleOn(G, "ideoNoBlankDefault")) {
      const liege = c.liegeId ? G.colonies.find((x) => x.id === c.liegeId && x.id !== c.id) : undefined;
      if (liege?.ideo) {
        src = liege.ideo;
      } else {
        const rng = mulberry32(hash32(G.seed, c.id, "ideo-indep"));
        src = Array.from({ length: AXIS_COUNT }, () => Math.round(gauss(rng) * 32));
        // ensure non-origin vector so it doesn't land on Radical Centrism [0..0]
        const norm = Math.sqrt(src.reduce((s, x) => s + x * x, 0));
        if (norm < 40) src[0] = (src[0] ?? 0) >= 0 ? 45 : -45;
      }
    }
    if (!src) src = new Array(AXIS_COUNT).fill(0);
    c.ideo = copyVec(src);
    c.ideoOrigin = copyVec(src);
    if (c.patron === "Independent" && parent) {
      c.religion = parent.religion;
      c.religionRite = parent.religionRite;
    } else {
      const r = religionForFounding(G, c.patron === "Independent" ? (c.originPatron ?? c.patron) : c.patron, c.id);
      c.religion = r.religion;
      c.religionRite = r.rite;
    }
  }
  const named = nearestBase(c.ideo);
  const initParts = nameIdeologyParts(c.ideo, G.ideoEra ?? 0, voidMinOf(G));
  c.ideoBase = named.base;
  c.ideoShownPrefix = initParts.prefix;
  c.ideoShownMods = initParts.mods.slice();
  c.ideoHoldModsKey = undefined;
  c.ideoHoldModsTurns = 0;
  c.ideoName = nameIdeology(c.ideo, G.ideoEra ?? 0, voidMinOf(G));
  c.ideoHoldBase = undefined;
  c.ideoHoldTurns = 0;
  syncDisplay(G, c);
}

export function ensureIdeology(G: GameState): void {
  if (!ideologyVectorsOn(G)) return;
  for (const b of G.blocs) if (!b.ideo) seedBlocIdeology(b);
  for (const c of G.colonies) if (!c.ideo) seedColonyIdeology(G, c);
}

export function inheritIdeology(G: GameState, child: Colony, parent: Colony): void {
  if (!ideologyVectorsOn(G)) return;
  delete child.ideo;
  seedColonyIdeology(G, child, parent);
}

/** 0.24.2: inherit ideology from an origin colony with a deterministic hardship perturbation (for nomad camps / refugee foundings). */
export function inheritIdeologyPerturbed(G: GameState, child: Colony, parent: Colony, sigma = 10): void {
  if (!ideologyVectorsOn(G)) return;
  delete child.ideo;
  seedColonyIdeology(G, child, parent);
  const vec = child.ideo as number[] | undefined;
  if (!vec) return;
  const rng = mulberry32(hash32(G.seed, G.turn, child.id, "ideo-refugee"));
  for (let i = 0; i < AXIS_COUNT; i++) {
    vec[i] = clamp100(Math.round((vec[i] ?? 0) + gauss(rng) * sigma));
  }
  const named = nearestBase(vec);
  const parts = nameIdeologyParts(vec, G.ideoEra ?? 0, voidMinOf(G));
  child.ideoBase = named.base;
  child.ideoShownPrefix = parts.prefix;
  child.ideoShownMods = parts.mods.slice();
  child.ideoHoldBase = undefined;
  child.ideoHoldTurns = 0;
  child.ideoHoldModsKey = undefined;
  child.ideoHoldModsTurns = 0;
  syncDisplay(G, child);
}

export function startIdeologyEpisode(G: GameState, c: Colony): void {
  if (!c.ideo || !ruleOn(G, "ideoDriftEpisodes")) return;
  const rng = mulberry32(hash32(G.seed, G.turn, c.id, "ideo-episode"));
  const d: number[] = [];
  let n2 = 0;
  const nAx = eraAxisCount(G.ideoEra ?? 0);
  for (let i = 0; i < nAx; i++) {
    const x = gauss(rng);
    d.push(x);
    n2 += x * x;
  }
  const n = Math.sqrt(n2) || 1;
  for (let i = 0; i < AXIS_COUNT; i++) d[i] = d[i]! / n;
  c.ideoEpisode = { d, remaining: Math.max(1, Math.round(ruleNum(G, "episodeMaxTurns"))) };
}

function gauss(rng: () => number): number {
  // Box-Muller
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function applyStep(v: number[], delta: number[], softWall: number, bounceDir?: number[]): void {
  const n = Math.max(v.length, delta.length);
  for (let i = 0; i < n; i++) {
    const scale = Math.pow(1 - Math.abs(v[i] ?? 0) / 100, softWall);
    let x = (v[i] ?? 0) + (delta[i] ?? 0) * scale;
    if (x > 100) {
      x = 200 - x;
      if (bounceDir) bounceDir[i] = -(bounceDir[i] ?? 0);
    } else if (x < -100) {
      x = -200 - x;
      if (bounceDir) bounceDir[i] = -(bounceDir[i] ?? 0);
    }
    v[i] = clamp100(x);
  }
}

function addToward(v: number[], src: number[], w: number): void {
  if (w === 0) return;
  const n = Math.max(v.length, src.length);
  for (let i = 0; i < n; i++) v[i] = (v[i] ?? 0) + w * ((src[i] ?? 0) - (v[i] ?? 0));
}

function unitAway(from: number[], awayFrom: number[]): number[] {
  const d: number[] = [];
  let n2 = 0;
  for (let i = 0; i < AXIS_COUNT; i++) {
    const x = (from[i] ?? 0) - (awayFrom[i] ?? 0);
    d.push(x);
    n2 += x * x;
  }
  const n = Math.sqrt(n2);
  if (n < 1e-6) return d.map(() => 0);
  return d.map((x) => x / n);
}

export function mixVectors(dst: number[], src: number[], w: number, preserveNorm = false): number[] {
  const out = dst.slice();
  const nDst = Math.sqrt(dst.reduce((s, x) => s + x * x, 0));
  const nSrc = Math.sqrt(src.reduce((s, x) => s + x * x, 0));
  addToward(out, src, w);
  if (preserveNorm) {
    const nOut = Math.sqrt(out.reduce((s, x) => s + x * x, 0));
    const nKeep = (1 - w) * nDst + w * nSrc;
    if (nOut > 1e-6 && nKeep > 0) {
      const s = nKeep / nOut;
      for (let i = 0; i < out.length; i++) out[i] = out[i]! * s;
    }
  }
  return out.map((x) => clamp100(x));
}

export function applyIdeologyFusion(G: GameState, dest: Colony, srcVec: number[], srcLevel: number, destLevel: number): void {
  if (!dest.ideo || !ruleOn(G, "ideoFusion")) return;
  const fw = ruleNum(G, "fusionWeight");
  const w = fw * srcLevel / Math.max(1, srcLevel + destLevel);
  dest.ideo = mixVectors(dest.ideo, srcVec, w, ruleOn(G, "ideoFusionPreserveNorm"));
}

export function applyAnnexIdeology(G: GameState, victor: Colony, defender: Colony): void {
  if (!ideologyVectorsOn(G)) return;
  if (!victor.ideo) seedColonyIdeology(G, victor);
  if (!defender.ideo) seedColonyIdeology(G, defender);
  const before = defender.ideology.slice();
  const oldName = defender.ideoName ?? before[0] ?? "";
  if (ruleOn(G, "ideoFusion") && victor.ideo && defender.ideo) {
    defender.ideo = mixVectors(defender.ideo, victor.ideo, 0.5, ruleOn(G, "ideoFusionPreserveNorm"));
  } else if (victor.ideo) {
    defender.ideo = copyVec(victor.ideo);
  }
  if (victor.religion) {
    const prevRel = defender.religion;
    defender.religion = victor.religion;
    defender.religionRite = victor.religionRite;
    if (prevRel !== victor.religion) {
      defender.religionName = undefined;
      if (G.rules && ruleOn(G, "cultureAssimTuned")) {
        recordEvent(G, {
          type: "culture",
          colonies: [defender.id, victor.id],
          blocs: defender.patron !== "Independent" ? [defender.patron] : [],
          tags: ["religion", "annex"],
          text: `${defender.name}'s main religion becomes ${victor.religion}${prevRel ? ` (was ${prevRel})` : ""} — annexation by ${victor.name}.`,
        });
      }
    }
  }
  defender.ideoOrigin = copyVec(victor.ideoOrigin ?? victor.ideo ?? defender.ideoOrigin ?? defender.ideo!);
  defender.ideoHoldBase = undefined;
  defender.ideoHoldTurns = 0;
  defender.ideoHoldModsKey = undefined;
  defender.ideoHoldModsTurns = 0;
  commitIdeology(G, defender, before, oldName, ["overwrite"], [victor.ideoName ?? victor.ideology[0] ?? ""]);
}

export function onRevolutionIdeology(G: GameState, c: Colony, formerPatron: string): void {
  if (!ideologyVectorsOn(G) || !c.ideo) return;
  const mem = Math.max(0, Math.round(ruleNum(G, "dissentMemory")));
  c.ideoDissentUntil = G.turn + mem;
  const bloc = G.blocs.find((b) => b.name === formerPatron);
  c.ideoOrigin = copyVec(bloc?.ideo ?? officialPatronVector(formerPatron) ?? c.ideoOrigin ?? c.ideo);
}

function commitIdeology(G: GameState, c: Colony, before: string[], oldToolName: string, tags: string[], parents: string[]): void {
  if (!c.ideo) return;
  const prevBase = c.ideoBase;
  const named = nearestBase(c.ideo);
  const parts = nameIdeologyParts(c.ideo, G.ideoEra ?? 0, voidMinOf(G));
  c.ideoBase = named.base;
  c.ideoShownPrefix = parts.prefix;
  c.ideoShownMods = parts.mods.slice();
  c.ideoHoldModsKey = undefined;
  c.ideoHoldModsTurns = 0;
  c.ideoName = nameIdeology(c.ideo, G.ideoEra ?? 0, voidMinOf(G));
  syncDisplay(G, c);
  recordIdentity(G, c, "ideology", before, tags, parents);
  if (c.ideoEpisode && prevBase && c.ideoBase !== prevBase && tags.includes("shift")) {
    delete c.ideoEpisode;
  }
  if (c.ideoName !== oldToolName && tags.includes("shift")) {
    // already recorded
  }
}

function resolveName(G: GameState, c: Colony, renameTag: "shift" | "blend" = "shift", extraParents: string[] = []): void {
  if (!c.ideo) return;
  const before = c.ideology.slice();
  const oldTool = c.ideoName ?? before[0] ?? "";
  const oldBase = c.ideoBase ?? nearestBase(c.ideo).base;
  const named = nearestBase(c.ideo);
  const era = G.ideoEra ?? 0;
  const modHoldOn = !!G.rules && ruleOn(G, "ideoModHold");
  const newTool = nameIdeology(c.ideo, modHoldOn ? era : 0, voidMinOf(G));
  const margin = ruleNum(G, "renameMargin") / 100;
  const holdNeed = Math.max(1, Math.round(ruleNum(G, "renameHold")));

  let rawParts = nameIdeologyParts(c.ideo, era, voidMinOf(G));
  let modReady = true;
  if (modHoldOn) {
    if (c.ideoShownPrefix === undefined || c.ideoShownMods === undefined) {
      c.ideoShownPrefix = rawParts.prefix;
      c.ideoShownMods = rawParts.mods.slice();
    }
    // 5-point deadband for already-active core modifiers (keeps modifier sign quirk intact)
    const prevMods = c.ideoShownMods;
    const o = vecObj(c.ideo);
    const stickyMods = rawParts.mods.slice();
    const keepIf = (pos: string, neg: string, val: number, dropAt: number) => {
      if (prevMods.includes(pos) && !stickyMods.includes(pos) && !stickyMods.includes(neg) && val > dropAt) stickyMods.push(pos);
      if (prevMods.includes(neg) && !stickyMods.includes(neg) && !stickyMods.includes(pos) && val < -dropAt) stickyMods.push(neg);
    };
    keepIf("Accelerationist", "Bioconservative", o.technology || 0, 50);
    keepIf("Traditionalist", "Progressive", o.morality || 0, 50);
    keepIf("Theocratic", "Secular", o.religion || 0, 55);
    if (stickyMods.length !== rawParts.mods.length) {
      rawParts = { ...rawParts, mods: [...new Set(stickyMods)].slice(0, 3) };
    }
    const candKey = `${rawParts.prefix}|${rawParts.mods.join(",")}`;
    const curKey = `${c.ideoShownPrefix}|${c.ideoShownMods.join(",")}`;
    if (candKey === curKey) {
      c.ideoHoldModsKey = undefined;
      c.ideoHoldModsTurns = 0;
      modReady = false;
    } else {
      const mh = c.ideoHoldModsKey === candKey ? (c.ideoHoldModsTurns ?? 0) + 1 : 1;
      c.ideoHoldModsKey = candKey;
      c.ideoHoldModsTurns = mh;
      const need = Math.max(1, Math.round(ruleNum(G, "modHoldTurns")));
      modReady = mh >= need;
    }
  }

  if (named.base === oldBase) {
    c.ideoHoldBase = undefined;
    c.ideoHoldTurns = 0;
    if (modHoldOn) {
      if (modReady) {
        c.ideoShownPrefix = rawParts.prefix;
        c.ideoShownMods = rawParts.mods.slice();
        c.ideoHoldModsKey = undefined;
        c.ideoHoldModsTurns = 0;
        syncDisplay(G, c);
        if (c.ideoName !== oldTool) recordIdentity(G, c, "ideology", before, ["modifier"], [oldTool]);
      } else {
        syncDisplay(G, c);
      }
      return;
    }
    if (newTool !== oldTool) {
      c.ideoName = newTool;
      syncDisplay(G, c);
      recordIdentity(G, c, "ideology", before, ["modifier"], [oldTool]);
    } else {
      syncDisplay(G, c);
    }
    return;
  }

  const oldVec = INDEX_VEC[oldBase];
  const oldD = oldVec ? dist(c.ideo, oldVec) : Infinity;
  const closer = named.dist <= oldD * (1 - margin);
  if (closer) {
    const held = c.ideoHoldBase === named.base ? (c.ideoHoldTurns ?? 0) + 1 : 1;
    c.ideoHoldBase = named.base;
    c.ideoHoldTurns = held;
    if (held >= holdNeed) {
      c.ideoHoldBase = undefined;
      c.ideoHoldTurns = 0;
      c.ideoBase = named.base;
      c.ideoShownPrefix = rawParts.prefix;
      c.ideoShownMods = rawParts.mods.slice();
      c.ideoHoldModsKey = undefined;
      c.ideoHoldModsTurns = 0;
      c.ideoName = newTool;
      syncDisplay(G, c);
      let tag = renameTag;
      const parents = [oldTool, ...extraParents];
      if (G.rules && ruleOn(G, "lineageTuned") && tag === "shift" && c.ideoBlendParent && c.ideoBlendParent.until >= G.turn) {
        tag = "blend";
        if (!parents.includes(c.ideoBlendParent.name)) parents.push(c.ideoBlendParent.name);
        c.ideoBlendParent = undefined;
      }
      recordIdentity(G, c, "ideology", before, [tag], parents);
      if (c.ideoEpisode) delete c.ideoEpisode;
      return;
    }
  } else {
    c.ideoHoldBase = undefined;
    c.ideoHoldTurns = 0;
  }
  // modifiers may still change while the base is held
  if (modHoldOn) {
    if (modReady) {
      c.ideoShownPrefix = rawParts.prefix;
      c.ideoShownMods = rawParts.mods.slice();
      c.ideoHoldModsKey = undefined;
      c.ideoHoldModsTurns = 0;
      const suffix = c.ideoShownMods.length ? " " + c.ideoShownMods.join(" ") : "";
      c.ideoName = c.ideoShownPrefix + oldBase + suffix;
      const aliasOn = ruleOn(G, "ideoReligionAlias");
      const shownBase = aliasOn ? aliasBaseName(oldBase, c.religion as Religion | undefined, c.religionRite as ReligionRite | undefined) : oldBase;
      const shown = c.ideoShownPrefix + shownBase + suffix;
      if (c.ideology.length === 0) c.ideology = [shown];
      else c.ideology[0] = shown;
      if (shown !== before[0]) recordIdentity(G, c, "ideology", before, ["modifier"], [oldTool]);
    } else {
      syncDisplay(G, c);
    }
    return;
  }
  if (newTool !== oldTool) {
    const heldBaseTool = nameIdeologyParts(c.ideo, G.ideoEra ?? 0, voidMinOf(G));
    // keep old base in the official tool name until commit; still allow modifier-only updates on the held base
    const frozen = heldBaseTool.prefix + oldBase + (heldBaseTool.mods.length ? " " + heldBaseTool.mods.join(" ") : "");
    c.ideoName = frozen;
    // display uses held base too
    const aliasOn = ruleOn(G, "ideoReligionAlias");
    const shownBase = aliasOn ? aliasBaseName(oldBase, c.religion as Religion | undefined, c.religionRite as ReligionRite | undefined) : oldBase;
    const shown = heldBaseTool.prefix + shownBase + (heldBaseTool.mods.length ? " " + heldBaseTool.mods.join(" ") : "");
    if (c.ideology.length === 0) c.ideology = [shown];
    else c.ideology[0] = shown;
    if (shown !== before[0]) recordIdentity(G, c, "ideology", before, ["modifier"], [oldTool]);
  } else {
    syncDisplay(G, c);
  }
}

export function tickIdeology(
  G: GameState,
  helpers: {
    colonyLevel: (c: Colony) => number;
    fervorWithoutIdeology: (c: Colony) => number;
    missingBasals?: (c: Colony) => number;
    strain?: (c: Colony) => number;
    atWar?: (c: Colony) => boolean;
  },
): void {
  if (!ideologyVectorsOn(G)) return;
  ensureIdeology(G);
  maybeUnlockEra(G);
  const softWall = ruleNum(G, "softWall");
  const sigma = ruleNum(G, "ideoDriftSigma");
  const step = ruleNum(G, "episodeStep");
  const driftOn = ruleOn(G, "ideoDriftEpisodes");
  const fusionOn = ruleOn(G, "ideoFusion");
  const dissentOn = ruleOn(G, "ideoDissent");
  const diffusion = ruleNum(G, "diffusion");
  const dissentGain = ruleNum(G, "dissentGain");
  const loyalPull = ruleNum(G, "loyalPull");
  const earthLvl = Math.max(1, ruleNum(G, "earthFusionLevel"));

  const cols = [...G.colonies].sort((a, b) => a.id.localeCompare(b.id));
  const missing = helpers.missingBasals ?? (() => 0);
  const strain = helpers.strain ?? (() => 0);
  const atWar = helpers.atWar ?? (() => false);
  const stabHelpers = { missingBasals: missing, strain, atWar };
  const overtonOn = ruleOn(G, "ideoOverton");
  let meanS = 0;
  if (overtonOn && cols.length) {
    meanS = cols.reduce((s, c) => s + colonyStability(G, c, stabHelpers), 0) / cols.length;
    updateOverton(G, meanS);
  }

  const era = G.ideoEra ?? 0;
  const axisN = eraAxisCount(era);

  for (const c of cols) {
    if (!c.ideo) continue;
    if (era >= 1) padEraAxes(c, era);
    const rng = mulberry32(hash32(G.seed, G.turn, c.id, "ideo"));
    const S = overtonOn ? (c.ideoStability ?? colonyStability(G, c, stabHelpers)) : 1;
    const radicalAt = ruleNum(G, "radicalAt");
    const stableAt = ruleNum(G, "stableAt");
    const driftMul = !overtonOn ? 1 : S < radicalAt ? 1.5 : S >= stableAt ? 0.7 : 1;

    if (driftOn) {
      const noise: number[] = [];
      for (let i = 0; i < axisN; i++) noise.push(gauss(rng) * sigma * driftMul);
      applyStep(c.ideo, noise, softWall);
      if (c.ideoEpisode && c.ideoEpisode.remaining > 0) {
        const wobble: number[] = [];
        const eLen = Math.max(AXIS_COUNT, c.ideoEpisode.d.length);
        for (let i = 0; i < eLen; i++) {
          wobble.push(((c.ideoEpisode.d[i] ?? 0) * step + gauss(rng) * 1) * driftMul);
        }
        applyStep(c.ideo, wobble, softWall, c.ideoEpisode.d);
        c.ideoEpisode.remaining -= 1;
        if (c.ideoEpisode.remaining <= 0) delete c.ideoEpisode;
      }
    }

    if (fusionOn && diffusion > 0) {
      const ideoOnly = ruleOn(G, "ideoDiffusionIdeologyOnly");
      const partners: { key: string; vec: number[]; name?: string }[] = [];
      const seen = new Set<string>();
      for (const line of c.logisticsLines) {
        const r = line.route;
        if (!r) continue;
        if (ideoOnly && r.node !== "Ideology") continue;
        let srcVec: number[] | undefined;
        let key: string;
        if (r.sourceKind === "earth") {
          const b = G.blocs.find((x) => x.name === r.sourceId || x.name === r.sourceName);
          srcVec = b?.ideo;
          key = `e:${b?.name ?? r.sourceId}`;
        } else {
          const src = G.colonies.find((x) => x.id === r.sourceId);
          srcVec = src?.ideo;
          key = `c:${r.sourceId}`;
        }
        if (!srcVec || seen.has(key)) continue;
        seen.add(key);
        const pName = r.sourceKind === "earth"
          ? G.blocs.find((x) => x.name === r.sourceId || x.name === r.sourceName)?.ideoName
          : G.colonies.find((x) => x.id === r.sourceId)?.ideology[0];
        partners.push({ key, vec: srcVec, name: pName });
      }
      const w = ideoOnly && partners.length ? diffusion / partners.length : diffusion;
      for (const p of partners) addToward(c.ideo, p.vec, w);
      if (G.rules && ruleOn(G, "lineageTuned") && partners.length && (!c.ideoBlendParent || c.ideoBlendParent.until < G.turn)) {
        const diffP = partners.find((p) => p.name && p.name !== (c.ideology[0] ?? c.ideoName));
        if (diffP?.name) c.ideoBlendParent = { name: diffP.name, until: G.turn + 2 };
      }
    }

    if (dissentOn) {
      const patronName = c.patron;
      const bloc = G.blocs.find((b) => b.name === patronName);
      const subjectVec = bloc?.ideo;
      const independent = patronName === "Independent";
      const memoryActive = independent && (c.ideoDissentUntil ?? 0) >= G.turn;
      const target = memoryActive ? (c.ideoOrigin ?? subjectVec) : subjectVec;
      if (target) {
        if (independent && memoryActive) {
          const dir = unitAway(c.ideo, target);
          applyStep(c.ideo, dir.map((x) => x * dissentGain), softWall);
        } else if (!independent) {
          const F = helpers.fervorWithoutIdeology(c);
          const away = unitAway(c.ideo, target);
          const toward = away.map((x) => -x);
          const a = dissentGain * Math.max(0, F) / 10;
          const t = loyalPull * Math.max(0, 10 - F) / 10;
          const delta = away.map((x, i) => x * a + (toward[i] ?? 0) * t);
          applyStep(c.ideo, delta, softWall);
        }
      }
    }

    if (overtonOn) applyOvertonForces(G, c, S);
    const nRound = Math.max(AXIS_COUNT, c.ideo.length);
    for (let i = 0; i < nRound; i++) c.ideo[i] = clamp100(Math.round(c.ideo[i]!));
    resolveName(G, c);
  }
}

export function afterIdeologyChange(G: GameState, c: Colony, renameTag: "shift" | "blend" = "shift", extraParents: string[] = []): void {
  if (!c.ideo) return;
  for (let i = 0; i < AXIS_COUNT; i++) c.ideo[i] = clamp100(Math.round(c.ideo[i]!));
  resolveName(G, c, renameTag, extraParents);
}


/** Display values: flip the 8 reversed axes so + points at the right-hand label. */
export function displayVector(raw: number[]): number[] {
  return AXES.map((ax, i) => (ax.flip ? -(raw[i] ?? 0) : (raw[i] ?? 0)));
}

export function ideologyRadarSvg(
  self: number[],
  patron?: number[] | null,
  size = 280,
  band?: { lo: number[]; hi: number[] } | null,
  opts?: { era?: number; showEra?: boolean },
): string {
  const showEra = !!opts?.showEra;
  const era = opts?.era ?? 0;
  const eraAxes = showEra ? ERA_AXES.slice(0, 3) : [];
  const axes = showEra ? [...AXES, ...eraAxes] : AXES;
  const n = axes.length;
  const legendH = 52;
  const cx = size / 2, cy = (size - legendH) / 2 + 4, r = size * 0.30;
  const pt = (i: number, radius: number) => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return [cx + radius * Math.cos(ang), cy + radius * Math.sin(ang)];
  };
  const disp = (vec: number[]) => {
    const d = displayVector(vec);
    const out = d.slice();
    for (let i = d.length; i < n; i++) out[i] = vec[i] ?? 0;
    return out;
  };
  const poly = (vec: number[], lockedZero = false) => {
    const d = disp(vec);
    return axes.map((_, i) => {
      const v = (showEra && i >= AXIS_COUNT && era < 1) || lockedZero ? 0 : (d[i] ?? 0);
      const radius = r * ((v + 100) / 200);
      const [x, y] = pt(i, radius);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(" ");
  };
  const rings = [0.25, 0.5, 0.75, 1].map((s) => {
    const pts = Array.from({ length: n }, (_, i) => pt(i, r * s).map((x) => x.toFixed(1)).join(",")).join(" ");
    return `<polygon points="${pts}" class="ideo-ring"/>`;
  }).join("");
  const spokes = axes.map((ax, i) => {
    const [x, y] = pt(i, r);
    const locked = showEra && i >= AXIS_COUNT && era < 1;
    return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="ideo-spoke${locked ? " ideo-era-locked" : ""}"/>`;
  }).join("");
  const labels = axes.map((ax, i) => {
    const [x, y] = pt(i, r + 16);
    const anchor = x < cx - 8 ? "end" : x > cx + 8 ? "start" : "middle";
    const dy = y < cy - 8 ? "-0.2em" : y > cy + 8 ? "0.9em" : "0.35em";
    const locked = showEra && i >= AXIS_COUNT && era < 1;
    return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" dy="${dy}" class="ideo-label${locked ? " ideo-era-locked" : ""}">${escapeXml(ax.name)}</text>`;
  }).join("");
  const patronPoly = patron ? `<polygon points="${poly(patron)}" class="ideo-patron"/>` : "";
  // 0.24.0.1: band edges in display convention (flipped axes swap lo/hi), shaded ring between them.
  let bandPoly = "";
  if (band) {
    const dl = disp(band.lo), dh = disp(band.hi);
    const edge = (pick: (a: number, b: number) => number) => axes.map((_, i) => {
      const locked = showEra && i >= AXIS_COUNT && (era < 1 || i >= band.lo.length);
      const v = locked ? 0 : pick(dl[i] ?? 0, dh[i] ?? 0);
      const [x, y] = pt(i, r * ((v + 100) / 200));
      return [x, y] as const;
    });
    const outer = edge(Math.max), inner = edge(Math.min);
    const ptsOf = (e: readonly (readonly [number, number])[]) => e.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    const pathOf = (e: readonly (readonly [number, number])[]) => "M" + e.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" L") + " Z";
    bandPoly = `<path d="${pathOf(outer)} ${pathOf(inner)}" class="ideo-overton-fill" fill-rule="evenodd"/>`
      + `<polygon points="${ptsOf(outer)}" class="ideo-overton-hi" data-overton-edge="top"/><polygon points="${ptsOf(inner)}" class="ideo-overton-lo" data-overton-edge="bottom"/>`;
  }
  const ly = size - 42;
  const legendItems: string[] = [];
  const sw = (x: number, cls: string, dash: string, label: string) => {
    legendItems.push(
      `<line x1="${x}" y1="${ly}" x2="${x + 16}" y2="${ly}" class="${cls}" stroke-dasharray="${dash}"/>` +
      `<text x="${x + 20}" y="${ly + 3}" class="ideo-legend-label">${escapeXml(label)}</text>`,
    );
  };
  // 0.24.0.1: two legend rows so Overton edges never sit on top of Patron / Self.
  let row = 0;
  const sw2 = (x: number, cls: string, dash: string, label: string) => {
    const y = ly + row * 13;
    legendItems.push(
      `<line x1="${x}" y1="${y}" x2="${x + 16}" y2="${y}" class="${cls}" stroke-dasharray="${dash}"/>` +
      `<text x="${x + 20}" y="${y + 3}" class="ideo-legend-label">${escapeXml(label)}</text>`,
    );
  };
  void sw;
  if (band) {
    sw2(8, "ideo-overton-hi", "4 3", "Overton top edge (90th)");
    sw2(size / 2 + 4, "ideo-overton-lo", "2 3", "Overton bottom edge (10th)");
    row = 1;
  }
  if (patron) sw2(8, "ideo-patron", "3 2", "Patron");
  sw2(patron ? size / 2 + 4 : 8, "ideo-self", "", "Self");
  const legend = `<g class="ideo-legend">${legendItems.join("")}</g>`;
  return `<svg class="ideo-radar-svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="Ideology radar"${showEra ? ' data-era-axes="1"' : ""}${band ? ' data-overton="1"' : ""}${era >= 1 ? ' data-era-unlocked="1"' : ""}>
    ${rings}${spokes}${bandPoly}${patronPoly}<polygon points="${poly(self)}" class="ideo-self"/>${labels}${legend}
  </svg>`;
}

function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function blocDisplayName(G: GameState, b: EarthBloc): string {
  if (!b.ideo) seedBlocIdeology(b);
  const aliasOn = !G.rules || ruleOn(G, "ideoReligionAlias");
  // Mixed blocs always use neutral family forms at bloc level.
  const rel = (b.religion as Religion | undefined) ?? "Mixed";
  return displayIdeologyName(b.ideo!, rel, b.religionRite as ReligionRite | undefined, aliasOn, G.ideoEra ?? 0, voidMinOf(G));
}

export type { Religion, ReligionRite };

export { ideologyCampVector, cosine, allianceProjection, percentile, updateOverton } from "./ideologyOverton.js";
