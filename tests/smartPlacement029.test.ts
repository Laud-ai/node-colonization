import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/session.js";
import {
  BODY_REGIONS,
  angularDistanceDeg,
  computeSmartPlacement,
  isSpecialtyBiomeMatch,
} from "../src/placement.js";
import type { Body, Colony } from "../src/types.js";

describe("0.29.0 Smart Colony Placement", () => {
  it("smartColonyPlacement rule defaults on and off reproduces 0.28.0 parity", () => {
    const sOn = GameSession.create(42);
    const snapOn = sOn.snapshot();
    assert.equal(snapOn.smartColonyPlacement, true);
    assert.ok(snapOn.colonies.length > 0);
    for (const c of snapOn.colonies) {
      assert.equal(typeof c.siteLat, "number");
      assert.equal(typeof c.siteLon, "number");
      assert.ok(c.siteRegion && c.siteRegion.length > 0);
      assert.ok(c.siteBiome && c.siteBiome.length > 0);
    }

    const sOff = GameSession.create(42, { rules: { smartColonyPlacement: false } });
    const snapOff = sOff.snapshot();
    assert.equal(snapOff.smartColonyPlacement, false);
    for (const c of snapOff.colonies) {
      assert.equal(c.siteLat, undefined);
      assert.equal(c.siteLon, undefined);
      assert.equal(c.siteRegion, undefined);
    }
  });

  it("matches colony specialties strongly to preferred biomes (Water -> ice, Energy -> solar, Science -> science)", () => {
    const sess = GameSession.create(1337);
    const G = sess.state;
    const bodies: Body[] = ["Moon", "Mars", "Venus", "Mercury", "Belt", "Jupiter", "Saturn"];
    let waterHits = 0, waterTotal = 0;
    let energyHits = 0, energyTotal = 0;
    let scienceHits = 0, scienceTotal = 0;

    for (const body of bodies) {
      const regions = BODY_REGIONS[body];
      const byName = new Map(regions.map((r) => [r.region, r]));
      const fakeBase = G.colonies[0]!;
      for (let i = 0; i < 6; i++) {
        const cw: Colony = { ...fakeBase, id: `w_${body}_${i}`, body, specialty: "Water", siteLat: undefined, siteLon: undefined };
        const pw = computeSmartPlacement(G, cw, []);
        waterTotal++;
        if (byName.get(pw.region)?.tags.includes("ice")) waterHits++;

        const ce: Colony = { ...fakeBase, id: `e_${body}_${i}`, body, specialty: "Energy", siteLat: undefined, siteLon: undefined };
        const pe = computeSmartPlacement(G, ce, []);
        energyTotal++;
        if (byName.get(pe.region)?.tags.includes("solar")) energyHits++;

        const cs: Colony = { ...fakeBase, id: `s_${body}_${i}`, body, specialty: "Science", siteLat: undefined, siteLon: undefined };
        const ps = computeSmartPlacement(G, cs, []);
        scienceTotal++;
        const sTags = byName.get(ps.region)?.tags ?? [];
        if (sTags.includes("science") || sTags.includes("exotic")) scienceHits++;
      }
    }
    assert.ok(waterHits / waterTotal >= 0.85, `expected Water->ice >= 85%, got ${(100 * waterHits / waterTotal).toFixed(1)}%`);
    assert.ok(energyHits / energyTotal >= 0.85, `expected Energy->solar >= 85%, got ${(100 * energyHits / energyTotal).toFixed(1)}%`);
    assert.ok(scienceHits / scienceTotal >= 0.85, `expected Science->science/exotic >= 85%, got ${(100 * scienceHits / scienceTotal).toFixed(1)}%`);
  });

  it("clusters same-faction colonies closer than rival-bloc colonies on the same body", () => {
    const sess = GameSession.create(99);
    const G = sess.state;
    const base = G.colonies[0]!;
    // Anchor a US colony (West) and a China colony (East) at opposite sides of Mars
    const usAnchor: Colony = { ...base, id: "us_0", body: "Mars", patron: "US", specialty: "Logistics", siteLat: 10, siteLon: -90 };
    const cnAnchor: Colony = { ...base, id: "cn_0", body: "Mars", patron: "China", specialty: "Logistics", siteLat: 10, siteLon: 90 };
    const placed = [usAnchor, cnAnchor];
    let friendD = 0, rivalD = 0, n = 0;
    for (let i = 1; i <= 12; i++) {
      const c: Colony = { ...base, id: `us_${i}`, body: "Mars", patron: "US", specialty: "Logistics", siteLat: undefined, siteLon: undefined };
      const p = computeSmartPlacement(G, c, placed);
      friendD += angularDistanceDeg(p.lat, p.lon, usAnchor.siteLat!, usAnchor.siteLon!);
      rivalD += angularDistanceDeg(p.lat, p.lon, cnAnchor.siteLat!, cnAnchor.siteLon!);
      n++;
    }
    assert.ok(friendD / n < rivalD / n, `expected friendly mean dist (${(friendD / n).toFixed(1)}°) < rival mean dist (${(rivalD / n).toFixed(1)}°)`);
  });

  it("enforces minimum angular separation with zero stacked pins across all 7 bodies", () => {
    const sess = GameSession.create(42);
    const G = sess.state;
    const base = G.colonies[0]!;
    const bodies: Body[] = ["Moon", "Mars", "Venus", "Mercury", "Belt", "Jupiter", "Saturn"];
    for (const body of bodies) {
      const placed: Colony[] = [];
      for (let i = 0; i < 12; i++) {
        const c: Colony = {
          ...base,
          id: `sep_${body}_${i}`,
          body,
          patron: i % 2 === 0 ? "US" : "China",
          specialty: i % 3 === 0 ? "Water" : i % 3 === 1 ? "Energy" : "Logistics",
          siteLat: undefined,
          siteLon: undefined,
        };
        const p = computeSmartPlacement(G, c, placed);
        for (const prev of placed) {
          if (body === "Belt" && prev.siteRock !== p.rock) continue;
          const d = angularDistanceDeg(p.lat, p.lon, prev.siteLat!, prev.siteLon!);
          assert.ok(d >= 9.5, `stacked pins on ${body}: ${d.toFixed(2)}°`);
        }
        placed.push({ ...c, siteLat: p.lat, siteLon: p.lon, siteRock: p.rock, siteRegion: p.region, siteBiome: p.biome });
      }
    }
  });

  it("is 100% deterministic for a given seed and stable across turns", () => {
    const a = GameSession.create(202604);
    const b = GameSession.create(202604);
    a.simulateTurns(40);
    b.simulateTurns(40);
    const sa = a.snapshot();
    const sb = b.snapshot();
    assert.equal(sa.colonies.length, sb.colonies.length);
    for (let i = 0; i < sa.colonies.length; i++) {
      assert.equal(sa.colonies[i]!.siteLat, sb.colonies[i]!.siteLat);
      assert.equal(sa.colonies[i]!.siteLon, sb.colonies[i]!.siteLon);
      assert.equal(sa.colonies[i]!.siteRegion, sb.colonies[i]!.siteRegion);
    }
    // Check stability across an additional turn
    const id0 = sa.colonies[0]!.id;
    const lat0 = sa.colonies[0]!.siteLat;
    const reg0 = sa.colonies[0]!.siteRegion;
    a.simulateTurns(5);
    const after = a.snapshot().colonies.find((c) => c.id === id0);
    if (after) {
      assert.equal(after.siteLat, lat0);
      assert.equal(after.siteRegion, reg0);
    }
    // Sanity check helper export
    assert.equal(isSpecialtyBiomeMatch("Water", ["ice"]), true);
  });
});
