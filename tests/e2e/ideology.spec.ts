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
  for (let i = 0; i < 5; i++) { await page.locator("#simN").fill("20"); await page.locator("#btnSim").click(); await page.waitForTimeout(150); }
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
