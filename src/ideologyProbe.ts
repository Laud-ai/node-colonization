/**
 * 0.23.0 ideology probe: 5 seeds × 120 turns. Prints pairwise distance,
 * rename rate, Off-Compass / Void shares. Target bands (from the proposal):
 * pairwise 40–110, renames/colony/100 turns 2–8, Off-Compass <15%, Void <3%.
 */
import { mulberry32 } from "./rng.js";
import { applyRules } from "./rules.js";
import { createGame, runTurn } from "./engine.js";
import { dist, nameIdeologyParts, voidMinOf } from "./ideology.js";
import type { GameState } from "./types.js";

const SEEDS = [7, 42, 99, 256, 1024];
const TURNS = 120;

function offCompassOrVoid(v: number[], G?: GameState): { off: boolean; voided: boolean } {
  const p = nameIdeologyParts(v, 0, G ? voidMinOf(G) : 6);
  return { off: p.prefix.startsWith("Off-Compass"), voided: p.prefix.startsWith("Void") };
}

function main(): void {
  const rows: string[] = [];
  let sumDist = 0, nDist = 0, sumRenames = 0, nCol = 0, nOff = 0, nVoid = 0, nNames = 0;
  for (const seed of SEEDS) {
    const rng = mulberry32(seed);
    const G = createGame(seed, rng);
    applyRules(G, process.env.RULES ? JSON.parse(process.env.RULES) : {});
    const lastName = new Map<string, string>();
    let renames = 0;
    for (let t = 0; t < TURNS; t++) {
      runTurn(G, rng);
      for (const c of G.colonies) {
        const n = c.ideoName ?? c.ideology[0] ?? "";
        const prev = lastName.get(c.id);
        if (prev !== undefined && prev !== n) renames++;
        lastName.set(c.id, n);
      }
    }
    const withVec = G.colonies.filter((c) => c.ideo);
    for (let i = 0; i < withVec.length; i++) {
      for (let j = i + 1; j < withVec.length; j++) {
        sumDist += dist(withVec[i]!.ideo!, withVec[j]!.ideo!);
        nDist++;
      }
    }
    for (const c of withVec) {
      const { off, voided } = offCompassOrVoid(c.ideo!, G);
      if (off) nOff++;
      if (voided) nVoid++;
      nNames++;
    }
    sumRenames += renames;
    nCol += withVec.length;
    const per100 = withVec.length ? (renames / withVec.length) * (100 / TURNS) : 0;
    const line = `seed ${seed}: colonies=${withVec.length} renames=${renames} per100=${per100.toFixed(2)}`;
    rows.push(line);
    console.log(line);
  }
  const meanD = nDist ? sumDist / nDist : 0;
  const per100 = nCol ? (sumRenames / nCol) * (100 / TURNS) : 0;
  const offPct = nNames ? (100 * nOff) / nNames : 0;
  const voidPct = nNames ? (100 * nVoid) / nNames : 0;
  const summary = [
    `pairwise mean distance: ${meanD.toFixed(1)} (target 40–110) ${meanD >= 40 && meanD <= 110 ? "OK" : "OUT"}`,
    `renames / colony / 100 turns: ${per100.toFixed(2)} (target 2–8) ${per100 >= 2 && per100 <= 8 ? "OK" : "OUT"}`,
    `Off-Compass: ${offPct.toFixed(1)}% (target <15%) ${offPct < 15 ? "OK" : "OUT"}`,
    `Void: ${voidPct.toFixed(1)}% (target <3%) ${voidPct < 3 ? "OK" : "OUT"}`,
  ];
  for (const s of summary) console.log(s);
}

main();
