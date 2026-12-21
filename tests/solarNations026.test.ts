import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createGame, runTurn, makeColony, grantColonyImport,
  BODY_SPECS, CORE_BODIES, BODY_PROGRESSION, bodyColonyCount, bodyColonyCap, bodyHasRoom, resolveFoundingBody,
  tickSolarNations, solarNationAffinity, buildSolarNationName, socialAffinity,
} from "../src/engine.js";
import { foundFor, colonizationPhase } from "../src/colonize.js";
import { applyRules } from "../src/rules.js";
import { mulberry32 } from "../src/rng.js";
import { buildLineage } from "../src/lineage.js";

const OFF026 = {
  bodyColonyLimits: false,
  bodyOverflowRedirect: false,
  solarNations: false,
};

describe("0.26.0 Body Colony Limits & Solar Nations", () => {
  it("BODY_SPECS & BODY_PROGRESSION are data-driven and enforce configurable caps strictly", () => {
    assert.deepEqual(CORE_BODIES, ["Moon", "Mars", "Belt"]);
    assert.ok(BODY_SPECS.length >= 3);

    const rng = mulberry32(42);
    const G = createGame(42, rng);
    applyRules(G, { bodyColonyLimits: true, moonColonyCap: 5, marsColonyCap: 4, beltColonyCap: 3 });
    assert.equal(bodyColonyCap(G, "Moon"), 5);
    assert.equal(bodyColonyCap(G, "Mars"), 4);
    assert.equal(bodyColonyCap(G, "Belt"), 3);

    for (let t = 0; t < 45; t++) {
      runTurn(G, rng);
      assert.ok(bodyColonyCount(G, "Moon") <= 5, `Moon exceeded cap at T${G.turn}`);
      assert.ok(bodyColonyCount(G, "Mars") <= 4, `Mars exceeded cap at T${G.turn}`);
      assert.ok(bodyColonyCount(G, "Belt") <= 3, `Belt exceeded cap at T${G.turn}`);
    }
  });

  it("full Moon redirects founding and active waves to Mars when bodyOverflowRedirect is on, and blocks when off", () => {
    const rng = mulberry32(1337);
    const G = createGame(1337, rng);
    applyRules(G, { bodyColonyLimits: true, moonColonyCap: 4, marsColonyCap: 4, bodyOverflowRedirect: true });
    // Fill Moon to cap (starts with 2 colonies: US & China)
    G.colonies.push(makeColony(G, { patron: "United States", body: "Moon", specialty: "Water", requires: "Energy", culture: ["American"], ideology: ["Democracy"], rng }));
    G.colonies.push(makeColony(G, { patron: "China", body: "Moon", specialty: "Food", requires: "Water", culture: ["Chinese"], ideology: ["Socialism"], rng }));
    assert.equal(bodyHasRoom(G, "Moon"), false);

    // US has Moon colonies -> canFoundMars is true -> overflow redirects Moon -> Mars
    const resolved = resolveFoundingBody(G, "United States", "Moon", socialAffinity);
    assert.equal(resolved, "Mars");

    // Active wave on Moon shifts to Mars during colonizationPhase
    G.waves = {
      "United States": { body: "Moon", start: 1, until: 10, strength: 0.8, founded: 0, trigger: "test" },
    };
    G.turn = 2;
    colonizationPhase(G, rng);
    assert.equal(G.waves["United States"]?.body, "Mars");
    assert.ok(G.log.some((e) => /🌊 WAVE OVERFLOW: United States/.test(e.msg)), "should log wave overflow");

    // With bodyOverflowRedirect OFF, resolveFoundingBody returns null and foundFor returns null
    applyRules(G, { bodyColonyLimits: true, moonColonyCap: 4, bodyOverflowRedirect: false });
    assert.equal(resolveFoundingBody(G, "United States", "Moon", socialAffinity), null);
    const us = G.blocs.find((b) => b.name === "United States")!;
    assert.equal(foundFor(G, us, rng, { body: "Moon", tags: ["pressure"] }), null);
  });

  it("Solar Nations form on mature/saturated bodies with dynamic names and log to chronicle", () => {
    const rng = mulberry32(99);
    const G = createGame(99, rng);
    applyRules(G, { solarNations: true, bodyColonyLimits: true, moonColonyCap: 8, eventLog: true });
    G.turn = 30;
    // Add 4 Independent colonies on Moon with aligned culture & ideology
    const inds = [];
    for (let i = 0; i < 4; i++) {
      const c = makeColony(G, {
        patron: "Independent",
        body: "Moon",
        specialty: "Science",
        requires: "Energy",
        culture: ["American"],
        ideology: ["Democracy"],
        liegeId: null,
        rng,
      });
      c.liegeId = c.id;
      c.ideoBase = "Liberal Democracy";
      c.ideoName = "Liberal Democracy";
      c.heritage = { American: 0.8, Mixed: 0.2 };
      c.language = "English";
      G.colonies.push(c);
      inds.push(c);
    }
    assert.ok(solarNationAffinity(G, inds[0]!, inds[1]!) >= 2.5);

    tickSolarNations(G, rng);
    const sns = Object.values(G.solarNations ?? {});
    assert.equal(sns.length, 1, "one Solar Nation should form");
    const sn = sns[0]!;
    assert.equal(sn.body, "Moon");
    assert.ok(sn.name.includes("Lunar"), `expected Lunar demonym in "${sn.name}"`);
    assert.ok(sn.name.includes("Republic"), `expected Republic polity noun in "${sn.name}"`);
    assert.ok(G.log.some((e) => e.msg.startsWith("🏛 SOLAR NATION:")), "should log Solar Nation formation");

    // All 4 Independents should now share the same liegeId
    const lieges = new Set(inds.map((c) => c.liegeId));
    assert.equal(lieges.size, 1);

    // Deduplication check: buildSolarNationName never collides with existing Solar Nation name
    const dup = buildSolarNationName(G, "Moon", inds);
    assert.notEqual(dup.name, sn.name);
  });

  it("Solar Nation accession preserves colony↔colony trade lines and handles capital succession cleanly", () => {
    const rng = mulberry32(2026);
    const G = createGame(2026, rng);
    applyRules(G, { solarNations: true, bodyColonyLimits: true, moonColonyCap: 8 });
    G.turn = 30;
    const mkInd = (spec: "Water" | "Energy" | "Food") => {
      const c = makeColony(G, {
        patron: "Independent", body: "Moon", specialty: spec, requires: "Infrastructure",
        culture: ["Chinese"], ideology: ["Socialism"], liegeId: null, rng,
      });
      c.liegeId = c.id;
      c.ideoBase = "State Socialism";
      c.ideo = Array(12).fill(20);
      c.cultureVec = Array(10).fill(50);
      c.heritage = { Chinese: 0.9 };
      c.language = "Mandarin";
      G.colonies.push(c);
      return c;
    };
    const a = mkInd("Water");
    const b = mkInd("Water");
    b.developed.Resources = 2;
    const c = mkInd("Food");
    // Ensure a 4th Moon colony so body count >= 6 (mature)
    mkInd("Water");

    // Establish an active colony↔colony trade line between a and b before federation
    a.logisticsLines.push({ id: "l-test-a", name: "Moon Line A", kind: "develop", reach: "moon", route: null });
    b.logisticsLines.push({ id: "l-test-b", name: "Moon Line B", kind: "develop", reach: "moon", route: null });
    const ok = grantColonyImport(G, a, "l-test-a", b, "Resources", rng);
    assert.equal(ok, true);

    // Form Solar Nation
    tickSolarNations(G, rng);
    const sn = Object.values(G.solarNations ?? {})[0]!;
    assert.ok(sn, "Solar Nation formed");

    // Verify trade line between a and b is STILL intact (non-destructive)
    const stillTrading = a.logisticsLines.some((l) => l.route?.sourceKind === "colony" && l.route.sourceId === b.id);
    assert.equal(stillTrading, true, "federation must not break colony↔colony trade lines");

    // Add a latecomer Independent colony and run next turn for accession
    G.turn = 31;
    const d = mkInd("Food");
    tickSolarNations(G, rng);
    assert.equal(d.liegeId, sn.id, "latecomer Independent should accede to existing Solar Nation");
    assert.ok(G.log.some((e) => e.msg.startsWith("🏛 SOLAR ACCESSION:")), "should log accession");

    // Remove the capital colony and verify clean capital succession
    const oldCapId = sn.capitalId;
    G.colonies = G.colonies.filter((col) => col.id !== oldCapId);
    G.turn = 32;
    tickSolarNations(G, rng);
    const updated = Object.values(G.solarNations ?? {})[0]!;
    assert.ok(updated, "Solar Nation should survive capital loss via succession");
    assert.notEqual(updated.capitalId, oldCapId);
    assert.equal(updated.name, sn.name);
    assert.equal(c.liegeId, updated.capitalId);
  });

  it("Lineage trees remain completely intact (zero dangling refs) after 100 turns with 0.26.0 defaults", () => {
    const rng = mulberry32(3075406719);
    const G = createGame(3075406719, rng);
    applyRules(G);
    for (let t = 0; t < 100; t++) runTurn(G, rng);

    assert.ok(bodyColonyCount(G, "Moon") <= 20);
    assert.ok(bodyColonyCount(G, "Mars") <= 18);
    assert.ok(bodyColonyCount(G, "Belt") <= 14);
    assert.ok(Object.keys(G.solarNations ?? {}).length >= 1, "at least one Solar Nation should form by T100");

    for (const kind of ["ideology", "culture"] as const) {
      const tree = buildLineage(G, kind);
      const tags = new Set(tree.nodes.map((n) => n.tag));
      for (const ed of tree.edges) {
        assert.ok(tags.has(ed.from), `${kind} dangling edge.from: ${ed.from}`);
        assert.ok(tags.has(ed.to), `${kind} dangling edge.to: ${ed.to}`);
      }
    }
  });

  it("all 0.26.0 toggles off reproduces exact 0.25.0 uncapped & non-Solar-Nation behaviour", () => {
    const rng = mulberry32(42);
    const G = createGame(42, rng);
    applyRules(G, OFF026);
    for (let t = 0; t < 80; t++) runTurn(G, rng);

    assert.equal(bodyColonyCap(G, "Moon"), Infinity);
    assert.ok(bodyColonyCount(G, "Moon") > 20, "with bodyColonyLimits off, Moon should exceed 20 by T80");
    assert.equal(G.solarNations, undefined, "no 0.26.0 Solar Nations when solarNations is off");
    assert.ok(!G.log.some((e) => /^🏛 SOLAR (NATION|ACCESSION):/.test(e.msg)));
  });
});
