import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createGame, runTurn, makeColony,
  BODY_SPECS, BODY_PROGRESSION, CORE_BODIES, activeBodies, bodySpecOf,
  bodyColonyCount, bodyColonyCap, canFoundOnBody, nationThrustReachFor, resolveFoundingBody,
  socialAffinity, tickSolarNations,
} from "../src/engine.js";
import { BODY_ETHNONYM } from "../src/cultureData.js";
import { BODY_DEMONYMS } from "../src/solarNations.js";
import { applyRules } from "../src/rules.js";
import { mulberry32 } from "../src/rng.js";
import { buildLineage } from "../src/lineage.js";
import type { Body } from "../src/types.js";

describe("0.27.0 More Bodies: Venus, Mercury & Outer Moons", () => {
  it("BODY_SPECS defines all 7 bodies with Thrust tiers, depots, caps, and demonyms/ethnonyms", () => {
    assert.equal(BODY_SPECS.length, 7);
    assert.deepEqual(CORE_BODIES, ["Moon", "Mars", "Belt"]);
    for (const b of ["Venus", "Mercury", "Jupiter", "Saturn"] as Body[]) {
      const spec = bodySpecOf(b);
      assert.ok(spec && spec.extended, `${b} should be an extended body spec`);
      assert.ok(BODY_DEMONYMS[b], `${b} demonym missing`);
      assert.ok(BODY_ETHNONYM[b], `${b} ethnonym missing`);
    }
    assert.equal(bodySpecOf("Venus")!.thrustTier, 1);
    assert.equal(bodySpecOf("Mercury")!.thrustTier, 2);
    assert.equal(bodySpecOf("Jupiter")!.thrustTier, 3);
    assert.equal(bodySpecOf("Saturn")!.thrustTier, 4);
  });

  it("Thrust reach tiers & depots gate Venus (≥1), Mercury (≥2), Jupiter (≥3), and Saturn (≥4)", () => {
    const rng = mulberry32(42);
    const G = createGame(42, rng);
    applyRules(G, { moreBodies: true });

    // Initially US has 1 Moon colony with 0 Thrust -> cannot reach Venus
    assert.equal(canFoundOnBody(G, "United States", "Venus", socialAffinity), false);

    // Give US Moon colony 1 Thrust -> unlocks Venus (tier 1), not Mercury (tier 2)
    const usMoon = G.colonies.find((c) => c.patron === "United States")!;
    usMoon.specialty = "Thrust";
    assert.ok(nationThrustReachFor(G, "United States", "Venus") >= 1);
    assert.equal(canFoundOnBody(G, "United States", "Venus", socialAffinity), true);
    assert.equal(canFoundOnBody(G, "United States", "Mercury", socialAffinity), false);

    // Add a US Venus colony with Thrust -> Venus depot (+1) + network (+1) unlocks Mercury (tier 2)
    const usVenus = makeColony(G, { patron: "United States", body: "Venus", specialty: "Thrust", requires: "Energy", culture: ["American"], ideology: ["Democracy"], rng });
    usVenus.specialty = "Thrust";
    G.colonies.push(usVenus);
    assert.ok(nationThrustReachFor(G, "United States", "Mercury") >= 2);
    assert.equal(canFoundOnBody(G, "United States", "Mercury", socialAffinity), true);

    // Add Mars + Belt colonies with Thrust -> Belt depot (+1) + network unlocks Jupiter (tier 3)
    const usMars = makeColony(G, { patron: "United States", body: "Mars", specialty: "Thrust", requires: "Water", culture: ["American"], ideology: ["Democracy"], rng });
    usMars.specialty = "Thrust";
    const usBelt = makeColony(G, { patron: "United States", body: "Belt", specialty: "Thrust", requires: "Oxygen", culture: ["American"], ideology: ["Democracy"], rng });
    usBelt.specialty = "Thrust";
    G.colonies.push(usMars, usBelt);
    assert.ok(nationThrustReachFor(G, "United States", "Jupiter") >= 3);
    assert.equal(canFoundOnBody(G, "United States", "Jupiter", socialAffinity), true);
    assert.equal(canFoundOnBody(G, "United States", "Saturn", socialAffinity), false, "Saturn needs a friendly Jupiter colony");

    // Add a Jupiter colony with Thrust -> Jovian depot (+1) + Mars/Belt/Jupiter network unlocks Saturn (tier 4)
    const usJup = makeColony(G, { patron: "United States", body: "Jupiter", specialty: "Thrust", requires: "Energy", culture: ["American"], ideology: ["Democracy"], rng });
    usJup.specialty = "Thrust";
    G.colonies.push(usJup);
    assert.ok(nationThrustReachFor(G, "United States", "Saturn") >= 4);
    assert.equal(canFoundOnBody(G, "United States", "Saturn", socialAffinity), true);
  });

  it("branching overflow DAG from full Moon splits deterministically between Mars and Venus across seeds", () => {
    let marsPicks = 0, venusPicks = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const rng = mulberry32(seed);
      const G = createGame(seed, rng);
      applyRules(G, { moreBodies: true, bodyColonyLimits: true, moonColonyCap: 2, bodyOverflowRedirect: true });
      const usMoon = G.colonies.find((c) => c.patron === "United States")!;
      usMoon.specialty = "Thrust";
      const pick = resolveFoundingBody(G, "United States", "Moon", socialAffinity);
      if (pick === "Mars") marsPicks++;
      else if (pick === "Venus") venusPicks++;
    }
    assert.ok(marsPicks > 0, `expected some Mars overflow picks, got ${marsPicks}`);
    assert.ok(venusPicks > 0, `expected some Venus overflow picks, got ${venusPicks}`);
  });

  it("strict caps hold across all 7 bodies and Solar Nations form cleanly on extended bodies", () => {
    const rng = mulberry32(1337);
    const G = createGame(1337, rng);
    applyRules(G, { moreBodies: true, bodyColonyLimits: true, venusColonyCap: 6, mercuryColonyCap: 5, jupiterColonyCap: 5, saturnColonyCap: 4 });
    for (let t = 0; t < 110; t++) {
      runTurn(G, rng);
      for (const b of BODY_PROGRESSION) {
        assert.ok(bodyColonyCount(G, b) <= bodyColonyCap(G, b), `${b} exceeded cap at T${G.turn}`);
      }
    }
    assert.ok(bodyColonyCount(G, "Venus") > 0, "Venus should be colonized");
    for (const kind of ["ideology", "culture"] as const) {
      const tree = buildLineage(G, kind);
      const tags = new Set(tree.nodes.map((n) => n.tag));
      for (const ed of tree.edges) {
        assert.ok(tags.has(ed.from) && tags.has(ed.to), `${kind} dangling edge ${ed.from} -> ${ed.to}`);
      }
    }

    // Direct Solar Nation formation check on Venus
    G.turn = 120;
    G.lastSolarNationTurn = 0;
    const vInds = [];
    for (let i = 0; i < 4; i++) {
      const c = makeColony(G, { patron: "Independent", body: "Venus", specialty: "Science", requires: "Water", culture: ["European"], ideology: ["Democracy"], liegeId: null, rng });
      c.liegeId = c.id;
      c.ideoBase = "Social Democracy";
      c.ideo = Array(12).fill(15);
      c.cultureVec = Array(10).fill(50);
      c.heritage = { European: 0.9 };
      c.language = "French";
      G.colonies.push(c);
      vInds.push(c);
    }
    tickSolarNations(G, rng);
    const venusSn = Object.values(G.solarNations ?? {}).find((s) => s.body === "Venus");
    assert.ok(venusSn && venusSn.name.includes("Venusian"), `expected Venusian Solar Nation, got ${venusSn?.name}`);
  });

  it("moreBodies: false reproduces exact 0.26.0 3-body system", () => {
    const rng = mulberry32(42);
    const G = createGame(42, rng);
    applyRules(G, { moreBodies: false });
    assert.deepEqual(activeBodies(G), ["Moon", "Mars", "Belt"]);
    for (let t = 0; t < 80; t++) runTurn(G, rng);
    for (const b of ["Venus", "Mercury", "Jupiter", "Saturn"] as Body[]) {
      assert.equal(bodyColonyCount(G, b), 0, `${b} must have 0 colonies when moreBodies is off`);
    }
  });
});
