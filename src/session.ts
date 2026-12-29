import { applyWorldProfile, rollWorldProfile, type WorldProfile } from "./uniqueHistory.js";
import { ensureOuterMoons, OUTER_MOONS } from "./outerMoons.js";
import { ensureColonyPlacements } from "./placement.js";
import { foreignRuler } from "./cultureDynamics.js";
import { applyRules, ruleNum, ruleOn, type Rules } from "./rules.js";
import { colonyHistory, type HistoryEra } from "./events.js";
import type { GameEvent, TurnSnapshot } from "./types.js";
import { clockTripsFor, survivalNeed, survivalCover, freePopulation, coveredPopulationNeed } from "./l4.js";
import type { FlagDesign } from "./flagDesign.js";
import { flagForColony, flagForEarth } from "./flagLineage.js";
import { needsTree, listSuppliers, type TreeNode, type Supplier } from "./needs.js";
import { mulberry32, type Rng } from "./rng.js";
import {
  nationColorForColony, nationColorForEarth, nationRpEarth, leadingNation, activeBodies, bodyColonyCount, bodyColonyCap,
  autoAct,
  canFound,
  canBlocFound,
  foundingTax,
  createGame,
  applyEqualStartMode,
  finishTurn,
  getActingColony,
  isUncappedFounder,
  listMoves,
  parseMoveKey,
  applyMove,
  moveKey,
  moveLabel,
  passActing,
  passActingWithRng,
  runTurn,
  isIndependent,
  canIndependentFound,
  sortedColonies,
  startTurn,
  tryFound,
  extras,
  strainOf,
  rp,
  colonyLevel,
  logiAvail,
  logiCap,
  occupiedLineCount,
  freeLineCount,
  cleanCount,
  NODES,
  missingDepsOf,
  strainedNodes,
  freeExcessNodes,
  importCostsLogistics,
  consentsExport,
  earthClaimedCount,
  socialAffinity,
  renameColony,
  renameCulture,
  renameIdeology,
  renameIdeologyImported,
  setIndependenceThreshold, independenceThresholdOf, threatLevel, hasInvasionToken,
  applyFervorParams,
  applySolarBlocParams,
  type TradeSource,
  type PlayerMove,
  type FervorParams,
  type SolarBlocParams,
} from "./engine.js";
import {
  DEFAULT_VARIANT_ID, variantById, defaultVariant,
} from "./fervorVariants.js";
import {
  DEFAULT_SOLAR_VARIANT_ID, solarVariantById, defaultSolarVariant,
} from "./solarBlocVariants.js";
import { NODE_COLORS } from "./nodes.js";
import type {
  Body, Colony, EarthBloc, ExcessSlot, GameState, LogEntry, LogisticsLine, NodeType,
} from "./types.js";

export interface LineSnap {
  id: string; name: string; kind: string; status: string; free: boolean;
  routeNode: NodeType | null; routeSource: string | null; lentTo: string | null;
  exportNode: NodeType | null; exportTo: string | null; reach: string | null;
  vital?: boolean; threatened?: boolean;
  /** 0.19.0 relay: this Earth line also delivers to … / this line is a relay from … */
  relayTo?: string | null; relayFrom?: string | null;
}
export interface NodeRow {
  node: NodeType; extras: number; clean: number; developed: number; specialty: boolean;
  missingDeps: NodeType[]; covered: boolean; strained: boolean; originHint: string;
}
export interface NodeSummary {
  inUseStrained: NodeType[]; needed: NodeType[]; freeExcess: NodeType[];
  cleanImports: string[]; developed: string[];
}
export type { TreeNode, Supplier };
export interface ColonySnap {
  targetMoon?: string;
  /** 0.15.0 flag design (lineage/function/ideology). */
  flag: FlagDesign;
  id: string; name: string; patron: string; body: Body; bodyMod: number;
  specialty: NodeType; requires: NodeType; culture: string[]; ideology: string[];
  ideologyImported: string[]; ideologyDevelopCount: number;
  /** 0.23.0 vector fields (absent when ideologyVectors is off). */
  ideo?: number[]; ideoName?: string; ideoBase?: string; religion?: string; religionRite?: string;
  patronIdeo?: number[]; patronIdeoName?: string;
  cultureVec?: number[]; cultureName?: string; cultureNearest?: string; language?: string; heritage?: Record<string, number>; showEraAxes?: boolean;
  dialectOf?: string; creole?: string; revivalist?: boolean; assimRuler?: string; religionName?: string;
  overtonLo?: number[]; overtonHi?: number[]; ideoStability?: number; ideoOutside?: boolean; ideoEra?: number;
  acted: boolean; rp: number; level: number; strain: number; logiAvail: number; logiCap: number;
  occupied: number; isActing: boolean; nodes: NodeRow[]; summary: NodeSummary; lines: LineSnap[];
  fervor: number; liegeId: string | null; solarNationName?: string; independent: boolean; canFoundIndependent: boolean;
  nationColor: string; nationRp: number;
  foodClock: number; waterClock: number; oxygenClock: number;
  /** 0.17.0: turns of grace per clock + cover read-out ("2 Pop, 1 Water"). */
  clockTrips: { food: number; water: number; oxygen: number };
  survival: { scaled: boolean; pop: number; freePop: number; food: [number, number]; water: [number, number]; oxygen: [number, number] };
  /** 0.17.0 hook: Oxygen crisis + colonies with spare Oxygen not sending any. */
  oxygenCrisis: { since: number; shortfall: number; suppliers: { name: string; body: string; surplus: number }[]; actions: string[]; refusedBy: string[] } | null;
  /** 0.19.0 */
  camp: { since: number; origin: string; resource: string; repels: number; rejectedBy: string[]; independentAt: number } | null;
  hoarderUntil: number | null;
  casusBelli: { target: string; until: number }[];
  timedFervor: { amount: number; until: number; why: string }[];
  populationStress: number; hasMilitaryToken: boolean; bodyLivable: boolean;
  projectsDone: string[]; projectActive: string | null; projectProgress: number;
  /** 0.13.1 pin alerts (UI read-only). */
  foundedTurn: number | null; proxyAgitation: number; atWar: boolean;
  /** 0.29.0 smart placement coordinates & biome (absent when smartColonyPlacement is off). */
  siteLat?: number; siteLon?: number; siteRock?: string; siteRegion?: string; siteBiome?: string;
}
export interface ExcessSnap {
  node: NodeType; claimedBy: string | null; claimedName: string | null; color: string;
}
export interface BlocSnap {
  name: string; alliance: string; tech: number; cap: number; claimed: number;
  excessCount: number; excess: ExcessSnap[]; colonies: number;
  activeColonial: boolean; uncapped: boolean; showTech: boolean;
  foundingTax: number;
  nationColor: string; nationRp: number; leadingNation?: boolean;
}
export interface MoveOption {
  key: string; kind: PlayerMove["kind"]; title: string; node: NodeType | null;
  sourceName: string | null; lineName: string | null; fillsRequires: boolean;
  logisticsFree: boolean; badges: string[]; effect: string;
}
export interface IndependentGroupSnap {
  liegeId: string; liegeName: string; members: string[]; colonyCount: number; totalRp: number;
  nationRp: number; nationColor: string; solarBlocName?: string; leadingNation?: boolean;
}
/** 0.14.1 active trade route (importer side), for drawing on the globes. */
export interface RouteSnap {
  id: string; node: NodeType; toId: string; toName: string; toBody: Body;
  fromKind: "earth" | "colony"; fromId: string; fromName: string; fromBody: "Earth" | Body;
  fromColor: string; fromFlagKey: string; toColor: string; toFlagKey: string;
  /** 0.15.0 vexillological flag designs (render with flagDesignToSvg). */
  fromFlag: FlagDesign; toFlag: FlagDesign;
  /** Consented bilateral counter (partner receives counterNode too). */
  counterNode: NodeType | null;
}
export interface InterBodyRouteSnap {
  from: Body;
  to: Body;
  count: number;
  war: boolean;
  majorNationColor: string;
}
export interface SolarNationBodyEntry {
  name: string;
  color: string;
  count: number;
}
export interface HordeSnap {
  id: string; body: Body; lat: number; lon: number; region: string;
  state: "stirring" | "major"; strength: number;
  name: string; culture: string; ideology: string; color: string;
}

export interface UiSnapshot {
  turn: number; seed: number; phase: string; actingId: string | null; actingName: string | null;
  selectedId: string | null; canFound: boolean; foundingTaxHint: string | null;
  allActed: boolean; bodyTF: Record<Body, number>;
  moreBodies: boolean;
  bodyCaps: { body: Body; count: number; cap: number | null }[];
  blocs: BlocSnap[]; independentGroups: IndependentGroupSnap[];
  colonies: ColonySnap[]; selected: ColonySnap | null;
  moveOptions: MoveOption[]; turnAnnouncements: string[]; log: LogEntry[];
  leadingNationLabel: string | null;
  independenceThreshold: number;
  /** Survival clock trip (rule refugeeClockTrip; 3 without rules). */
  clockTrip: number;
  threatLevel: number;
  bodyLivable: Record<string, boolean>;
  routes: RouteSnap[];
  /** 0.21.0 History tab: eras + chronicle of the selected colony (from the event log). */
  selectedHistory: HistoryEra[];
  /** 0.21.0 rule eventLog on (History tab has data). */
  eventLog: boolean;
  /** 0.21.1 Lineage / cluster windows (rules lineageView / clusterGraph) + their sources (shared refs, not copies). */
  lineageView: boolean; clusterGraph: boolean;
  /** 0.22.0 rule floatingWindows (UI only). */
  floatingWindows: boolean;
  /** 0.28.0 rule schematicSolarMap (UI only). */
  schematicSolarMap: boolean;
  /** 0.29.0 rule smartColonyPlacement (UI + persisted coordinates). */
  smartColonyPlacement: boolean;
  /** 0.30.0 rule realisticMode (false = Random mode / 0.29.0 parity). */
  realisticMode: boolean;
  /** 0.31.0 Tier 1 flags & per-turn undo availability. */
  canUndo: boolean;
  colonyIconFix: boolean;
  needsTreeVisuals: boolean;
  equalStartMode: boolean;
  atmosphereTerraforming: boolean;
  /** 0.32.0 NASA terraforming textures & uninhabitable outer moons. */
  terraformingTextures: boolean;
  outerMoonTargets: boolean;
  preferredOuterMoon: Record<string, string>;
  /** 0.33.0 Unique History rolled profile & rebalance flags. */
  rulesRandomizer: boolean;
  balancedStrainRebalance: boolean;
  worldProfile: WorldProfile | null;
  /** 0.35.0 visible Nomad Hordes (stirring & major only; hidden/rumour stay secret). */
  nomadHordes: boolean;
  hordes: HordeSnap[];
  /** 0.28.0 aggregated inter-body logistics/trade arcs for Schematic Solar Map. */
  interBodyRoutes: InterBodyRouteSnap[];
  /** 0.28.0 Solar Nations grouped by body for Schematic Solar Map halos. */
  solarNationBodies: Record<Body, SolarNationBodyEntry[]>;
  events: GameEvent[]; timeline: TurnSnapshot[];
  /** 0.21.1 flag designs for Earth blocs (cluster graph). */
  blocFlags: Record<string, FlagDesign>;
}

function snapLines(G: GameState, c: Colony): LineSnap[] {
  return c.logisticsLines.map((l) => {
    const parts: string[] = [];
    if (l.lentTo) {
      const borrower = G.colonies.find((x) => x.id === l.lentTo);
      parts.push(`Lent to ${borrower?.name ?? l.lentTo}`);
    } else {
      if (l.trojanSend) {
        parts.push(`Trojan send → ${l.trojanSend.targetName}`);
      } else if (l.route && l.route.sourceKind === "colony" && l.route.counterConsent && l.route.counterNode) {
        const via = l.kind === "borrowed" ? ` (${l.name})` : "";
        parts.push(`Trade: ${l.route.node} ⇄ ${l.route.counterNode} with ${l.route.sourceName}${via}`);
      } else if (l.route && l.route.sourceKind === "colony" && l.route.counterNode && !l.route.counterConsent) {
        parts.push(`Trade: ${l.route.node} ⇄ ${l.route.counterNode}? (pending) ←${l.route.sourceName}`);
      } else {
        if (l.route) {
          const via = l.kind === "borrowed" ? ` (${l.name})` : "";
          parts.push(`In: ${l.route.node}←${l.route.sourceName}${via}`);
        }
        if (l.exportRoute && !(l.route?.sourceKind === "colony" && l.exportRoute.colonyId === l.route.sourceId)) {
          const tag = l.trojanExport || l.exportRoute.trojan ? " (Trojan)" : "";
          parts.push(`Out: ${l.exportRoute.node}→${l.exportRoute.colonyName}${tag}`);
        } else if (l.exportRoute?.inboundNode) {
          parts.push(`Trade return: +${l.exportRoute.inboundNode}`);
        }
      }
      if (!parts.length) {
        parts.push(l.kind === "borrowed" ? l.name : "Free");
      }
    }
    const reach = l.reach ?? (c.body === "Moon" ? "moon" : "mars");
    const vital = !!(l.route?.vital || l.exportRoute?.vital);
    const threatened = !!(l.route?.threatened || l.exportRoute?.threatened);
    if (l.relayTo) parts.push(`relays → ${l.relayTo.colonyName}`);
    if (l.relay) parts.push(`relay from ${l.route?.sourceName ?? "?"}`);
    if (vital && !parts.some((p) => p.includes("vital"))) {
      parts.push(threatened ? "vital⚠" : "vital");
    }
    return {
      id: l.id, name: l.name, kind: l.kind, status: parts.join(" · "),
      free: l.route === null && !l.lentTo && !l.trojanSend && !l.relay,
      relayTo: l.relayTo?.colonyName ?? null, relayFrom: l.relay ? (l.route?.sourceName ?? null) : null,
      routeNode: l.route?.node ?? null,
      routeSource: l.route?.sourceName ?? null,
      lentTo: l.lentTo ?? null,
      exportNode: l.exportRoute?.node ?? null,
      exportTo: l.exportRoute?.colonyName ?? null,
      reach,
      vital,
      threatened,
    };
  });
}

function snapIndependentGroups(G: GameState): IndependentGroupSnap[] {
  const map = new Map<string, IndependentGroupSnap>();
  const lead = leadingNation(G);
  for (const c of G.colonies) {
    if (c.patron !== "Independent" || !c.liegeId) continue;
    let g = map.get(c.liegeId);
    if (!g) {
      const liege = G.colonies.find((x) => x.id === c.liegeId);
      g = {
        liegeId: c.liegeId,
        liegeName: liege?.solarBlocName || liege?.name || c.liegeId,
        members: [],
        colonyCount: 0,
        totalRp: 0,
        nationRp: 0,
        nationColor: nationColorForColony(c),
        solarBlocName: liege?.solarBlocName,
      };
      map.set(c.liegeId, g);
    }
    g.members.push(c.name);
    g.colonyCount += 1;
    g.totalRp += rp(c, G.bodyTF);
    g.nationRp = g.totalRp;
  }
  const out = [...map.values()].sort((a, b) => b.totalRp - a.totalRp || a.liegeName.localeCompare(b.liegeName));
  for (const g of out) {
    g.leadingNation = lead?.kind === "independent" && lead.key === `ind:${g.liegeId}`;
  }
  return out;
}

function nodeRows(c: Colony): NodeRow[] {
  const rows: NodeRow[] = [];
  for (const n of NODES) {
    const ex = extras(c, n);
    if (ex <= 0 && c.specialty !== n) continue;
    const specialty = c.specialty === n;
    const developed = c.developed[n] || 0;
    const clean = cleanCount(c, n);
    const missing = specialty || developed <= 0 ? [] : missingDepsOf(c, n);
    const parts: string[] = [];
    if (specialty) parts.push("specialty");
    if (developed > 0) parts.push(`dev×${developed}`);
    const imp = clean - (specialty ? 1 : 0);
    if (imp > 0) parts.push(`import×${imp}`);
    rows.push({
      node: n, extras: ex, clean, developed, specialty, missingDeps: missing,
      covered: missing.length === 0, strained: developed > 0 && missing.length > 0,
      originHint: parts.join("+") || "—",
    });
  }
  return rows;
}

function nodeSummary(c: Colony): NodeSummary {
  const strained = strainedNodes(c);
  const needed = new Set<NodeType>([c.requires]);
  for (const n of strained) for (const d of missingDepsOf(c, n)) needed.add(d);
  const cleanImports: string[] = [];
  for (const l of c.logisticsLines) {
    if (l.route) cleanImports.push(`${l.route.node}←${l.route.sourceName}`);
    if (l.kind === "import") cleanImports.push(`Logistics←${l.sourceLabel ?? "?"}`);
  }
  const developed: string[] = [];
  for (const n of NODES) {
    const d = c.developed[n] || 0;
    if (d > 0) developed.push(`${n}×${d}`);
  }
  return {
    inUseStrained: strained, needed: Array.from(needed), freeExcess: freeExcessNodes(c),
    cleanImports, developed,
  };
}

/** UI-only: colony named in an invasion log line this turn or last. */
function recentInvasionMention(G: GameState, name: string): boolean {
  for (let i = G.log.length - 1; i >= 0; i--) {
    const e = G.log[i]!;
    if (e.turn < G.turn - 1) break;
    if (e.msg.startsWith("⚔") && e.msg.includes(name)) return true;
  }
  return false;
}

function colonyFlagKey(c: Colony): string {
  return `${c.name}|${c.culture.join("/")}|${c.ideology[0] || ""}`;
}
function snapRoutes(G: GameState): RouteSnap[] {
  const out: RouteSnap[] = [];
  for (const c of G.colonies) {
    for (const l of c.logisticsLines) {
      const r = l.route;
      if (!r || r.trojan || l.trojanExport) continue;
      const src = r.sourceKind === "colony" ? G.colonies.find((x) => x.id === r.sourceId) : undefined;
      if (r.sourceKind === "colony" && !src) continue;
      const bloc = r.sourceKind === "earth" ? G.blocs.find((b) => b.name === r.sourceId || b.name === r.sourceName) : undefined;
      out.push({
        id: `${c.id}:${l.id}`, node: r.node, toId: c.id, toName: c.name, toBody: c.body,
        fromKind: r.sourceKind, fromId: r.sourceId, fromName: src?.name ?? bloc?.name ?? r.sourceName,
        fromBody: src ? src.body : "Earth",
        fromColor: src ? nationColorForColony(src) : (bloc?.nationColor || nationColorForEarth(bloc?.name ?? r.sourceName)),
        fromFlagKey: src ? colonyFlagKey(src) : (bloc?.name ?? r.sourceName),
        toColor: nationColorForColony(c), toFlagKey: colonyFlagKey(c),
        fromFlag: src ? flagForColony(G, src) : flagForEarth(bloc?.name ?? r.sourceName), toFlag: flagForColony(G, c),
        counterNode: r.counterConsent && r.counterNode ? r.counterNode : null,
      });
    }
  }
  return out;
}

function snapColony(G: GameState, c: Colony, actingId: string | null): ColonySnap {
  return {
    id: c.id, name: c.name, patron: c.patron, body: c.body, bodyMod: c.bodyMod, flag: flagForColony(G, c),
    specialty: c.specialty, requires: c.requires, culture: c.culture.slice(),
    ideology: c.ideology.slice(), ideologyImported: c.ideologyImported.slice(),
    ideologyDevelopCount: c.ideologyDevelopCount,
    ideo: c.ideo ? c.ideo.slice() : undefined,
    ideoName: c.ideoName, ideoBase: c.ideoBase,
    religion: c.religion, religionRite: c.religionRite,
    patronIdeo: (G.blocs.find((b) => b.name === c.patron)?.ideo?.slice()
      ?? (c.patron === "Independent" ? c.ideoOrigin?.slice() : undefined)),
    patronIdeoName: G.blocs.find((b) => b.name === c.patron)?.ideoName,
    cultureVec: c.cultureVec?.slice(), cultureName: c.cultureName, cultureNearest: c.cultureNearest,
    language: c.language, heritage: c.heritage ? { ...c.heritage } : undefined,
    dialectOf: c.dialectOf, creole: c.creole && (c.heritage?.[c.creole] ?? 0) > 0 ? c.creole : undefined, revivalist: (c.revivalistUntil ?? -1) >= G.turn,
    assimRuler: c.assimRuler && foreignRulerName(G, c) ? c.assimRuler : undefined, religionName: c.religionName,
    showEraAxes: !!G.rules && ruleOn(G, "ideoEraRadar"),
    overtonLo: G.overtonLo?.slice(), overtonHi: G.overtonHi?.slice(),
    ideoStability: c.ideoStability, ideoOutside: c.ideoOutside, ideoEra: G.ideoEra,
    acted: c.acted, rp: rp(c, G.bodyTF), level: colonyLevel(c),
    strain: strainOf(c), logiAvail: logiAvail(c), logiCap: logiCap(c),
    occupied: occupiedLineCount(c), isActing: actingId === c.id,
    nodes: nodeRows(c), summary: nodeSummary(c), lines: snapLines(G, c),
    fervor: c.fervor ?? 0, liegeId: c.liegeId ?? null,
    solarNationName: c.patron === "Independent" && c.liegeId ? (G.solarNations?.[c.liegeId]?.name ?? G.colonies.find((x) => x.id === c.liegeId)?.solarBlocName) : undefined,
    independent: isIndependent(c), canFoundIndependent: canIndependentFound(c),
    nationColor: nationColorForColony(c),
    nationRp: isIndependent(c) && c.liegeId
      ? (G.colonies.filter((x) => x.patron === "Independent" && x.liegeId === c.liegeId)
          .reduce((s, x) => s + rp(x, G.bodyTF), 0))
      : nationRpEarth(G, c.patron),
    foodClock: c.foodClock || 0,
    waterClock: c.waterClock || 0,
    oxygenClock: c.oxygenClock || 0,
    clockTrips: clockTripsFor(G, c),
    survival: {
      scaled: !!G.rules && ruleOn(G, "survivalScaledCover"),
      pop: coveredPopulationNeed(c), freePop: freePopulation(c),
      food: [survivalNeed(G, c, "Food"), survivalCover(c, "Food")],
      water: [survivalNeed(G, c, "Water"), survivalCover(c, "Water")],
      oxygen: [survivalNeed(G, c, "Oxygen"), survivalCover(c, "Oxygen")],
    },
    oxygenCrisis: c.oxygenCrisis
      ? { since: c.oxygenCrisis.since, shortfall: c.oxygenCrisis.shortfall,
          suppliers: c.oxygenCrisis.suppliers.map((s) => ({ name: s.name, body: s.body, surplus: s.surplus })),
          actions: [...(c.oxygenCrisis.actions ?? [])],
          refusedBy: (c.oxygenCrisis.refusedBy ?? []).map((id) => G.colonies.find((x) => x.id === id)?.name ?? id) }
      : null,
    camp: c.nomad ? {
      since: c.nomad.since, origin: c.nomad.originName, resource: c.nomad.resource, repels: c.nomad.repels,
      rejectedBy: c.nomad.rejectedBy.map((id) => G.colonies.find((x) => x.id === id)?.name ?? id),
      independentAt: c.nomad.since + (G.rules ? ruleNum(G, "nomadCampTurns") : 20),
    } : null,
    hoarderUntil: c.hoarderUntil != null && c.hoarderUntil >= G.turn ? c.hoarderUntil : null,
    casusBelli: (c.casusBelli ?? []).filter((x) => x.until >= G.turn).map((x) => ({ target: x.targetName, until: x.until })),
    timedFervor: (c.fervorEvents ?? []).filter((e) => e.until >= G.turn).map((e) => ({ amount: e.amount, until: e.until, why: e.why })),
    populationStress: c.populationStress || 0,
    hasMilitaryToken: hasInvasionToken(c),
    bodyLivable: (G.bodyTF[c.body] || 0) >= 10,
    projectsDone: c.projectsDone ?? [], projectActive: c.projectActive ?? null, projectProgress: c.projectProgress ?? 0,
    foundedTurn: c.foundedTurn ?? null,
    siteLat: c.siteLat, siteLon: c.siteLon, siteRock: c.siteRock, siteRegion: c.siteRegion, siteBiome: c.siteBiome,
    proxyAgitation: c.proxyAgitation || 0,
    atWar: (c.proxyAgitation || 0) > 0 || recentInvasionMention(G, c.name),
  };
}

function snapBloc(G: GameState, b: EarthBloc): BlocSnap {
  const activeColonial = canBlocFound(b);
  const lead = leadingNation(G);
  const nrp = nationRpEarth(G, b.name);
  return {
    name: b.name, alliance: b.alliance, tech: b.tech, cap: b.cap,
    claimed: earthClaimedCount(b), excessCount: b.excess.length,
    excess: b.excess.map((s: ExcessSlot) => ({
      node: s.node, claimedBy: s.claimedBy,
      claimedName: s.claimedBy
        ? G.colonies.find((c) => c.id === s.claimedBy)?.name ?? s.claimedBy
        : null,
      color: NODE_COLORS[s.node] || "#94a3b8",
    })),
    colonies: b.colonies, activeColonial,
    uncapped: isUncappedFounder(b.name), showTech: !activeColonial,
    foundingTax: foundingTax(b),
    nationColor: b.nationColor || nationColorForEarth(b.name),
    nationRp: nrp,
    leadingNation: lead?.kind === "earth" && lead.key === b.name,
  };
}

function buildMoveOption(G: GameState, actor: Colony, m: PlayerMove): MoveOption {
  const title = moveLabel(G, actor, m);
  const badges: string[] = [];
  let node: NodeType | null = null;
  let sourceName: string | null = null;
  let lineName: string | null = null;
  let fillsRequires = false;
  let logisticsFree = false;
  let effect = "";

  if (m.kind === "start" || m.kind === "start-lend" || m.kind === "switch" || m.kind === "import-logistics") {
    const src = m.source;
    node = src.node;
    fillsRequires = node === actor.requires;
    logisticsFree = !importCostsLogistics(node);
    if (src.kind === "earth") {
      sourceName = src.bloc.name;
      badges.push("Earth", src.bloc.alliance);
    } else {
      sourceName = src.colony.name;
      badges.push("Colony");
      const aff = socialAffinity(G, src.colony, actor);
      badges.push(`Affinity ${aff}`);
      if (src.colony.patron === actor.patron || (src.colony.patron === "Independent" && actor.patron === "Independent" && src.colony.liegeId && src.colony.liegeId === actor.liegeId)) {
        badges.push("Same bloc");
      } else if (aff >= 2) {
        badges.push("Aff≥2");
      }
    }
    if (fillsRequires) badges.push("Requires");
  }

  if (m.kind === "start") {
    badges.unshift("Start");
    lineName = actor.logisticsLines.find((l) => l.id === m.lineId)?.name ?? m.lineId;
    effect = `Assign ${lineName} · clean ${node} while active`;
    if (fillsRequires) effect += " · develop";
  } else if (m.kind === "start-lend") {
    badges.unshift("Start", "Lend");
    const lender = G.colonies.find((c) => c.id === m.lenderId);
    lineName = `via [${lender?.name ?? "Ally"}] Logistics`;
    badges.push(lineName);
    effect = `Borrow ally logistics · clean ${node} while active`;
    if (fillsRequires) effect += " · develop";
  } else if (m.kind === "switch") {
    badges.unshift("Switch");
    lineName = actor.logisticsLines.find((l) => l.id === m.lineId)?.name ?? m.lineId;
    effect = `Reassign ${lineName}`;
    if (fillsRequires) effect += " · develop";
  } else if (m.kind === "import-logistics") {
    badges.unshift("Logistics+");
    logisticsFree = true;
    badges.push("New line");
    effect = `+1 Imported ${sourceName} logistics`;
  } else if (m.kind === "cancel-route") {
    badges.push("Cancel", "Route");
    const line = actor.logisticsLines.find((l) => l.id === m.lineId);
    lineName = line?.name ?? m.lineId;
    node = line?.route?.node ?? null;
    sourceName = line?.route?.sourceName ?? null;
    if (line?.route?.vital) badges.push("vital");
    effect = "End route · lose clean import · Earth reroll";
  } else if (m.kind === "cancel-logistics-import") {
    badges.push("Cancel", "Logistics");
    const line = actor.logisticsLines.find((l) => l.id === m.lineId);
    lineName = line?.name ?? m.lineId;
    sourceName = line?.sourceLabel ?? null;
    node = "Logistics";
    effect = "Remove imported logistics line";
  } else if (m.kind === "found-colony") {
    badges.push("Found", "Independent");
    effect = "Spend 1 free non-base logistics line · seed culture/ideology · liege network";
  } else if (m.kind === "trojan") {
    badges.push("Trojan", "Subversion", "Send");
    const v = G.colonies.find((c) => c.id === m.victimId);
    sourceName = v?.name ?? m.victimId;
    node = "Subversion";
    effect = `Reverse logistics send · permanent subversion mark · no trade node`;
    const aff = v ? socialAffinity(G, actor, v) : 0;
    badges.push(`Affinity ${aff}`);
  } else if (m.kind === "cancel-trojan-send") {
    badges.push("Cancel", "Trojan");
    const line = actor.logisticsLines.find((l) => l.id === m.lineId);
    lineName = line?.name ?? m.lineId;
    effect = "End Trojan send · mark remains on target";
  } else if (m.kind === "counter-request") {
    badges.push("Counter", "Trade");
    node = m.counterNode;
    effect = `Propose ${m.counterNode} as bilateral counter on same route`;
  } else if (m.kind === "counter-consent") {
    badges.push(m.accept ? "Consent" : "Refuse", "Counter");
    effect = m.accept ? "Accept bilateral counter ⇄" : "Refuse counter request";
  } else if (m.kind === "invade") {
    badges.push("Invade", "Military");
    const def = G.colonies.find((c) => c.id === m.defenderId);
    sourceName = def?.name ?? m.defenderId;
    node = "Military";
    effect = "Destroy 1 defender node · RP compare · annex or burn Military token";
  }

  return {
    key: moveKey(m), kind: m.kind, title, node, sourceName, lineName,
    fillsRequires, logisticsFree, badges, effect,
  };
}

export interface GameSessionOptions {
  /** Named fervor variant id from fervorVariants.ts */
  variantId?: string;
  /** Full/partial FervorParams (applied after variant, if both set). */
  fervorParams?: Partial<FervorParams>;
  /** Override independence threshold after params are applied. */
  independenceThreshold?: number;
  /** Named solar-bloc / diplomacy variant id from solarBlocVariants.ts */
  solarVariantId?: string;
  /** Full/partial SolarBlocParams (applied after solar variant, if both set). */
  solarBlocParams?: Partial<SolarBlocParams>;
  /** 0.9.4+ lobby rule flags (rules.ts); omitted = shipped defaults. */
  rules?: Partial<Rules>;
}

const ORBIT_INDEX: Record<Body, number> = {
  Mercury: 0, Venus: 1, Moon: 2, Mars: 3, Belt: 4, Jupiter: 5, Saturn: 6,
};

function snapInterBodyRoutes(G: GameState, routes: RouteSnap[]): InterBodyRouteSnap[] {
  const byId = new Map(G.colonies.map((c) => [c.id, c]));
  const agg = new Map<string, { from: Body; to: Body; count: number; war: boolean; colorCounts: Map<string, number> }>();
  for (const r of routes) {
    if (r.fromKind !== "colony" || r.fromBody === "Earth" || r.fromBody === r.toBody) continue;
    const a = byId.get(r.fromId);
    const b = byId.get(r.toId);
    const [b1, b2] = ORBIT_INDEX[r.fromBody] <= ORBIT_INDEX[r.toBody] ? [r.fromBody, r.toBody] : [r.toBody, r.fromBody];
    const key = `${b1}|${b2}`;
    let entry = agg.get(key);
    if (!entry) {
      entry = { from: b1, to: b2, count: 0, war: false, colorCounts: new Map() };
      agg.set(key, entry);
    }
    entry.count += 1;
    if ((a && (hasInvasionToken(a) || (a.proxyAgitation ?? 0) > 0)) || (b && (hasInvasionToken(b) || (b.proxyAgitation ?? 0) > 0))) entry.war = true;
    const col = r.toColor || "#60a5fa";
    entry.colorCounts.set(col, (entry.colorCounts.get(col) ?? 0) + 1);
  }
  return [...agg.values()]
    .map((e) => {
      let majorNationColor = "#60a5fa";
      let best = -1;
      for (const [col, n] of e.colorCounts) {
        if (n > best) { best = n; majorNationColor = col; }
      }
      return { from: e.from, to: e.to, count: e.count, war: e.war, majorNationColor };
    })
    .sort((a, b) => b.count - a.count || ORBIT_INDEX[a.from] - ORBIT_INDEX[b.from] || ORBIT_INDEX[a.to] - ORBIT_INDEX[b.to]);
}

function snapSolarNationBodies(G: GameState): Record<Body, SolarNationBodyEntry[]> {
  const res: Record<Body, SolarNationBodyEntry[]> = {
    Moon: [], Mars: [], Belt: [], Venus: [], Mercury: [], Jupiter: [], Saturn: [],
  };
  const byId = new Map(G.colonies.map((c) => [c.id, c]));
  const map = new Map<string, { body: Body; name: string; color: string; count: number }>();
  for (const c of G.colonies) {
    if (c.patron !== "Independent" || !c.liegeId) continue;
    const sn = G.solarNations?.[c.liegeId];
    const liege = byId.get(c.liegeId);
    const name = sn?.name || liege?.solarBlocName;
    if (!name) continue;
    const key = `${c.body}|${c.liegeId}`;
    let e = map.get(key);
    if (!e) {
      e = { body: c.body, name, color: nationColorForColony(liege ?? c) || "#a78bfa", count: 0 };
      map.set(key, e);
    }
    e.count += 1;
  }
  for (const e of map.values()) {
    res[e.body].push({ name: e.name, color: e.color, count: e.count });
  }
  for (const b of Object.keys(res) as Body[]) {
    res[b].sort((a, z) => z.count - a.count || a.name.localeCompare(z.name));
  }
  return res;
}

export class GameSession {
  state: GameState;
  rng: Rng;
  selectedId: string | null = null;
  private undoStack: { state: GameState; selectedId: string | null }[] = [];
  /** Variant id applied at create (for UI). */
  fervorVariantId: string = DEFAULT_VARIANT_ID;
  /** Solar-bloc / diplomacy variant id applied at create (for UI). */
  solarVariantId: string = DEFAULT_SOLAR_VARIANT_ID;

  private constructor(state: GameState, rng: Rng) {
    this.state = state; this.rng = rng;
  }

  static create(seed: number, options?: GameSessionOptions): GameSession {
    const s = (seed >>> 0) || 1;
    const rng = mulberry32(s);
    const gameMode = options?.rules?.realisticMode ? "realistic" : "random";
    const state = createGame(s, rng, gameMode);
    const variantId = options?.variantId ?? DEFAULT_VARIANT_ID;
    const variant = variantById(variantId) ?? defaultVariant();
    applyFervorParams(state, variant.params);
    if (options?.fervorParams) applyFervorParams(state, options.fervorParams);
    if (typeof options?.independenceThreshold === "number" && Number.isFinite(options.independenceThreshold)) {
      setIndependenceThreshold(state, options.independenceThreshold);
    }
    const solarId = options?.solarVariantId ?? DEFAULT_SOLAR_VARIANT_ID;
    const solar = solarVariantById(solarId) ?? defaultSolarVariant();
    applySolarBlocParams(state, solar.params);
    if (options?.solarBlocParams) applySolarBlocParams(state, options.solarBlocParams);
    applyRules(state, options?.rules);
    if (ruleOn(state, "equalStartMode")) applyEqualStartMode(state);
    if (ruleOn(state, "rulesRandomizer")) {
      const wp = rollWorldProfile(seed);
      applyWorldProfile(state, wp);
      state.log.push({ turn: 1, msg: `🌌 UNIQUE HISTORY: ${wp.summary}`, imp: true });
    }
    const session = new GameSession(state, rng);
    session.fervorVariantId = variant.id;
    session.solarVariantId = solar.id;
    session.beginTurn();
    if (ruleOn(state, "equalStartMode")) { const t0 = Math.max(...state.blocs.map((b) => b.tech)); for (const b of state.blocs) b.tech = t0; }
    session.selectedId = getActingColony(state)?.id ?? state.colonies[0]?.id ?? null;
    return session;
  }

  beginTurn(): void {
    startTurn(this.state, this.rng);
    const act = getActingColony(this.state);
    if (act) this.selectedId = act.id;
  }

  getActing(): Colony | null { return getActingColony(this.state); }

  /** 0.14.0 Needs tree for a colony (read-only). */
  needsTree(id: string): TreeNode[] | null {
    const c = this.state.colonies.find((x) => x.id === id);
    return c ? needsTree(c, !!this.state.rules && ruleOn(this.state, "needsTreeVisuals")) : null;
  }

  /** 0.14.0 Supplier cards; move keys only when `id` is the acting colony. */
  suppliers(id: string, node: NodeType | null): Supplier[] {
    const c = this.state.colonies.find((x) => x.id === id);
    if (!c) return [];
    return listSuppliers(this.state, c, node, getActingColony(this.state)?.id === id);
  }

  select(id: string): void {
    if (this.state.colonies.some((c) => c.id === id)) this.selectedId = id;
  }

  applyByKey(key: string): boolean {
    const move = parseMoveKey(this.state, key);
    if (!move) return false;
    const actor = this.getActing();
    if (!actor) return false;
    if (
      (move.kind === "start" || move.kind === "start-lend" || move.kind === "switch" || move.kind === "import-logistics") &&
      move.source.kind === "colony" &&
      !consentsExport(this.state, move.source.colony, actor, move.source.node)
    ) return false;
    this.pushUndo();
    const ok = applyMove(this.state, actor, move, this.rng);
    if (!ok) this.undoStack.pop();
    if (ok) {
      const next = this.getActing();
      if (next) this.selectedId = next.id;
    }
    return ok;
  }

  importByKey(key: string): boolean { return this.applyByKey(key); }

  private pushUndo(): void {
    this.undoStack.push({ state: structuredClone(this.state), selectedId: this.selectedId });
    if (this.undoStack.length > 40) this.undoStack.shift();
  }
  setPreferredOuterMoon(body: "Jupiter" | "Saturn", moon: string): boolean {
    if (!OUTER_MOONS[body].some((m) => m.name === moon)) return false;
    (this.state.preferredOuterMoon ??= {})[body] = moon;
    return true;
  }
    canUndo(): boolean { return this.undoStack.length > 0; }
  undo(): boolean {
    const prev = this.undoStack.pop();
    if (!prev) return false;
    this.state = prev.state;
    this.selectedId = prev.selectedId;
    return true;
  }

  pass(): boolean {
    this.pushUndo();
    const ok = passActingWithRng(this.state, this.rng);
    if (!ok) this.undoStack.pop();
    if (ok) {
      const next = this.getActing();
      if (next) this.selectedId = next.id;
    }
    return ok;
  }

  autoActOnce(): boolean {
    const actor = this.getActing();
    if (!actor) return false;
    this.pushUndo();
    autoAct(this.state, actor, this.rng);
    const next = this.getActing();
    if (next) this.selectedId = next.id;
    return true;
  }

  endTurn(): void {
    this.undoStack.length = 0;
    finishTurn(this.state, this.rng, true);
    this.beginTurn();
  }

  tryFound(): boolean { this.pushUndo(); const ok = tryFound(this.state, this.rng); if (!ok) this.undoStack.pop(); return ok; }
  foundingEligible(): boolean { return canFound(this.state); }

  renameColony(id: string, name: string): boolean {
    return renameColony(this.state, id, name);
  }
  renameCulture(colonyId: string, index: number, label: string): boolean {
    return renameCulture(this.state, colonyId, index, label);
  }
  renameIdeology(colonyId: string, index: number, label: string): boolean {
    return renameIdeology(this.state, colonyId, index, label);
  }
  renameIdeologyImported(colonyId: string, index: number, label: string): boolean {
    return renameIdeologyImported(this.state, colonyId, index, label);
  }

  setIndependenceThreshold(value: number): number {
    return setIndependenceThreshold(this.state, value);
  }

  getIndependenceThreshold(): number {
    return independenceThresholdOf(this.state);
  }

  simulateTurns(n: number): void {
    this.undoStack.length = 0;
    const turns = Math.max(0, Math.floor(n));
    if (turns <= 0) return;
    for (const c of sortedColonies(this.state)) {
      if (!c.acted) autoAct(this.state, c, this.rng);
    }
    finishTurn(this.state, this.rng, false);
    for (let i = 1; i < turns; i++) runTurn(this.state, this.rng);
    this.beginTurn();
    const act = this.getActing();
    if (act) this.selectedId = act.id;
  }

  snapshot(): UiSnapshot {
    const G = this.state;
    ensureColonyPlacements(G);
    const acting = getActingColony(G);
    const actingId = acting?.id ?? null;
    const allActed = G.colonies.length > 0 && G.colonies.every((c) => c.acted);
    const colonies = sortedColonies(G).map((c) => snapColony(G, c, actingId));
    const selected =
      colonies.find((c) => c.id === this.selectedId) ??
      colonies.find((c) => c.id === actingId) ??
      colonies[0] ?? null;
    const moveOptions: MoveOption[] = [];
    if (acting) {
      for (const m of listMoves(G, acting).slice(0, 48)) {
        moveOptions.push(buildMoveOption(G, acting, m));
      }
    }
    const eligible = G.blocs.filter((b) => canBlocFound(b))
      .sort((a, b) => b.tech - a.tech || a.name.localeCompare(b.name));
    const nextFounder = eligible[0];
    const foundingTaxHint = nextFounder
      ? `${nextFounder.name} would pay founding tax ${foundingTax(nextFounder)} tech (colonies=${nextFounder.colonies})`
      : null;
    const lead = leadingNation(G);
    const routes = snapRoutes(G);
    return {
      turn: G.turn, seed: G.seed, phase: allActed ? "Ready to end" : "Colony",
      actingId, actingName: acting?.name ?? null, selectedId: selected?.id ?? null,
      canFound: canFound(G), foundingTaxHint, allActed, bodyTF: { ...G.bodyTF },
      moreBodies: !!G.rules && ruleOn(G, "moreBodies"),
      bodyCaps: activeBodies(G).map((b) => {
        const cap = bodyColonyCap(G, b);
        return { body: b, count: bodyColonyCount(G, b), cap: Number.isFinite(cap) ? cap : null };
      }),
      blocs: G.blocs.map((b) => snapBloc(G, b)),
      independentGroups: snapIndependentGroups(G),
      colonies, selected, moveOptions,
      turnAnnouncements: G.turnAnnouncements.slice(), log: [...G.log].reverse(),
      leadingNationLabel: lead ? `${lead.label} (Nation RP ${lead.nationRp})` : null,
      independenceThreshold: independenceThresholdOf(G),
      clockTrip: G.rules ? ruleNum(G, "refugeeClockTrip") : 3,
      threatLevel: threatLevel(G),
      routes,
      bodyLivable: {
        Moon: (G.bodyTF.Moon || 0) >= 10,
        Mars: (G.bodyTF.Mars || 0) >= 10,
      },
      selectedHistory: selected ? colonyHistory(G, selected.id) : [],
      eventLog: !!G.rules && ruleOn(G, "eventLog"),
      floatingWindows: !!G.rules && ruleOn(G, "floatingWindows"),
      schematicSolarMap: !!G.rules && ruleOn(G, "schematicSolarMap"),
      smartColonyPlacement: !!G.rules && ruleOn(G, "smartColonyPlacement"),
      realisticMode: G.gameMode === "realistic",
      canUndo: this.undoStack.length > 0,
      colonyIconFix: !!G.rules && ruleOn(G, "colonyIconFix"),
      needsTreeVisuals: !!G.rules && ruleOn(G, "needsTreeVisuals"),
      equalStartMode: !!G.rules && ruleOn(G, "equalStartMode"),
      atmosphereTerraforming: !!G.rules && ruleOn(G, "atmosphereTerraforming"),
      terraformingTextures: !!G.rules && ruleOn(G, "terraformingTextures"),
      outerMoonTargets: !!G.rules && ruleOn(G, "outerMoonTargets"),
      preferredOuterMoon: { ...(G.preferredOuterMoon ?? {}) },
      rulesRandomizer: !!G.rules && ruleOn(G, "rulesRandomizer"),
      balancedStrainRebalance: !!G.rules && ruleOn(G, "balancedStrainRebalance"),
      worldProfile: G.worldProfile ?? null,
      nomadHordes: !!G.rules && ruleOn(G, "nomadHordes"),
      hordes: (G.hordes ?? [])
        .filter((h): h is typeof h & { state: "stirring" | "major" } => h.state === "stirring" || h.state === "major")
        .map((h) => ({ id: h.id, body: h.body, lat: h.lat, lon: h.lon, region: h.region, state: h.state, strength: Math.round(h.strength), name: h.name, culture: h.culture, ideology: h.ideology, color: h.color })),
      interBodyRoutes: snapInterBodyRoutes(G, routes),
      solarNationBodies: snapSolarNationBodies(G),
      lineageView: !!G.rules && ruleOn(G, "lineageView"), clusterGraph: !!G.rules && ruleOn(G, "clusterGraph"),
      events: G.events ?? [], timeline: G.timeline ?? [],
      blocFlags: Object.fromEntries(G.blocs.map((b) => [b.name, flagForEarth(b.name)])),
    };
  }
}

export function randomSeed(): number {
  return (Math.floor(Math.random() * 0xffffffff) >>> 0) || 1;
}

export type { TradeSource, PlayerMove, FervorParams };
export {
  DEFAULT_VARIANT_ID,
  FERVOR_VARIANTS,
  variantById,
  defaultVariant,
  variantKnobLine,
} from "./fervorVariants.js";
export { RULE_DEFS, defaultRules, legacyRules } from "./rules.js";
export type { RuleDef, Rules } from "./rules.js";
export type { FervorVariant } from "./fervorVariants.js";
export {
  DEFAULT_SOLAR_VARIANT_ID,
  SOLAR_BLOC_VARIANTS,
  solarVariantById,
  defaultSolarVariant,
  solarVariantKnobLine,
} from "./solarBlocVariants.js";
export type { SolarBlocVariant } from "./solarBlocVariants.js";

function foreignRulerName(G: GameState, c: Colony): string | undefined { return foreignRuler(G, c)?.who; }
