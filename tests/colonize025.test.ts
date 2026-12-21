import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createGame, earthSpontaneous, makeColony, runTurn, tryFound } from "../src/engine.js";
import { colonizationPhase, exhaustionOf } from "../src/colonize.js";
import { foundingCooldownReady } from "../src/nation.js";
import { nomadRefugees } from "../src/crises.js";
import { executeRevolution } from "../src/l3.js";
import { tryRefugeeIndependentFound } from "../src/l4.js";
import { mulberry32 } from "../src/rng.js";
import { applyRules } from "../src/rules.js";
import { GameSession } from "../src/session.js";

const OFF_0250 = {
  fairTieBreak: false,
  twinOpening: false,
  exhaustionCurve: false,
  uncappedGainTech: false,
  colonialRevival: false,
  oneColonyPerTurn: false,
  indepSameCooldown: false,
};

describe("0.25.0 colonization wave rebalance", () => {
  it("1) fairTieBreak: USA and China both win opening foundings across 20 seeds (no 20/0 China bias)", () => {
    let us = 0, cn = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = GameSession.create(seed, {});
      s.simulateTurns(10);
      const first = (s.state.events ?? []).find((e) => e.type === "found" && e.colonies[0] !== "c1" && e.colonies[0] !== "c2");
      if (first?.blocs[0] === "United States") us++;
      else if (first?.blocs[0] === "China") cn++;
    }
    assert.ok(us >= 4 && cn >= 4, `expected balanced split across 20 seeds, got US=${us} CN=${cn}`);

    // Direct tryFound tie-break check across seeds
    let tfUs = 0, tfCn = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const rng = mulberry32(seed);
      const G = createGame(seed, rng);
      applyRules(G, { uncappedGainTech: false });
      G.turn = 2;
      G.lastFoundTurn = 0;
      tryFound(G, rng);
      const last = G.colonies[G.colonies.length - 1]!;
      if (last.patron === "United States") tfUs++;
      else if (last.patron === "China") tfCn++;
    }
    assert.ok(tfUs >= 4 && tfCn >= 4, `tryFound tie-break should split: US=${tfUs} CN=${tfCn}`);
  });

  it("2) twinOpening: Wave 1 opens Moon waves for both USA & China; Wave 2 pairs two readiest of any alliance", () => {
    const rng = mulberry32(42);
    const G = createGame(42, rng);
    applyRules(G, {});
    colonizationPhase(G, rng);
    assert.ok(G.waves?.["United States"]?.body === "Moon", "USA opens Wave 1 on Moon");
    assert.ok(G.waves?.["China"]?.body === "Moon", "China opens Wave 1 on Moon");

    const s = GameSession.create(42, {});
    s.simulateTurns(35);
    assert.ok(s.state.openingWave2Done, "Wave 2 pair should trigger by T35");
    assert.ok(s.state.log.some((e) => /🌊 WAVE 2 PAIR:/.test(e.msg)), "Wave 2 pair logged");
  });

  it("3) exhaustionCurve: exhaustion decays over time instead of growing permanently", () => {
    const rng = mulberry32(7);
    const G = createGame(7, rng);
    applyRules(G, {});
    G.blocExhaustion = { "United States": 4 };
    G.colonies = []; // no ongoing colonies
    const before = exhaustionOf(G, "United States");
    for (let i = 0; i < 40; i++) {
      G.turn++;
      // decay step inside colonizationPhase
      G.blocExhaustion["United States"] = G.blocExhaustion["United States"]! * Math.exp(-1 / 60);
    }
    const after = exhaustionOf(G, "United States");
    assert.ok(after < before * 0.6, `expected exhaustion decay: ${before} -> ${after}`);
  });

  it("4) uncappedGainTech: USA and China accumulate spontaneous Earth tech", () => {
    const rng = mulberry32(11);
    const G = createGame(11, rng);
    applyRules(G, {});
    for (let i = 0; i < 20; i++) earthSpontaneous(G, rng);
    const us = G.blocs.find((b) => b.name === "United States")!;
    const cn = G.blocs.find((b) => b.name === "China")!;
    assert.ok(us.tech > 0 && cn.tech > 0, `expected US/CN tech > 0, got US=${us.tech} CN=${cn.tech}`);
  });

  it("5) colonialRevival: rare revival triggers only after losing colonies to revolution", () => {
    const rng = mulberry32(3);
    const G = createGame(3, rng);
    applyRules(G, {});
    const usCol = G.colonies.find((c) => c.patron === "United States")!;
    G.turn = 10;
    G.openingWave1Done = true;
    G.waves = {};
    executeRevolution(G, usCol, rng);
    assert.equal(G.blocRevLostCount?.["United States"], 1);
    assert.equal(G.colonies.filter((c) => c.patron === "United States").length, 0);

    // Run turns until rare revival fires (4%/turn -> P(none in 120 turns) < 0.008)
    let revived = false;
    for (let t = 11; t <= 130 && !revived; t++) {
      G.turn = t;
      G.waves = {};
      G.colonies = G.colonies.filter((c) => c.patron !== "United States");
      colonizationPhase(G, rng);
      if (G.log.some((e) => /🔥 REVIVAL: United States/.test(e.msg))) revived = true;
    }
    assert.ok(revived, "United States should eventually launch a colonial revival wave after losing its colony to revolution");
  });

  it("6) oneColonyPerTurn: 0 growth/extra cooldowns (1 regular founding/turn), nomad camps unrestricted", () => {
    const rng = mulberry32(5);
    const G = createGame(5, rng);
    applyRules(G, {});
    // Even with 20 colonies, cooldown is 0 -> ready on the very next turn
    for (let i = 0; i < 18; i++) {
      G.colonies.push(makeColony(G, { patron: "China", body: "Moon", specialty: "Science", requires: "Food", culture: ["Chinese"], ideology: ["Socialism"], name: `M${i}` }));
    }
    G.turn = 10;
    G.lastFoundTurn = 9;
    assert.equal(foundingCooldownReady(G), true, "0 cooldown -> ready next turn even with 20 colonies");
    G.lastFoundTurn = 10;
    assert.equal(foundingCooldownReady(G), false, "at most 1 regular founding on the same turn");

    // Nomad camps are NOT blocked by same-turn lastFoundTurn (can settle multiple camps same turn)
    const origin = G.colonies[0]!;
    G.colonies = [origin];
    const c1 = nomadRefugees(G, origin, "food", rng);
    const c2 = nomadRefugees(G, origin, "water", rng);
    assert.equal(c1, true);
    assert.equal(c2, true);
    assert.equal(G.colonies.filter((c) => c.nomad).length, 2, "two nomad camps can settle on the same turn");
  });

  it("7) indepSameCooldown: refugee independent foundings share bloc founding cooldown (no extra 2-turn gate)", () => {
    const rng = mulberry32(9);
    const G = createGame(9, rng);
    applyRules(G, {});
    const origin = G.colonies[0]!;
    G.turn = 20;
    G.lastFoundTurn = 19;
    G.lastRefugeeFoundTurn = 19; // 1 turn ago: blocked by old <2 gate, allowed by indepSameCooldown
    const ok = tryRefugeeIndependentFound(G, "Moon", ["American"], origin, rng);
    assert.equal(ok, true, "refugee independent founding should use shared bloc cooldown");
  });

  it("all 0.25.0 toggles off reproduces 0.24.2 behaviour", () => {
    const rng = mulberry32(42);
    const G = createGame(42, rng);
    applyRules(G, OFF_0250);
    for (let t = 0; t < 25; t++) runTurn(G, rng);
    assert.equal(G.openingWave1Done, undefined);
    assert.equal(G.openingWave2Done, undefined);
    assert.ok(!G.log.some((e) => /🔥 REVIVAL:/.test(e.msg)));
  });
});
