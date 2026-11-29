import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyRules } from "../src/rules.js";
import { createGame } from "../src/engine.js";
import { mulberry32 } from "../src/rng.js";
import { nameIdeologyParts, voidMinOf, ideologyRadarSvg } from "../src/ideology.js";
import { ethnoDistOf } from "../src/culture.js";
import { fitLane, gapLabel } from "../src/ui/historyViews.js";

const game = (rules: Record<string, number | boolean> = {}) => { const G = createGame(5, mulberry32(5)); applyRules(G, rules); return G; };

describe("0.24.0.1 lineage / radar polish + naming tune", () => {
  it("gap labels are single-line and do not repeat a lone turn", () => {
    assert.equal(gapLabel(12, 14), "T13");
    assert.equal(gapLabel(1, 4), "T2–T3");
    assert.ok(!gapLabel(1, 9).includes("omitted"));
  });
  it("lanes shrink to fit the window, then stop at a minimum (canvas scrolls)", () => {
    assert.deepEqual(fitLane(undefined, 3), { colW: 176, nodeW: 158 });
    const n = fitLane(360, 3);
    assert.ok(n.colW < 176 && n.colW >= 124 && n.nodeW === n.colW - 18);
    assert.equal(fitLane(200, 5).colW, 124);
    assert.equal(fitLane(4000, 2).colW, 176);
  });
  it("ideoVoidStrict needs 7 extreme axes; off = tool's 6", () => {
    const v = [90, 90, 90, 90, 90, 90, 10, 10, 10, 10, 10, 10];
    assert.equal(nameIdeologyParts(v, 0, voidMinOf(game({ ideoVoidStrict: false }))).prefix, "Void ");
    assert.equal(nameIdeologyParts(v, 0, voidMinOf(game())).prefix, "Off-Compass ");
    assert.equal(nameIdeologyParts(v).prefix, "Void ");
  });
  it("ethnoLoose uses the loose distance; off = ethnoIwDist", () => {
    assert.equal(ethnoDistOf(game()), 0.28);
    assert.equal(ethnoDistOf(game({ ethnoLoose: false })), 0.85);
  });
  it("radar draws both Overton edges (display convention) and a two-row legend", () => {
    const z = new Array(12).fill(0);
    const lo = z.map(() => -40), hi = z.map(() => 40);
    const svg = ideologyRadarSvg(z, z, 280, { lo, hi }, { era: 0, showEra: true });
    assert.match(svg, /data-overton="1"/);
    assert.match(svg, /data-overton-edge="top"/);
    assert.match(svg, /data-overton-edge="bottom"/);
    assert.match(svg, /Overton top edge/);
    const ys = [...svg.matchAll(/class="ideo-legend-label">([^<]+)</g)].length;
    assert.equal(ys, 4);
    assert.doesNotMatch(ideologyRadarSvg(z, z, 280, null), /data-overton/);
  });
});
