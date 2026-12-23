import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/session.js";
import {
  REALISTIC_BLOC_PROFILES,
  REALISTIC_BODY_SPECIALTIES,
  realisticNeedsPool,
  rollRealisticSpecialtyRequires,
} from "../src/realisticMode.js";
import { BODY_REGIONS, isSpecialtyBiomeMatch } from "../src/placement.js";
import { buildLineage } from "../src/lineage.js";
import { mulberry32 } from "../src/rng.js";
import type { Body } from "../src/types.js";

describe("0.30.0 Realistic Sim Mode", () => {
  it("defaults to Random mode (realisticMode: false) with exact 0.29.0 parity", () => {
    const sDef = GameSession.create(42);
    const sOff = GameSession.create(42, { rules: { realisticMode: false } });
    assert.equal(sDef.snapshot().realisticMode, false);
    assert.equal(sDef.state.gameMode, "random");
    sDef.simulateTurns(20);
    sOff.simulateTurns(20);
    assert.equal(sDef.state.colonies.length, sOff.state.colonies.length);
    for (let i = 0; i < sDef.state.colonies.length; i++) {
      assert.equal(sDef.state.colonies[i]!.specialty, sOff.state.colonies[i]!.specialty);
      assert.equal(sDef.state.colonies[i]!.requires, sOff.state.colonies[i]!.requires);
    }
  });

  it("assigns domain-authentic Earth bloc starting nodes in Realistic Mode with seeded variation", () => {
    const sA = GameSession.create(42, { rules: { realisticMode: true } });
    const sA2 = GameSession.create(42, { rules: { realisticMode: true } });
    const sB = GameSession.create(1337, { rules: { realisticMode: true } });
    const sRand = GameSession.create(42, { rules: { realisticMode: false } });

    assert.equal(sA.snapshot().realisticMode, true);
    assert.equal(sA.state.gameMode, "realistic");
    assert.equal(sA.state.blocs.length, 14);

    let diffsBetweenSeeds = 0;
    let diffsVsRandom = 0;
    for (let i = 0; i < sA.state.blocs.length; i++) {
      const bA = sA.state.blocs[i]!;
      const bA2 = sA2.state.blocs[i]!;
      const bB = sB.state.blocs[i]!;
      const bR = sRand.state.blocs[i]!;
      const profile = REALISTIC_BLOC_PROFILES[bA.name];
      assert.ok(profile && profile.length >= 3, `missing realistic profile for ${bA.name}`);
      assert.ok(profile.includes(bA.excess[0]!.node), `${bA.name} node ${bA.excess[0]!.node} not in profile`);
      assert.equal(bA.excess[0]!.node, bA2.excess[0]!.node, "must be deterministic for same seed");
      if (bA.excess[0]!.node !== bB.excess[0]!.node) diffsBetweenSeeds++;
      if (bA.excess[0]!.node !== bR.excess[0]!.node) diffsVsRandom++;
    }
    assert.ok(diffsBetweenSeeds >= 4, `expected seeded variation across seeds, got ${diffsBetweenSeeds}`);
    assert.ok(diffsVsRandom >= 4, `expected Realistic blocs to differ from Random, got ${diffsVsRandom}`);
  });

  it("weights colony specialties by physical body niche and draws realistic dependencies", () => {
    const rng = mulberry32(99);
    const bodies: Body[] = ["Moon", "Mars", "Venus", "Mercury", "Belt", "Jupiter", "Saturn"];
    for (const body of bodies) {
      const allowed = REALISTIC_BODY_SPECIALTIES[body];
      for (let i = 0; i < 20; i++) {
        const { specialty, requires } = rollRealisticSpecialtyRequires(rng, body);
        assert.ok(allowed.includes(specialty), `${body} specialty ${specialty} not in realistic niche`);
        assert.notEqual(specialty, requires, "colony must never require its own specialty");
        assert.ok(realisticNeedsPool(specialty).includes(requires), `${specialty} requires ${requires} not in realistic needs pool`);
      }
    }
    // Turn 1 starters on Moon also honor Realistic Mode
    const s = GameSession.create(42, { rules: { realisticMode: true } });
    for (const c of s.state.colonies) {
      assert.ok(REALISTIC_BODY_SPECIALTIES.Moon.includes(c.specialty));
      assert.ok(realisticNeedsPool(c.specialty).includes(c.requires));
    }
  });

  it("3-seed 140-turn Realistic Mode health check: clean progression, Solar Nations, Smart Placement, zero dangling lineage", () => {
    const seeds = [42, 1337, 202604];
    let totalCols = 0, bioMatch = 0, totalBodiesReached = 0, totalSN = 0;
    for (const seed of seeds) {
      const sess = GameSession.create(seed, { rules: { realisticMode: true } });
      sess.simulateTurns(140);
      const snap = sess.snapshot();
      assert.ok(snap.colonies.length >= 25, `seed ${seed}: expected >=25 colonies by T140, got ${snap.colonies.length}`);
      const bodies = new Set(snap.colonies.map((c) => c.body));
      totalBodiesReached += bodies.size;
      assert.ok(bodies.size >= 4, `seed ${seed}: expected >=4 bodies reached by T140, got ${bodies.size}`);

      // Check zero NaN & Smart Colony Placement biome match
      for (const c of snap.colonies) {
        assert.ok(Number.isFinite(c.rp), "colony RP must be finite");
        assert.ok(typeof c.siteLat === "number" && Number.isFinite(c.siteLat));
        const reg = BODY_REGIONS[c.body].find((r) => r.region === c.siteRegion);
        totalCols++;
        if (reg && isSpecialtyBiomeMatch(c.specialty, reg.tags)) bioMatch++;
      }

      totalSN += Object.values(snap.solarNationBodies).reduce((acc, arr) => acc + arr.length, 0);

      // Zero dangling lineage refs
      for (const kind of ["ideology", "culture"] as const) {
        const g = buildLineage({ events: sess.state.events ?? [], timeline: sess.state.timeline ?? [] }, kind);
        const ids = new Set(g.nodes.map((n) => n.tag));
        for (const e of g.edges) {
          assert.ok(ids.has(e.from) && ids.has(e.to), `dangling ${kind} lineage edge on seed ${seed}`);
        }
      }
    }
    const matchPct = (100 * bioMatch) / totalCols;
    assert.ok(matchPct >= 95, `expected >=95% biome match in Realistic Mode, got ${matchPct.toFixed(1)}%`);
    assert.ok(totalSN >= 1, `expected Solar Nations across 3 seeds, got ${totalSN}`);
    assert.ok(totalBodiesReached / seeds.length >= 4.5);
  });
});
