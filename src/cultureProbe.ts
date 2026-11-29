/**
 * 0.24.0 culture probe: 5 seeds × 120 turns.
 * Targets (proposal §3f, core slice): 3–8 named cultures per body; Belt/Mars farther from Earth than the Moon;
 * 0–3 ethnogeneses; Meyer C-bundle stays correlated in isolated colonies when cultureMeyerCorr is on.
 */
import { GameSession } from "./session.js";

const SEEDS = [7, 42, 99, 256, 1024];
const TURNS = 120;

function main(): void {
  const lines: string[] = [];
  let sumUnique = 0, sumEthno = 0, nMoon = 0, nMars = 0, nBelt = 0, dMoon = 0, dMars = 0, dBelt = 0;
  for (const seed of SEEDS) {
    const s = GameSession.create(seed, { rules: process.env.RULES ? JSON.parse(process.env.RULES) : {} });
    s.simulateTurns(TURNS);
    const byBody: Record<string, Set<string>> = { Moon: new Set(), Mars: new Set(), Belt: new Set() };
    let ethno = 0;
    for (const c of s.state.colonies) {
      if (!c.cultureVec) continue;
      (byBody[c.body] ?? (byBody[c.body] = new Set())).add(c.culture[0] ?? "?");
      if (c.cultureCoined) ethno++;
      const origin = c.cultureOrigin ?? s.state.blocs.find((b) => b.name === c.patron)?.cultureVec;
      if (origin) {
        let d = 0;
        for (let i = 0; i < 10; i++) { const x = (c.cultureVec[i] ?? 0) - (origin[i] ?? 0); d += x * x; }
        d = Math.sqrt(d);
        if (c.body === "Moon") { dMoon += d; nMoon++; }
        else if (c.body === "Mars") { dMars += d; nMars++; }
        else if (c.body === "Belt") { dBelt += d; nBelt++; }
      }
    }
    const uMoon = byBody.Moon.size, uMars = byBody.Mars.size, uBelt = byBody.Belt.size;
    sumUnique += uMoon + uMars + uBelt;
    sumEthno += ethno;
    const line = `seed ${seed}: Moon ${uMoon} names, Mars ${uMars}, Belt ${uBelt}, ethnogeneses=${ethno}, n=${s.state.colonies.length}`;
    lines.push(line);
    console.log(line);
  }
  const meanMoon = nMoon ? dMoon / nMoon : 0;
  const meanMars = nMars ? dMars / nMars : 0;
  const meanBelt = nBelt ? dBelt / nBelt : 0;
  console.log(`mean unique names across bodies / seed: ${(sumUnique / SEEDS.length).toFixed(1)}`);
  console.log(`ethnogeneses / seed: ${(sumEthno / SEEDS.length).toFixed(2)} (target 0–3)`);
  console.log(`mean |Δv| from own origin: Moon ${meanMoon.toFixed(1)}, Mars ${meanMars.toFixed(1)}, Belt ${meanBelt.toFixed(1)} (Belt/Mars should exceed Moon)`);
}

main();
