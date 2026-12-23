/**
 * 0.21.0 Living Colony — colonization waves (Rules group "Colonization", each its own toggle; all off = 0.20.0).
 * - `colonizationWaves`: a pressure meter per Earth bloc (base + filled Earth node slots + rival colonies on reachable
 *   bodies where the bloc has none; ×boost with zero colonies). Crossing the threshold founds (bypassing the tech cap)
 *   and resets. A bloc's first colony skips the founding cooldown; later ones wait for it.
 * - `firstFoundingWave`: a bloc's first colony on a body is tax-free and opens a short window of cheap / fast founding
 *   there (no tax, no cooldown, lower threshold, faster meter), stronger the more rival colonies are already there.
 * - `daughterColonies`: a colony ≥ `daughterMinLevel` with a free line spends it to seed a daughter on its body or one
 *   step out (Moon→Mars, Mars→belt with belt reach); the first daughter on a new body starts a wave.
 * - Brakes: a wave ends when the founder can't supply its colonies; `foundPerBlocPerTurn` per bloc per turn.
 * Wave / daughter colonies are ordinary colonies (Tiago: rushed colonies are NOT less loyal).
 */
import { hash32, inheritIdeology } from "./ideology.js";
import { inheritCulture } from "./culture.js";
import type { Body, Colony, EarthBloc, GameState } from "./types.js";
import { chance, type Rng } from "./rng.js";
import { ruleNum, ruleOn } from "./rules.js";
import { colonyLevel, rp, strainOf } from "./nodes.js";
import { isIndependent, freeOwnNonBaseLines } from "./l3.js";
import { canFoundMars, canFoundBelt, canFoundOnBody, beltReachOf, foundingBodyFor, foundingCooldownReady, hasNationFeedSurplus, activeBodies, bodyHasRoom, resolveFoundingBody } from "./nation.js";
import { tryFeedNewColony } from "./v080.js";
import {
  pushLog, makeColony, foundingTax, isUncappedFounder, socialAffinity, rollSpecialtyRequiresForPatron, tryFound,
  CULTURES, IDEOLOGIES, blocByName, clearRouteOnLine,
} from "./engine.js";

const on = (G: GameState, id: string) => !!G.rules && ruleOn(G, id);
export function colonizationOn(G: GameState): boolean {
  return on(G, "colonizationWaves") || on(G, "firstFoundingWave") || on(G, "daughterColonies");
}

const ownCols = (G: GameState, bloc: string) => G.colonies.filter((c) => c.patron === bloc && !c.nomad);
function bodyOpen(G: GameState, bloc: string, body: Body): boolean {
  return canFoundOnBody(G, bloc, body, socialAffinity);
}
/** Rival colonies on reachable bodies where the bloc has no colony. */
export function rivalPull(G: GameState, bloc: string): number {
  let n = 0;
  for (const body of activeBodies(G)) {
    if (ownCols(G, bloc).some((c) => c.body === body) || !bodyOpen(G, bloc, body) || !bodyHasRoom(G, body)) continue;
    n += G.colonies.filter((c) => c.body === body && c.patron !== bloc && !c.nomad).length;
  }
  return n;
}
export function pressureRate(G: GameState, b: EarthBloc): number {
  const filled = b.excess.filter((s) => s.claimedBy).length;
  let r = ruleNum(G, "pressureBase") + ruleNum(G, "pressurePerSlot") * filled + ruleNum(G, "pressurePerRival") * rivalPull(G, b.name) + (on(G, "uncappedGainTech") ? 0.04 * b.tech : 0);
  if (!ownCols(G, b.name).length) r *= ruleNum(G, "pressureZeroBoost");
  const w = G.waves?.[b.name];
  // wave: faster meter, plus a catch-up push that fills the wave threshold within the window at full strength
  if (w && G.turn <= w.until) r = r * (1 + w.strength) + w.strength * ruleNum(G, "pressureThreshold") * ruleNum(G, "waveThresholdFactor") / Math.max(1, ruleNum(G, "waveTurns"));
  return r;
}
/** Colonies ever founded by the bloc (revolutions don't reset it). */
const foundedBy = (G: GameState, bloc: string) => G.blocFounded?.[bloc] ?? 0;
const EXHAUST_DECAY = Math.exp(-1 / 60);
function syncFounded(G: GameState): void {
  const f = (G.blocFounded ??= {});
  const ex = (G.blocExhaustion ??= {});
  const seen = (G.__seenColonies ??= new Set<string>());
  for (const c of G.colonies) {
    if (seen.has(c.id)) continue;
    seen.add(c.id);
    if (c.patron !== "Independent" && !c.nomad) {
      f[c.patron] = (f[c.patron] ?? 0) + 1;
      ex[c.patron] = (ex[c.patron] ?? 0) + 1;
    }
  }
}
const supplyOk = (G: GameState, bloc: string) => ownCols(G, bloc).length < 2 || hasNationFeedSurplus(G, bloc);
export function exhaustionOf(G: GameState, bloc: string): number {
  if (!on(G, "exhaustionCurve")) return foundedBy(G, bloc);
  return (G.blocExhaustion?.[bloc] ?? 0) + 0.5 * ownCols(G, bloc).length;
}
const thrFor = (G: GameState, bloc: string) => ruleNum(G, "pressureThreshold") * (1 + ruleNum(G, "pressureGrowth") * exhaustionOf(G, bloc));
const capOk = (G: GameState, bloc: string) => (G.foundThisTurn?.[bloc] ?? 0) < ruleNum(G, "foundPerBlocPerTurn");
const tieBreak = (G: GameState, a: EarthBloc, b: EarthBloc): number =>
  on(G, "fairTieBreak")
    ? hash32(G.seed, G.turn, a.name, "found-tie") - hash32(G.seed, G.turn, b.name, "found-tie")
    : a.name.localeCompare(b.name);

function openWave(G: GameState, bloc: string, body: Body, trigger: string, minStrength = 0): void {
  if (!on(G, "firstFoundingWave")) return;
  const rivals = G.colonies.filter((c) => c.body === body && c.patron !== bloc && !c.nomad).length;
  const strength = Math.max(minStrength, Math.min(1, ruleNum(G, "waveRivalScale") * rivals));
  const until = G.turn + ruleNum(G, "waveTurns") + Math.floor(strength / 0.5) * 2;
  (G.waves ??= {})[bloc] = { body, start: G.turn, until, strength, founded: 0, trigger };
  pushLog(G, `🌊 WAVE: ${bloc} opens a colonization wave on ${body} (strength ${strength.toFixed(2)}, ${rivals} rival colon${rivals === 1 ? "y" : "ies"}; until T${until}).`, true);
}

/** Found one colony for `bloc` (pressure / wave / daughter). Returns the colony, or null if all eligible bodies are full. */
export function foundFor(G: GameState, b: EarthBloc, rng: Rng, o: { body?: Body; tags: string[]; parent?: Colony }): Colony | null {
  const preferred = o.body ?? foundingBodyFor(G, b.name, socialAffinity);
  const body = resolveFoundingBody(G, b.name, preferred, socialAffinity);
  if (!body) return null;
  const first = !ownCols(G, b.name).some((c) => c.body === body);
  const wave = G.waves?.[b.name];
  const inWave = !!wave && wave.body === body && G.turn <= wave.until;
  const tags = [...o.tags];
  if (first && on(G, "firstFoundingWave")) tags.push("first");
  const free = o.parent || (first && on(G, "firstFoundingWave")) || inWave;
  const tax = free ? 0 : Math.min(b.tech, foundingTax(b));
  const { specialty, requires } = rollSpecialtyRequiresForPatron(G, b.name, rng, body);
  const col = makeColony(G, {
    patron: b.name, body, specialty, requires,
    culture: o.parent ? o.parent.culture.slice() : [CULTURES[b.name] || "Mixed"],
    ideology: o.parent ? o.parent.ideology.slice() : [IDEOLOGIES[b.name] || "Localism"],
    rng,
  });
  col.foundTags = tags;
  if (o.parent) { col.parentId = o.parent.id; o.parent.lastDaughterTurn = G.turn; inheritIdeology(G, col, o.parent); inheritCulture(G, col, o.parent); }
  G.colonies.push(col);
  b.colonies += 1;
  if (!isUncappedFounder(b.name) || on(G, "uncappedGainTech")) b.tech = Math.max(0, b.tech - tax);
  G.lastFoundTurn = G.turn;
  (G.foundThisTurn ??= {})[b.name] = (G.foundThisTurn[b.name] ?? 0) + 1;
  if (inWave) wave!.founded++;
  const how = o.parent ? `daughter of ${o.parent.name}` : tags.includes("wave") ? "colonization wave" : "colonization pressure";
  pushLog(G, `${b.name} founds ${col.name} on ${body} [${specialty}, needs ${requires}] (${how}${tags.includes("first") ? ", first on the body" : ""}). Founding tax ${tax}.`, true);
  G.pendingFoundings.push({ patron: b.name, colonyName: col.name, body, turn: G.turn });
  tryFeedNewColony(G, col, rng);
  if (first) openWave(G, b.name, body, o.parent ? "daughter" : "first colony");
  return col;
}

function daughterBody(G: GameState, p: Colony): Body {
  const has = (body: Body) => ownCols(G, p.patron).some((c) => c.body === body);
  if (p.body === "Moon" && !has("Mars") && canFoundMars(G, p.patron, socialAffinity)) return "Mars";
  if (p.body === "Moon" && !has("Venus") && canFoundOnBody(G, p.patron, "Venus", socialAffinity)) return "Venus";
  if (p.body === "Venus" && !has("Mercury") && canFoundOnBody(G, p.patron, "Mercury", socialAffinity)) return "Mercury";
  if (p.body === "Mars" && !has("Belt") && beltReachOf(G, p)) return "Belt";
  if (p.body === "Belt" && !has("Jupiter") && canFoundOnBody(G, p.patron, "Jupiter", socialAffinity)) return "Jupiter";
  if (p.body === "Jupiter" && !has("Saturn") && canFoundOnBody(G, p.patron, "Saturn", socialAffinity)) return "Saturn";
  return p.body;
}
function daughterLine(p: Colony) {
  return freeOwnNonBaseLines(p).filter((l) => !l.exportRoute);
}
export function canSeedDaughter(G: GameState, p: Colony): boolean {
  if (!on(G, "daughterColonies") || isIndependent(p) || p.nomad || p.oxygenCrisis) return false;
  if (colonyLevel(p) < ruleNum(G, "daughterMinLevel")) return false;
  if ((p.foodClock || 0) > 0 || (p.waterClock || 0) > 0 || (p.oxygenClock || 0) > 0) return false;
  if (G.turn - (p.lastDaughterTurn ?? -999) < ruleNum(G, "daughterCooldown")) return false;
  return (daughterLine(p).length > 0 || !!freeableLine(p)) && !!blocByName(G, p.patron);
}
/** A non-vital import (not Requires, not a relay / lent / borrowed line) the parent can drop to seed. */
function freeableLine(p: Colony) {
  return p.logisticsLines.find((l) => l.route && !l.route.vital && l.route.node !== p.requires && !l.relay && !l.relayTo && !l.lentTo
    && l.kind !== "base" && l.kind !== "borrowed" && !l.exportRoute && !l.trojanSend && !l.trojanExport);
}
function seedDaughter(G: GameState, p: Colony, rng: Rng, body: Body): Colony | null {
  if (!daughterLine(p).length) {
    const f = freeableLine(p);
    if (!f) return null;
    pushLog(G, `${p.name} drops its ${f.route!.node} import on ${f.name} to seed a daughter.`, true);
    clearRouteOnLine(G, p, f, rng, true);
  }
  const line = daughterLine(p)[0];
  if (!line) return null;
  p.logisticsLines.splice(p.logisticsLines.indexOf(line), 1);
  pushLog(G, `${p.name} spends ${line.name} to seed a daughter colony.`, true);
  return foundFor(G, blocByName(G, p.patron)!, rng, { body, tags: ["daughter"], parent: p });
}

/** Founding phase of finishTurn (replaces tryFound when any colonization rule is on). */
export function colonizationPhase(G: GameState, rng: Rng): void {
  if (!colonizationOn(G)) { tryFound(G, rng); return; }
  G.foundThisTurn = {};
  syncFounded(G);
  // 0.25.0 (exhaustionCurve): gradual exponential decay (e^(-age/40)) each turn
  if (on(G, "exhaustionCurve") && G.blocExhaustion) {
    for (const k of Object.keys(G.blocExhaustion)) {
      G.blocExhaustion[k] = (G.blocExhaustion[k] ?? 0) * EXHAUST_DECAY;
      if (G.blocExhaustion[k]! < 1e-4) G.blocExhaustion[k] = 0;
    }
  }
  const thrOf = (bloc: string) => thrFor(G, bloc);
  const oneCap = on(G, "oneColonyPerTurn");
  const turnTaken = () => oneCap && G.lastFoundTurn === G.turn;

  // 0.25.0 (twinOpening): Wave 1 opens competing Moon waves for USA & China on turn 1
  if (on(G, "twinOpening") && on(G, "firstFoundingWave") && !G.openingWave1Done) {
    G.openingWave1Done = true;
    for (const name of ["United States", "China"]) {
      if (G.blocs.some((b) => b.name === name) && !G.waves?.[name]) {
        openWave(G, name, "Moon", "twin opening wave 1", 0.85);
      }
    }
  }

  // wave upkeep + supply brake + 0.26.0 full-body wave overflow redirection
  for (const [bloc, w] of Object.entries(G.waves ?? {})) {
    if (G.turn > w.until) { delete G.waves![bloc]; pushLog(G, `🌊 WAVE ends: ${bloc} on ${w.body} (${w.founded} wave colon${w.founded === 1 ? "y" : "ies"}).`); continue; }
    if (!supplyOk(G, bloc)) { delete G.waves![bloc]; pushLog(G, `🌊 WAVE stalls: ${bloc} can't supply its new colonies on ${w.body}.`, true); continue; }
    if (on(G, "bodyColonyLimits") && !bodyHasRoom(G, w.body)) {
      const nextBody = resolveFoundingBody(G, bloc, w.body, socialAffinity);
      if (nextBody && nextBody !== w.body) {
        const oldBody = w.body;
        w.body = nextBody;
        pushLog(G, `🌊 WAVE OVERFLOW: ${bloc}'s wave shifts from ${oldBody} (full) to ${nextBody}!`, true);
      }
    }
  }

  const P = (G.pressure ??= {});

  // 0.25.0 (colonialRevival): rare revival wave when a former colonial power lost its colonies to revolution
  if (on(G, "colonialRevival") && on(G, "colonizationWaves")) {
    for (const b of G.blocs) {
      if (foundedBy(G, b.name) < 1) continue;
      if ((G.blocRevLostCount?.[b.name] ?? 0) < 1) continue;
      if (ownCols(G, b.name).length > 0) continue;
      if (G.waves?.[b.name]) continue;
      if (G.turn - (G.blocLastRevival?.[b.name] ?? -999) < 40) continue;
      if (!chance(rng, 0.04)) continue;
      (G.blocLastRevival ??= {})[b.name] = G.turn;
      if (G.blocExhaustion) G.blocExhaustion[b.name] = 0;
      const body = resolveFoundingBody(G, b.name, foundingBodyFor(G, b.name, socialAffinity), socialAffinity);
      if (!body) continue;
      openWave(G, b.name, body, "colonial revival", 0.5);
      P[b.name] = Math.max(P[b.name] ?? 0, thrOf(b.name));
      pushLog(G, `🔥 REVIVAL: ${b.name} launches a colonial revival wave on ${body} after losing its earlier colonies to revolution!`, true);
      G.turnAnnouncements.push(`${b.name} launches a colonial revival wave on ${body}.`);
      break;
    }
  }

  if (on(G, "colonizationWaves")) {
    for (const b of G.blocs) P[b.name] = (P[b.name] ?? 0) + pressureRate(G, b);
    // A) waves: fast + cheap on the wave body (ordered by pressure + fair tie-break when 0.25.0 rules are on; BLOC_ORDER when off)
    const waveBlocs = G.blocs.filter((b) => {
      const w = G.waves?.[b.name];
      if (!w || w.founded >= ruleNum(G, "waveMaxColonies")) return false;
      const target = resolveFoundingBody(G, b.name, w.body, socialAffinity);
      if (!target) return false;
      return (P[b.name] ?? 0) >= ruleNum(G, "pressureThreshold") * ruleNum(G, "waveThresholdFactor")
        && capOk(G, b.name) && bodyOpen(G, b.name, target);
    });
    if (on(G, "fairTieBreak") || oneCap) waveBlocs.sort((a, b) => (P[b.name] ?? 0) - (P[a.name] ?? 0) || tieBreak(G, a, b));
    for (const b of waveBlocs) {
      if (turnTaken()) break;
      const w = G.waves![b.name]!;
      const col = foundFor(G, b, rng, { body: w.body, tags: ["wave"] });
      if (!col) continue;
      syncFounded(G);
      P[b.name] = 0;
      if (oneCap) break;
    }
    // B) pressure: first colony skips the cooldown (unless 1-per-turn already used), later ones wait for it; supply brake
    const ready = G.blocs.filter((b) => (P[b.name] ?? 0) >= thrOf(b.name) && capOk(G, b.name))
      .sort((a, b) => {
        // Wave 2 partner goes first on the turn right after Wave 2 opened
        if (G.wave2Partner === a.name) return -1;
        if (G.wave2Partner === b.name) return 1;
        return (P[b.name] ?? 0) - (P[a.name] ?? 0) || tieBreak(G, a, b);
      });
    let firsts = 0;
    for (const b of ready) {
      if (turnTaken()) break;
      const firstEver = foundedBy(G, b.name) === 0;
      if (firstEver && firsts >= 1) continue; // one first colony per turn (staggered)
      if (!firstEver && (!foundingCooldownReady(G) || !supplyOk(G, b.name))) { P[b.name] = Math.min(P[b.name]!, thrOf(b.name)); continue; }
      const targetBody = resolveFoundingBody(G, b.name, foundingBodyFor(G, b.name, socialAffinity), socialAffinity);
      if (!targetBody) { P[b.name] = Math.min(P[b.name]!, thrOf(b.name)); continue; }
      if (firstEver) firsts++;
      const isNonStarterFirst = firstEver && b.name !== "United States" && b.name !== "China";
      const col = foundFor(G, b, rng, { body: targetBody, tags: ["pressure"] });
      if (!col) continue;
      syncFounded(G);
      P[b.name] = 0;
      if (G.wave2Partner === b.name) G.wave2Partner = undefined;
      // 0.25.0 (twinOpening): Wave 2 pairs the two readiest non-US/China blocs from ANY alliance
      if (on(G, "twinOpening") && !G.openingWave2Done && isNonStarterFirst) {
        G.openingWave2Done = true;
        const partner = G.blocs
          .filter((o) => o.name !== b.name && o.name !== "United States" && o.name !== "China" && foundedBy(G, o.name) === 0)
          .sort((x, y) => (P[y.name] ?? 0) - (P[x.name] ?? 0) || y.tech - x.tech || tieBreak(G, x, y))[0];
        if (partner) {
          G.wave2Partner = partner.name;
          P[partner.name] = Math.max(P[partner.name] ?? 0, thrOf(partner.name));
          pushLog(G, `🌊 WAVE 2 PAIR: ${b.name} & ${partner.name} open the second colonial wave together.`, true);
        }
      }
      if (oneCap) break;
    }
  }
  // C) daughters from colonies that still hold a free (or droppable) line at the end of the turn
  if (on(G, "daughterColonies") && G.daughterTurn !== G.turn && !turnTaken()) {
    const parents = G.colonies.filter((c) => canSeedDaughter(G, c)).sort((x, y) => colonyLevel(y) - colonyLevel(x) || x.id.localeCompare(y.id));
    for (const p of parents) if (tryDaughterAction(G, p, rng)) break;
  }
  // D) 0.20.0 tech-cap founding when nothing else founded this turn
  // With 0.25.0 exhaustionCurve + oneColonyPerTurn, waves/pressure/daughters govern pacing (avoiding 1/turn tech spam).
  if (!Object.keys(G.foundThisTurn).length && !turnTaken() && !(on(G, "exhaustionCurve") && on(G, "oneColonyPerTurn"))) {
    tryFound(G, rng);
  }
  syncFounded(G);
}

/**
 * Daughter seeding as the colony's own action (autoAct step 3, after it tried to fill its needs, like Independent
 * founding): spends a free line. Waits for the founding cooldown unless the target body has the bloc's open wave.
 */
export function tryDaughterAction(G: GameState, p: Colony, rng: Rng): boolean {
  if (!canSeedDaughter(G, p) || !capOk(G, p.patron) || !supplyOk(G, p.patron)) return false;
  if (on(G, "colonizationWaves") && (G.pressure?.[p.patron] ?? 0) < thrFor(G, p.patron) * ruleNum(G, "daughterPressure")) return false;
  const body = resolveFoundingBody(G, p.patron, daughterBody(G, p), socialAffinity);
  if (!body) return false;
  // own throttle instead of the shared founding cooldown: one daughter per turn in the whole system
  if (G.daughterTurn === G.turn) return false;
  if (!seedDaughter(G, p, rng, body)) return false;
  G.daughterTurn = G.turn;
  if (G.pressure && G.pressure[p.patron] !== undefined) G.pressure[p.patron] = 0;
  return true;
}
