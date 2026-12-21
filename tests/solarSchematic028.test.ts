import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/session.js";
import { renderSolarSchematicSvg } from "../src/ui/solarSchematic.js";
import type { Body } from "../src/types.js";

describe("0.28.0 Schematic Solar Map", () => {
  it("exposes schematicSolarMap rule (default on, legacy/off parity)", () => {
    const sOn = GameSession.create(42);
    assert.equal(sOn.snapshot().schematicSolarMap, true);
    const sOff = GameSession.create(42, { rules: { schematicSolarMap: false } });
    assert.equal(sOff.snapshot().schematicSolarMap, false);
  });

  it("aggregates interBodyRoutes and solarNationBodies cleanly in UiSnapshot", () => {
    const sess = GameSession.create(42);
    sess.simulateTurns(95);
    const snap = sess.snapshot();
    assert.ok(Array.isArray(snap.interBodyRoutes));
    for (const r of snap.interBodyRoutes) {
      assert.notEqual(r.from, r.to, "interBodyRoutes must only connect distinct bodies");
      assert.ok(r.count >= 1);
      assert.equal(typeof r.war, "boolean");
      assert.ok(r.majorNationColor.startsWith("#") || r.majorNationColor.length > 0);
    }
    const bodies: Body[] = ["Moon", "Mars", "Belt", "Venus", "Mercury", "Jupiter", "Saturn"];
    for (const b of bodies) {
      assert.ok(Array.isArray(snap.solarNationBodies[b]), `solarNationBodies[${b}] should be array`);
      for (const sn of snap.solarNationBodies[b]) {
        assert.ok(sn.name.length > 0);
        assert.ok(sn.count >= 1);
      }
    }
    assert.ok(snap.interBodyRoutes.length > 0, "expected active inter-body logistics routes by T95");
  });

  it("renders 7-body SVG schematic with all bodies, arcs, cap rings, Solar Nation halos, and colony pips", () => {
    const sess = GameSession.create(42);
    sess.simulateTurns(95);
    const snap = sess.snapshot();
    // Ensure at least one Solar Nation entry is exercised even on seeds without one by T95
    const testSnap = {
      ...snap,
      solarNationBodies: {
        ...snap.solarNationBodies,
        Moon: snap.solarNationBodies.Moon.length
          ? snap.solarNationBodies.Moon
          : [{ name: "Lunar Commonwealth", color: "#38bdf8", count: 4 }],
      },
    };
    const svg = renderSolarSchematicSvg(testSnap, { showRoutes: true });
    assert.ok(svg.includes('data-bodies="7"'));
    assert.ok(svg.includes('data-more-bodies="true"'));
    for (const b of ["Mercury", "Venus", "Moon", "Mars", "Belt", "Jupiter", "Saturn"]) {
      assert.ok(svg.includes(`data-sch-body="${b}"`), `missing body node ${b}`);
    }
    assert.ok(svg.includes('class="sch-sn-halo"'), "expected Solar Nation halo");
    assert.ok(svg.includes('class="sch-cap-arc'), "expected cap-fill progress arc");
    assert.ok(svg.includes("data-sch-colony="), "expected clickable colony pips");
    assert.ok(svg.includes('data-sch-route="'), "expected inter-body route arcs");
    const svgNoRoutes = renderSolarSchematicSvg(testSnap, { showRoutes: false });
    assert.ok(!svgNoRoutes.includes('data-sch-route="'), "showRoutes: false should hide route arcs");
  });

  it("adapts SVG schematic to 3-body system when moreBodies is false", () => {
    const sess = GameSession.create(42, { rules: { moreBodies: false } });
    sess.simulateTurns(40);
    const snap = sess.snapshot();
    const svg = renderSolarSchematicSvg(snap);
    assert.ok(svg.includes('data-bodies="3"'));
    assert.ok(svg.includes('data-more-bodies="false"'));
    for (const b of ["Moon", "Mars", "Belt"]) {
      assert.ok(svg.includes(`data-sch-body="${b}"`), `missing core body ${b}`);
    }
    for (const b of ["Venus", "Mercury", "Jupiter", "Saturn"]) {
      assert.ok(!svg.includes(`data-sch-body="${b}"`), `extended body ${b} should not render when moreBodies is false`);
    }
  });
});
