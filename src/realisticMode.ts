/**
 * 0.30.0 — Realistic Sim Mode (rule `realisticMode`, default `false` = Random mode).
 * Random mode keeps fully unbiased uniform draws (exact 0.29.0 parity).
 * Realistic mode gives each Earth bloc a domain-authentic starting/reroll node
 * profile and weights colony specialties & requirements by each body's real
 * physical niche and life-support / industrial dependency patterns.
 */
import type { Body, NodeType } from "./types.js";
import { pick, type Rng } from "./rng.js";

/** Domain-authentic Earth bloc excess node pools (all 14 blocs). */
export const REALISTIC_BLOC_PROFILES: Record<string, readonly NodeType[]> = {
  "United States":               ["Thrust", "Science", "Logistics", "Money"],
  "SpaceX":                      ["Thrust", "Logistics", "Science", "Resources"],
  "China":                       ["Production", "Resources", "Thrust", "Infrastructure"],
  "Corporate China":             ["Production", "Resources", "Logistics", "Money"],
  "European Union":              ["Science", "Energy", "Logistics", "Stability"],
  "Russian Federation":          ["Resources", "Thrust", "Production", "Energy"],
  "South Asian Commonwealth":    ["Science", "Logistics", "Energy", "Population"],
  "British Commonwealth":        ["Money", "Logistics", "Science", "Stability"],
  "East Asian Pacific Alliance": ["Production", "Science", "Energy", "Logistics"],
  "New Caliphate":               ["Energy", "Resources", "Money", "Logistics"],
  "Latin Federation":            ["Resources", "Water", "Food", "Population"],
  "African Union":               ["Resources", "Water", "Food", "Energy"],
  "Dominion of Indochina":       ["Logistics", "Production", "Food", "Population"],
  "United Nations":              ["Ideology", "Science", "Logistics", "Stability"],
};

/** Physical specialty niches for each solar-system body in Realistic Mode. */
export const REALISTIC_BODY_SPECIALTIES: Record<Body, readonly NodeType[]> = {
  Moon:    ["Water", "Resources", "Logistics", "Energy", "Science"],
  Mars:    ["Population", "Water", "Science", "Resources", "Food", "Terraforming"],
  Venus:   ["Energy", "Science", "Population", "Terraforming", "Production"],
  Mercury: ["Energy", "Resources", "Production", "Science"],
  Belt:    ["Resources", "Water", "Logistics", "Production", "Thrust"],
  Jupiter: ["Water", "Science", "Thrust", "Energy", "Resources"],
  Saturn:  ["Science", "Water", "Resources", "Thrust", "Logistics"],
};

const HABITAT_NEEDS: readonly NodeType[] = ["Water", "Energy", "Food", "Logistics", "Oxygen"];
const INDUSTRIAL_NEEDS: readonly NodeType[] = ["Energy", "Logistics", "Water", "Resources", "Production"];
const SCIENCE_NEEDS: readonly NodeType[] = ["Energy", "Logistics", "Science", "Water", "Resources"];
const UTILITY_NEEDS: readonly NodeType[] = ["Logistics", "Energy", "Resources", "Water", "Production"];

/** Realistic dependency pool for a colony given its specialty. */
export function realisticNeedsPool(specialty: NodeType): readonly NodeType[] {
  if (
    specialty === "Population" || specialty === "Food" || specialty === "Oxygen"
    || specialty === "Culture" || specialty === "Ideology" || specialty === "Stability"
    || specialty === "Terraforming"
  ) {
    return HABITAT_NEEDS;
  }
  if (
    specialty === "Resources" || specialty === "Production"
    || specialty === "Infrastructure" || specialty === "Projects" || specialty === "Military"
  ) {
    return INDUSTRIAL_NEEDS;
  }
  if (specialty === "Science" || specialty === "Thrust" || specialty === "Money" || specialty === "Subversion") {
    return SCIENCE_NEEDS;
  }
  return UTILITY_NEEDS;
}

export function realisticBlocExcessPool(name: string): readonly NodeType[] | undefined {
  return REALISTIC_BLOC_PROFILES[name];
}

/**
 * Roll a colony's `(specialty, requires)` in Realistic Mode:
 *   - `specialty` is drawn from the body's real physical niche.
 *   - `requires` is drawn from realistic life-support / industrial dependencies
 *     (biased toward `feedable` sibling nodes when available, never equal to specialty).
 */
export function rollRealisticSpecialtyRequires(
  rng: Rng,
  body: Body = "Moon",
  feedable?: readonly NodeType[],
): { specialty: NodeType; requires: NodeType } {
  const specPool = REALISTIC_BODY_SPECIALTIES[body] ?? REALISTIC_BODY_SPECIALTIES.Moon;
  const specialty = pick(rng, specPool);
  const depPool = realisticNeedsPool(specialty).filter((n) => n !== specialty);
  const feedableRealistic = feedable?.length
    ? depPool.filter((n) => feedable.includes(n))
    : [];
  const reqPool = feedableRealistic.length ? feedableRealistic : depPool;
  const requires = pick(rng, reqPool);
  return { specialty, requires };
}
