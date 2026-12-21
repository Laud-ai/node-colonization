/**
 * 0.24.1 culture dynamics (proposal v2 §3b.6–9, §3c). Each piece is its own Rules toggle; all off = 0.24.0.1.
 * - Assimilation: a colony under a foreign ruler (annexed by another bloc, or the subject of a foreign-heritage
 *   Independent liege) shifts heritage toward the ruler's origin at assimRate × (1 + Immigration/100), ×0.3 for a
 *   Multiculturalist ruler (Immigration < −40). Language follows the majority; religion follows a ≥ religionMajority share.
 * - Creoles: two heritages of different families each ≥ creoleShare for creoleTurns, with contact to one of them
 *   (not while an Assimilationist ruler, Immigration > 40, is one of the parents),
 *   fuse into a named creole ("Martian Sino-Hispanic Creole"): a derived origin, its own language, Syncretic religion
 *   when the parents' religions differ, and a blend node in Lineage.
 * - Dialects: a language with no speakers among the colony's contacts for dialectTurns, once the colony is
 *   dialectDist from its founding values, becomes "Lunar English", "Martian Mandarin", ...
 * - Revival: on a Culture develop, a colony whose founding heritage fell below revivalBelow and whose fervor is past
 *   half the independence threshold swings heritage and values back toward its origin (short "Revivalist" tag).
 * - Culture ↔ ideology: small two-way nudges (cultureToIdeo, ideoToCulture), with fractional carries so integer
 *   rounding does not swallow them.
 * Deterministic; no RNG.
 */
import type { Colony, GameState } from "./types.js";
import { ruleNum, ruleOn } from "./rules.js";
import { recordEvent, recordIdentity } from "./events.js";
import { pushLog } from "./engine.js";
import { BLOC_CULTURE, FAMILY_ROOT, ORIGIN_FAMILY, ORIGIN_META, CULTURE_AXIS_COUNT } from "./cultureData.js";
import { cultureOn, dominantHeritage, normalizeHeritage, syncCultureTags, valuesDistance } from "./culture.js";

const INDEP = "Independent";
const on = (G: GameState, id: string) => !!G.rules && ruleOn(G, id);
const famOf = (o: string) => ORIGIN_FAMILY[o] ?? o;
const BODY_ADJ: Record<string, string> = { Moon: "Lunar", Mars: "Martian", Belt: "Belter", Venus: "Venusian", Mercury: "Mercurian", Jupiter: "Jovian", Saturn: "Saturnian" };
// ideology axis indices (ideologyData AXES) and display flips (display = flip ? −raw : raw)
const I_REP = 1, I_POW = 2, I_IMM = 5, I_CTRL = 7, I_REL = 9, I_MOR = 10;
const FLIP = [true, true, false, true, false, false, true, true, true, true, true, false];
// culture axis indices
const C_SURV = 0, C_TRAD = 1, C_COMM = 2, C_LEAD = 5, C_DEC = 6, C_SCHED = 9;

export function cultureDynamicsOn(G: GameState): boolean {
  return on(G, "cultureAssimilation") || on(G, "cultureCreole") || on(G, "cultureDialect") || on(G, "cultureRevival") || on(G, "cultureIdeologyLink");
}

function originMeta(G: GameState, origin: string): { language: string; religion: string } {
  const cr = G.creoles?.[origin];
  if (cr) return { language: cr.language, religion: cr.religion };
  const m = ORIGIN_META[origin];
  return { language: m?.language ?? origin, religion: m?.religion ?? "Mixed" };
}
export function foundingOrigin(c: Colony): string | undefined {
  return c.heritageOrigin ?? BLOC_CULTURE[c.originPatron ?? c.patron]?.origin;
}

/** Ruler origin + Immigration (display convention, + = Assimilationist), or null when not under foreign rule. */
export function foreignRuler(G: GameState, c: Colony): { origin: string; imm: number; who: string } | null {
  if (!c.heritage) return null;
  const founded = foundingOrigin(c);
  if (c.patron !== INDEP) {
    if ((c.originPatron ?? c.patron) === c.patron) return null;
    const b = G.blocs.find((x) => x.name === c.patron);
    const origin = (b?.heritage && dominantHeritage(b.heritage)) ?? BLOC_CULTURE[c.patron]?.origin;
    if (!origin || (founded && famOf(founded) === famOf(origin))) return null;
    return { origin, imm: b?.ideo?.[I_IMM] ?? 0, who: c.patron };
  }
  if (!c.liegeId) return null;
  const liege = G.colonies.find((x) => x.id === c.liegeId && x.id !== c.id);
  const origin = liege?.heritage ? dominantHeritage(liege.heritage) : undefined;
  if (!liege || !origin || (founded && famOf(founded) === famOf(origin))) return null;
  return { origin, imm: liege.ideo?.[I_IMM] ?? 0, who: liege.name };
}

function shiftLanguageReligion(G: GameState, c: Colony, origin: string, why: string): void {
  const m = originMeta(G, origin);
  const share = c.heritage?.[origin] ?? 0;
  if (dominantHeritage(c.heritage) === origin && c.language !== m.language && !(c.dialectOf && c.dialectOf === m.language)) {
    const before = c.language;
    c.language = m.language;
    c.dialectOf = undefined;
    c.langIso = 0;
    recordEvent(G, { type: "culture", colonies: [c.id], blocs: c.patron !== INDEP ? [c.patron] : [], tags: ["language", why],
      text: `${c.name} now speaks ${m.language}${before ? ` (was ${before})` : ""} — ${why}.` });
  }
  if (share >= ruleNum(G, "religionMajority") && c.religion !== m.religion) {
    const before = c.religion;
    c.religion = m.religion;
    c.religionName = undefined;
    recordEvent(G, { type: "culture", colonies: [c.id], blocs: c.patron !== INDEP ? [c.patron] : [], tags: ["religion", why],
      text: `${c.name}'s main religion becomes ${m.religion}${before ? ` (was ${before})` : ""} — ${why}.` });
  }
}

function assimilate(G: GameState, c: Colony): void {
  const r = foreignRuler(G, c);
  if (!r) return; // keep the last ruler so a flicker does not re-announce
  const her = c.heritage!;
  if ((her[r.origin] ?? 0) >= 0.98) return;
  const tuned = on(G, "cultureAssimTuned");
  let rate = ruleNum(G, "assimRate") * (1 + r.imm / 100) * (tuned ? 1.8 : 1);
  if (r.imm < -40) rate *= 0.3;
  if (tuned) {
    if (rate < 0.005) return; // suppress negligible <0.5%/turn Multiculturalist noise
    c.assimTurns = c.assimRuler === r.who ? (c.assimTurns ?? 0) + 1 : 1;
    if (c.assimTurns >= 5) rate += 0.005;
  }
  rate = Math.max(0, Math.min(0.2, rate));
  if (rate <= 0) return;
  const wasLead = dominantHeritage(her);
  const next: Record<string, number> = {};
  for (const [k, w] of Object.entries(her)) next[k] = w * (1 - rate);
  next[r.origin] = (next[r.origin] ?? 0) + rate;
  c.heritage = normalizeHeritage(next);
  if (c.assimRuler !== r.who) {
    c.assimRuler = r.who;
    recordEvent(G, { type: "culture", colonies: [c.id], blocs: c.patron !== INDEP ? [c.patron] : [], tags: ["assimilation"],
      text: `${c.name} begins assimilating toward ${r.origin} under ${r.who} (${(rate * 100).toFixed(1)}%/turn; ruler Immigration ${Math.round(r.imm)}).` });
  }
  if (wasLead !== r.origin && dominantHeritage(c.heritage) === r.origin) {
    recordEvent(G, { type: "culture", colonies: [c.id], blocs: c.patron !== INDEP ? [c.patron] : [], tags: ["assimilation", "majority"],
      text: `${c.name} is now majority ${r.origin} after assimilation under ${r.who}.` });
    pushLog(G, `${c.name} is now majority ${r.origin} (assimilation under ${r.who}).`);
  }
  shiftLanguageReligion(G, c, r.origin, "assimilation");
}

type Partner = { language?: string; heritage?: Record<string, number>; culture?: string };
function partnersOf(G: GameState, c: Colony): Partner[] {
  const out: Partner[] = [];
  const seen = new Set<string>();
  for (const l of c.logisticsLines) {
    const r = l.route;
    if (!r) continue;
    const key = `${r.sourceKind}:${r.sourceId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (r.sourceKind === "colony") {
      const o = G.colonies.find((x) => x.id === r.sourceId);
      if (o) out.push({ language: o.language, heritage: o.heritage, culture: o.culture[0] });
    } else if (r.sourceKind === "earth") {
      const b = G.blocs.find((x) => x.name === r.sourceId || x.name === r.sourceName);
      if (b) out.push({ language: b.language, heritage: b.heritage, culture: b.name });
    }
  }
  // customers who import from this colony are contacts too
  for (const o of G.colonies) {
    if (o.id === c.id) continue;
    if (o.logisticsLines.some((l) => l.route?.sourceKind === "colony" && l.route.sourceId === c.id) && !seen.has(`colony:${o.id}`)) {
      seen.add(`colony:${o.id}`);
      out.push({ language: o.language, heritage: o.heritage, culture: o.culture[0] });
    }
  }
  return out;
}

function creoleStep(G: GameState, c: Colony, partners: Partner[]): void {
  if (c.creole && (c.heritage?.[c.creole] ?? 0) > 0) return;
  const her = c.heritage ?? {};
  const min = ruleNum(G, "creoleShare");
  const top = Object.entries(her).filter(([, w]) => w >= min).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const pair = top.length >= 2 && famOf(top[0]![0]) !== famOf(top[1]![0]) ? [top[0]![0], top[1]![0]] as [string, string] : null;
  if (!pair) { c.creolePair = undefined; c.creoleStreak = 0; return; }
  // an Assimilationist ruler (Immigration > 40) that is one of the two parents absorbs the mix instead of creolizing it
  const rul = foreignRuler(G, c);
  if (rul && rul.imm > 40 && pair.some((o) => famOf(o) === famOf(rul.origin))) { c.creolePair = undefined; c.creoleStreak = 0; return; }
  const key = [...pair].sort().join("+");
  c.creoleStreak = c.creolePair === key ? (c.creoleStreak ?? 0) + 1 : 1;
  c.creolePair = key;
  if ((c.creoleStreak ?? 0) < ruleNum(G, "creoleTurns")) return;
  const fams = new Set(pair.map(famOf));
  const ruler = foreignRuler(G, c);
  const contact = (ruler && fams.has(famOf(ruler.origin)))
    || partners.some((p) => { const d = p.heritage ? dominantHeritage(p.heritage) : undefined; return !!d && fams.has(famOf(d)); });
  if (!contact) return;
  formCreole(G, c, pair, partners);
}

function rootOf(G: GameState, origin: string): string {
  const cr = G.creoles?.[origin];
  if (cr) return cr.parents.map((p) => rootOf(G, p)).join("-");
  return FAMILY_ROOT[origin] ?? origin;
}

function formCreole(G: GameState, c: Colony, pair: [string, string], partners: Partner[]): void {
  const roots = pair.map((o) => rootOf(G, o));
  const adj = BODY_ADJ[c.body] ?? "";
  const name = `${adj ? adj + " " : ""}${roots.join("-")} Creole`;
  const ra = originMeta(G, pair[0]).religion, rb = originMeta(G, pair[1]).religion;
  const religion = ra === rb ? ra : "Syncretic";
  (G.creoles ??= {})[name] ??= { parents: pair, language: name, religion, body: c.body, turn: G.turn, colonyId: c.id };
  const her = { ...(c.heritage ?? {}) };
  const w = (her[pair[0]] ?? 0) + (her[pair[1]] ?? 0);
  delete her[pair[0]]; delete her[pair[1]];
  her[name] = (her[name] ?? 0) + w;
  c.heritage = normalizeHeritage(her);
  c.creole = name;
  c.creoleStreak = 0;
  c.creolePair = undefined;
  const beforeLang = c.language;
  c.language = name;
  c.dialectOf = undefined;
  c.langIso = 0;
  if (c.religion !== religion) {
    c.religion = religion;
    c.religionName = religion === "Syncretic" ? `${roots.join("-")} syncretic` : undefined;
  }
  // Lineage: blend node with both parents (the colony's previous culture + the other heritage's culture)
  const before = c.culture.slice();
  const lead = before[0] ?? pair[0];
  const other = pair.find((o) => famOf(o) !== famOf(c.heritageOrigin ?? pair[0])) ?? pair[1];
  const otherCulture = partners.find((p) => p.heritage && famOf(dominantHeritage(p.heritage) ?? "") === famOf(other))?.culture ?? other;
  const parents = [...new Set([lead, otherCulture])];
  c.cultureName = name;
  c.cultureCoined = false;
  c.culture = [name, ...Object.entries(c.heritage).filter(([k, v]) => k !== name && v >= 0.15).sort((a, b) => b[1] - a[1]).map(([k]) => k)];
  recordIdentity(G, c, "culture", before, ["blend", "creole"], parents);
  recordEvent(G, { type: "culture", colonies: [c.id], blocs: c.patron !== INDEP ? [c.patron] : [], tags: ["creole", "new-people"], parents,
    before: { culture: c.culture }, after: { culture: c.culture },
    text: `A creole is born on ${c.name}: ${name} (from ${pair.join(" + ")}), speaking ${name}${religion === "Syncretic" ? `, ${roots.join("-")} syncretic faith` : ""}${beforeLang ? `; was ${beforeLang}` : ""}.` });
  pushLog(G, `✦ ${c.name}: a new creole people — ${name} (${pair.join(" + ")}).`, true);
}

function dialectStep(G: GameState, c: Colony, partners: Partner[]): void {
  if (!c.language || c.dialectOf || c.creole === c.language) return;
  const adj = BODY_ADJ[c.body];
  if (!adj || c.language.startsWith(adj + " ")) return;
  const shared = partners.some((p) => p.language === c.language);
  c.langIso = shared ? 0 : (c.langIso ?? 0) + 1;
  if ((c.langIso ?? 0) < ruleNum(G, "dialectTurns")) return;
  if (!c.cultureVec || !c.cultureOrigin) return;
  if (valuesDistance(c.cultureVec, c.cultureOrigin, ruleNum(G, "iwWeight")) < ruleNum(G, "dialectDist")) return;
  const from = c.language;
  c.dialectOf = from;
  c.language = `${adj} ${from}`;
  recordEvent(G, { type: "culture", colonies: [c.id], blocs: c.patron !== INDEP ? [c.patron] : [], tags: ["dialect"],
    text: `${c.name}'s ${from} has drifted into ${c.language} after ${c.langIso} turns apart from other ${from} speakers.` });
  pushLog(G, `${c.name}: ${from} becomes ${c.language} (dialect).`);
}

/** Two-way culture ↔ ideology nudges in display convention, with fractional carries. */
function couple(G: GameState, c: Colony): void {
  if (!c.ideo || !c.cultureVec) return;
  const k1 = ruleNum(G, "cultureToIdeo"), k2 = ruleNum(G, "ideoToCulture");
  const v = c.cultureVec;
  const disp = (i: number) => (FLIP[i] ? -(c.ideo![i] ?? 0) : (c.ideo![i] ?? 0));
  const H = ((v[C_LEAD] ?? 0) + (v[C_DEC] ?? 0)) / 2;
  const S = v[C_SURV] ?? 0, T = v[C_TRAD] ?? 0;
  const L = (-(v[C_SCHED] ?? 0) - (v[C_COMM] ?? 0)) / 2;
  const dIdeo = new Array(12).fill(0);
  dIdeo[I_REP] = k1 * H / 10;
  dIdeo[I_MOR] = k1 * (-S - 0.5 * T) / 10;
  dIdeo[I_POW] = k1 * -S / 10;
  dIdeo[I_REL] = k1 * -T / 10;
  dIdeo[I_CTRL] = 0.5 * k1 * L / 10;
  const carry = (c.cultIdeoCarry ??= new Array(12).fill(0));
  for (let i = 0; i < 12; i++) {
    if (!dIdeo[i]) continue;
    carry[i] = (carry[i] ?? 0) + (FLIP[i] ? -dIdeo[i] : dIdeo[i]);
    const step = Math.trunc(carry[i]!);
    if (step) { c.ideo[i] = Math.max(-100, Math.min(100, (c.ideo[i] ?? 0) + step)); carry[i]! -= step; }
  }
  const dC = new Array(CULTURE_AXIS_COUNT).fill(0);
  const rep = disp(I_REP), mor = disp(I_MOR), rel = disp(I_REL), pow = disp(I_POW);
  dC[C_LEAD] = k2 * rep / 10;
  dC[C_DEC] = k2 * rep / 10;
  dC[C_TRAD] = -k2 * (Math.max(0, mor) + Math.max(0, rel)) / 2 / 10;
  dC[C_SURV] = -k2 * Math.max(0, pow) / 10;
  const cc = (c.ideoCultCarry ??= new Array(CULTURE_AXIS_COUNT).fill(0));
  for (let i = 0; i < CULTURE_AXIS_COUNT; i++) {
    if (!dC[i]) continue;
    cc[i] = (cc[i] ?? 0) + dC[i];
    const step = Math.trunc(cc[i]!);
    if (step) { v[i] = Math.max(-100, Math.min(100, (v[i] ?? 0) + step)); cc[i]! -= step; }
  }
}

/** Once per turn, after tickCulture. */
export function tickCultureDynamics(G: GameState): void {
  if (!cultureOn(G) || !cultureDynamicsOn(G)) return;
  for (const c of [...G.colonies].sort((a, b) => a.id.localeCompare(b.id))) {
    if (!c.cultureVec || !c.heritage) continue;
    const before = c.culture.slice();
    const herBefore = JSON.stringify(c.heritage);
    const partners = partnersOf(G, c);
    if (on(G, "cultureAssimilation")) assimilate(G, c);
    if (on(G, "cultureCreole")) creoleStep(G, c, partners);
    if (on(G, "cultureDialect")) dialectStep(G, c, partners);
    if (on(G, "cultureIdeologyLink")) couple(G, c);
    // a colony that holds a developed Culture node can stage a revival (develop events also call it directly)
    if (on(G, "cultureRevival") && ((c.developed as Record<string, number> | undefined)?.["Culture"] ?? 0) > 0) cultureRevivalOnDevelop(G, c);
    if (JSON.stringify(c.heritage) !== herBefore && c.culture.join("|") === before.join("|")) syncCultureTags(G, c, "shift");
  }
}

/** Revival on a Culture develop (engine applyCultureDevelop). */
export function cultureRevivalOnDevelop(G: GameState, c: Colony): void {
  if (!cultureOn(G) || !on(G, "cultureRevival") || !c.heritage) return;
  const orig = c.creole && (c.heritage[c.creole] ?? 0) > 0 ? c.creole : foundingOrigin(c);
  if (!orig) return;
  const share = c.heritage[orig] ?? 0;
  if (share >= ruleNum(G, "revivalBelow")) return;
  const thr = G.independenceThreshold ?? 10;
  // resentment: fervor past revivalFervor × threshold, or still under the foreign ruler that is assimilating it
  if ((c.fervor ?? 0) < thr * ruleNum(G, "revivalFervor") && !foreignRuler(G, c)) return;
  if (G.turn - (c.lastRevivalTurn ?? -999) < ruleNum(G, "revivalCooldown")) return;
  const k = ruleNum(G, "revivalStrength");
  const her: Record<string, number> = {};
  for (const [o, w] of Object.entries(c.heritage)) her[o] = w * (1 - k);
  her[orig] = (her[orig] ?? 0) + k;
  c.heritage = normalizeHeritage(her);
  if (c.cultureVec && c.cultureOrigin) {
    for (let i = 0; i < CULTURE_AXIS_COUNT; i++) c.cultureVec[i] = Math.round((c.cultureVec[i] ?? 0) + k * ((c.cultureOrigin[i] ?? 0) - (c.cultureVec[i] ?? 0)));
  }
  c.lastRevivalTurn = G.turn;
  c.revivalistUntil = G.turn + 10;
  recordEvent(G, { type: "culture", colonies: [c.id], blocs: c.patron !== INDEP ? [c.patron] : [], tags: ["revival"],
    text: `Cultural revival on ${c.name}: ${orig} heritage rises from ${Math.round(share * 100)}% to ${Math.round((c.heritage[orig] ?? 0) * 100)}% (Revivalist for 10 turns).` });
  pushLog(G, `${c.name}: cultural revival of ${orig} heritage.`, true);
  shiftLanguageReligion(G, c, orig, "revival");
  syncCultureTags(G, c, "shift");
}
