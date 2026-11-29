import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/session.js";
import { applyRules } from "../src/rules.js";
import { createGame, startTurn, cleanup } from "../src/engine.js";
import { mulberry32 } from "../src/rng.js";
import { BLOC_IDEOLOGY } from "../src/ideologyData.js";
import {
  ideologyCampVector, nameIdeology, nameIdeologyParts, percentile, updateOverton,
} from "../src/ideology.js";
import { applyOvertonForces } from "../src/ideologyOverton.js";
import type { Colony } from "../src/types.js";

const CENTRE = /Pragmatism|Radical Centrism|Centrism/;

describe("0.23.2 Overton, era axes, camps", () => {
  it("percentile is interpolated and monotone", () => {
    const s = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90];
    assert.equal(percentile(s, 0), 0);
    assert.equal(percentile(s, 100), 90);
    assert.equal(percentile(s, 50), 45);
    assert.ok(percentile(s, 10) < percentile(s, 90));
  });

  it("official US projects West and China East on the alliance axis", () => {
    assert.equal(ideologyCampVector(BLOC_IDEOLOGY["United States"]!.ideo), "West");
    assert.equal(ideologyCampVector(BLOC_IDEOLOGY["SpaceX"]!.ideo), "West");
    assert.equal(ideologyCampVector(BLOC_IDEOLOGY["European Union"]!.ideo), "West");
    assert.equal(ideologyCampVector(BLOC_IDEOLOGY["China"]!.ideo), "East");
    assert.equal(ideologyCampVector(BLOC_IDEOLOGY["Corporate China"]!.ideo), "East");
    assert.equal(ideologyCampVector(BLOC_IDEOLOGY["Russian Federation"]!.ideo), "East");
  });

  it("at T1 at least 12 of 14 Earth blocs sit inside the solar band on every axis", () => {
    const s = GameSession.create(42, {});
    s.simulateTurns(1);
    const G = s.state;
    assert.ok(G.overtonLo && G.overtonHi);
    let inside = 0;
    for (const b of G.blocs) {
      if (!b.ideo) continue;
      const ok = b.ideo.slice(0, 12).every((v, i) => v >= G.overtonLo![i]! - 1e-6 && v <= G.overtonHi![i]! + 1e-6);
      if (ok) inside++;
    }
    assert.ok(inside >= 12, `blocs inside band: ${inside}/14`);
  });

  it("stable colonies are not pulled inside the window; radicals move toward the extreme", () => {
    const lo = new Array(12).fill(-40);
    const hi = new Array(12).fill(40);
    const med = new Array(12).fill(0);
    const G = { overtonLo: lo, overtonHi: hi, overtonMedian: med, rules: { stableAt: 0.55, radicalAt: 0.35, overtonPull: 0.15, radicalGain: 0.6 } } as any;
    const stable = { ideo: [10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] } as Colony;
    const before = stable.ideo!.slice();
    const r1 = applyOvertonForces(G, stable, 0.8);
    assert.equal(r1.driftMul, 0.7);
    assert.deepEqual(stable.ideo, before, "no in-window pull");
    const out = { ideo: [80, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] } as Colony;
    applyOvertonForces(G, out, 0.8);
    assert.ok((out.ideo![0] ?? 0) < 80, "outside-band spring pulls inward");
    const rad = { ideo: [20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] } as Colony;
    const r3 = applyOvertonForces(G, rad, 0.1);
    assert.equal(r3.driftMul, 1.5);
    assert.ok((rad.ideo![0] ?? 0) > 20, "radical push goes toward the nearer extreme");
  });

  it("era-1 modifiers match the HTML tool and Off-Compass counts era extremes", () => {
    const v = new Array(15).fill(0);
    v[12] = 80; // substrate
    const n = nameIdeology(v, 1);
    assert.ok(n.includes("Digital-Substrate"), n);
    const v2 = new Array(15).fill(80);
    const p = nameIdeologyParts(v2, 1);
    assert.equal(p.prefix, "Void ");
  });

  it("default T100 keeps the centre non-dominant and names diverse (seeds 42, 7)", () => {
    for (const seed of [42, 7]) {
      const s = GameSession.create(seed, {});
      s.simulateTurns(100);
      const cols = s.state.colonies.filter((c) => c.ideo);
      const names = new Map<string, number>();
      let sum = 0;
      for (const c of cols) {
        sum += Math.sqrt(c.ideo!.reduce((a, x) => a + x * x, 0));
        names.set(c.ideoBase ?? "?", (names.get(c.ideoBase ?? "?") ?? 0) + 1);
      }
      const centre = [...names.entries()].filter(([k]) => CENTRE.test(k)).reduce((a, [, n]) => a + n, 0);
      const share = centre / cols.length;
      assert.ok(share <= 0.45, `seed ${seed} centre share ${share} (${centre}/${cols.length})`);
      assert.ok(names.size >= 8, `seed ${seed} unique ${names.size}`);
      assert.ok(sum / cols.length >= 100, `seed ${seed} mean |v| ${sum / cols.length}`);
    }
  });

  it("an unstable colony can pick up Off-Compass / extreme names under radicalisation", () => {
    const rng = mulberry32(7);
    const G = createGame(7, rng);
    applyRules(G, { ideoOverton: true, ideoDriftEpisodes: true });
    startTurn(G, rng);
    const c = G.colonies[0]!;
    // force a long radical episode away from the median
    c.fervor = 20;
    c.foodClock = 3; c.waterClock = 3; c.oxygenClock = 3;
    for (let t = 0; t < 80; t++) {
      c.fervor = 20;
      c.foodClock = 3; c.waterClock = 3; c.oxygenClock = 3;
      cleanup(G, rng);
      G.turn += 1;
    }
    const parts = nameIdeologyParts(c.ideo ?? [], G.ideoEra ?? 0);
    const extreme = (c.ideo ?? []).filter((x) => Math.abs(x) > 75).length;
    assert.ok(
      parts.prefix.startsWith("Off-Compass") || parts.prefix.startsWith("Void") || extreme >= 3 || (c.ideoStability ?? 1) < 0.35,
      `expected radicalisation, got ${c.ideoName} S=${c.ideoStability} extreme=${extreme}`,
    );
    // at least some axis should have grown away from 0 relative to a mild start
    const maxAbs = Math.max(...(c.ideo ?? []).map((x) => Math.abs(x)));
    assert.ok(maxAbs >= 70, `max |axis| ${maxAbs} name=${c.ideoName}`);
  });

  it("Overton / era / camp toggles off leave 0.23.1 naming at T0", () => {
    const rng = mulberry32(11);
    const G = createGame(11, rng);
    applyRules(G, { ideoOverton: false, ideoEraAxes: false, ideoAllianceAxis: false });
    startTurn(G, rng);
    const us = G.colonies.find((c) => c.patron === "United States")!;
    assert.equal(us.ideology[0], "Effective Accelerationism Accelerationist");
    assert.equal(G.ideoEra ?? 0, 0);
    assert.equal(G.overtonLo, undefined);
  });
});
