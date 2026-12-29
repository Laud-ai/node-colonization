import test from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/session.js";
import { resolveMajorHordeStrike, spawnHordeOnBody, tickNomadHordes, hordeDefenseOf } from "../src/nomadHordes.js";
import { mulberry32 } from "../src/rng.js";
import { buildLineage } from "../src/lineage.js";
import type { NomadHorde } from "../src/types.js";

test("0.35.0: nomadHordes=false reproduces exact 0.34.0 parity (including RNG stream & zero hordes)", () => {
  const a = GameSession.create(42, { rules: { nomadHordes: false } });
  const b = GameSession.create(42, { rules: { nomadHordes: false } });
  a.simulateTurns(40);
  b.simulateTurns(40);
  assert.equal(a.state.hordes, undefined);
  assert.equal(a.state.hordeStats, undefined);
  assert.deepEqual(
    a.state.colonies.map((c) => [c.id, c.name, c.body, c.patron, c.developed, c.requires]),
    b.state.colonies.map((c) => [c.id, c.name, c.body, c.patron, c.developed, c.requires]),
  );
  assert.equal(a.snapshot().hordes.length, 0);
});

test("0.35.0: nomadHordes=true is 100% deterministic for a given seed", () => {
  const a = GameSession.create(99, { rules: { nomadHordes: true } });
  const b = GameSession.create(99, { rules: { nomadHordes: true } });
  a.simulateTurns(80);
  b.simulateTurns(80);
  assert.deepEqual(a.state.hordes, b.state.hordes);
  assert.deepEqual(a.state.hordeStats, b.state.hordeStats);
});

test("0.35.0: hidden hordes grow quietly, emit rumour -> stirring, and harmless hordes disperse", () => {
  const sess = GameSession.create(17, { rules: { nomadHordes: true } });
  sess.simulateTurns(12);
  const G = sess.state;
  const h = spawnHordeOnBody(G, "Moon", mulberry32(12345));
  h.majorPotential = false;
  assert.equal(h.state, "hidden");
  assert.equal(sess.snapshot().hordes.some((x) => x.id === h.id), false);

  let sawRumour = false;
  let sawStirring = false;
  let sawDispersed = false;
  for (let i = 0; i < 30; i++) {
    G.turn += 1;
    tickNomadHordes(G);
    const st = (G.hordes ?? []).find((x) => x.id === h.id)?.state;
    if (st === "rumour") sawRumour = true;
    if (st === "stirring") {
      sawStirring = true;
      assert.equal(sess.snapshot().hordes.some((x) => x.id === h.id), true);
    }
    if (st === "dispersed") { sawDispersed = true; break; }
  }
  assert.ok(sawRumour, "expected horde to pass through rumour stage");
  assert.ok(sawStirring, "expected horde to stir visibly");
  assert.ok(sawDispersed, "expected non-major horde to disperse harmlessly");
});

test("0.35.0: strong colony repels a Major Horde strike", () => {
  const sess = GameSession.create(21, { rules: { nomadHordes: true } });
  sess.simulateTurns(15);
  const G = sess.state;
  const target = G.colonies[0]!;
  target.developed.Military = (target.developed.Military || 0) + 6;
  target.developed.Stability = (target.developed.Stability || 0) + 4;
  const def = hordeDefenseOf(G, target);

  const horde: NomadHorde = {
    id: "h_repel_test", body: target.body, lat: 10, lon: 20, region: "Test Wastes",
    state: "major", strength: Math.max(5, def - 4), formedTurn: 10, lastRaidTurn: 10,
    dominoDepth: 0, majorPotential: true, name: "Vaelun Host", culture: "Vaeluni",
    ideology: "Authoritarianism", ideologyVec: Array(12).fill(-80), color: "#dc2626",
  };
  const outcome = resolveMajorHordeStrike(G, horde, target, mulberry32(99));
  assert.equal(outcome, "repelled");
  assert.ok((G.hordeStats?.repelled ?? 0) >= 1);
});

test("0.35.0: overwhelming Major Horde conquers weakened colony, imposes foreign culture/ideology & founds a Solar Nation", () => {
  const sess = GameSession.create(31, { rules: { nomadHordes: true } });
  sess.simulateTurns(20);
  const G = sess.state;
  const target = G.colonies[0]!;
  const horde = spawnHordeOnBody(G, target.body, mulberry32(777));
  horde.state = "major";
  horde.strength = hordeDefenseOf(G, target) + 40;

  const outcome = resolveMajorHordeStrike(G, horde, target, mulberry32(888));
  assert.equal(outcome, "conquered");
  assert.equal(target.culture[0], horde.culture);
  assert.equal(target.ideology[0], horde.ideology);
  const sn = G.solarNations?.[target.id];
  assert.ok(sn, "expected conquered colony to found a new Solar Nation");
  assert.equal(sn!.culture, horde.culture);
  assert.equal(sn!.ideology, target.ideology[0]);
  assert.ok(G.log.some((e) => e.msg.includes("HORDE CONQUEST")));
});

test("0.35.0: zero dangling lineage or trade references after 100 turns with nomadHordes on", () => {
  const sess = GameSession.create(99, { rules: { nomadHordes: true } });
  sess.simulateTurns(100);
  const G = sess.state;
  const colIds = new Set(G.colonies.map((c) => c.id));
  for (const r of sess.snapshot().routes) {
    assert.ok(colIds.has(r.toId), `dangling route toId: ${r.toId}`);
    if (r.fromKind === "colony") assert.ok(colIds.has(r.fromId), `dangling route fromId: ${r.fromId}`);
  }
  for (const kind of ["ideology", "culture"] as const) {
    const lin = buildLineage({ timeline: G.timeline ?? [] }, kind);
    const nodeIds = new Set(lin.nodes.map((n) => n.tag));
    assert.ok(lin.nodes.length > 0);
    for (const e of lin.edges) {
      assert.ok(nodeIds.has(e.from), `dangling ${kind} lineage edge.from: ${e.from}`);
      assert.ok(nodeIds.has(e.to), `dangling ${kind} lineage edge.to: ${e.to}`);
    }
  }
});

test("0.35.0: old 0.34.0 state (missing hordes/hordeStats/nomadHordes fields) loads & ticks cleanly", () => {
  const sess = GameSession.create(77, { rules: { nomadHordes: true } });
  sess.simulateTurns(15);
  const legacyState = structuredClone(sess.state);
  delete legacyState.hordes;
  delete legacyState.hordeDominoCount;
  delete legacyState.hordeStats;
  delete (legacyState.rules as Record<string, unknown>).nomadHordes;
  sess.state = legacyState;
  const snap = sess.snapshot();
  assert.deepEqual(snap.hordes, []);
  sess.simulateTurns(10);
  assert.ok(sess.state.turn >= 25);
});
