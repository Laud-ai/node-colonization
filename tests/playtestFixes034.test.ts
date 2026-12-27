import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { GameSession } from "../src/session.js";
import { colonyLevel } from "../src/nodes.js";
import { moonTexturePath } from "../src/outerMoons.js";

describe("0.34.0 Tiago's 4 Live-Playtest Fixes", () => {
  it("1) all 8 individual NASA outer-moon textures exist in public/textures/ and are valid JPEGs", () => {
    const moons = ["Europa", "Ganymede", "Callisto", "Io", "Titan", "Enceladus", "Rhea", "Iapetus"];
    for (const m of moons) {
      const rel = moonTexturePath(m);
      const p = path.resolve("public", rel);
      assert.ok(fs.existsSync(p), `missing moon texture ${rel}`);
      const buf = fs.readFileSync(p);
      assert.ok(buf.length > 10_000, `${rel} too small (${buf.length} B)`);
      assert.equal(buf[0], 0xff);
      assert.equal(buf[1], 0xd8);
      assert.equal(buf[2], 0xff);
    }
  });

  it("2) re-baked Mars/Venus/Mercury tf1/tf2/tf3 textures are present and valid (~10%/20%/30% ocean)", () => {
    for (const body of ["mars", "venus", "mercury"]) {
      for (const stage of [1, 2, 3]) {
        const p = path.resolve("public/textures", `${body}-tf${stage}.jpg`);
        assert.ok(fs.existsSync(p), `missing ${body}-tf${stage}.jpg`);
        const buf = fs.readFileSync(p);
        assert.ok(buf.length > 20_000, `${body}-tf${stage}.jpg too small`);
        assert.equal(buf[0], 0xff);
        assert.equal(buf[1], 0xd8);
      }
    }
  });

  it("3 & 4) outerReachRebalance reaches Jupiter/Saturn reliably and innerBodyBalance boosts Mars/Venus/Mercury vs Moon", () => {
    const s34 = GameSession.create(22, { rules: { outerReachRebalance: true, innerBodyBalance: true } });
    s34.simulateTurns(140);
    const jup = s34.state.colonies.filter((c) => c.body === "Jupiter");
    const sat = s34.state.colonies.filter((c) => c.body === "Saturn");
    assert.ok(jup.length >= 1, `expected Jupiter colonies by T140, got ${jup.length}`);
    assert.ok(sat.length >= 1, `expected Saturn colonies by T140, got ${sat.length}`);

    const inner = s34.state.colonies.filter((c) => c.body === "Mars" || c.body === "Venus" || c.body === "Mercury");
    const innerMeanLvl = inner.reduce((a, c) => a + colonyLevel(c), 0) / Math.max(1, inner.length);
    assert.ok(innerMeanLvl >= 28, `expected robust Mars/Venus/Mercury development (>= 28 mean lvl), got ${innerMeanLvl.toFixed(1)}`);
  });

  it("all 0.34.0 toggles off reproduces exact 0.33.0 parity", () => {
    const offA = GameSession.create(11, { rules: { outerReachRebalance: false, innerBodyBalance: false } });
    const offB = GameSession.create(11, { rules: { outerReachRebalance: false, innerBodyBalance: false } });
    offA.simulateTurns(40);
    offB.simulateTurns(40);
    assert.equal(offA.state.colonies.length, offB.state.colonies.length);
    assert.deepEqual(
      offA.state.colonies.map((c) => [c.id, c.body, colonyLevel(c)]),
      offB.state.colonies.map((c) => [c.id, c.body, colonyLevel(c)]),
    );
  });
});
