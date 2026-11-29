import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/session.js";
import { applyRules } from "../src/rules.js";
import { createGame, startTurn } from "../src/engine.js";
import { mulberry32 } from "../src/rng.js";
import { BLOC_CULTURE, REAL_CULTURES } from "../src/cultureData.js";
import {
  cultureCloseness, cultureModifiers, nameCulture, nameCultureParts, nearestReal,
  toRealIW, valuesDistance,
} from "../src/culture.js";
import { buildLineage } from "../src/lineage.js";
import type { GameEvent, TurnSnapshot } from "../src/types.js";

describe("0.24.0 culture core", () => {
  it("loads 127 REAL_CULTURES and 14 official bloc vectors", () => {
    assert.equal(REAL_CULTURES.length, 127);
    assert.equal(Object.keys(BLOC_CULTURE).length, 14);
    assert.equal(BLOC_CULTURE["United States"]!.vec.length, 10);
    assert.equal(BLOC_CULTURE["United States"]!.origin, "American");
    assert.equal(BLOC_CULTURE["New Caliphate"]!.religion, "Islam");
  });

  it("names by nearest country on the two IW axes, with up to 2 Meyer modifiers past ±50", () => {
    const us = BLOC_CULTURE["United States"]!.vec;
    const parts = nameCultureParts(us);
    assert.equal(parts.coined, false);
    assert.ok(parts.name.startsWith(`${parts.nearest}-like`) || parts.name.endsWith("-like"), parts.name);
    // US official: communicating -55, trusting -50 is not >50, scheduling -45, leading -25
    const mods = cultureModifiers(us);
    assert.ok(mods.includes("Low-Context"), String(mods));
    assert.ok(nameCulture(us).includes("like"));
  });

  it("same heritage and a 20-point RMS gap is about 0.7 closeness", () => {
    const a = { vec: new Array(10).fill(0), heritage: { American: 1 } };
    const b = { vec: new Array(10).fill(20), heritage: { American: 1 } };
    const cl = cultureCloseness(a, b);
    assert.ok(Math.abs(cl - 0.7) < 0.02, `closeness ${cl}`);
    // cosine would be 1 here (same direction from origin after a shift? wait 0 vs 20 is not cosine 1)
    // opposite-but-aligned: (10..) vs (-10..) has cosine -1, closeness should be mid/low, not "similar"
    const c = { vec: new Array(10).fill(40), heritage: { American: 1 } };
    const d = { vec: new Array(10).fill(-40), heritage: { American: 1 } };
    const opp = cultureCloseness(c, d);
    assert.ok(opp < 0.5, `opposite profiles must not look close, got ${opp}`);
  });

  it("corporate American heritage overlaps American as the same civilization family", () => {
    const cl = cultureCloseness(
      { vec: BLOC_CULTURE["United States"]!.vec, heritage: { American: 1 } },
      { vec: BLOC_CULTURE["SpaceX"]!.vec, heritage: { "Corporate American": 1 } },
    );
    assert.ok(cl > 0.5, `US vs SpaceX closeness ${cl}`);
  });

  it("default T0 seeds Country-like names, language, heritage and religion", () => {
    const s = GameSession.create(42, {});
    const us = s.state.colonies.find((c) => c.patron === "United States")!;
    assert.ok(us.cultureVec);
    assert.ok(us.culture[0]?.includes("-like"), us.culture[0]);
    assert.equal(us.language, "English");
    assert.ok((us.heritage?.American ?? 0) > 0.9);
    assert.equal(us.religion, "Christian");
    const off = s.state.colonies.find((c) => !c.cultureVec);
    assert.equal(off, undefined);
  });

  it("cultureHeritage off leaves 0.23.2 string tags", () => {
    const rng = mulberry32(11);
    const G = createGame(11, rng);
    applyRules(G, { cultureHeritage: false });
    startTurn(G, rng);
    const us = G.colonies.find((c) => c.patron === "United States")!;
    assert.equal(us.culture[0], "American");
    assert.equal(us.cultureVec, undefined);
  });

  it("T100 keeps several named cultures and is deterministic", () => {
    const run = (seed: number) => {
      const s = GameSession.create(seed, {});
      s.simulateTurns(100);
      const names = [...new Set(s.state.colonies.filter((c) => c.cultureVec).map((c) => c.culture[0]!))];
      return { names, n: s.state.colonies.length, log: s.state.log.map((e) => e.msg).join("\n") };
    };
    const a = run(42);
    const b = run(42);
    assert.deepEqual(a.names, b.names);
    assert.equal(a.log, b.log);
    assert.ok(a.names.length >= 3, `unique cultures ${a.names.length}: ${a.names.join(", ")}`);
  });

  it("coined names appear once a colony is past ethnoIwDist of every real country", () => {
    const far = new Array(10).fill(0);
    far[0] = 100; far[1] = 100; // far from observed IW cloud
    const parts = nameCultureParts(far, 0.85, "Mars", { American: 1 });
    assert.equal(parts.coined, true);
    assert.ok(/Areans|Selenites|Belters|Solarians/.test(parts.name), parts.name);
    const near = nearestReal(far, 1)[0]!;
    assert.ok(near.dist > 0.85, `dist ${near.dist}`);
  });

  it("valuesDistance uses IW weight 2.5", () => {
    const a = new Array(10).fill(0);
    const b = new Array(10).fill(0); b[0] = 10;
    const d = valuesDistance(a, b, 2.5);
    assert.equal(d, 25);
    const iw = toRealIW(BLOC_CULTURE["United States"]!.vec);
    assert.ok(Math.abs(iw.survival - 47 / 40) < 1e-9);
  });
});

describe("0.24.0 lineage graph fix", () => {
  type Col = TurnSnapshot["cols"][number];
  const col = (id: string, patron: string, o: Partial<Col> = {}): Col => ({
    id, name: id.toUpperCase(), patron, liege: null, body: "Moon", level: 3,
    ideology: ["Liberal"], culture: ["American"], trade: [], war: false, fervor: 0, ...o,
  });
  const ev = (seq: number, turn: number, type: GameEvent["type"], colonies: string[], o: Partial<GameEvent> = {}): GameEvent =>
    ({ seq, turn, type, colonies, blocs: [], names: colonies.map((c) => c.toUpperCase()), text: "", ...o });

  it("pairs each dropped idea with its replacement (no bipartite mesh)", () => {
    const timeline: TurnSnapshot[] = [{
      turn: 1, alliances: {},
      cols: [col("a", "United States", { ideology: ["A", "B"] })],
    }];
    const events = [
      ev(0, 10, "ideology", ["a"], {
        tags: ["shift"],
        before: { ideology: ["A", "B"] },
        after: { ideology: ["C", "D"] },
      }),
    ];
    const L = buildLineage({ events, timeline }, "ideology");
    const keys = L.edges.map((e) => `${e.from}→${e.to}`).sort();
    assert.deepEqual(keys, ["A→C", "B→D"]);
  });

  it("collapsed turn spacing puts a gap smaller than the raw turn jump", () => {
    const timeline: TurnSnapshot[] = [{ turn: 1, alliances: {}, cols: [col("a", "US", { ideology: ["Old"] })] }];
    const events = [
      ev(0, 2, "ideology", ["a"], { tags: ["shift"], before: { ideology: ["Old"] }, after: { ideology: ["Mid"] } }),
      ev(1, 40, "ideology", ["a"], { tags: ["shift"], before: { ideology: ["Mid"] }, after: { ideology: ["New"] } }),
    ];
    const L = buildLineage({ events, timeline }, "ideology");
    const y = (t: string) => L.nodes.find((n) => n.tag === t)!.y;
    assert.ok(y("New") > y("Mid") && y("Mid") > y("Old"));
    assert.ok(y("New") - y("Mid") < 10, `gap collapsed: ${y("New") - y("Mid")}`);
    assert.ok((L.gaps ?? []).length >= 1);
  });

  it("a colony scope builds a timeline of ideology and culture beats", () => {
    const timeline: TurnSnapshot[] = [{
      turn: 1, alliances: {},
      cols: [col("a", "US", { ideology: ["Liberal"], culture: ["American"] })],
    }];
    const events = [
      ev(0, 5, "ideology", ["a"], { tags: ["shift"], before: { ideology: ["Liberal"] }, after: { ideology: ["Technocracy"] } }),
      ev(1, 8, "culture", ["a"], { tags: ["shift"], before: { culture: ["American"] }, after: { culture: ["Germany-like"] } }),
    ];
    const L = buildLineage({ events, timeline }, "ideology", "a");
    assert.ok(L.timeline);
    assert.ok(L.timeline!.some((b) => b.kind === "culture" && b.to === "Germany-like"));
    assert.ok(L.timeline!.some((b) => b.kind === "ideology" && b.to === "Technocracy"));
    const shift = L.edges.find((e) => e.from === "Liberal" && e.to === "Technocracy");
    assert.equal(shift?.kind, "shift");
  });
});
