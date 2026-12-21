import { test, expect } from "@playwright/test";
import { useDockedLayout } from "./docked.js";
import fs from "node:fs";
import path from "node:path";

test("0.23.0 ideology radar in colony details + Ideology 2.0 rules", async ({ page, browserName }) => {
  await page.goto("/");
  await useDockedLayout(page);

  await page.locator('[data-setup-tab="rules"]').click();
  await expect(page.getByText("Ideology 2.0")).toBeVisible();
  await expect(page.getByText("Culture 2.0")).toBeVisible();
  const master = page.locator('[data-rule="ideologyVectors"]');
  await expect(master).toBeVisible();
  await expect(master).toBeChecked();
  await expect(page.locator('[data-rule="cultureHeritage"]')).toBeChecked();

  await page.locator("#setupSeed").fill("42");
  await page.locator("#btnBeginSim").click();
  await expect(page.locator("#playScreen")).toBeVisible();

  // Selected-colony Details should include the radar once vectors are on.
  const detail = page.locator('[data-win="detail"], #detail').first();
  const radar = page.locator("[data-ideo-radar]");
  await expect(radar).toBeVisible({ timeout: 20_000 });
  await expect(radar.locator(".ideo-radar-svg")).toBeVisible();
  await expect(radar.locator("polygon.ideo-self")).toBeVisible();
  await expect(radar.locator(".ideo-radar-svg")).toHaveAttribute("data-era-axes", "1");
  await expect(radar.getByText("Self", { exact: true })).toBeVisible();
  await expect(radar.getByText("Patron", { exact: true })).toBeVisible();
  await expect(page.locator("[data-cult-panel]")).toBeVisible({ timeout: 20_000 });

  const shotDir = path.resolve(browserName === "firefox" ? "out/smoke/firefox" : "out/smoke");
  fs.mkdirSync(shotDir, { recursive: true });
  const win = page.locator('.win[data-win="detail"]').first();
  if (await win.count()) await win.screenshot({ path: path.join(shotDir, "ideology-radar.png") });
  else await page.locator("[data-ideo-radar]").screenshot({ path: path.join(shotDir, "ideology-radar.png") });
});


test("0.24.0 lineage legend + colony timeline; culture and radar screenshots", async ({ page, browserName }) => {
  test.setTimeout(240_000);
  const dir = path.resolve(browserName === "firefox" ? "out/smoke/firefox" : "out/smoke");
  fs.mkdirSync(dir, { recursive: true });
  await page.goto("/");
  await useDockedLayout(page);
  await page.locator("#setupSeed").fill("42");
  await page.locator("#btnBeginSim").click();
  await expect(page.locator("#playScreen")).toBeVisible();
  for (let i = 0; i < 4; i++) { await page.locator("#simN").fill("20"); await page.locator("#btnSim").click(); await page.waitForTimeout(150); }
  await expect(page.locator("[data-ideo-radar]")).toBeVisible({ timeout: 20_000 });
  const detail = page.locator('.win[data-win="detail"]').first();
  if (await detail.count()) {
    await detail.screenshot({ path: path.join(dir, "ideology-radar-legend.png") });
    await detail.locator(".summary-group.culture").screenshot({ path: path.join(dir, "culture-panel.png") }).catch(() => {});
  }
  await page.locator('[data-restore="lineage"]').click();
  const lin = page.locator('.win[data-win="lineage"]');
  await expect(lin.locator("[data-lineage-legend]")).toBeVisible();
  await expect(lin.locator("[data-lineage-tree]")).toBeVisible();
  await lin.screenshot({ path: path.join(dir, "lineage-024-ideology.png") });
  await lin.locator('[data-lineage-kind="culture"]').click();
  await expect(lin.locator('[data-lineage-kind="culture"]')).toHaveClass(/on/);
  await lin.screenshot({ path: path.join(dir, "lineage-024-culture.png") });
  const node = lin.locator("[data-select-colony]").first();
  if (await node.count()) {
    await node.click();
    await lin.locator('[data-lineage-scope="colony"]').click();
    await expect(lin.locator("[data-lineage-timeline]")).toBeVisible();
    await lin.screenshot({ path: path.join(dir, "lineage-024-timeline.png") });
  }
});

test("0.24.0.1 radar Overton edges + lineage gaps/narrow reflow screenshots", async ({ page, browserName }) => {
  test.setTimeout(240_000);
  const dir = path.resolve(browserName === "firefox" ? "out/smoke/firefox" : "out/smoke");
  fs.mkdirSync(dir, { recursive: true });
  await page.setViewportSize({ width: 1400, height: 950 });
  await page.goto("/");
  await useDockedLayout(page);
  await page.locator("#setupSeed").fill("42");
  await page.locator("#btnBeginSim").click();
  await expect(page.locator("#playScreen")).toBeVisible();
  for (let i = 0; i < 5; i++) { await page.locator("#simN").fill("20"); await page.locator("#btnSim").click(); await page.waitForTimeout(150); }
  const radar = page.locator("[data-ideo-radar] .ideo-radar-svg");
  await expect(radar).toHaveAttribute("data-overton", "1", { timeout: 20_000 });
  await expect(radar.locator('[data-overton-edge="top"]')).toHaveCount(1);
  await expect(radar.locator('[data-overton-edge="bottom"]')).toHaveCount(1);
  await expect(radar.getByText("Overton top edge (90th)")).toBeVisible();
  await page.locator("[data-ideo-radar]").screenshot({ path: path.join(dir, "radar-overton-02401.png") });

  await page.locator('[data-restore="lineage"]').click();
  const lin = page.locator('.win[data-win="lineage"]');
  await expect(lin.locator("[data-lineage-tree]")).toBeVisible();
  const noOverlap = async () => {
    const boxes = await lin.evaluate((root) => {
      const r = (el: Element) => { const b = el.getBoundingClientRect(); return { t: b.top, b: b.bottom, l: b.left, r: b.right }; };
      return { gaps: [...root.querySelectorAll("[data-lineage-gap]")].map(r), turns: [...root.querySelectorAll(".lin-turn:not(.lin-gap)")].map(r) };
    });
    for (const g of boxes.gaps) for (const t of boxes.turns) {
      const hit = g.t < t.b - 1 && t.t < g.b - 1 && g.l < t.r && t.l < g.r;
      expect(hit, "gap label overlaps a turn label").toBe(false);
    }
  };
  await lin.locator('[data-lineage-kind="culture"]').click();
  await noOverlap();
  await lin.screenshot({ path: path.join(dir, "lineage-02401-culture.png") });
  const wideW = await lin.locator(".lin-node").first().evaluate((el) => el.getBoundingClientRect().width);
  await page.setViewportSize({ width: 760, height: 950 });
  await page.waitForTimeout(400);
  await expect(lin.locator("[data-lineage-tree]")).toBeVisible();
  await noOverlap();
  const narrowW = await lin.locator(".lin-node").first().evaluate((el) => el.getBoundingClientRect().width);
  expect(narrowW).toBeLessThanOrEqual(wideW);
  await lin.screenshot({ path: path.join(dir, "lineage-02401-narrow.png") });
});

test("0.24.1 culture dynamics: creole blend node in Lineage, dynamics in History", async ({ page, browserName }) => {
  test.setTimeout(240_000);
  const dir = path.resolve(browserName === "firefox" ? "out/smoke/firefox" : "out/smoke");
  fs.mkdirSync(dir, { recursive: true });
  await page.setViewportSize({ width: 1400, height: 950 });
  await page.goto("/");
  await useDockedLayout(page);
  await page.locator('[data-setup-tab="rules"]').click();
  for (const id of ["cultureAssimilation", "cultureCreole", "cultureDialect", "cultureRevival", "cultureIdeologyLink", "ethnoStable"]) {
    await expect(page.locator(`[data-rule="${id}"]`)).toBeChecked();
  }
  await page.locator("#setupSeed").fill("99");
  await page.locator("#btnBeginSim").click();
  await expect(page.locator("#playScreen")).toBeVisible();
  for (let i = 0; i < 4; i++) { await page.locator("#simN").fill("20"); await page.locator("#btnSim").click(); await page.waitForTimeout(150); }
  await page.locator('[data-restore="lineage"]').click();
  const lin = page.locator('.win[data-win="lineage"]');
  await lin.locator('[data-lineage-kind="culture"]').click();
  await expect(lin.locator("[data-lineage-legend] .lin-badge.creole")).toBeVisible();
  const creole = lin.locator('.lin-node:has([data-lineage-mark="creole"])').first();
  await expect(creole).toBeVisible({ timeout: 20_000 });
  await expect(creole).toHaveClass(/blend/);
  await creole.scrollIntoViewIfNeeded();
  await lin.screenshot({ path: path.join(dir, "lineage-0241-creole.png") });
  await creole.locator("[data-select-colony]").first().click();
  await expect(page.locator("[data-cult-creole]")).toBeVisible({ timeout: 20_000 });
  await page.locator(".summary-group.culture").first().screenshot({ path: path.join(dir, "culture-panel-0241.png") }).catch(() => {});
  await page.locator('[data-detail-tab="history"]').first().click();
  await expect(page.locator('li[data-ev-tags~="new-people"]').first()).toBeVisible();
  await page.locator('li[data-ev-tags~="new-people"]').first().scrollIntoViewIfNeeded();
  await page.locator("#detail").screenshot({ path: path.join(dir, "history-0241-creole.png") });
});
