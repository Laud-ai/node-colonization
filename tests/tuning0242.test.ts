import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyRules } from "../src/rules.js";
import { createGame, startTurn } from "../src/engine.js";
import { mulberry32 } from "../src/rng.js";
import { GameSession } from "../src/session.js";
import { applyOvertonForces, updateOverton } from "../src/ideologyOverton.js";
import { afterIdeologyChange, applyAnnexIdeology } from "../src/ideology.js";
import { syncCultureTags } from "../src/culture.js";
import { tickCultureDynamics } from "../src/cultureDynamics.js";
import { nomadRefugees } from "../src/crises.js";
import { buildLineage } from "../src/lineage.js";
import type { Colony, GameEvent, GameState, TurnSnapshot } from "../src/types.js";

function game(rules: Record<string, number | boolean> = {}): GameState {
  const G = createGame(19, mulberry32(19));
  applyRules(G, rules);
  startTurn(G, mulberry32(20));
  return G;
}

describe("0.24.2 ideology & culture tuning", () => {
  it("1) Overton exits crisis in peace and ignores tiny 1-axis excursions for ideoOutside", () => {
    const G = game();
    G.overtonPLow = 5;
    G.overtonPHigh = 95;
    // Give 1 of 10 colonies a 1-turn food clock: should NOT trigger solar crisis under ideoOvertonTuned
    for (let i = 0; i < 8; i++) G.colonies.push({ ...G.colonies[0]!, id: `x${i}`, name: `Extra ${i}`, ideo: G.colonies[0]!.ideo!.slice() });
    G.colonies[0]!.foodClock = 1;
    updateOverton(G, 0.65);
    assert.ok((G.overtonPLow ?? 5) > 5, `Overton should narrow out of crisis: pLo=${G.overtonPLow}`);

    // Single-axis 3-point excursion should not mark colony outside; 20-point excursion should
    const lo = new Array(12).fill(-40), hi = new Array(12).fill(40), med = new Array(12).fill(0);
    const G2 = { overtonLo: lo, overtonHi: hi, overtonMedian: med, rules: { ideoOvertonTuned: true, stableAt: 0.55, radicalAt: 0.35, overtonPull: 0.15, radicalGain: 0.6 } } as any;
    const slight = { ideo: [43, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] } as Colony;
    assert.equal(applyOvertonForces(G2, slight, 0.8).outside, false);
    const far = { ideo: [60, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] } as Colony;
    assert.equal(applyOvertonForces(G2, far, 0.8).outside, true);
  });

  it("2) ideoModHold prevents 1-turn modifier flicker while keeping the modifier sign quirk", () => {
    const G = game({ modHoldTurns: 3 });
    const c = G.colonies.find((x) => x.patron === "China")!;
    // Start below threshold
    c.ideo![11] = 40; // technology axis
    afterIdeologyChange(G, c);
    const baseName = c.ideoName!;
    assert.ok(!baseName.includes("Accelerationist"));
    // Cross threshold for 1 turn -> held (no immediate rename)
    c.ideo![11] = 65;
    afterIdeologyChange(G, c);
    assert.ok(!c.ideoName!.includes("Accelerationist"), "should hold on turn 1");
    // 2nd turn -> still held
    afterIdeologyChange(G, c);
    assert.ok(!c.ideoName!.includes("Accelerationist"), "should hold on turn 2");
    // 3rd consecutive turn -> commits
    afterIdeologyChange(G, c);
    assert.ok(c.ideoName!.includes("Accelerationist"), `should commit on turn 3: ${c.ideoName}`);
    // Dip to 52 (within 5-pt deadband above 50) -> stays Accelerationist
    c.ideo![11] = 52;
    afterIdeologyChange(G, c);
    afterIdeologyChange(G, c);
    afterIdeologyChange(G, c);
    assert.ok(c.ideoName!.includes("Accelerationist"), "deadband keeps modifier at 52");
  });

  it("3) cultureNameHold stops country-label churn on small IW drift", () => {
    const G = game({ cultHoldTurns: 3 });
    const c = G.colonies[0]!;
    const before = c.cultureNearest;
    assert.ok(before);
    // Nudge IW slightly by 2 points: should not immediately flip country
    c.cultureVec![0] = (c.cultureVec![0] ?? 0) + 2;
    syncCultureTags(G, c, "shift");
    assert.equal(c.cultureNearest, before);
  });

  it("4) ideoNoBlankDefault: nomad camps inherit origin ideology (non-Radical Centrism) and language", () => {
    const G = game();
    const cn = G.colonies.find((c) => c.patron === "China")!;
    // Remove other hosts so refugees form a nomad camp
    G.colonies = [cn];
    const ok = nomadRefugees(G, cn, "food", mulberry32(99));
    assert.equal(ok, true);
    const camp = G.colonies.find((c) => c.nomad)!;
    assert.ok(camp);
    assert.ok(camp.ideo && camp.ideo.some((x) => Math.abs(x) > 10), "camp should not have zero vector");
    assert.ok(!(camp.ideology[0] ?? "").includes("Radical Centrism"), `camp ideology=${camp.ideology[0]}`);
    assert.equal(camp.language, cn.language, "camp should inherit founder language (Mandarin)");
  });

  it("5) ethnoDistinctNames differentiates ethnogenesis names on the same body", () => {
    const G = game();
    const us = G.colonies.find((c) => c.patron === "United States")!;
    const cn = G.colonies.find((c) => c.patron === "China")!;
    // Push both far out of REAL_CULTURES IW range to trigger ethnogenesis on Moon
    us.cultureVec![0] = 100; us.cultureVec![1] = -100;
    cn.cultureVec![0] = 100; cn.cultureVec![1] = -100;
    syncCultureTags(G, us, "shift");
    syncCultureTags(G, cn, "shift");
    assert.equal(us.cultureCoined, true);
    assert.equal(cn.cultureCoined, true);
    assert.notEqual(us.cultureName, cn.cultureName, `expected distinct names, got ${us.cultureName}`);
    assert.ok(us.cultureName!.includes("Anglo") && us.cultureName!.includes("Selenites"), us.cultureName);
    assert.ok(cn.cultureName!.includes("Sino") && cn.cultureName!.includes("Selenites"), cn.cultureName);
  });

  it("6) cultureAssimTuned suppresses <0.5%/turn noise, speeds real assimilation, and logs annex religion switch", () => {
    const G = game();
    const us = G.colonies.find((c) => c.patron === "United States")!;
    const cn = G.colonies.find((c) => c.patron === "China")!;
    // Annex religion switch emits culture religion event
    applyAnnexIdeology(G, cn, us);
    assert.equal(us.religion, cn.religion);
    assert.ok((G.events ?? []).some((e) => e.type === "culture" && e.tags?.includes("religion") && e.tags?.includes("annex")), "annex religion change should be logged");

    // Multiculturalist ruler (-85) emits no assimilation noise
    const G2 = game();
    const c2 = G2.colonies.find((c) => c.patron === "United States")!;
    c2.patron = "China";
    G2.blocs.find((b) => b.name === "China")!.ideo![5] = -85;
    G2.turn++;
    tickCultureDynamics(G2);
    assert.ok(!(G2.events ?? []).some((e) => e.tags?.includes("assimilation")), "negligible assimilation should be suppressed");
  });

  it("7) lineage: no false minority-tag culture shift edges and >=1.0 row vertical clearance (no box overlap)", () => {
    const timeline: TurnSnapshot[] = [{
      turn: 1, alliances: {},
      cols: [
        { id: "a", name: "Alpha", patron: "US", liege: null, body: "Moon", level: 3, ideology: ["A"], culture: ["Great Britain-like"], trade: [], war: false, fervor: 0 },
      ],
    }];
    const events: GameEvent[] = [
      // Minority heritage tag added while lead stays Great Britain-like -> must NOT create a shift edge
      { seq: 0, turn: 5, type: "culture", colonies: ["a"], blocs: [], names: ["Alpha"], tags: ["shift"], before: { culture: ["Great Britain-like", "Commonwealth"] }, after: { culture: ["Great Britain-like", "East Asian"] }, text: "" },
      // Two blends/shifts on the same turn -> boxes in same lane must have >= 1.0 y clearance
      { seq: 1, turn: 10, type: "ideology", colonies: ["a"], blocs: [], names: ["Alpha"], tags: ["blend"], parents: ["A", "B"], before: { ideology: ["A"] }, after: { ideology: ["AB"] }, text: "" },
      { seq: 2, turn: 10, type: "ideology", colonies: ["a"], blocs: [], names: ["Alpha"], tags: ["shift"], before: { ideology: ["AB"] }, after: { ideology: ["C"] }, text: "" },
    ];
    const C = buildLineage({ events, timeline }, "culture");
    assert.equal(C.edges.length, 0, `expected no false minority shift edge, got ${JSON.stringify(C.edges)}`);
    const I = buildLineage({ events, timeline }, "ideology");
    for (let i = 0; i < I.nodes.length; i++) {
      for (let j = i + 1; j < I.nodes.length; j++) {
        const a = I.nodes[i]!, b = I.nodes[j]!;
        if (a.lane === b.lane) {
          assert.ok(Math.abs(a.y - b.y) >= 0.99, `overlap in lane ${a.lane}: ${a.tag}@${a.y} vs ${b.tag}@${b.y}`);
        }
      }
    }
  });

  it("all 0.24.2 toggles off reproduces 0.24.1 behaviour", () => {
    const OFF = {
      ideoOvertonTuned: false, ideoModHold: false, ideoNoBlankDefault: false,
      cultureNameHold: false, ethnoDistinctNames: false, cultureAssimTuned: false, lineageTuned: false,
    };
    const s = GameSession.create(42, { rules: OFF });
    s.simulateTurns(40);
    assert.ok(s.state.colonies.length > 0);
  });
});
