/**
 * 0.29.0 — Smart Colony Placement (rule `smartColonyPlacement`; off = 0.28.0 SiteBook).
 * Pure, deterministic geographic/orbital placement across all 7 bodies:
 *   1. Specialty–biome affinity (Water→ice, Energy→high solar/terminator, Science→farside/icy moons, etc.)
 *   2. Friendly faction / alliance / Solar Nation territorial clustering
 *   3. Rival bloc separation
 *   4. Minimum angular separation (anti-overlap) with graceful relaxation on dense bodies
 */
import type { Body, Colony, GameState, NodeType } from "./types.js";
import { ruleOn } from "./rules.js";

export type BiomeTag =
  | "ice"
  | "mining"
  | "solar"
  | "science"
  | "hub"
  | "habitat"
  | "exotic";

export interface BodyRegion {
  region: string;
  biome: string;
  tags: BiomeTag[];
  latMin: number;
  latMax: number;
  lonMin: number;
  lonMax: number;
  /** Belt only: named asteroid matching BELT_ROCKS. */
  rock?: string;
}

export const BODY_REGIONS: Record<Body, BodyRegion[]> = {
  Moon: [
    { region: "Shackleton Ridge", biome: "South Pole Ice", tags: ["ice", "solar"], latMin: -87, latMax: -74, lonMin: -45, lonMax: 45 },
    { region: "Malapert Peak", biome: "South Pole Ice", tags: ["ice", "hub"], latMin: -85, latMax: -70, lonMin: 45, lonMax: 150 },
    { region: "Cabeus Basin", biome: "Polar Ice Crater", tags: ["ice", "mining"], latMin: -86, latMax: -72, lonMin: -150, lonMax: -45 },
    { region: "Peary Rim", biome: "North Pole Ice", tags: ["ice", "solar"], latMin: 72, latMax: 87, lonMin: -90, lonMax: 90 },
    { region: "Mare Tranquillitatis", biome: "Nearside Maria", tags: ["hub", "mining"], latMin: -15, latMax: 20, lonMin: 10, lonMax: 50 },
    { region: "Oceanus Procellarum", biome: "Nearside Maria", tags: ["mining", "hub"], latMin: -20, latMax: 35, lonMin: -70, lonMax: -15 },
    { region: "Mare Imbrium", biome: "Basalt Plains", tags: ["hub", "habitat"], latMin: 18, latMax: 45, lonMin: -40, lonMax: 5 },
    { region: "Korolev Basin", biome: "Farside Highlands", tags: ["science", "exotic"], latMin: -20, latMax: 15, lonMin: -175, lonMax: -120 },
    { region: "Tsiolkovskiy Crater", biome: "Farside Radio-Quiet", tags: ["science", "mining"], latMin: -35, latMax: -5, lonMin: 105, lonMax: 155 },
    { region: "South Pole–Aitken", biome: "Ancient Impact Basin", tags: ["science", "mining"], latMin: -62, latMax: -32, lonMin: 145, lonMax: -140 },
  ],
  Mars: [
    { region: "Arcadia Planitia", biome: "Mid-Lat Ice Sheet", tags: ["ice", "habitat"], latMin: 35, latMax: 58, lonMin: -175, lonMax: -125 },
    { region: "Utopia Planitia", biome: "Subsurface Glacier", tags: ["ice", "mining"], latMin: 32, latMax: 56, lonMin: 80, lonMax: 140 },
    { region: "Korolev Ice Cap", biome: "North Polar Ice", tags: ["ice", "science"], latMin: 60, latMax: 80, lonMin: -170, lonMax: -100 },
    { region: "Valles Marineris", biome: "Sheltered Canyon", tags: ["habitat", "hub"], latMin: -20, latMax: -2, lonMin: -95, lonMax: -40 },
    { region: "Hellas Planitia", biome: "Deep Pressurized Basin", tags: ["habitat", "mining"], latMin: -52, latMax: -28, lonMin: 45, lonMax: 95 },
    { region: "Tharsis Rise", biome: "Equatorial Launch Hub", tags: ["solar", "hub"], latMin: -18, latMax: 22, lonMin: -135, lonMax: -90 },
    { region: "Jezero Delta", biome: "Ancient Lakebed", tags: ["science", "hub"], latMin: 8, latMax: 28, lonMin: 55, lonMax: 95 },
    { region: "Elysium Mons", biome: "Volcanic Solar Plateau", tags: ["solar", "mining"], latMin: 10, latMax: 35, lonMin: 130, lonMax: 170 },
    { region: "Chryse Planitia", biome: "Equatorial Lowlands", tags: ["hub", "habitat"], latMin: 12, latMax: 34, lonMin: -55, lonMax: -15 },
  ],
  Venus: [
    { region: "Aphrodite Cloud Deck", biome: "Equatorial Aerostat", tags: ["solar", "hub"], latMin: -18, latMax: 18, lonMin: 60, lonMax: 165 },
    { region: "Beta Regio Drift", biome: "Equatorial Solar Band", tags: ["solar", "science"], latMin: -15, latMax: 25, lonMin: -110, lonMax: -45 },
    { region: "Ishtar Upper Deck", biome: "High-Lat Temperate Cloud", tags: ["habitat", "science"], latMin: 30, latMax: 58, lonMin: -30, lonMax: 65 },
    { region: "Maxwell Cloud Ridge", biome: "Cloud Research Station", tags: ["science", "exotic"], latMin: 38, latMax: 64, lonMin: -10, lonMax: 45 },
    { region: "Lavinia Aerostat Belt", biome: "Southern Cloud Current", tags: ["habitat", "hub"], latMin: -52, latMax: -22, lonMin: -60, lonMax: 30 },
    { region: "Atalanta Cloud Gyre", biome: "Atmospheric Harvester", tags: ["ice", "mining"], latMin: 25, latMax: 52, lonMin: 115, lonMax: 178 },
  ],
  Mercury: [
    { region: "Prokofiev Pole", biome: "Shadowed Polar Ice", tags: ["ice", "habitat"], latMin: 72, latMax: 88, lonMin: -90, lonMax: 90 },
    { region: "Chao Meng-Fu Crater", biome: "South Polar Ice", tags: ["ice", "science"], latMin: -88, latMax: -70, lonMin: -175, lonMax: -60 },
    { region: "Kandinsky Rim", biome: "Polar Thermal Shelter", tags: ["ice", "hub"], latMin: 68, latMax: 86, lonMin: 90, lonMax: 180 },
    { region: "Caloris Rim", biome: "Terminator Solar Belt", tags: ["solar", "mining"], latMin: 12, latMax: 44, lonMin: -175, lonMax: -115 },
    { region: "Sobkou Terminator", biome: "High-Flux Solar Strip", tags: ["solar", "hub"], latMin: -25, latMax: 25, lonMin: -145, lonMax: -85 },
    { region: "Tolstoj Basin", biome: "Iron-Rich Regolith", tags: ["mining", "solar"], latMin: -30, latMax: 10, lonMin: -178, lonMax: -135 },
    { region: "Rachmaninoff Basin", biome: "Deep Metallic Plain", tags: ["mining", "science"], latMin: 15, latMax: 42, lonMin: 35, lonMax: 85 },
    { region: "Borealis Planitia", biome: "Northern Solar Plains", tags: ["solar", "science"], latMin: 35, latMax: 65, lonMin: -65, lonMax: 25 },
  ],
  Belt: [
    { region: "Ceres — Occator", biome: "Icy Dwarf Ocean", tags: ["ice", "habitat"], latMin: -45, latMax: 45, lonMin: -180, lonMax: 180, rock: "Ceres" },
    { region: "Vesta — Rheasilvia", biome: "Basaltic Protoplanet", tags: ["mining", "hub"], latMin: -50, latMax: 50, lonMin: -180, lonMax: 180, rock: "Vesta" },
    { region: "16 Psyche", biome: "Metallic Iron Core", tags: ["mining", "solar"], latMin: -45, latMax: 45, lonMin: -180, lonMax: 180, rock: "Psyche" },
    { region: "2 Pallas", biome: "Inclined Science Rock", tags: ["science", "exotic"], latMin: -45, latMax: 45, lonMin: -180, lonMax: 180, rock: "Pallas" },
    { region: "10 Hygiea", biome: "Carbonaceous Water Body", tags: ["ice", "mining"], latMin: -45, latMax: 45, lonMin: -180, lonMax: 180, rock: "Hygiea" },
    { region: "3 Juno", biome: "Stony Foundry Rock", tags: ["mining", "hub"], latMin: -45, latMax: 45, lonMin: -180, lonMax: 180, rock: "Juno" },
    { region: "433 Eros", biome: "Inner Belt Logistics", tags: ["hub", "solar"], latMin: -45, latMax: 45, lonMin: -180, lonMax: 180, rock: "Eros" },
  ],
  Jupiter: [
    { region: "Europa Orbit", biome: "Subsurface Icy Ocean", tags: ["ice", "science"], latMin: -28, latMax: 28, lonMin: -150, lonMax: -70 },
    { region: "Ganymede", biome: "Magnetosphere Hub", tags: ["hub", "habitat"], latMin: -32, latMax: 32, lonMin: -55, lonMax: 35 },
    { region: "Callisto", biome: "Low-Radiation Ice Frontier", tags: ["ice", "habitat"], latMin: 20, latMax: 58, lonMin: 55, lonMax: 155 },
    { region: "Io Torus", biome: "Volcanic Flux & Mining", tags: ["solar", "mining"], latMin: -40, latMax: -8, lonMin: 40, lonMax: 135 },
    { region: "Amalthea Drift", biome: "Inner Jovian Science", tags: ["science", "exotic"], latMin: -55, latMax: -22, lonMin: -175, lonMax: -95 },
  ],
  Saturn: [
    { region: "Titan", biome: "Dense Atmosphere Hub", tags: ["hub", "habitat"], latMin: -28, latMax: 28, lonMin: -95, lonMax: -10 },
    { region: "Enceladus", biome: "Cryovolcanic Water Plumes", tags: ["ice", "science"], latMin: -55, latMax: -15, lonMin: 20, lonMax: 115 },
    { region: "Rhea", biome: "Icy Outer Relay", tags: ["ice", "hub"], latMin: 15, latMax: 52, lonMin: 95, lonMax: 175 },
    { region: "Iapetus", biome: "Equatorial Ridge Observatory", tags: ["science", "exotic"], latMin: -15, latMax: 35, lonMin: -175, lonMax: -105 },
    { region: "Dione–Tethys Arc", biome: "Ring-Edge Mining", tags: ["mining", "solar"], latMin: 22, latMax: 58, lonMin: -65, lonMax: 25 },
  ],
};

/** Primary and secondary biome tags preferred by each colony specialty. */
export const SPECIALTY_BIOMES: Record<NodeType, { primary: BiomeTag[]; secondary: BiomeTag[] }> = {
  Water:        { primary: ["ice"], secondary: ["habitat"] },
  Resources:    { primary: ["mining"], secondary: ["ice", "hub"] },
  Energy:       { primary: ["solar"], secondary: ["mining"] },
  Science:      { primary: ["science", "exotic"], secondary: ["ice"] },
  Logistics:    { primary: ["hub"], secondary: ["solar", "habitat"] },
  Production:   { primary: ["mining", "hub"], secondary: ["solar"] },
  Population:   { primary: ["habitat"], secondary: ["ice", "hub"] },
  Food:         { primary: ["habitat", "ice"], secondary: ["solar"] },
  Oxygen:       { primary: ["ice", "habitat"], secondary: ["hub"] },
  Thrust:       { primary: ["hub", "solar"], secondary: ["mining"] },
  Projects:     { primary: ["hub", "science"], secondary: ["mining"] },
  Stability:    { primary: ["habitat", "hub"], secondary: ["science"] },
  Military:     { primary: ["hub", "mining"], secondary: ["exotic"] },
  Ideology:     { primary: ["habitat", "science"], secondary: ["hub"] },
  Subversion:   { primary: ["exotic", "hub"], secondary: ["science"] },
  Terraforming: { primary: ["ice", "habitat"], secondary: ["science"] },
  Infrastructure: { primary: ["hub", "mining"], secondary: ["habitat"] },
  Culture:      { primary: ["habitat", "science"], secondary: ["hub"] },
  Money:        { primary: ["hub", "mining"], secondary: ["solar"] },
};

function hash32(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

function unit(seed: number, body: string, id: string, k: number, salt: string): number {
  return hash32(`${seed}|${body}|${id}|${k}|${salt}`) / 4294967296;
}

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

export function angularDistanceDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const p1 = rad(lat1), p2 = rad(lat2), dl = rad(lon1 - lon2);
  const c = Math.sin(p1) * Math.sin(p2) + Math.cos(p1) * Math.cos(p2) * Math.cos(dl);
  return deg(Math.acos(Math.max(-1, Math.min(1, c))));
}

function sampleLon(u: number, lo: number, hi: number): number {
  if (lo <= hi) return lo + (hi - lo) * u;
  // Wraps across ±180°
  const span = (180 - lo) + (hi + 180);
  const raw = lo + span * u;
  return raw > 180 ? raw - 360 : raw;
}

function sampleLat(u: number, lo: number, hi: number): number {
  const a = Math.sin(rad(lo)), b = Math.sin(rad(hi));
  return deg(Math.asin(Math.max(-1, Math.min(1, a + (b - a) * u))));
}

export function biomeAffinityScore(specialty: NodeType, tags: BiomeTag[]): number {
  const pref = SPECIALTY_BIOMES[specialty];
  if (!pref) return 0;
  let score = 0;
  for (const t of tags) {
    if (pref.primary.includes(t)) score = Math.max(score, 3.8);
    else if (pref.secondary.includes(t)) score = Math.max(score, 1.6);
  }
  return score;
}

export function isSpecialtyBiomeMatch(specialty: NodeType, tags: BiomeTag[]): boolean {
  return biomeAffinityScore(specialty, tags) > 0;
}

function factionRelation(G: GameState, a: Colony, b: Colony): "friendly" | "rival" | "neutral" {
  // Same patron (Earth subject) or same Independent Solar Nation / liege network
  if (a.patron !== "Independent" && a.patron === b.patron) return "friendly";
  if (a.patron === "Independent" && b.patron === "Independent" && a.liegeId && a.liegeId === b.liegeId) return "friendly";
  const bA = G.blocs.find((x) => x.name === a.patron);
  const bB = G.blocs.find((x) => x.name === b.patron);
  if (bA && bB) {
    if (bA.alliance === bB.alliance && bA.alliance !== "Neutral") return "friendly";
    if (bA.alliance !== "Neutral" && bB.alliance !== "Neutral" && bA.alliance !== bB.alliance) return "rival";
  }
  // Independent vs Earth bloc: mild rival spacing
  if ((a.patron === "Independent") !== (b.patron === "Independent")) return "rival";
  return "neutral";
}

export interface SmartPlacement {
  lat: number;
  lon: number;
  rock?: string;
  region: string;
  biome: string;
}

export const SMART_MIN_SPACING_DEG = 14;
export const SMART_BELT_MIN_SPACING_DEG = 28;

/** Compute a deterministic, specialty- and faction-aware site for a single colony. */
export function computeSmartPlacement(G: GameState, c: Colony, placed: Colony[]): SmartPlacement {
  const regions = BODY_REGIONS[c.body];
  const peers = placed.filter((p) => p.id !== c.id && p.body === c.body && p.siteLat !== undefined && p.siteLon !== undefined);
  const hardSep = c.body === "Belt" ? SMART_BELT_MIN_SPACING_DEG : SMART_MIN_SPACING_DEG;
  const softSep = c.body === "Belt" ? 18 : 10;

  const CANDIDATES = 48;
  let bestStrict: { site: SmartPlacement; score: number } | null = null;
  let bestSoft: { site: SmartPlacement; score: number } | null = null;
  let bestFallback: { site: SmartPlacement; minD: number } | null = null;

  for (let k = 0; k < CANDIDATES; k++) {
    // Cycle evenly across all regions on the body so every biome is considered, plus seeded jitter
    const regIdx = (k + hash32(`${G.seed}|${c.body}|${c.id}|reg`)) % regions.length;
    const reg = regions[regIdx]!;
    const lat = sampleLat(unit(G.seed, c.body, c.id, k, "slat"), reg.latMin, reg.latMax);
    const lon = sampleLon(unit(G.seed, c.body, c.id, k, "slon"), reg.lonMin, reg.lonMax);
    const site: SmartPlacement = { lat, lon, rock: reg.rock, region: reg.region, biome: reg.biome };

    // Anti-overlap check against existing colonies on the same body (and same rock for Belt)
    const roomMode = !G.rules || ruleOn(G, "smartPlacementRoom");
    let minD = 180;
    let bestFriendBonus = 0;
    let minRivalD = 180;
    let hasRival = false;
    let minNomadD = 180;
    let hasNomad = false;
    for (const p of peers) {
      if (c.body === "Belt" && p.siteRock !== reg.rock) continue;
      const d = angularDistanceDeg(lat, lon, p.siteLat!, p.siteLon!);
      if (d < minD) minD = d;
      if (p.nomad && !c.nomad) {
        hasNomad = true;
        if (d < minNomadD) minNomadD = d;
      }
      const rel = factionRelation(G, c, p);
      if (rel === "friendly") {
        // Sweet spot around 18–38° creates recognizable regional clusters without crowding
        const z = (d - 24) / 20;
        const b = (roomMode ? 2.4 : 2.8) * Math.exp(-z * z);
        if (b > bestFriendBonus) bestFriendBonus = b;
      } else if (rel === "rival") {
        hasRival = true;
        if (d < minRivalD) minRivalD = d;
      }
    }

    // Score components
    const moonBonus = c.targetMoon && reg.region.toLowerCase().includes(c.targetMoon.toLowerCase()) ? 8.0 : 0;
        const bioScore = biomeAffinityScore(c.specialty, reg.tags);
    const roomScore = roomMode ? (peers.length ? 5.2 * Math.min(1, minD / 90) : 0) : 0;
    const rivalScore = hasRival
      ? (minRivalD < 32 ? -2.2 * (1 - minRivalD / 32) : (roomMode ? 2.0 : 1.8) * Math.min(1, minRivalD / 80))
      : 0;
    const nomadScore = roomMode && hasNomad
      ? (minNomadD < 70 ? -5.0 * (1 - minNomadD / 70) : 3.4 * Math.min(1, minNomadD / 130))
      : 0;
    const jitter = unit(G.seed, c.body, c.id, k, "sjit") * 0.15;
    const total = moonBonus + roomScore + bioScore + bestFriendBonus + rivalScore + nomadScore + jitter;

    if (minD >= hardSep) {
      if (!bestStrict || total > bestStrict.score) bestStrict = { site, score: total };
    } else if (minD >= softSep) {
      if (!bestSoft || total > bestSoft.score) bestSoft = { site, score: total };
    }
    if (!bestFallback || minD > bestFallback.minD) bestFallback = { site, minD };
  }

  return (bestStrict ?? bestSoft ?? bestFallback)!.site;
}

/**
 * Ensures every colony in `G.colonies` has a persisted smart placement when
 * `smartColonyPlacement` is enabled. Existing placements are never overwritten,
 * so coordinates stay stable across turns and snapshots.
 */
export function ensureColonyPlacements(G: GameState): void {
  if (!G.rules || !ruleOn(G, "smartColonyPlacement")) return;
  const placed: Colony[] = G.colonies.filter((c) => c.siteLat !== undefined && c.siteLon !== undefined);
  const missing = G.colonies
    .filter((c) => c.siteLat === undefined || c.siteLon === undefined)
    .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
  for (const c of missing) {
    const p = computeSmartPlacement(G, c, placed);
    c.siteLat = p.lat;
    c.siteLon = p.lon;
    c.siteRock = p.rock;
    c.siteRegion = p.region;
    c.siteBiome = p.biome;
    placed.push(c);
  }
}
