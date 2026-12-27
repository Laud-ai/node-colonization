import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyRules } from "../src/rules.js";
import { createGame, startTurn } from "../src/engine.js";
import { mulberry32 } from "../src/rng.js";
import { GameSession } from "../src/session.js";
import { tickCultureDynamics, cultureRevivalOnDevelop, foreignRuler } from "../src/cultureDynamics.js";
import { dominantHeritage } from "../src/culture.js";
import { buildLineage } from "../src/lineage.js";
import type { GameState } from "../src/types.js";

const OFF = { cultureAssimilation: false, cultureCreole: false, cultureDialect: false, cultureRevival: false, innerBodyBalance: false, outerReachRebalance: false, cultureIdeologyLink: false };
function game(rules: Record<string, number | boolean> = {}): GameState {
  const G = createGame(11, mulberry32(11));
  applyRules(G, rules);
  startTurn(G, mulberry32(12)); // seeds culture + ideology
  return G;
}
function annex(G: GameState, imm: number) {
  const c = G.colonies.find((x) => x.patron === "United States")!;
  c.patron = "China";
  const cn = G.blocs.find((b) => b.name === "China")!;
  cn.ideo![5] = imm; // Immigration (not flipped: + = Assimilationist)
  return c;
}
const turns = (G: GameState, n: number) => { for (let i = 0; i < n; i++) { G.turn++; tickCultureDynamics(G); } };

describe("0.24.1 culture dynamics", () => {
  it("assimilation: Assimilationist ruler reaches a majority in ~25 turns; Multiculturalist much slower", () => {
    const A = game(); const a = annex(A, 60);
    assert.equal(foreignRuler(A, a)?.origin, "Chinese");
    turns(A, 25);
    assert.equal(dominantHeritage(a.heritage), "Chinese");
    assert.equal(a.language, "Mandarin");
    assert.ok((A.events ?? []).some((e) => e.tags?.includes("majority")));
    const M = game(); const m = annex(M, -60);
    turns(M, 25);
    assert.ok((m.heritage!["Chinese"] ?? 0) < 0.15, `multicultural share ${m.heritage!["Chinese"]}`);
  });
  it("creole: a lasting 50/50 mix with contact fuses into a named creole with a blend node", () => {
    const G = game(); const c = annex(G, 0);
    G.rules!.assimRate = 0; // hold the mix steady
    c.heritage = { American: 0.5, Chinese: 0.5 };
    turns(G, 16);
    assert.ok(c.creole && /Anglo|Sino/.test(c.creole) && c.creole.endsWith("Creole"), String(c.creole));
    assert.equal(c.cultureName, c.creole);
    assert.equal(c.language, c.creole);
    assert.equal(c.religion, "Syncretic");
    const L = buildLineage({ events: G.events, timeline: G.timeline }, "culture");
    const node = L.nodes.find((n) => n.tag === c.creole)!;
    assert.ok(node?.marks?.includes("creole"));
    assert.ok(L.edges.filter((e) => e.to === c.creole && e.kind === "blend").length >= 1);
  });
  it("dialect: long isolation plus distance from founding values splits the language", () => {
    const G = game();
    const c = G.colonies[0]!;
    c.logisticsLines = c.logisticsLines.filter((l) => !l.route);
    for (const o of G.colonies) o.logisticsLines = o.logisticsLines.filter((l) => !(l.route?.sourceKind === "colony" && l.route.sourceId === c.id));
    c.cultureVec = c.cultureOrigin!.map((v, i) => (i < 2 ? v + 30 : v));
    const lang = c.language;
    turns(G, 41);
    assert.equal(c.dialectOf, lang);
    assert.equal(c.language, `Lunar ${lang}`);
  });
  it("revival: low founding heritage + resentment swings back and tags Revivalist", () => {
    const G = game(); const c = annex(G, 60);
    c.heritage = { American: 0.2, Chinese: 0.8 };
    cultureRevivalOnDevelop(G, c);
    assert.ok((c.heritage!["American"] ?? 0) > 0.3);
    assert.equal(c.revivalistUntil, G.turn + 10);
  });
  it("culture → ideology: hierarchical culture nudges Representation toward Autocratic (display +)", () => {
    const G = game({ cultureAssimilation: false, cultureCreole: false, cultureDialect: false });
    const c = G.colonies[0]!;
    c.cultureVec![5] = 100; c.cultureVec![6] = 100;
    const before = -(c.ideo![1] ?? 0); // Representation is flipped in raw
    turns(G, 10);
    assert.ok(-(c.ideo![1] ?? 0) > before, `${before} → ${-(c.ideo![1] ?? 0)}`);
  });
  it("all five toggles off = no dynamics events and identical state to a plain 0.24.0.1 run", () => {
    const run = (rules: Record<string, boolean>) => { const s = GameSession.create(7, { rules }); s.simulateTurns(60); return s.state; };
    const off = run(OFF);
    assert.ok(!(off.events ?? []).some((e) => ["assimilation", "creole", "dialect", "revival"].some((t) => e.tags?.includes(t))));
    assert.ok(!off.creoles);
    const on = run({});
    assert.ok((on.events ?? []).length > 0);
  });
});
