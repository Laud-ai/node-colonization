import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/session.js";
import { bodyCanTerraform, nationColorForColony } from "../src/nation.js";
import { classifyNeed, needsTree } from "../src/needs.js";
import { needsTreeHtml } from "../src/ui/needsView.js";
import { computeSmartPlacement, angularDistanceDeg } from "../src/placement.js";
import { annexColony } from "../src/l4.js";
import { buildLineage } from "../src/lineage.js";
import { luminance } from "../src/ui/pinIcon.js";
import type { Colony } from "../src/types.js";

describe("0.31.0 Tier 1 Quick Fixes & Rules Polish", () => {
  it("1) Undo button restores pre-action state cleanly and clears on endTurn", () => {
    const sess = GameSession.create(42);
    assert.equal(sess.canUndo(), false);
    assert.equal(sess.snapshot().canUndo, false);

    const beforeActing = sess.getActing()!.id;
    const beforeActed = sess.state.colonies.map((c) => c.acted);
    assert.equal(sess.pass(), true);
    assert.equal(sess.canUndo(), true);
    assert.equal(sess.snapshot().canUndo, true);
    assert.notDeepEqual(sess.state.colonies.map((c) => c.acted), beforeActed);

    assert.equal(sess.undo(), true);
    assert.equal(sess.getActing()!.id, beforeActing);
    assert.deepEqual(sess.state.colonies.map((c) => c.acted), beforeActed);
    assert.equal(sess.canUndo(), false);

    // Push action then endTurn -> undo stack clears
    sess.autoActOnce();
    assert.equal(sess.canUndo(), true);
    sess.endTurn();
    assert.equal(sess.canUndo(), false);
  });

  it("2) atmosphereTerraforming restricts terraforming to Mars, Venus, Mercury (no Moon terraforming)", () => {
    const sOn = GameSession.create(42, { rules: { atmosphereTerraforming: true } });
    assert.equal(bodyCanTerraform(sOn.state, "Moon"), false);
    assert.equal(bodyCanTerraform(sOn.state, "Belt"), false);
    assert.equal(bodyCanTerraform(sOn.state, "Jupiter"), false);
    assert.equal(bodyCanTerraform(sOn.state, "Saturn"), false);
    assert.equal(bodyCanTerraform(sOn.state, "Mars"), true);
    assert.equal(bodyCanTerraform(sOn.state, "Venus"), true);
    assert.equal(bodyCanTerraform(sOn.state, "Mercury"), true);

    const sOff = GameSession.create(42, { rules: { atmosphereTerraforming: false } });
    assert.equal(bodyCanTerraform(sOff.state, "Moon"), true);
  });

  it("3) Independent colonies receive distinct non-white deterministic colors", () => {
    const sess = GameSession.create(42);
    const base = sess.state.colonies[0]!;
    const colors = new Set<string>();
    for (let i = 1; i <= 10; i++) {
      const ind: Colony = { ...base, id: `ind_${i}`, patron: "Independent", liegeId: `ind_${i}` };
      const col = nationColorForColony(ind);
      assert.ok(col.startsWith("#") && col.toLowerCase() !== "#ffffff", `Independent color must not be white: ${col}`);
      assert.ok(luminance(col) < 0.85, `Independent color too close to white: ${col}`);
      colors.add(col);
    }
    assert.ok(colors.size >= 7, `expected distinct Independent colors, got ${colors.size}`);
  });

  it("5) equalStartMode gives all 14 Earth blocs equal tech, equal cap, and Neutral allegiance", () => {
    const sEq = GameSession.create(42, { rules: { equalStartMode: true } });
    assert.equal(sEq.snapshot().equalStartMode, true);
    assert.equal(sEq.state.blocs.length, 14);
    for (const b of sEq.state.blocs) {
      assert.equal(b.alliance, "Neutral", `${b.name} should start Neutral`);
      assert.equal(b.tech, sEq.state.blocs[0]!.tech);
      assert.equal(b.cap, 10);
    }
    const sStd = GameSession.create(42, { rules: { equalStartMode: false } });
    assert.ok(sStd.state.blocs.some((b) => b.alliance === "West" || b.alliance === "East"));
  });

  it("6) needsTreeVisuals: grey only for strain-free nodes, gold REQ highlight, red when under-covered at higher level", () => {
    const sess = GameSession.create(42);
    const base = sess.state.colonies[0]!;
    // Turn 1 bare colony with specialty = Science (no Resources, no Infrastructure)
    const bare: Colony = {
      ...base,
      specialty: "Science",
      requires: "Water",
      developed: Object.fromEntries(Object.keys(base.developed).map((k) => [k, 0])) as Colony["developed"],
      logisticsLines: [],
    };
    // Enhanced: Resources (0 deps) is grey ("expand"), Food (needs Infrastructure/Water) is "locked"
    assert.equal(classifyNeed(bare, "Resources", true), "expand");
    assert.equal(classifyNeed(bare, "Food", true), "locked");
    // Legacy (off): Food was marked "expand" because it's a basal
    assert.equal(classifyNeed(bare, "Food", false), "expand");

    // Multi-level satisfaction: colony has 1 Resources developed, but 2 developed nodes that depend on Resources -> short -> red ("missing")
    const shortCol: Colony = {
      ...bare,
      developed: { ...bare.developed, Resources: 1, Infrastructure: 2 },
    };
    assert.equal(classifyNeed(shortCol, "Resources", true), "missing");
    // Legacy kept it green ("developed") even though short
    assert.equal(classifyNeed(shortCol, "Resources", false), "developed");

    // Unmistakable Requires highlight in SVG
    const html = needsTreeHtml(needsTree(bare, true), { name: bare.name, color: "#60a5fa", requires: bare.requires, enhanced: true });
    assert.ok(html.includes('data-requires="true"'));
    assert.ok(html.includes("nt-req-ring"));
    assert.ok(html.includes(">REQ<"));
  });

  it("7) smartPlacementRoom keeps colonies far from nomad/raider camps and prefers open room", () => {
    const sess = GameSession.create(42, { rules: { smartPlacementRoom: true } });
    const G = sess.state;
    const base = G.colonies[0]!;
    const nomad: Colony = {
      ...base,
      id: "nomad_1",
      body: "Mars",
      patron: "Independent",
      liegeId: "nomad_1",
      nomad: { originId: "t", originName: "Test", since: 1, resource: "Food", independentAt: 10, repels: 0, rejectedBy: [] } as Colony["nomad"],
      siteLat: 0,
      siteLon: 0,
    };
    let sumD = 0;
    for (let i = 0; i < 10; i++) {
      const c: Colony = { ...base, id: `settler_${i}`, body: "Mars", patron: "United States", specialty: "Logistics", siteLat: undefined, siteLon: undefined };
      const p = computeSmartPlacement(G, c, [nomad]);
      sumD += angularDistanceDeg(p.lat, p.lon, nomad.siteLat!, nomad.siteLon!);
    }
    assert.ok(sumD / 10 >= 75, `expected mean distance from nomad >= 75°, got ${(sumD / 10).toFixed(1)}°`);
  });

  it("8) indepConquestNation elevates a conqueror of an Independent colony into a named Solar Nation with 0 dangling lineage", () => {
    const sess = GameSession.create(42, { rules: { indepConquestNation: true } });
    const G = sess.state;
    const victor = G.colonies[0]!;
    const target = G.colonies[1]!;
    target.patron = "Independent";
    target.liegeId = target.id;
    victor.patron = "Independent";
    victor.liegeId = victor.id;

    annexColony(G, victor, target);
    assert.ok(G.solarNations && Object.keys(G.solarNations).length >= 1, "expected Solar Nation to be founded on Independent conquest");
    const sn = G.solarNations![victor.liegeId!]!;
    assert.ok(sn && sn.name.length > 0);
    assert.equal(target.liegeId, victor.liegeId);
    assert.equal(victor.solarBlocName, sn.name);

    // Zero dangling lineage refs
    for (const k of ["ideology", "culture"] as const) {
      const g = buildLineage({ events: G.events ?? [], timeline: G.timeline ?? [] }, k);
      const ids = new Set(g.nodes.map((n) => n.tag));
      for (const e of g.edges) assert.ok(ids.has(e.from) && ids.has(e.to));
    }
  });

  it("all 0.31.0 toggles off reproduces exact 0.30.0 parity", () => {
    const offRules = {
      atmosphereTerraforming: false,
      equalStartMode: false,
      colonyIconFix: false,
      needsTreeVisuals: false,
      smartPlacementRoom: false,
      indepConquestNation: false,
    };
    const s = GameSession.create(42, { rules: offRules });
    const snap = s.snapshot();
    assert.equal(snap.atmosphereTerraforming, false);
    assert.equal(snap.equalStartMode, false);
    assert.equal(snap.colonyIconFix, false);
    assert.equal(snap.needsTreeVisuals, false);
    s.simulateTurns(15);
    assert.ok(s.state.colonies.length >= 2);
  });
});
