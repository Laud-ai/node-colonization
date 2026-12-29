import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { GameSession } from "../src/session.js";
import { mixVectors } from "../src/ideology.js";

const CENTRE = /Pragmatism|Radical Centrism|Centrism/;

const OFF0232 = {
  ideoOverton: false, ideoEraAxes: false, ideoAllianceAxis: false,
  ideoGradedMisalign: false, ideoAffinityCosine: false,
};

function t100(seed: number, rules: Record<string, number | boolean> = {}) {
  const s = GameSession.create(seed, { rules: { ...OFF0232, ...rules } });
  s.simulateTurns(100);
  const cols = s.state.colonies.filter((c) => c.ideo);
  const names = new Map<string, number>();
  let sum = 0;
  for (const c of cols) {
    const n = Math.sqrt(c.ideo!.reduce((a, x) => a + x * x, 0));
    sum += n;
    const b = c.ideoBase ?? "?";
    names.set(b, (names.get(b) ?? 0) + 1);
  }
  const centre = [...names.entries()].filter(([k]) => CENTRE.test(k)).reduce((a, [, n]) => a + n, 0);
  return { n: cols.length, mean: cols.length ? sum / cols.length : 0, unique: names.size, centre, share: cols.length ? centre / cols.length : 0, top: [...names.entries()].sort((a, b) => b[1] - a[1]) };
}

describe("0.23.1 centre-collapse hotfix (Fix F)", () => {
  it("mixVectors preserves the weighted-average norm when asked", () => {
    const a = [100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const b = [0, 100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const old = mixVectors(a, b, 0.5, false);
    const neu = mixVectors(a, b, 0.5, true);
    const n = (v: number[]) => Math.sqrt(v.reduce((s, x) => s + x * x, 0));
    assert.ok(Math.abs(n(old) - Math.SQRT2 * 50) < 1e-6, `old norm ${n(old)}`);
    assert.ok(Math.abs(n(neu) - 100) < 1e-6, `preserved norm ${n(neu)}`);
    // direction still a blend
    assert.ok(Math.abs(neu[0]! - neu[1]!) < 1e-6);
  });

  it("linear mix (0.23.0) is unchanged when preserveNorm is off", () => {
    const a = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const b = [100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    assert.equal(mixVectors(a, b, 0.5, false)[0], 50);
    // with preserve: nDst=0, nSrc=100, nKeep=50, already 50
    assert.equal(mixVectors(a, b, 0.5, true)[0], 50);
  });

  it("default rules keep T100 centre share near ~20% and many bases alive (seed 42)", () => {
    const r = t100(42);
    assert.ok(r.share <= 0.35, `centre share ${r.share} (${r.centre}/${r.n})`);
    assert.ok(r.mean >= 110, `mean |v| ${r.mean}`);
    assert.ok(r.unique >= 12, `unique bases ${r.unique}`);
  });

  it("seed 7 and 99 also stay non-monoculture", () => {
    for (const seed of [7, 99]) {
      const r = t100(seed);
      assert.ok(r.share <= 0.40, `seed ${seed} centre share ${r.share} (${r.centre}/${r.n})`);
      assert.ok(r.unique >= 10, `seed ${seed} unique ${r.unique}`);
      assert.ok(r.mean >= 100, `seed ${seed} mean |v| ${r.mean}`);
    }
  });

  it("seed 1799045762 (no founding cooldown) keeps official-flavour diversity", () => {
    const r = t100(1799045762, { foundCooldownBase: 0, foundCooldownPerColony: 0, fairTieBreak: false, twinOpening: false, exhaustionCurve: false, uncappedGainTech: false, colonialRevival: false, oneColonyPerTurn: false, indepSameCooldown: false, bodyColonyLimits: false, bodyOverflowRedirect: false, solarNations: false, moreBodies: false });
    assert.ok(r.share <= 0.15, `centre share ${r.share} (${r.centre}/${r.n})`);
    assert.ok(r.unique >= 18, `unique bases ${r.unique}`);
    assert.ok(r.mean >= 120, `mean |v| ${r.mean}`);
    assert.ok(r.n >= 80, `colonies ${r.n}`);
  });

  it("both new toggles off restore the 0.23.0 centre collapse on seed 42", () => {
    const r = t100(42, { ideoDiffusionIdeologyOnly: false, ideoFusionPreserveNorm: false, balancedStrainRebalance: false, nomadHordes: false, fairTieBreak: false, twinOpening: false, exhaustionCurve: false, uncappedGainTech: false, colonialRevival: false, oneColonyPerTurn: false, indepSameCooldown: false, bodyColonyLimits: false, bodyOverflowRedirect: false, solarNations: false, moreBodies: false });
    assert.ok(r.share >= 0.75, `expected 0.23.0 collapse, got ${r.share} (${r.centre}/${r.n})`);
    assert.ok(r.mean < 90, `mean |v| should shrink, got ${r.mean}`);
  });
});
