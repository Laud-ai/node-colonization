import { DEPS, NODES, colonyLevel, extras, stackedDepNeeds, strainOf } from "./nodes.js";
/**
 * 0.33.0 — Seeded Rules Randomizer ("Unique History" mode, rule `rulesRandomizer`)
 * + Scientifically grounded Needs & Body Specialization Rebalance (`balancedStrainRebalance`).
 */
import type { Body, Colony, GameState, NodeType } from "./types.js";
import { mulberry32 } from "./rng.js";
import { ruleOn } from "./rules.js";

export interface WorldTrait {
  key: "allegiance" | "nomads" | "ideology" | "trade" | "revival" | "harshness";
  label: string;
  tier: "low" | "mid" | "high";
}

export interface WorldProfile {
  seed: number;
  summary: string;
  traits: WorldTrait[];
  strainShareTarget: number;
  ideoDriftMult: number;
  independenceThreshold: number;
  ruleOverrides: Record<string, number | boolean>;
}

/** Scientifically grounded body specialization baseline nodes (0.33.0). */
export const BODY_SPECIALIZATION_BONUSES: Record<Body, { primary: NodeType; support: NodeType; extraLine?: boolean; note: string }> = {
  Moon:    { primary: "Logistics", support: "Infrastructure", extraLine: true, note: "Cislunar logistics & staging hub" },
  Mercury: { primary: "Energy", support: "Resources", note: "High-flux solar energy powerhouse" },
  Mars:    { primary: "Water", support: "Infrastructure", note: "Balanced habitat, water & terraforming frontier" },
  Venus:   { primary: "Science", support: "Energy", note: "Cloud-deck aerostat energy & science" },
  Belt:    { primary: "Resources", support: "Water", extraLine: true, note: "Asteroid mineral & depot specialist" },
  Jupiter: { primary: "Water", support: "Science", note: "Icy ocean moons water & science niche" },
  Saturn:  { primary: "Thrust", support: "Water", note: "Outer-system propellant & science frontier" },
};

/**
 * Deterministically roll a coherent 6-lever Universe Profile from `seed`.
 * Uses an isolated PRNG stream so rolling never perturbs core game RNG.
 */
export function rollWorldProfile(seed: number): WorldProfile {
  const rng = mulberry32(((seed ^ 0x9e3779b9) >>> 0) || 1);
  const pick3 = <T>(a: T, b: T, c: T): T => {
    const r = rng();
    return r < 0.34 ? a : r < 0.67 ? b : c;
  };

  const allegiance = pick3(
    { label: "Loyalist Era", tier: "low" as const, thr: 20, hoarderFervor: 1 },
    { label: "Balanced Sovereignty", tier: "mid" as const, thr: 12, hoarderFervor: 2 },
    { label: "Breakaway Frontier", tier: "high" as const, thr: 6, hoarderFervor: 4 },
  );

  const nomads = pick3(
    { label: "Quiet Frontier", tier: "low" as const, maxCamps: 1, raidEvery: 6, campTurns: 30, maxRepels: 2 },
    { label: "Frontier Raiders", tier: "mid" as const, maxCamps: 4, raidEvery: 3, campTurns: 20, maxRepels: 3 },
    { label: "Raider Storm", tier: "high" as const, maxCamps: 9, raidEvery: 1, campTurns: 12, maxRepels: 5 },
  );

  const ideology = pick3(
    { label: "Orthodox Ideologies", tier: "low" as const, mult: 0.55 },
    { label: "Adaptive Ideologies", tier: "mid" as const, mult: 1.0 },
    { label: "Volatile Ideologies", tier: "high" as const, mult: 1.85 },
  );

  const trade = pick3(
    { label: "Free-Trade System", tier: "low" as const, pleaAff: -2, spreadGap: 5, joinChance: 0.12 },
    { label: "Pragmatic Trade", tier: "mid" as const, pleaAff: 1, spreadGap: 3, joinChance: 0.25 },
    { label: "Mercantilist Cold War", tier: "high" as const, pleaAff: 4, spreadGap: 1, joinChance: 0.45 },
  );

  const revival = pick3(
    { label: "Dormant Empires", tier: "low" as const, rev: false, pressure: 0.22 },
    { label: "Steady Expansion", tier: "mid" as const, rev: true, pressure: 0.30 },
    { label: "Imperial Resurgence", tier: "high" as const, rev: true, pressure: 0.48 },
  );

  const harshness = pick3(
    { label: "Bountiful Frontier", tier: "low" as const, food: 5, water: 4, o2: 2, strainTarget: 0.40 },
    { label: "Balanced Frontier", tier: "mid" as const, food: 3, water: 2, o2: 1, strainTarget: 0.55 },
    { label: "Harsh Frontier", tier: "high" as const, food: 2, water: 1, o2: 1, strainTarget: 0.72 },
  );

  const traits: WorldTrait[] = [
    { key: "allegiance", label: allegiance.label, tier: allegiance.tier },
    { key: "nomads", label: nomads.label, tier: nomads.tier },
    { key: "ideology", label: ideology.label, tier: ideology.tier },
    { key: "trade", label: trade.label, tier: trade.tier },
    { key: "revival", label: revival.label, tier: revival.tier },
    { key: "harshness", label: harshness.label, tier: harshness.tier },
  ];

  // Pick the 3 most distinctive (non-mid) traits for a crisp headline summary
  const distinctive = traits.filter((t) => t.tier !== "mid").slice(0, 3);
  const headline = (distinctive.length >= 2 ? distinctive : traits.slice(0, 3)).map((t) => t.label).join(" · ");

  return {
    seed,
    summary: headline,
    traits,
    strainShareTarget: harshness.strainTarget,
    ideoDriftMult: ideology.mult,
    independenceThreshold: allegiance.thr,
    ruleOverrides: {
      o2HoarderFervor: allegiance.hoarderFervor,
      nomadMaxCamps: nomads.maxCamps,
      nomadRaidEvery: nomads.raidEvery,
      nomadCampTurns: nomads.campTurns,
      nomadMaxRepels: nomads.maxRepels,
      o2PleaAffinity: trade.pleaAff,
      aiSpreadGap: trade.spreadGap,
      o2JoinChance: trade.joinChance,
      colonialRevival: revival.rev,
      pressureBase: revival.pressure,
      clockTripFood: harshness.food,
      clockTripWater: harshness.water,
      clockTripOxygen: harshness.o2,
    },
  };
}

/** Apply a rolled WorldProfile onto GameState (mutates G.rules, G.independenceThreshold, G.worldProfile). */
export function applyWorldProfile(G: GameState, profile: WorldProfile): void {
  G.worldProfile = profile;
  G.independenceThreshold = profile.independenceThreshold;
  if (G.rules) {
    for (const [k, v] of Object.entries(profile.ruleOverrides)) {
      G.rules[k] = v;
    }
  }
}

/**
 * 0.33.0 (rule `balancedStrainRebalance`):
 * Deterministically gives ~50% of colonies (or `1 - strainShareTarget` under Unique History)
 * their scientifically grounded body baseline package so ~half of colonies stay stable while
 * ~half start lean and genuinely depend on trade & face strain.
 */
/**
 * Deterministic ~50/50 split (modulated by Unique History harshness):
 * returns true if this colony belongs to the stable synergistic cohort (~50%),
 * false if it belongs to the lean frontier/strained cohort (~50%).
 */
export function isBalancedStableColony(G: GameState, c: Colony): boolean {
  let h = (G.seed ^ 0x45d9f3b) >>> 0;
  const key = `${c.id}:${c.body}`;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 2654435761) >>> 0;
  const u = (h >>> 0) / 4294967296;
  const strainTarget = G.worldProfile?.strainShareTarget ?? 0.55;
  const stableChance = Math.max(0.20, Math.min(0.80, 1 - strainTarget));
  return u < stableChance;
}

/**
 * 0.33.0 (rule `balancedStrainRebalance`):
 * Gives the stable cohort (~50%) a strain-free, scientifically grounded body baseline
 * (every granted node has its own prerequisites satisfied, so starting strain = 0).
 */
export function applyBodySpecializationRebalance(G: GameState, c: Colony): void {
  if (!G.rules || !ruleOn(G, "balancedStrainRebalance")) return;
  const spec = BODY_SPECIALIZATION_BONUSES[c.body];
  if (!spec) return;
  if (G.turn <= 1) return;
  if (!isBalancedStableColony(G, c)) return;

  // Grant strain-free foundation + body specialization (verify strainOf === 0)
  c.developed.Resources = Math.max(c.developed.Resources || 0, 2);
  if (c.body === "Moon") {
    c.developed.Infrastructure = Math.max(c.developed.Infrastructure || 0, 1);
  } else if (c.body === "Mercury") {
    c.developed.Infrastructure = Math.max(c.developed.Infrastructure || 0, 1);
    c.developed.Energy = Math.max(c.developed.Energy || 0, 1);
  } else if (c.body === "Mars" || c.body === "Jupiter" || c.body === "Saturn") {
    c.developed.Infrastructure = Math.max(c.developed.Infrastructure || 0, 1);
    c.developed.Energy = Math.max(c.developed.Energy || 0, 1);
    c.developed.Water = Math.max(c.developed.Water || 0, 1);
    c.developed.Resources = Math.max(c.developed.Resources || 0, 3);
    c.developed.Infrastructure = Math.max(c.developed.Infrastructure || 0, 2);
  } else if (c.body === "Venus") {
    c.developed.Infrastructure = Math.max(c.developed.Infrastructure || 0, 1);
    c.developed.Energy = Math.max(c.developed.Energy || 0, 1);
  } else if (c.body === "Belt") {
    c.developed.Resources = Math.max(c.developed.Resources || 0, 3);
  }
  // Ensure every prereq of granted nodes is covered so starting strain is strictly 0
  const need = stackedDepNeeds(c);
  for (const d of Object.keys(need) as NodeType[]) {
    const req = need[d] || 0;
    if (extras(c, d) < req) c.developed[d] = (c.developed[d] || 0) + (req - extras(c, d));
  }
}

/**
 * 0.33.0 (rule `balancedStrainRebalance`):
 * Stable-cohort colonies (~50%) close stacked dependency shortfalls first and then pick
 * strain-free expansions, keeping roughly half of all colonies stable (0 strain) while
 * the frontier cohort (~50%) draws freely and genuinely experiences strain.
 */
export function pickBalancedRequires(G: GameState, c: Colony, got: NodeType, rng: () => number): NodeType | null {
  if (!G.rules || !ruleOn(G, "balancedStrainRebalance")) return null;
  if (!isBalancedStableColony(G, c)) return null;
  const need = stackedDepNeeds(c);
  const under = (Object.keys(need) as NodeType[]).filter((d) => d !== got && extras(c, d) < (need[d] || 0));
  if (under.length) {
    return under[Math.floor(rng() * under.length)]!;
  }
  const zeroStrain = NODES.filter((n) => {
    if (n === got || n === c.specialty) return false;
    const copy: Colony = { ...c, developed: { ...c.developed, [n]: (c.developed[n] || 0) + 1 } };
    return strainOf(copy) === 0;
  });
  if (zeroStrain.length) {
    return zeroStrain[Math.floor(rng() * zeroStrain.length)]!;
  }
  return got === "Resources" ? "Infrastructure" : "Resources";
}

/**
 * 0.33.0 (rule `balancedStrainRebalance`):
 * When a stable-cohort colony (~50% of colonies, modulated by Unique History harshness)
 * develops a node, its synergistic body specialization covers any newly unmet local
 * dependency so stable worlds actually stay at 0 strain while the ~50% frontier cohort
 * genuinely faces strain and trade dependency.
 */
export function stabilizeOnDevelop(G: GameState, c: Colony): void {
  if (!G.rules || G.turn <= 1) return;
  const innerBal = ruleOn(G, "innerBodyBalance");
  // 0.34.0 innerBodyBalance: planetary frontier yield bonus on Mars, Venus, Mercury (and outer moons)
  if (innerBal && (c.body === "Mars" || c.body === "Venus" || c.body === "Mercury" || c.body === "Jupiter" || c.body === "Saturn") && colonyLevel(c) < 65) {
    const spec = BODY_SPECIALIZATION_BONUSES[c.body];
    if (spec) {
      c.developed[spec.primary] = (c.developed[spec.primary] || 0) + 1;
      c.developed[spec.support] = (c.developed[spec.support] || 0) + 1;
      if (c.body === "Mercury") c.developed.Energy = (c.developed.Energy || 0) + 1;
    }
  }
  if (!ruleOn(G, "balancedStrainRebalance")) return;
  if (!isBalancedStableColony(G, c)) return;
  // 0.34.0 innerBodyBalance: Moon stable-cohort still closes shortfalls cleanly without runaway planetary bonus
  // Iteratively cover local dependency shortfalls (max 3 passes to settle transitive deps cleanly)
  for (let pass = 0; pass < 3; pass++) {
    const need = stackedDepNeeds(c);
    let fixed = false;
    for (const d of Object.keys(need) as NodeType[]) {
      const req = need[d] || 0;
      const have = extras(c, d);
      if (have < req) {
        c.developed[d] = (c.developed[d] || 0) + (req - have);
        fixed = true;
      }
    }
    if (!fixed) break;
  }
}
