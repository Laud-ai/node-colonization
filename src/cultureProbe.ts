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
  const dyn = { assimStart: 0, majority: 0, creole: 0, dialect: 0, revival: 0, language: 0, religion: 0, mixedEver: 0, majTurns: [] as number[] };
  let sumUnique = 0, sumEthno = 0, nMoon = 0, nMars = 0, nBelt = 0, dMoon = 0, dMars = 0, dBelt = 0;
  for (const seed of SEEDS) {
    const s = GameSession.create(seed, { rules: process.env.RULES ? JSON.parse(process.env.RULES) : {} });
    s.simulateTurns(TURNS);
    // 0.24.1 culture dynamics events
    const evs = s.state.events ?? [];
    const startAt = new Map<string, number>();
    for (const e of evs) {
      if (e.type !== "culture") continue;
      const tg = e.tags ?? [];
      const id = e.colonies[0] ?? "";
      if (tg.includes("assimilation") && !tg.includes("majority")) { dyn.assimStart++; if (!startAt.has(id)) startAt.set(id, e.turn); }
      if (tg.includes("assimilation") && tg.includes("majority")) { dyn.majority++; if (startAt.has(id)) dyn.majTurns.push(e.turn - startAt.get(id)!); }
      if (tg.includes("creole") && tg.includes("new-people")) dyn.creole++;
      if (tg.includes("dialect")) dyn.dialect++;
      if (tg.includes("revival")) dyn.revival++;
      if (tg.includes("language")) dyn.language++;
      if (tg.includes("religion")) dyn.religion++;
    }
    for (const c of s.state.colonies) if (c.creole || (c.creoleStreak ?? 0) > 0) dyn.mixedEver++;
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
  const avg = (a: number[]) => a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : "—";
  console.log(`0.24.1 dynamics (5 seeds): assimilation starts ${dyn.assimStart}, majority flips ${dyn.majority} (mean ${avg(dyn.majTurns)} turns), creoles ${dyn.creole} of ${dyn.mixedEver} mixed colonies at the end, dialects ${dyn.dialect}, revivals ${dyn.revival}, language shifts ${dyn.language}, religion shifts ${dyn.religion}`);
  console.log(`mean |Δv| from own origin: Moon ${meanMoon.toFixed(1)}, Mars ${meanMars.toFixed(1)}, Belt ${meanBelt.toFixed(1)} (Belt/Mars should exceed Moon)`);
}

main();
