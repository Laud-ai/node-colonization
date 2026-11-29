import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mulberry32 } from "../src/rng.js";
import { applyRules } from "../src/rules.js";
import { createGame, runTurn, startTurn, cleanup } from "../src/engine.js";
import {
  aliasBaseName, displayIdeologyName, dist, hash32, mixVectors, nameIdeology, nearestBase,
  officialPatronBase, religionForFounding,
} from "../src/ideology.js";
import { BLOC_IDEOLOGY, INDEX } from "../src/ideologyData.js";

const OFFICIAL_NAMES: Record<string, string> = {
  "United States": "Effective Accelerationism Accelerationist",
  "China": "Chinese Socialism Theocratic",
  "SpaceX": "Neocameralism Accelerationist",
  "Corporate China": "Dengist Socialism Accelerationist Theocratic",
  "European Union": "Pragmatic Liberalism",
  "Russian Federation": "Ethnic Nationalism Progressive",
  "British Commonwealth": "Liberalism",
  "Latin Federation": "Bolivarian Socialism",
  "African Union": "Labourism Accelerationist",
  "New Caliphate": "Pan-Islamism Progressive Secular",
  "South Asian Commonwealth": "Pragmatic Conservatism",
  "East Asian Pacific Alliance": "New Deal Liberalism",
  "Dominion of Indochina": "Moderating Monarchism",
  "United Nations": "Internationalism",
};

describe("0.23.0 ideology naming (raw tool convention)", () => {
  it("imports 276 INDEX anchors", () => {
    assert.equal(INDEX.length, 276);
    assert.ok(INDEX.every((e) => e.a.length === 12 && e.n));
  });

  it("names all 14 official starting vectors (variant B + Caliphate nudge)", () => {
    for (const [name, expected] of Object.entries(OFFICIAL_NAMES)) {
      const def = BLOC_IDEOLOGY[name];
      assert.ok(def, name);
      assert.equal(nameIdeology(def.ideo), expected, name);
      assert.equal(officialPatronBase(name), nearestBase(def.ideo).base, name);
    }
  });

  it("Caliphate is strictly nearer Pan-Islamism than Christian Theocratism", () => {
    const v = BLOC_IDEOLOGY["New Caliphate"]!.ideo;
    const n = nearestBase(v);
    assert.equal(n.base, "Pan-Islamism");
    const pan = INDEX.find((e) => e.n === "Pan-Islamism")!.a;
    const chr = INDEX.find((e) => e.n === "Christian Theocratism")!.a;
    assert.ok(dist(v, pan) < dist(v, chr));
    assert.ok(Math.abs(dist(v, pan) - 56.86) < 0.05, String(dist(v, pan)));
  });

  it("does not flip modifier signs (Caliphate keeps Progressive Secular)", () => {
    assert.ok(nameIdeology(BLOC_IDEOLOGY["New Caliphate"]!.ideo).endsWith("Progressive Secular"));
  });

  it("nameIdeology on a flipped vector is not used (would invert Religion/Morality mods)", () => {
    // If someone named on a display-flipped Caliphate vector the Secular/Progressive mods invert.
    const raw = BLOC_IDEOLOGY["New Caliphate"]!.ideo;
    const flipIdx = [0, 1, 3, 6, 7, 8, 9, 10]; // structure,repr,interv,econ,ctrl,trade,rel,moral
    const flipped = raw.map((x, i) => (flipIdx.includes(i) ? -x : x));
    const flippedName = nameIdeology(flipped);
    assert.notEqual(flippedName, "Pan-Islamism Progressive Secular");
    assert.equal(nameIdeology(raw), "Pan-Islamism Progressive Secular");
  });
});

describe("0.23.0 religion display aliases", () => {
  it("maps Christian Theocratism → Islamic Theocratism for Islam, Theocratism for Hindu", () => {
    assert.equal(aliasBaseName("Christian Theocratism", "Islam"), "Islamic Theocratism");
    assert.equal(aliasBaseName("Christian Theocratism", "Hindu"), "Theocratism");
    assert.equal(aliasBaseName("Christian Theocratism", "Christian"), "Christian Theocratism");
    assert.equal(aliasBaseName("Christian Theocratism", "Mixed"), "Theocratism");
    assert.equal(aliasBaseName("Christian Theocratism", "Irreligious"), "Theocratism");
  });

  it("keeps Catholic-specific names only for Catholic colonies", () => {
    assert.equal(aliasBaseName("Catholicism", "Christian", "Catholic"), "Catholicism");
    assert.equal(aliasBaseName("Catholicism", "Christian", "Protestant"), "Religious Traditionalism");
    assert.equal(aliasBaseName("Catholicism", "Christian", "Orthodox"), "Religious Traditionalism");
    assert.equal(aliasBaseName("Catholicism", "Christian"), "Religious Traditionalism");
    assert.equal(aliasBaseName("Falangism", "Islam"), "Clerical Fascism");
    assert.equal(aliasBaseName("Falangism", "Christian", "Catholic"), "Falangism");
  });

  it("aliases Zionism / Labor Zionism to the decided neutrals except for Jewish colonies", () => {
    assert.equal(aliasBaseName("Zionism", "Jewish"), "Zionism");
    assert.equal(aliasBaseName("Labor Zionism", "Jewish"), "Labor Zionism");
    assert.equal(aliasBaseName("Zionism", "Christian", "Protestant"), "Ethno-Religious Nationalism");
    assert.equal(aliasBaseName("Labor Zionism", "Islam"), "Labour Ethno-Religious Nationalism");
    assert.equal(aliasBaseName("Zionism", "Irreligious"), "Ethno-Religious Nationalism");
  });

  it("does not alias Progressive Theocracy or Distributism", () => {
    assert.equal(aliasBaseName("Progressive Theocracy", "Islam"), "Progressive Theocracy");
    assert.equal(aliasBaseName("Distributism", "Islam"), "Distributism");
  });

  it("Islamic Caliphate display name matches the tool name (Pan-Islamism kept)", () => {
    const v = BLOC_IDEOLOGY["New Caliphate"]!.ideo;
    assert.equal(displayIdeologyName(v, "Islam", undefined, true), "Pan-Islamism Progressive Secular");
  });
});

describe("0.23.0 fusion, hysteresis, determinism, off-path", () => {
  it("fusion is a weighted mix", () => {
    const a = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const b = [100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const m = mixVectors(a, b, 0.5);
    assert.equal(m[0], 50);
    assert.equal(m[1], 0);
  });

  it("same seed + default rules is deterministic over 40 turns", () => {
    const run = (seed: number) => {
      const rng = mulberry32(seed);
      const G = createGame(seed, rng);
      applyRules(G, {});
      for (let t = 0; t < 40; t++) runTurn(G, rng);
      return {
        log: G.log.map((e) => e.msg).join("\n"),
        names: G.colonies.map((c) => `${c.id}:${c.ideology[0]}:${(c.ideo ?? []).join(",")}`).join("|"),
      };
    };
    const a = run(42), b = run(42);
    assert.equal(a.log, b.log);
    assert.equal(a.names, b.names);
  });

  it("ideologyVectors off leaves 0.22.0 string tags and no vectors", () => {
    const rng = mulberry32(7);
    const G = createGame(7, rng);
    applyRules(G, { ideologyVectors: false });
    startTurn(G, rng);
    for (const c of G.colonies) {
      assert.equal(c.ideo, undefined);
      if (c.patron === "United States") assert.ok(c.ideology.includes("Democratic Free Market"));
      if (c.patron === "China") assert.ok(c.ideology.includes("Chinese Socialism"));
    }
  });

  it("default on seeds official names at startTurn", () => {
    const rng = mulberry32(11);
    const G = createGame(11, rng);
    applyRules(G, {});
    startTurn(G, rng);
    const us = G.colonies.find((c) => c.patron === "United States")!;
    const cn = G.colonies.find((c) => c.patron === "China")!;
    assert.ok(us.ideo);
    assert.equal(us.ideology[0], "Effective Accelerationism Accelerationist");
    assert.equal(us.religion, "Christian");
    assert.equal(us.religionRite, "Protestant");
    assert.equal(cn.ideology[0], "Chinese Socialism Theocratic");
    assert.equal(cn.religion, "Folk");
    assert.equal(G.blocs.find((b) => b.name === "New Caliphate")!.ideoName, "Pan-Islamism Progressive Secular");
  });

  it("rename hysteresis holds until the new base is 8% closer for 2 turns", () => {
    const rng = mulberry32(3);
    const G = createGame(3, rng);
    applyRules(G, {
      ideologyVectors: true,
      ideoDriftEpisodes: false,
      ideoFusion: false,
      ideoDissent: false,
      ideoReligionAlias: false,
    });
    startTurn(G, rng);
    const c = G.colonies[0]!;
    const startBase = c.ideoBase!;
    // Tiny nudge: should not rename
    c.ideo = c.ideo!.map((v, i) => (i === 0 ? v + 1 : v));
    cleanup(G, rng);
    assert.equal(c.ideoBase, startBase);
    // Jump onto a different INDEX cell exactly
    const other = INDEX.find((e) => e.n !== startBase)!;
    c.ideo = other.a.slice();
    cleanup(G, rng); // hold 1
    assert.equal(c.ideoBase, startBase, "should still be holding the original base");
    cleanup(G, rng); // hold 2 → commit
    assert.equal(c.ideoBase, other.n);
  });

  it("EU and AU founding religion draws are deterministic", () => {
    const rng = mulberry32(99);
    const G = createGame(99, rng);
    applyRules(G, {});
    const a = religionForFounding(G, "European Union", "c-test-eu");
    const b = religionForFounding(G, "European Union", "c-test-eu");
    assert.deepEqual(a, b);
    const au = religionForFounding(G, "African Union", "c-test-au");
    assert.ok(au.religion === "Christian" || au.religion === "Islam", au.religion);
    assert.equal(hash32(1, "x", "religion"), hash32(1, "x", "religion"));
  });
});
