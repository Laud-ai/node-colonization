import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { GameSession } from "../src/session.js";
import { makeColony } from "../src/engine.js";
import {
  OUTER_MOONS,
  isGasGiantUninhabitable,
  pickOuterMoon,
  terraformingStage,
  terraformingStageFromFraction,
  texturePathForBody,
} from "../src/outerMoons.js";

describe("0.32.0 NASA Textures, Progressive Terraforming & Inhabitable Outer Moons", () => {
  it("1) all 15 NASA & progressive terraforming textures exist in public/textures/ and are valid JPEGs", () => {
    const dir = path.resolve("public/textures");
    const expected = [
      "moon.jpg", "mars.jpg", "venus.jpg", "mercury.jpg", "jupiter.jpg", "saturn.jpg",
      "mars-tf1.jpg", "mars-tf2.jpg", "mars-tf3.jpg",
      "venus-tf1.jpg", "venus-tf2.jpg", "venus-tf3.jpg",
      "mercury-tf1.jpg", "mercury-tf2.jpg", "mercury-tf3.jpg",
    ];
    for (const f of expected) {
      const p = path.join(dir, f);
      assert.ok(fs.existsSync(p), `missing texture ${f}`);
      const buf = fs.readFileSync(p);
      assert.ok(buf.length > 10_000, `texture ${f} too small (${buf.length} B)`);
      // JPEG magic bytes FF D8 FF
      assert.equal(buf[0], 0xff, `${f} invalid JPEG header[0]`);
      assert.equal(buf[1], 0xd8, `${f} invalid JPEG header[1]`);
      assert.equal(buf[2], 0xff, `${f} invalid JPEG header[2]`);
    }
  });

  it("2) terraforming texture stages (0..3) advance on Mars/Venus/Mercury and stay 0 on Moon & airless bodies", () => {
    for (const b of ["Mars", "Venus", "Mercury"] as const) {
      assert.equal(terraformingStageFromFraction(b, 0.0, true), 0);
      assert.equal(terraformingStageFromFraction(b, 0.24, true), 0);
      assert.equal(terraformingStageFromFraction(b, 0.25, true), 1);
      assert.equal(terraformingStageFromFraction(b, 0.54, true), 1);
      assert.equal(terraformingStageFromFraction(b, 0.55, true), 2);
      assert.equal(terraformingStageFromFraction(b, 0.84, true), 2);
      assert.equal(terraformingStageFromFraction(b, 0.85, true), 3);
      assert.equal(terraformingStageFromFraction(b, 1.0, true), 3);
      // Disabled toggle keeps stage at 0
      assert.equal(terraformingStageFromFraction(b, 1.0, false), 0);
      assert.equal(texturePathForBody(b, 2), `textures/${b.toLowerCase()}-tf2.jpg`);
    }
    // Moon, Belt, Jupiter, Saturn stay at stage 0 regardless of tf
    for (const b of ["Moon", "Belt", "Jupiter", "Saturn"] as const) {
      assert.equal(terraformingStage(b, 10, true), 0);
    }
  });

  it("3) outerMoonTargets marks Jupiter & Saturn uninhabitable, assigns 4+4 moons by niche, and honors player selection", () => {
    const sess = GameSession.create(42, { rules: { outerMoonTargets: true } });
    const G = sess.state;
    assert.equal(isGasGiantUninhabitable(G, "Jupiter"), true);
    assert.equal(isGasGiantUninhabitable(G, "Saturn"), true);
    assert.equal(isGasGiantUninhabitable(G, "Mars"), false);

    assert.deepEqual(OUTER_MOONS.Jupiter.map((m) => m.name), ["Europa", "Ganymede", "Callisto", "Io"]);
    assert.deepEqual(OUTER_MOONS.Saturn.map((m) => m.name), ["Titan", "Enceladus", "Rhea", "Iapetus"]);

    // Niche-aware AI moon selection
    assert.equal(pickOuterMoon(G, "Jupiter", "Water"), "Europa");
    assert.equal(pickOuterMoon(G, "Jupiter", "Energy"), "Io");
    assert.equal(pickOuterMoon(G, "Saturn", "Water"), "Enceladus");
    assert.equal(pickOuterMoon(G, "Saturn", "Population"), "Titan");

    // Player preferred outer moon target is honored on founding
    assert.equal(sess.setPreferredOuterMoon("Jupiter", "Callisto"), true);
    assert.equal(sess.setPreferredOuterMoon("Jupiter", "NotAMoon"), false);
    const col = makeColony(G, {
      patron: "United States",
      body: "Jupiter",
      specialty: "Water",
      requires: "Energy",
      culture: ["American"],
      ideology: ["Market"],
    });
    assert.equal(col.targetMoon, "Callisto");
  });

  it("4) all 0.32.0 toggles off reproduces exact 0.31.0 parity", () => {
    const sess = GameSession.create(42, { rules: { terraformingTextures: false, outerMoonTargets: false } });
    const snap = sess.snapshot();
    assert.equal(snap.terraformingTextures, false);
    assert.equal(snap.outerMoonTargets, false);
    assert.equal(isGasGiantUninhabitable(sess.state, "Jupiter"), false);
    assert.equal(isGasGiantUninhabitable(sess.state, "Saturn"), false);
    const col = makeColony(sess.state, {
      patron: "United States",
      body: "Jupiter",
      specialty: "Water",
      requires: "Energy",
      culture: ["American"],
      ideology: ["Market"],
    });
    assert.equal(col.targetMoon, undefined);
  });
});
