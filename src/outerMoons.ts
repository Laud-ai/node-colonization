/**
 * 0.32.0 — NASA equirectangular texture routing, progressive terraforming stages (Mars/Venus/Mercury),
 * and uninhabitable Gas Giants (Jupiter & Saturn) with 4+4 selectable top moons.
 */
import type { Body, Colony, GameState, NodeType } from "./types.js";
import { ruleOn } from "./rules.js";

export interface OuterMoonSpec {
  name: string;
  parent: "Jupiter" | "Saturn";
  subtitle: string;
  niche: readonly NodeType[];
  demonym: string;
}

export const OUTER_MOONS: Record<"Jupiter" | "Saturn", readonly OuterMoonSpec[]> = {
  Jupiter: [
    { name: "Europa", parent: "Jupiter", subtitle: "Subsurface Ocean · Water/Science", niche: ["Water", "Science"], demonym: "Europan" },
    { name: "Ganymede", parent: "Jupiter", subtitle: "Magnetosphere · Habitat/Logistics", niche: ["Population", "Logistics"], demonym: "Ganymedean" },
    { name: "Callisto", parent: "Jupiter", subtitle: "Low-Radiation · Resources/Logistics", niche: ["Resources", "Logistics"], demonym: "Callistoan" },
    { name: "Io", parent: "Jupiter", subtitle: "Volcanic Tidal · Energy/Resources", niche: ["Energy", "Resources"], demonym: "Ionian" },
  ],
  Saturn: [
    { name: "Titan", parent: "Saturn", subtitle: "Dense Atmosphere · Science/Habitat", niche: ["Science", "Population"], demonym: "Titanian" },
    { name: "Enceladus", parent: "Saturn", subtitle: "Cryo-Plumes · Water/Science", niche: ["Water", "Science"], demonym: "Enceladean" },
    { name: "Rhea", parent: "Saturn", subtitle: "Icy Highlands · Resources/Logistics", niche: ["Resources", "Logistics"], demonym: "Rhean" },
    { name: "Iapetus", parent: "Saturn", subtitle: "Equatorial Ridge · Energy/Science", niche: ["Energy", "Science"], demonym: "Iapetian" },
  ],
};

export const TERRAFORM_TEXTURE_BODIES: readonly Body[] = ["Mars", "Venus", "Mercury"];

/**
 * Terraforming visual stage (0..3) from normalized progress `frac` in [0, 1].
 * Only Mars, Venus, and Mercury advance; Moon and airless bodies stay at stage 0.
 */
export function terraformingStageFromFraction(body: Body, frac: number, enabled = true): 0 | 1 | 2 | 3 {
  if (!enabled || !TERRAFORM_TEXTURE_BODIES.includes(body)) return 0;
  const f = Math.max(0, Math.min(1, frac));
  if (f < 0.25) return 0;
  if (f < 0.55) return 1;
  if (f < 0.85) return 2;
  return 3;
}

/**
 * Terraforming visual stage (0..3) from raw `bodyTF` (where TF_LIVABLE = 10 -> 1.0).
 */
export function terraformingStage(body: Body, bodyTF: number, enabled = true): 0 | 1 | 2 | 3 {
  return terraformingStageFromFraction(body, bodyTF / 10, enabled);
}

/** Relative URL under `public/textures/` for a body & terraforming stage. */
export function texturePathForBody(body: Body, stage: 0 | 1 | 2 | 3 = 0): string | null {
  if (body === "Belt") return null;
  const key = body.toLowerCase();
  if (stage > 0 && TERRAFORM_TEXTURE_BODIES.includes(body)) {
    return `textures/${key}-tf${stage}.jpg`;
  }
  return `textures/${key}.jpg`;
}

/** True when `body` is a gas giant whose surface is uninhabitable (colonies target its moons). */
export function isGasGiantUninhabitable(G: GameState, body: Body): boolean {
  if (body !== "Jupiter" && body !== "Saturn") return false;
  return !G.rules || ruleOn(G, "outerMoonTargets");
}

export function isOuterMoonParent(body: Body): body is "Jupiter" | "Saturn" {
  return body === "Jupiter" || body === "Saturn";
}

export function outerMoonSpecOf(parent: "Jupiter" | "Saturn", moonName?: string): OuterMoonSpec | undefined {
  if (!moonName) return undefined;
  return OUTER_MOONS[parent].find((m) => m.name === moonName);
}

/**
 * Pick a top moon for a new Jupiter/Saturn colony:
 * - Honors explicit `preferredMoon` if valid for `parent`.
 * - Otherwise picks the best-fitting moon by specialty niche + spread across the 4 moons.
 */
export function pickOuterMoon(
  G: GameState,
  parent: "Jupiter" | "Saturn",
  specialty: NodeType,
  preferredMoon?: string,
): string {
  const specs = OUTER_MOONS[parent];
  if (preferredMoon && specs.some((m) => m.name === preferredMoon)) return preferredMoon;

  const counts = new Map<string, number>();
  for (const c of G.colonies) {
    if (c.body === parent && c.targetMoon) counts.set(c.targetMoon, (counts.get(c.targetMoon) || 0) + 1);
  }

  let best = specs[0]!.name;
  let bestScore = -Infinity;
  for (let i = 0; i < specs.length; i++) {
    const m = specs[i]!;
    const nicheScore = m.niche.includes(specialty) ? 3.0 : 0.0;
    const spreadScore = -(counts.get(m.name) || 0) * 1.1;
    // Tiny deterministic tiebreak from seed + existing colony count
    const tie = (((G.seed + G.colonies.length * 17 + i * 31) >>> 0) % 100) / 1000;
    const score = nicheScore + spreadScore + tie;
    if (score > bestScore) {
      bestScore = score;
      best = m.name;
    }
  }
  return best;
}

/** Ensure every existing Jupiter/Saturn colony has a `targetMoon` when `outerMoonTargets` is on. */
export function ensureOuterMoons(G: GameState): void {
  if (G.rules && !ruleOn(G, "outerMoonTargets")) return;
  for (const c of G.colonies) {
    if (isOuterMoonParent(c.body) && !c.targetMoon) {
      c.targetMoon = pickOuterMoon(G, c.body, c.specialty, G.preferredOuterMoon?.[c.body]);
    }
  }
}

export function colonyLocationLabel(c: Pick<Colony, "body" | "targetMoon">): string {
  return c.targetMoon ? `${c.targetMoon} (${c.body})` : c.body;
}

/** Relative URL under public/textures/ for an individual Jupiter/Saturn moon globe (0.34.0). */
export function moonTexturePath(moonName: string): string {
  return `textures/${moonName.toLowerCase()}.jpg`;
}
