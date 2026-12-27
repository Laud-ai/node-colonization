/**
 * 0.26.0 — Affinity-based Solar Nations (rule `solarNations`; off = 0.25.0 legacy solar blocs).
 * Independent (and locally aligned high-fervor) colonies on mature or saturated bodies with strong
 * cultural, ideological, and/or trade affinity federate into named Solar Nations (dynamic body +
 * ideology/culture names; never hardcoded). Non-destructive: colony↔colony trade lines and
 * ideology/culture lineage trees remain intact.
 */
import type { Rng } from "./rng.js";
import type { Body, Colony, GameState, SolarNation } from "./types.js";
import { ruleOn } from "./rules.js";
import { rp } from "./nodes.js";
import { isIndependent, INDEPENDENT_PATRON } from "./l3.js";
import { activeBodies, bodyColonyCap, bodyColonyCount, nationColorForColony } from "./nation.js";
import { resolveCultureFamily } from "./naming.js";
import { pushLog, clearRouteOnLine, blocByName } from "./engine.js";

/** Extensible body demonyms for Solar Nation naming (ready for 0.27.0 Venus/Mercury/outer moons). */
export const BODY_DEMONYMS: Record<string, string> = {
  Moon: "Lunar",
  Mars: "Martian",
  Belt: "Belt",
  Venus: "Venusian",
  Mercury: "Mercurian",
  Jupiter: "Jovian",
  Saturn: "Saturnian",
};

const SOLAR_NATION_MIN_TURN = 25;
const SOLAR_NATION_COOLDOWN = 6;
const SOLAR_NATION_MIN_AFFINITY = 2.0;

/** Active colony↔colony trade link (import or export) between a and b. */
export function hasSharedColonyTrade(a: Colony, b: Colony): boolean {
  for (const l of a.logisticsLines) {
    if (l.route?.sourceKind === "colony" && l.route.sourceId === b.id) return true;
    if (l.exportRoute?.colonyId === b.id) return true;
  }
  for (const l of b.logisticsLines) {
    if (l.route?.sourceKind === "colony" && l.route.sourceId === a.id) return true;
    if (l.exportRoute?.colonyId === a.id) return true;
  }
  return false;
}

function topHeritage(c: Colony): string | null {
  if (!c.heritage) return null;
  let best: string | null = null;
  let bestV = 0;
  for (const [k, v] of Object.entries(c.heritage)) {
    if (v > bestV) { bestV = v; best = k; }
  }
  return bestV >= 0.25 ? best : null;
}

function vecMeanAbsDiff(a?: number[], b?: number[]): number {
  if (!a || !b || !a.length || a.length !== b.length) return Infinity;
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i]! - b[i]!);
  return sum / a.length;
}

/**
 * Rich social affinity (0–4) combining Culture (0–1.5), Ideology (0–1.5), and Trade (0–1).
 * Works cleanly with both Culture/Ideology 2.0 vectors and legacy string tags.
 */
export function solarNationAffinity(_G: GameState, a: Colony, b: Colony): number {
  let score = 0;
  // 1. Culture closeness
  const cultDist = vecMeanAbsDiff(a.cultureVec, b.cultureVec);
  const sameLang = !!(a.language && b.language && a.language === b.language);
  const topA = topHeritage(a), topB = topHeritage(b);
  const sameHeritage = !!(topA && topB && topA === topB);
  const sharedCultTag = a.culture.some((t) => b.culture.includes(t));
  if (cultDist <= 22 || (sameLang && sameHeritage)) {
    score += 1.5;
  } else if (cultDist <= 38 || sameLang || sameHeritage || sharedCultTag) {
    score += 1.0;
  }
  // 2. Ideology closeness
  const ideoDist = vecMeanAbsDiff(a.ideo, b.ideo);
  const sameBase = !!(a.ideoBase && b.ideoBase && a.ideoBase === b.ideoBase);
  const ideoSetA = new Set([...a.ideology, ...a.ideologyImported]);
  const sharedIdeoTag = [...b.ideology, ...b.ideologyImported].some((t) => ideoSetA.has(t));
  if (sameBase || ideoDist <= 20) {
    score += 1.5;
  } else if (ideoDist <= 35 || sharedIdeoTag) {
    score += 1.0;
  }
  // 3. Trade tie
  if (hasSharedColonyTrade(a, b)) score += 1.0;
  return score;
}

function isBodyEligibleForSolarNation(G: GameState, body: Body): boolean {
  const count = bodyColonyCount(G, body);
  const cap = bodyColonyCap(G, body);
  if (Number.isFinite(cap) && count >= Math.max(4, Math.floor(cap * 0.75))) return true;
  const matureMin = body === "Moon" || body === "Mars" ? 6 : 4;
  return count >= matureMin;
}

function dominantString(values: (string | undefined | null)[]): { value: string; share: number } {
  const counts = new Map<string, number>();
  let total = 0;
  for (const v of values) {
    if (!v) continue;
    counts.set(v, (counts.get(v) ?? 0) + 1);
    total++;
  }
  if (!total) return { value: "", share: 0 };
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return { value: sorted[0]![0], share: sorted[0]![1] / total };
}

/** Map dominant ideology string to a grounded polity noun (never hardcoded playtest names). */
function polityNounForIdeology(ideo: string): string {
  const s = ideo.toLowerCase();
  if (/commun|social|marx|syndical|collectiv|mutual|labor/.test(s)) return "Union";
  if (/anarch|local|communal|autonom|libertar/.test(s)) return "Confederation";
  if (/corporat|capital|market|mercant|plutoc|neolib/.test(s)) return "Consortium";
  if (/techno|transhuman|cyber|scient/.test(s)) return "Technate";
  if (/theoc|relig|clerical|sacred|faith/.test(s)) return "Covenant";
  if (/authorit|fasc|national|imper|monarch|stratoc|militar|autocr/.test(s)) return "Directorate";
  if (/democ|liberal|republic|progress|humanis|civic|centr/.test(s)) return "Republic";
  if (/ecolog|green|envir|terra/.test(s)) return "Commonwealth";
  return "Federation";
}

function cultureAdjectiveFor(members: Colony[]): string {
  // Prefer dominant heritage/culture family only when >= 60% of members share it
  const roots = members.map((c) => {
    const th = topHeritage(c);
    if (th) return th;
    const cult = c.culture[0] || "";
    const fam = resolveCultureFamily(cult, c.originPatron ?? c.patron);
    return fam.replace(/^Corporate\s+/, "").split(" ")[0] || "";
  }).filter(Boolean);
  const dom = dominantString(roots);
  if (dom.share < 0.6 || !dom.value || dom.value === "Mixed" || dom.value === "Independent") return "";
  const clean = dom.value.replace(/^Corporate(?=[A-Z])/, "").replace(/[^A-Za-z-]/g, "");
  return clean.length >= 3 ? clean : "";
}

/** Build a dynamic, unique Solar Nation name from body + dominant ideology & culture. */
export function buildSolarNationName(G: GameState, body: Body, members: Colony[]): { name: string; ideology: string; culture: string } {
  const demonym = BODY_DEMONYMS[body] ?? body;
  const domIdeo = dominantString(members.map((m) => m.ideoBase || m.ideoName || m.ideology[0]));
  const noun = polityNounForIdeology(domIdeo.value);
  const cultAdj = cultureAdjectiveFor(members);
  const domCult = dominantString(members.map((m) => m.cultureName || m.cultureNearest || m.culture[0]));
  const base = cultAdj && !cultAdj.toLowerCase().includes(demonym.toLowerCase())
    ? `${cultAdj} ${demonym} ${noun}`
    : `${demonym} ${noun}`;

  const taken = new Set<string>([
    ...Object.values(G.solarNations ?? {}).map((s) => s.name),
    ...G.colonies.map((c) => c.solarBlocName).filter((x): x is string => !!x),
  ]);
  if (!taken.has(base)) {
    return { name: base, ideology: domIdeo.value || "Mixed", culture: domCult.value || "Mixed" };
  }
  const qualifiers = ["United", "Free", "New", "High", "Greater", "Allied"];
  for (const q of qualifiers) {
    const cand = `${q} ${base}`;
    if (!taken.has(cand)) return { name: cand, ideology: domIdeo.value || "Mixed", culture: domCult.value || "Mixed" };
  }
  let n = 2;
  while (taken.has(`${base} ${n}`)) n++;
  return { name: `${base} ${n}`, ideology: domIdeo.value || "Mixed", culture: domCult.value || "Mixed" };
}

/** Non-destructive join: preserves colony↔colony trade lines and all ideology/culture lineage data. */
function joinSolarNation(G: GameState, c: Colony, liege: Colony, rng: Rng): void {
  if (!isIndependent(c)) {
    const former = c.patron;
    if (!c.originPatron) c.originPatron = former;
    // Sever Earth patron routes only — keep all colony↔colony trade lines intact!
    for (const line of c.logisticsLines) {
      if (line.route?.sourceKind === "earth" && line.route.sourceId === former) {
        clearRouteOnLine(G, c, line, rng, true);
      }
    }
    const b = blocByName(G, former);
    if (b) b.colonies = Math.max(0, b.colonies - 1);
    c.patron = INDEPENDENT_PATRON;
    c.fervor = 0;
  } else {
    // Reparent any same-body subjects that previously followed c as their solo liege
    const oldLiege = c.liegeId;
    if (oldLiege && oldLiege === c.id) {
      for (const sub of G.colonies) {
        if (sub.id !== c.id && isIndependent(sub) && sub.liegeId === oldLiege && sub.body === liege.body) {
          sub.liegeId = liege.id;
        }
      }
    }
  }
  c.liegeId = liege.id;
  c.fervor = 0;
  if (c.id !== liege.id) delete c.solarBlocName;
}

/** Maintain existing Solar Nations: handle capital loss/succession or dissolution if < 2 members. */
function maintainSolarNations(G: GameState): void {
  if (!G.solarNations) return;
  for (const [id, sn] of Object.entries(G.solarNations)) {
    const members = G.colonies.filter((c) => isIndependent(c) && c.liegeId === id && !c.nomad);
    if (members.length < 2) {
      for (const m of members) delete m.solarBlocName;
      delete G.solarNations[id];
      continue;
    }
    const cap = members.find((c) => c.id === sn.capitalId);
    if (!cap) {
      const nextCap = members.slice().sort((a, b) => rp(b, G.bodyTF) - rp(a, G.bodyTF) || a.name.localeCompare(b.name))[0]!;
      for (const m of members) {
        m.liegeId = nextCap.id;
        delete m.solarBlocName;
      }
      nextCap.solarBlocName = sn.name;
      const updated: SolarNation = { ...sn, id: nextCap.id, capitalId: nextCap.id };
      delete G.solarNations[id];
      G.solarNations[nextCap.id] = updated;
      pushLog(G, `🏛 SOLAR NATION: ${sn.name} moves its capital to ${nextCap.name} on ${sn.body}.`, true);
    } else {
      cap.solarBlocName = sn.name;
    }
  }
}

/** Allow at most 1 unaligned colony per turn to accede to an existing Solar Nation on its body. */
function trySolarAccession(G: GameState, rng: Rng): boolean {
  const nations = Object.values(G.solarNations ?? {});
  if (!nations.length) return false;
  for (const sn of nations) {
    const liege = G.colonies.find((c) => c.id === sn.capitalId && isIndependent(c));
    if (!liege) continue;
    const members = G.colonies.filter((c) => isIndependent(c) && c.liegeId === sn.id && !c.nomad);
    const candidates = G.colonies.filter((c) => {
      if (c.body !== sn.body || c.nomad) return false;
      if (isIndependent(c)) {
        if (c.liegeId === sn.id) return false;
        // Don't poach members from another multi-colony Solar Nation
        if (c.liegeId && G.solarNations?.[c.liegeId]) return false;
        return true;
      }
      return false;
    });
    let best: { c: Colony; aff: number } | null = null;
    for (const c of candidates) {
      const affLiege = solarNationAffinity(G, c, liege);
      const closeMembers = members.filter((m) => solarNationAffinity(G, c, m) >= SOLAR_NATION_MIN_AFFINITY).length;
      if (affLiege < SOLAR_NATION_MIN_AFFINITY && closeMembers < 2) continue;
      if (!best || affLiege > best.aff || (affLiege === best.aff && rp(c, G.bodyTF) > rp(best.c, G.bodyTF))) {
        best = { c, aff: affLiege };
      }
    }
    if (best) {
      joinSolarNation(G, best.c, liege, rng);
      pushLog(G, `🏛 SOLAR ACCESSION: ${best.c.name} joins ${sn.name} on ${sn.body} (capital ${liege.name}).`, true);
      return true;
    }
  }
  return false;
}

/** Form a new affinity-based Solar Nation on an eligible mature/saturated body. */
function tryFormSolarNation(G: GameState, rng: Rng): boolean {
  if (G.turn < SOLAR_NATION_MIN_TURN) return false;
  const last = G.lastSolarNationTurn ?? -999;
  if (G.turn - last < SOLAR_NATION_COOLDOWN) return false;

  for (const body of activeBodies(G)) {
    if (!isBodyEligibleForSolarNation(G, body)) continue;
    const pool = G.colonies.filter((c) => {
      if (c.body !== body || c.nomad) return false;
      if (isIndependent(c)) {
        // Not already in a Solar Nation
        return !(c.liegeId && G.solarNations?.[c.liegeId]);
      }
      return false;
    });
    if (pool.length < 2) continue;

    // Find best affinity seed pair (at least 1 Independent, OR both high-fervor with shared trade)
    let bestPair: { a: Colony; b: Colony; score: number } | null = null;
    for (let i = 0; i < pool.length; i++) {
      for (let j = i + 1; j < pool.length; j++) {
        const a = pool[i]!, b = pool[j]!;
        const aff = solarNationAffinity(G, a, b);
        if (aff < 2.5 && !(aff >= SOLAR_NATION_MIN_AFFINITY && hasSharedColonyTrade(a, b))) continue;
        const anyIndep = isIndependent(a) || isIndependent(b);
        if (!anyIndep && !hasSharedColonyTrade(a, b)) continue;
        const score = aff * 10 + rp(a, G.bodyTF) + rp(b, G.bodyTF);
        if (!bestPair || score > bestPair.score) bestPair = { a, b, score };
      }
    }
    if (!bestPair) continue;

    const cluster = new Set<Colony>([bestPair.a, bestPair.b]);
    // Pull in additional pool colonies on the same body with strong affinity to both seeds or the highest-RP seed
    const seedLead = rp(bestPair.a, G.bodyTF) >= rp(bestPair.b, G.bodyTF) ? bestPair.a : bestPair.b;
    for (const c of pool) {
      if (cluster.has(c)) continue;
      if (solarNationAffinity(G, c, seedLead) >= SOLAR_NATION_MIN_AFFINITY) {
        if (isIndependent(c) || hasSharedColonyTrade(c, seedLead)) cluster.add(c);
      }
    }
    const members = [...cluster].sort((x, y) => rp(y, G.bodyTF) - rp(x, G.bodyTF) || x.name.localeCompare(y.name));
    if (members.length < 2) continue;

    const liege = members[0]!;
    const { name, ideology, culture } = buildSolarNationName(G, body, members);

    // Promote liege first
    if (!isIndependent(liege)) {
      joinSolarNation(G, liege, liege, rng);
    } else {
      liege.liegeId = liege.id;
      liege.patron = INDEPENDENT_PATRON;
      liege.fervor = 0;
    }
    liege.solarBlocName = name;

    for (const m of members) {
      if (m.id === liege.id) continue;
      joinSolarNation(G, m, liege, rng);
    }

    (G.solarNations ??= {})[liege.id] = {
      id: liege.id,
      name,
      body,
      capitalId: liege.id,
      foundedTurn: G.turn,
      ideology,
      culture,
    };
    G.lastSolarNationTurn = G.turn;
    const memberNames = members.map((m) => m.name).join(", ");
    pushLog(G, `🏛 SOLAR NATION: ${name} forms on ${body} around ${liege.name} (${members.length} colonies: ${memberNames}; color ${nationColorForColony(liege)}).`, true);
    G.turnAnnouncements.push(`${name} forms on ${body} around ${liege.name}.`);
    return true;
  }
  return false;
}

/** End-of-turn Solar Nation tick (called from finishTurn when `solarNations` rule is on). */
export function tickSolarNations(G: GameState, rng: Rng): void {
  if (!G.rules || !ruleOn(G, "solarNations")) return;
  maintainSolarNations(G);
  if (!tryFormSolarNation(G, rng)) {
    trySolarAccession(G, rng);
  }
}

/**
 * 0.31.0 (rule `indepConquestNation`): When any colony conquers/annexes an Independent
 * colony, elevate the conquering colony into a named Solar Nation (joining its existing
 * Solar Nation if already in one, or founding a new Solar Nation with the conquered colony).
 */
export function elevateConquerorToSolarNation(G: GameState, victor: Colony, conquered: Colony): SolarNation | null {
  if (!G.rules || !ruleOn(G, "indepConquestNation") || !ruleOn(G, "solarNations")) return null;
  if (!G.solarNations) G.solarNations = {};

  // Ensure victor is Independent and not a nomad camp
  if (victor.patron !== INDEPENDENT_PATRON) {
    const oldBloc = blocByName(G, victor.patron);
    if (oldBloc) oldBloc.colonies = Math.max(0, oldBloc.colonies - 1);
    victor.patron = INDEPENDENT_PATRON;
    victor.fervor = 0;
  }
  if (victor.nomad) delete victor.nomad;
  const liegeId = victor.liegeId || victor.id;
  victor.liegeId = liegeId;
  conquered.patron = INDEPENDENT_PATRON;
  conquered.liegeId = liegeId;
  if (conquered.nomad) delete conquered.nomad;

  // If victor already belongs to a Solar Nation, simply keep it and log accession
  const existing = G.solarNations[liegeId];
  if (existing) {
    const cap = G.colonies.find((c) => c.id === existing.capitalId);
    if (cap) cap.solarBlocName = existing.name;
    pushLog(G, `🏛 SOLAR NATION: ${victor.name} absorbs ${conquered.name} into ${existing.name}.`, true);
    return existing;
  }

  // Otherwise found a new Solar Nation centered on victor
  const used = new Set(Object.values(G.solarNations).map((n) => n.name));
  const dem = BODY_DEMONYMS[victor.body] || victor.body;
  const basePolity = (victor.ideology[0] || "").match(/Social|Comm|Collect/i) ? "Union"
    : (victor.ideology[0] || "").match(/Market|Lib|Cap/i) ? "Commonwealth"
    : (victor.ideology[0] || "").match(/Auth|Nat|Mil/i) ? "Dominion"
    : "Republic";
  let name = `${dem} ${basePolity}`;
  if (used.has(name)) name = `Free ${dem} ${basePolity}`;
  let k = 2;
  while (used.has(name)) name = `${dem} ${basePolity} ${k++}`;

  const sn: SolarNation = {
    id: liegeId,
    name,
    body: victor.body,
    capitalId: victor.id,
    foundedTurn: G.turn,
    ideology: victor.ideology[0] || "Localism",
    culture: victor.culture[0] || "Mixed",
  };
  G.solarNations[liegeId] = sn;
  victor.solarBlocName = name;
  G.lastSolarBlocTurn = G.turn;
  pushLog(G, `🏛 SOLAR NATION FORMED BY CONQUEST: ${name} (${victor.name} + ${conquered.name} on ${victor.body}).`, true);
  G.turnAnnouncements.push(`${name} proclaimed after ${victor.name} conquers ${conquered.name}.`);
  return sn;
}
