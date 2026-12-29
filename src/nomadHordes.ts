/**
 * 0.35.0 — Nomad Hordes (First Slice, rule `nomadHordes`, default true, legacy false).
 * Hidden nomadic bands gather in empty uncolonised regions of active bodies, grow quietly
 * (hidden -> rumour -> stirring), mostly raid lightly or disperse harmlessly, and in a
 * minority of games erupt into a foreign-named, foreign-culture, extremist 12-axis-ideology
 * Major Horde that strikes a weakened colony (strong colonies repel it), conquers it, and
 * founds a new Solar Nation (when `solarNations` is enabled).
 *
 * Uses its own isolated PRNG seeded from (G.seed, G.turn) so turning `nomadHordes`
 * off reproduces 0.34.0 bit-for-bit, including the exact core RNG stream.
 */
import type { Body, Colony, GameState, NomadHorde, SolarNation } from "./types.js";
import { mulberry32 } from "./rng.js";
import { ruleNum, ruleOn } from "./rules.js";
import { extras, rp, strainOf } from "./nodes.js";
import { INDEPENDENT_PATRON } from "./l3.js";
import { hasInvasionToken } from "./l4.js";
import { activeBodies, bodyColonyCap, bodyColonyCount } from "./nation.js";
import { BODY_DEMONYMS } from "./solarNations.js";
import { BODY_REGIONS, angularDistanceDeg } from "./placement.js";
import { afterIdeologyChange, ideologyVectorsOn, nameIdeology, voidMinOf } from "./ideology.js";
import { cultureOn } from "./culture.js";
import { blocByName, pushLog } from "./engine.js";

const HORDE_ROOTS = [
  "Khar", "Vael", "Tark", "Zor", "Syr", "Mekh", "Durn", "Qal", "Nok", "Vesh",
  "Orkh", "Rath", "Bael", "Kesh", "Thul", "Yar", "Drak", "Solv", "Jor", "Varn",
];
const HORDE_TAILS = [
  "ai", "un", "esh", "or", "an", "ak", "eth", "ir", "ok", "en", "ul", "as",
];
const HORDE_TITLES = [
  "Host", "Horde", "Vanguard", "Swarm", "Legion", "Covenant", "Kin", "March",
];
const POLITY_SUFFIXES = [
  "Khanate", "Ascendancy", "Dominion", "Hegemony", "Directorate", "Imperium",
];

function genForeignIdentity(
  G: GameState,
  rng: () => number,
): { name: string; culture: string; ideology: string; ideologyVec: number[]; color: string } {
  const usedCultures = new Set<string>();
  const usedNames = new Set<string>((G.hordes ?? []).map((h) => h.name));
  for (const c of G.colonies) {
    for (const cu of c.culture) usedCultures.add(cu);
    if (c.solarBlocName) usedNames.add(c.solarBlocName);
  }
  for (const sn of Object.values(G.solarNations ?? {})) usedNames.add(sn.name);

  let culture = "";
  for (let tries = 0; tries < 20; tries++) {
    const a = HORDE_ROOTS[Math.floor(rng() * HORDE_ROOTS.length)]!;
    const b = HORDE_TAILS[Math.floor(rng() * HORDE_TAILS.length)]!;
    const cand = `${a}${b}i`;
    if (!usedCultures.has(cand)) { culture = cand; break; }
  }
  if (!culture) culture = `Outland-${Math.floor(rng() * 900 + 100)}`;

  let name = "";
  for (let tries = 0; tries < 15; tries++) {
    const title = HORDE_TITLES[Math.floor(rng() * HORDE_TITLES.length)]!;
    const cand = `${culture} ${title}`;
    if (!usedNames.has(cand)) { name = cand; break; }
  }
  if (!name) name = `${culture} Horde`;

  // Extremist 12-axis ideology vector pushed far from the map's mean vector, named via Tiago's 12-axis index
  const mean = new Array<number>(12).fill(0);
  let cnt = 0;
  for (const c of G.colonies) {
    if (c.ideo && c.ideo.length === 12) {
      for (let i = 0; i < 12; i++) mean[i]! += c.ideo[i]!;
      cnt++;
    }
  }
  if (cnt > 0) for (let i = 0; i < 12; i++) mean[i]! /= cnt;

  const vec = new Array<number>(12).fill(0);
  for (let i = 0; i < 12; i++) {
    const sign = mean[i]! >= 0 ? -1 : 1;
    const flip = rng() < 0.25 ? -sign : sign;
    vec[i] = Math.round(flip * (70 + rng() * 30));
  }
  const ideology = nameIdeology(vec, 0, voidMinOf(G));
  const palette = ["#dc2626", "#b91c1c", "#ea580c", "#9333ea", "#be123c", "#c2410c"];
  const color = palette[Math.floor(rng() * palette.length)]!;
  return { name, culture, ideology, ideologyVec: vec, color };
}

/** Pick an empty, uncolonised region on `body` as far as possible from existing colonies. */
function pickEmptySite(G: GameState, body: Body, rng: () => number): { lat: number; lon: number; region: string } {
  const regs = BODY_REGIONS[body] ?? [];
  const peers = G.colonies.filter((c) => c.body === body && c.siteLat != null && c.siteLon != null);
  let best = { lat: (rng() - 0.5) * 110, lon: (rng() - 0.5) * 340, region: `${body} Hinterlands` };
  let bestD = -1;
  const trials = Math.max(8, regs.length * 2);
  for (let k = 0; k < trials; k++) {
    const reg = regs.length ? regs[Math.floor(rng() * regs.length)]! : null;
    const lat = reg ? reg.latMin + rng() * (reg.latMax - reg.latMin) : (rng() - 0.5) * 120;
    const lon = reg ? reg.lonMin + rng() * (reg.lonMax - reg.lonMin) : (rng() - 0.5) * 340;
    let minD = 180;
    for (const p of peers) {
      const d = angularDistanceDeg(lat, lon, p.siteLat!, p.siteLon!);
      if (d < minD) minD = d;
    }
    if (minD > bestD) {
      bestD = minD;
      best = { lat: +lat.toFixed(1), lon: +lon.toFixed(1), region: reg ? `${reg.region} Wastes` : `${body} Wastes` };
    }
  }
  return best;
}

/** Seed-level temperament + Unique History nomad lever multiplier. */
export function hordeAggressionMult(G: GameState): number {
  const maxCamps = G.rules ? ruleNum(G, "nomadMaxCamps") : 4;
  const lever = maxCamps <= 1 ? 0.35 : maxCamps >= 8 ? 2.1 : 1.0;
  const sr = mulberry32(((G.seed ^ 0x7f4a7c15) >>> 0) || 1)();
  const seedMod = 0.45 + sr * 1.2;
  return lever * seedMod;
}

/** Compute a colony's defensive rating against a horde strike. */
export function hordeDefenseOf(G: GameState, c: Colony): number {
  const baseRp = Math.max(1, rp(c, G.bodyTF));
  const mil = extras(c, "Military") * 5 + (hasInvasionToken(c) ? 10 : 0);
  const stab = extras(c, "Stability") * 4;
  const calm = strainOf(c) === 0 ? 5 : 0;
  const warPenalty = (c.proxyAgitation ?? 0) > 0 ? -6 : 0;
  const strainPenalty = -Math.min(10, strainOf(c) * 1.8);
  return Math.max(4, Math.round(baseRp * 0.32 + mil + stab + calm + warPenalty + strainPenalty));
}

function chooseStrikeTarget(G: GameState, body: Body): Colony | null {
  const cands = G.colonies.filter((c) => c.body === body && !c.nomad);
  if (!cands.length) return null;
  return cands
    .slice()
    .sort((a, b) => {
      const aWeak = ((a.proxyAgitation ?? 0) > 0 ? 12 : 0) + Math.min(10, strainOf(a) * 2);
      const bWeak = ((b.proxyAgitation ?? 0) > 0 ? 12 : 0) + Math.min(10, strainOf(b) * 2);
      return (bWeak - aWeak) || (hordeDefenseOf(G, a) - hordeDefenseOf(G, b)) || a.name.localeCompare(b.name);
    })[0]!;
}

function foundHordeSolarNation(G: GameState, horde: NomadHorde, capital: Colony, rng: () => number): SolarNation | null {
  if (!G.rules || !ruleOn(G, "solarNations")) return null;
  if (!G.solarNations) G.solarNations = {};
  const used = new Set(Object.values(G.solarNations).map((n) => n.name));
  const dem = BODY_DEMONYMS[capital.body] || capital.body;
  const suffix = POLITY_SUFFIXES[Math.floor(rng() * POLITY_SUFFIXES.length)]!;
  let name = `${horde.culture} ${suffix}`;
  if (used.has(name)) name = `${dem} ${horde.culture} ${suffix}`;
  let k = 2;
  while (used.has(name)) name = `${horde.culture} ${suffix} ${k++}`;

  const sn: SolarNation = {
    id: capital.id,
    name,
    body: capital.body,
    capitalId: capital.id,
    foundedTurn: G.turn,
    ideology: capital.ideology[0] || horde.ideology,
    culture: horde.culture,
  };
  G.solarNations[capital.id] = sn;
  capital.solarBlocName = name;
  G.lastSolarBlocTurn = G.turn;
  return sn;
}

/** Execute a Major Horde strike against one target colony (First Slice). */
export function resolveMajorHordeStrike(
  G: GameState,
  horde: NomadHorde,
  target: Colony,
  rng: () => number,
): "conquered" | "repelled" {
  const stats = (G.hordeStats ??= { formed: 0, harmless: 0, major: 0, conquered: 0, nationsFounded: 0, repelled: 0 });
  const def = hordeDefenseOf(G, target);
  if (horde.strength <= def) {
    stats.repelled += 1;
    const prevStr = Math.round(horde.strength);
    horde.strength = Math.max(0, horde.strength - Math.max(5, def * 0.5));
    pushLog(
      G,
      `🛡 HORDE REPELLED: ${target.name} holds off the ${horde.name} on ${horde.body} (defense ${def} ≥ strength ${prevStr}).`,
      true,
    );
    if (horde.strength < 6) {
      horde.state = "dispersed";
      pushLog(G, `💨 HORDE DISPERSED: The shattered ${horde.name} dissolves into the wastes of ${horde.body}.`, true);
    }
    return "repelled";
  }

  // Horde conquers the target colony
  const formerPatron = target.patron;
  if (formerPatron !== INDEPENDENT_PATRON) {
    const oldBloc = blocByName(G, formerPatron);
    if (oldBloc) oldBloc.colonies = Math.max(0, oldBloc.colonies - 1);
  }
  target.patron = INDEPENDENT_PATRON;
  target.liegeId = target.id;
  target.fervor = 0;
  if (target.nomad) target.nomad = null;

  // Impose foreign culture & extremist 12-axis ideology
  target.culture = [horde.culture, ...target.culture.filter((x) => x !== horde.culture).slice(0, 1)];
  if (cultureOn(G)) {
    const prevKey = target.heritage ? Object.keys(target.heritage)[0] : undefined;
    target.heritage = prevKey && prevKey !== horde.culture
      ? { [horde.culture]: 0.75, [prevKey]: 0.25 }
      : { [horde.culture]: 1.0 };
  }
  target.ideology = [horde.ideology];
  if (ideologyVectorsOn(G)) {
    target.ideo = horde.ideologyVec.slice();
    afterIdeologyChange(G, target, "shift");
    horde.ideology = target.ideology[0] || horde.ideology;
  }

  const sn = foundHordeSolarNation(G, horde, target, rng);
  stats.conquered += 1;
  if (sn) stats.nationsFounded += 1;

  pushLog(
    G,
    sn
      ? `🔥 HORDE CONQUEST: The ${horde.name} (${horde.culture} · ${horde.ideology}) overrun ${target.name} on ${horde.body} (strength ${Math.round(horde.strength)} > defense ${def}) and proclaim the ${sn.name}!`
      : `🔥 HORDE CONQUEST: The ${horde.name} (${horde.culture} · ${horde.ideology}) overrun ${target.name} on ${horde.body} (strength ${Math.round(horde.strength)} > defense ${def})!`,
    true,
  );
  G.turnAnnouncements.push(sn ? `🔥 ${horde.name} conquers ${target.name} and founds ${sn.name}!` : `🔥 ${horde.name} conquers ${target.name}!`);

  horde.state = "dispersed";
  return "conquered";
}

/** Spawn a new hidden horde in an empty region of `body`. */
export function spawnHordeOnBody(G: GameState, body: Body, rng: () => number): NomadHorde {
  const list = (G.hordes ??= []);
  const stats = (G.hordeStats ??= { formed: 0, harmless: 0, major: 0, conquered: 0, nationsFounded: 0, repelled: 0 });
  const id = `horde_${G.turn}_${list.length + 1}`;
  const site = pickEmptySite(G, body, rng);
  const ident = genForeignIdentity(G, rng);
  const mult = hordeAggressionMult(G);
  const majorPotential = rng() < Math.min(0.50, 0.19 * mult);
  const horde: NomadHorde = {
    id,
    body,
    lat: site.lat,
    lon: site.lon,
    region: site.region,
    state: "hidden",
    strength: +(1.8 + rng() * 1.4).toFixed(1),
    formedTurn: G.turn,
    lastRaidTurn: G.turn,
    dominoDepth: 0,
    majorPotential,
    ...ident,
  };
  list.push(horde);
  stats.formed += 1;
  return horde;
}

/** Main end-of-turn tick for Nomad Hordes (no-op when `nomadHordes` rule is off). */
export function tickNomadHordes(G: GameState): void {
  if (!G.rules || !ruleOn(G, "nomadHordes")) return;
  if (G.turn < 10) return;

  const rng = mulberry32(((G.seed ^ 0x51a7c3d1 ^ Math.imul(G.turn, 2654435761)) >>> 0) || 1);
  const list = (G.hordes ??= []);
  const stats = (G.hordeStats ??= { formed: 0, harmless: 0, major: 0, conquered: 0, nationsFounded: 0, repelled: 0 });
  const mult = hordeAggressionMult(G);
  const maxActive = mult >= 1.8 ? 3 : 2;

  for (const h of list) {
    if (h.state === "dispersed") continue;
    const cols = G.colonies.filter((c) => c.body === h.body && !c.nomad);
    if (!cols.length) {
      h.state = "dispersed";
      stats.harmless += 1;
      continue;
    }
    const cap = Math.max(1, bodyColonyCap(G, h.body));
    const emptyRatio = Math.max(0, 1 - cols.length / cap);
    const strainedCnt = cols.filter((c) => strainOf(c) > 0).length;
    const campsCnt = G.colonies.filter((c) => c.body === h.body && !!c.nomad).length;

    const gain = (0.32 + emptyRatio * 0.55 + Math.min(0.45, strainedCnt * 0.08) + Math.min(0.35, campsCnt * 0.18)) * (0.75 + 0.35 * mult);
    h.strength = +(h.strength + gain).toFixed(1);

    if (h.state === "hidden" && h.strength >= 4.5) {
      h.state = "rumour";
      pushLog(G, `👁 RUMOUR: Unflagged nomad signals and raiders spotted in ${h.region} on ${h.body}.`, false);
      continue;
    }

    if (h.state === "rumour" && h.strength >= 7.5) {
      h.state = "stirring";
      pushLog(G, `☠ HORDE STIRRING: The ${h.name} (${h.culture}) gather openly in ${h.region} on ${h.body} (strength ${Math.round(h.strength)}).`, true);
      continue;
    }

    if (h.state === "stirring") {
      if (!h.majorPotential) {
        if (G.turn - h.lastRaidTurn >= 4 && rng() < 0.55) {
          h.lastRaidTurn = G.turn;
          const t = chooseStrikeTarget(G, h.body);
          if (t) {
            const def = hordeDefenseOf(G, t);
            if (h.strength > def * 0.7 && (t.developed.Resources || 0) > 0) {
              t.developed.Resources = Math.max(0, t.developed.Resources - 1);
              pushLog(G, `☠ HORDE RAID: ${h.name} skims Resources from ${t.name} on ${h.body}.`, false);
            } else {
              pushLog(G, `🛡 RAID DETERRENCE: ${t.name} turns back ${h.name} raiders on ${h.body}.`, false);
            }
          }
        }
        if (G.turn - h.formedTurn >= 14 || rng() < 0.16) {
          h.state = "dispersed";
          stats.harmless += 1;
          pushLog(G, `💨 HORDE DISPERSED: The ${h.name} scatters harmlessly across ${h.body}.`, false);
        }
        continue;
      }

      if (rng() < 0.05) {
        h.state = "dispersed";
        stats.harmless += 1;
        pushLog(G, `💨 HORDE DISPERSED: The ${h.name} fractures before mounting a major offensive on ${h.body}.`, false);
        continue;
      }
      if (h.strength >= 15 && G.turn >= 28) {
        h.state = "major";
        h.strength = +(h.strength + 3 + rng() * 11).toFixed(1);
        stats.major += 1;
        pushLog(
          G,
          `🔥 MAJOR HORDE EMERGES: The ${h.name} (${h.culture} · ${h.ideology}) march out of ${h.region} on ${h.body} (strength ${Math.round(h.strength)})!`,
          true,
        );
        G.turnAnnouncements.push(`🔥 Major Horde: ${h.name} threatens ${h.body}!`);
      }
      continue;
    }

    if (h.state === "major") {
      const target = chooseStrikeTarget(G, h.body);
      if (!target) { h.state = "dispersed"; continue; }
      resolveMajorHordeStrike(G, h, target, rng);
    }
  }

  const activeCount = list.filter((h) => h.state !== "dispersed").length;
  if (activeCount < maxActive) {
    for (const body of activeBodies(G)) {
      if (list.filter((h) => h.state !== "dispersed").length >= maxActive) break;
      if (list.some((h) => h.body === body && h.state !== "dispersed")) continue;
      const cnt = bodyColonyCount(G, body);
      const cap = Math.max(1, bodyColonyCap(G, body));
      const emptyRatio = 1 - cnt / cap;
      if (cnt < 1 || emptyRatio < 0.20) continue;
      const strained = G.colonies.filter((c) => c.body === body && !c.nomad && strainOf(c) > 0).length;
      const p = Math.min(0.14, (0.018 + emptyRatio * 0.028 + Math.min(0.025, strained * 0.005)) * mult);
      if (rng() < p) spawnHordeOnBody(G, body, rng);
    }
  }
}
