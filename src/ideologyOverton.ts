/**
 * 0.23.2 Overton window, era-axis unlock, West–East ideology axis.
 * All gated by Rules (off = 0.23.1 behaviour).
 */
import type { Colony, GameState } from "./types.js";
import { ruleNum, ruleOn } from "./rules.js";
import { recordEvent } from "./events.js";
import {
  AXIS_COUNT, BLOC_IDEOLOGY, EAST_BLOC_NAMES, ERA_OF_AXIS, TOTAL_AXES, WEST_BLOC_NAMES,
} from "./ideologyData.js";

export function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const x = (p / 100) * (sorted.length - 1);
  const i = Math.floor(x);
  const f = x - i;
  const a = sorted[i]!;
  const b = sorted[Math.min(i + 1, sorted.length - 1)]!;
  return a + f * (b - a);
}

export function cosine(a: number[], b: number[], n = AXIS_COUNT): number {
  let d = 0, na = 0, nb = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i] ?? 0, y = b[i] ?? 0;
    d += x * y; na += x * x; nb += y * y;
  }
  const den = Math.sqrt(na) * Math.sqrt(nb);
  return den < 1e-9 ? 0 : d / den;
}

export function meanVec(vs: number[][], n = AXIS_COUNT): number[] {
  const m = new Array(n).fill(0);
  if (!vs.length) return m;
  for (const v of vs) for (let i = 0; i < n; i++) m[i] += v[i] ?? 0;
  return m.map((x) => x / vs.length);
}

const WEST_VECS = WEST_BLOC_NAMES.map((n) => BLOC_IDEOLOGY[n]!.ideo);
const EAST_VECS = EAST_BLOC_NAMES.map((n) => BLOC_IDEOLOGY[n]!.ideo);
const WEST_CENTROID = meanVec(WEST_VECS);
const EAST_CENTROID = meanVec(EAST_VECS);
const ALLIANCE_AXIS = WEST_CENTROID.map((x, i) => x - (EAST_CENTROID[i] ?? 0));
const ALLIANCE_AXIS_NORM = Math.sqrt(ALLIANCE_AXIS.reduce((s, x) => s + x * x, 0)) || 1;

/** Projection onto the official West-minus-East centroid axis (raw tool space). */
export function allianceProjection(v: number[]): number {
  let d = 0;
  for (let i = 0; i < AXIS_COUNT; i++) d += (v[i] ?? 0) * ALLIANCE_AXIS[i]!;
  return d / ALLIANCE_AXIS_NORM;
}

export function ideologyCampVector(v: number[], threshold = 20): "West" | "East" | "Neutral" {
  const p = allianceProjection(v);
  if (p >= threshold) return "West";
  if (p <= -threshold) return "East";
  return "Neutral";
}

export function colonyStability(G: GameState, c: Colony, helpers: {
  missingBasals: (c: Colony) => number;
  strain: (c: Colony) => number;
  atWar: (c: Colony) => boolean;
}): number {
  const scale = Math.max(1, ruleNum(G, "stabilityScale"));
  const clocks = (c.foodClock ? 1 : 0) + (c.waterClock ? 1 : 0) + (c.oxygenClock ? 1 : 0);
  const raw = Math.max(0, c.fervor ?? 0) + helpers.missingBasals(c) + helpers.strain(c) / 3
    + clocks + (helpers.atWar(c) ? 2 : 0);
  const s = 1 - Math.min(1, Math.max(0, raw / scale));
  c.ideoStability = s;
  return s;
}

function windowSamples(G: GameState): number[][] {
  const out: number[][] = [];
  for (const c of G.colonies) if (c.ideo) out.push(c.ideo);
  const w = Math.max(1, Math.round(ruleNum(G, "earthWeight")));
  for (const b of G.blocs) {
    if (!b.ideo) continue;
    for (let i = 0; i < w; i++) out.push(b.ideo);
  }
  return out;
}

function crisisNow(G: GameState, meanS: number): boolean {
  if (G.rules && ruleOn(G, "ideoOvertonTuned")) {
    const n = G.colonies.length;
    if (n === 0) return false;
    const clockCols = G.colonies.filter((c) => (c.foodClock || 0) >= 2 || (c.waterClock || 0) >= 2 || (c.oxygenClock || 0) >= 1).length;
    if (clockCols / n >= 0.15) return true;
    const logEvents = G.log.filter((e) => e.turn === G.turn && /REVOLUTION:|invades |OXYGEN crisis|OVERTURN:/.test(e.msg)).length;
    const warEvents = Math.max(logEvents, G.__warThisTurn?.size ?? 0);
    if (warEvents >= Math.max(2, Math.ceil(n * 0.08))) return true;
    if (meanS < 0.35) return true;
    return false;
  }
  if (G.colonies.some((c) => (c.foodClock || 0) > 0 || (c.waterClock || 0) > 0 || (c.oxygenClock || 0) > 0)) return true;
  if (G.log.some((e) => e.turn === G.turn && /REVOLUTION:|invades |OXYGEN crisis|OVERTURN:/.test(e.msg))) return true;
  if (G.__warThisTurn && G.__warThisTurn.size > 0) return true;
  return false;
}

export function updateOverton(G: GameState, meanS: number): void {
  if (!G.rules || !ruleOn(G, "ideoOverton")) return;
  const tuned = ruleOn(G, "ideoOvertonTuned");
  const restLo = ruleNum(G, "overtonPLow");
  const restHi = ruleNum(G, "overtonPHigh");
  const peaceLo = ruleNum(G, "overtonPeaceLow");
  const peaceHi = ruleNum(G, "overtonPeaceHigh");
  const crisisLo = ruleNum(G, "overtonCrisisLow");
  const crisisHi = ruleNum(G, "overtonCrisisHigh");
  const shrink = tuned ? Math.max(ruleNum(G, "overtonShrink"), 1.5) : ruleNum(G, "overtonShrink");
  const grow = ruleNum(G, "overtonGrow");
  const crisis = crisisNow(G, meanS);
  let tLo = restLo, tHi = restHi;
  if (crisis) { tLo = crisisLo; tHi = crisisHi; }
  else if (meanS >= (tuned ? 0.50 : 0.6)) { tLo = peaceLo; tHi = peaceHi; }
  const curLo = G.overtonPLow ?? restLo;
  const curHi = G.overtonPHigh ?? restHi;
  const stepLo = (tLo < curLo || tHi > curHi) ? grow : shrink;
  const stepHi = stepLo;
  const move = (cur: number, t: number, step: number) => cur + Math.sign(t - cur) * Math.min(step, Math.abs(t - cur));
  G.overtonPLow = move(curLo, tLo, stepLo);
  G.overtonPHigh = move(curHi, tHi, stepHi);
  const samples = windowSamples(G);
  const lo: number[] = [];
  const hi: number[] = [];
  const med: number[] = [];
  // Resting (or wider) window includes the official envelope so the 10th–90th
  // of only 14 Earth vectors does not immediately spring-pull official extremes.
  // Peace narrowing past the rest percentiles drops this floor.
  const includeOfficial = (G.overtonPLow ?? restLo) <= restLo + 1e-9
    && (G.overtonPHigh ?? restHi) >= restHi - 1e-9;
  const official = G.blocs.map((b) => b.ideo).filter((v): v is number[] => !!v);
  for (let a = 0; a < AXIS_COUNT; a++) {
    const vals = samples.map((v) => v[a] ?? 0).sort((x, y) => x - y);
    let L = percentile(vals, G.overtonPLow!);
    let H = percentile(vals, G.overtonPHigh!);
    if (includeOfficial) {
      for (const v of official) {
        L = Math.min(L, v[a] ?? 0);
        H = Math.max(H, v[a] ?? 0);
      }
    }
    lo.push(L);
    hi.push(H);
    med.push(percentile(vals, 50));
  }
  G.overtonLo = lo;
  G.overtonHi = hi;
  G.overtonMedian = med;
}

export function applyOvertonForces(G: GameState, c: Colony, S: number): { driftMul: number; radical: boolean; outside: boolean } {
  const lo = G.overtonLo, hi = G.overtonHi, med = G.overtonMedian;
  if (!lo || !hi || !med || !c.ideo) return { driftMul: 1, radical: false, outside: false };
  const stableAt = ruleNum(G, "stableAt");
  const radicalAt = ruleNum(G, "radicalAt");
  let outside = false;
  if (G.rules && ruleOn(G, "ideoOvertonTuned")) {
    let over5 = 0, over15 = 0;
    for (let i = 0; i < AXIS_COUNT; i++) {
      const x = c.ideo[i] ?? 0;
      const d = x < lo[i]! ? lo[i]! - x : x > hi[i]! ? x - hi[i]! : 0;
      if (d > 5) over5++;
      if (d > 15) over15++;
    }
    outside = over5 >= 2 || over15 >= 1;
  } else {
    for (let i = 0; i < AXIS_COUNT; i++) {
      const x = c.ideo[i] ?? 0;
      if (x < lo[i]! || x > hi[i]!) outside = true;
    }
  }
  c.ideoOutside = outside;
  if (S < radicalAt) {
    const gain = ruleNum(G, "radicalGain") * (1 - S);
    for (let i = 0; i < AXIS_COUNT; i++) {
      const x = c.ideo[i] ?? 0;
      const m = med[i] ?? 0;
      if (Math.abs(x - m) < 1e-6) continue;
      c.ideo[i] = x + gain * Math.sign(x - m);
    }
    return { driftMul: 1.5, radical: true, outside };
  }
  if (S >= stableAt) {
    const k = ruleNum(G, "overtonPull") * S;
    for (let i = 0; i < AXIS_COUNT; i++) {
      const x = c.ideo[i] ?? 0;
      if (x < lo[i]!) c.ideo[i] = x + k * (lo[i]! - x);
      else if (x > hi[i]!) c.ideo[i] = x + k * (hi[i]! - x);
    }
    return { driftMul: 0.7, radical: false, outside };
  }
  return { driftMul: 1, radical: false, outside };
}

export function maybeUnlockEra(G: GameState): void {
  if (!G.rules || !ruleOn(G, "ideoEraAxes")) return;
  if ((G.ideoEra ?? 0) >= 1) return;
  const belt = G.colonies.some((c) => c.body === "Belt" && c.patron !== "Independent");
  const l5 = G.colonies.some((c) => !!c.projectActive || (c.projectsDone && c.projectsDone.length > 0));
  if (belt || l5) {
    G.ideoEra = 1;
    G.ideoEraUnlockedTurn = G.turn;
    for (const c of G.colonies) padEraAxes(c, 1);
    for (const b of G.blocs) {
      if (b.ideo && b.ideo.length < 15) {
        while (b.ideo.length < 15) b.ideo.push(0);
      }
    }
    const why = belt ? "a bloc reached the Belt" : "an L5 project began";
    G.log.push({ turn: G.turn, msg: `✦ ERA AXES UNLOCKED: ${why}.`, imp: true });
    G.turnAnnouncements.push("Era axes unlocked");
    recordEvent(G, {
      type: "milestone", colonies: [], blocs: [], tags: ["era"],
      text: `Era axes unlocked (${why}).`,
    });
  }
}

export function padEraAxes(c: Colony, era: number): void {
  if (!c.ideo) return;
  const n = era >= 3 ? TOTAL_AXES : era >= 2 ? 17 : era >= 1 ? 15 : 12;
  while (c.ideo.length < n) c.ideo.push(0);
  if (c.ideoOrigin) while (c.ideoOrigin.length < n) c.ideoOrigin.push(0);
}

export function eraAxisCount(era: number): number {
  if (era >= 3) return TOTAL_AXES;
  if (era >= 2) return 17;
  if (era >= 1) return 15;
  return 12;
}

export function eraModifiers(v: number[], era: number): string[] {
  if (era < 1) return [];
  const mods: string[] = [];
  const at = (i: number) => v[AXIS_COUNT + i] ?? 0;
  // substrate, identity, reproduction, temporal, scale, symbiosis, reality
  if (era >= 1) {
    if (Math.abs(at(0)) > 60) mods.push(at(0) > 0 ? "Digital-Substrate" : "Bio-Purist");
    if (Math.abs(at(1)) > 55) mods.push(at(1) > 0 ? "Merger-Inclusive" : "Human-Continuity");
    if (Math.abs(at(2)) > 60) mods.push(at(2) > 0 ? "Maximising-Fertility" : "Antinatalist");
  }
  if (era >= 2) {
    if (Math.abs(at(3)) > 50) mods.push(at(3) > 0 ? "Deep-Time" : "Restorationist");
    if (Math.abs(at(4)) > 65) mods.push(at(4) > 0 ? "Hive-Scale" : "Individualist");
  }
  if (era >= 3) {
    if (Math.abs(at(5)) > 60) mods.push(at(5) > 0 ? "Symbiotic" : "Competitive");
    if (Math.abs(at(6)) > 60) mods.push(at(6) > 0 ? "Simulationist" : "Correspondence");
  }
  return mods;
}

export { ERA_OF_AXIS, WEST_CENTROID, EAST_CENTROID, ALLIANCE_AXIS };
