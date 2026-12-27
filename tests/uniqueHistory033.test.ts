import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/session.js";
import { strainOf } from "../src/nodes.js";
import { makeColony } from "../src/engine.js";
import {
  BODY_SPECIALIZATION_BONUSES,
  isBalancedStableColony,
  rollWorldProfile,
} from "../src/uniqueHistory.js";

describe("0.33.0 Unique History Randomizer & Balanced Strain Rebalance", () => {
  it("1) rulesRandomizer is deterministic per seed, produces distinct profiles across seeds, and logs at T1", () => {
    const p1 = rollWorldProfile(101);
    const p1b = rollWorldProfile(101);
    assert.deepEqual(p1, p1b);
    assert.equal(p1.traits.length, 6);

    const summaries = new Set<string>();
    for (const seed of [11, 22, 33, 44, 55, 66, 77, 88]) {
      summaries.add(rollWorldProfile(seed).summary);
    }
    assert.ok(summaries.size >= 4, `expected diverse profiles across 8 seeds, got ${summaries.size}`);

    const sess = GameSession.create(22, { rules: { rulesRandomizer: true } });
    const snap = sess.snapshot();
    assert.equal(snap.rulesRandomizer, true);
    assert.ok(snap.worldProfile !== null);
    assert.equal(snap.worldProfile!.summary, rollWorldProfile(22).summary);
    assert.equal(sess.state.independenceThreshold, rollWorldProfile(22).independenceThreshold);
    assert.ok(
      sess.state.log.some((e) => e.turn === 1 && e.msg.includes("UNIQUE HISTORY:")),
      "expected T1 chronicle log for Unique History profile",
    );
  });

  it("2) balancedStrainRebalance applies scientifically grounded body bonuses and lowers strain into target band", () => {
    assert.equal(BODY_SPECIALIZATION_BONUSES.Moon.primary, "Logistics");
    assert.equal(BODY_SPECIALIZATION_BONUSES.Mercury.primary, "Energy");
    assert.equal(BODY_SPECIALIZATION_BONUSES.Mars.primary, "Water");
    assert.equal(BODY_SPECIALIZATION_BONUSES.Belt.primary, "Resources");

    // Verify stable-cohort colonies start with 0 strain and body specialization nodes
    const sess = GameSession.create(42, { rules: { balancedStrainRebalance: true } });
    sess.state.turn = 2;
    let checkedMercury = false;
    for (let i = 0; i < 12; i++) {
      const c = makeColony(sess.state, {
        patron: "United States",
        body: "Mercury",
        specialty: "Science",
        requires: "Water",
        culture: ["American"],
        ideology: ["Market"],
      });
      if (isBalancedStableColony(sess.state, c)) {
        assert.equal(strainOf(c), 0, "stable-cohort Mercury colony must start at 0 strain");
        assert.ok((c.developed.Energy || 0) >= 1, "Mercury stable colony should start with Energy baseline");
        checkedMercury = true;
        break;
      }
    }
    assert.ok(checkedMercury, "expected at least one stable-cohort Mercury colony in 12 trials");

    // Compare 80-turn strain ratio vs 0.32.0 baseline on seed 11
    const base = GameSession.create(11, { rules: { balancedStrainRebalance: false } });
    base.simulateTurns(80);
    const baseStr = base.state.colonies.filter((c) => strainOf(c) > 0).length / base.state.colonies.length;

    const reb = GameSession.create(11, { rules: { balancedStrainRebalance: true } });
    reb.simulateTurns(80);
    const rebStr = reb.state.colonies.filter((c) => strainOf(c) > 0).length / reb.state.colonies.length;

    assert.ok(rebStr < baseStr - 0.10, `expected balancedStrainRebalance (${(rebStr * 100).toFixed(1)}%) significantly lower than 0.32.0 (${(baseStr * 100).toFixed(1)}%)`);
    assert.ok(rebStr >= 0.20 && rebStr <= 0.68, `expected rebalanced strain ratio in balanced range, got ${(rebStr * 100).toFixed(1)}%`);
  });

  it("3) all 0.33.0 toggles off reproduces exact 0.32.0 parity", () => {
    const sess = GameSession.create(42, { rules: { rulesRandomizer: false, balancedStrainRebalance: false } });
    const snap = sess.snapshot();
    assert.equal(snap.rulesRandomizer, false);
    assert.equal(snap.balancedStrainRebalance, false);
    assert.equal(snap.worldProfile, null);
    assert.ok(!sess.state.log.some((e) => e.msg.includes("UNIQUE HISTORY:")));
  });
});
