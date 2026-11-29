import { test, expect } from "@playwright/test";
import { useDockedLayout } from "./docked.js";
import fs from "node:fs";
import path from "node:path";

test("0.23.0 ideology radar in colony details + Ideology 2.0 rules", async ({ page, browserName }) => {
  await page.goto("/");
  await useDockedLayout(page);

  await page.locator('[data-setup-tab="rules"]').click();
  await expect(page.getByText("Ideology 2.0")).toBeVisible();
  const master = page.locator('[data-rule="ideologyVectors"]');
  await expect(master).toBeVisible();
  await expect(master).toBeChecked();

  await page.locator("#setupSeed").fill("42");
  await page.locator("#btnBeginSim").click();
  await expect(page.locator("#playScreen")).toBeVisible();

  // Selected-colony Details should include the radar once vectors are on.
  const detail = page.locator('[data-win="detail"], #detail').first();
  await expect(page.locator("[data-ideo-radar]")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".ideo-radar-svg")).toBeVisible();
  await expect(page.locator(".ideo-radar-svg .ideo-self")).toBeVisible();

  const shotDir = path.resolve(browserName === "firefox" ? "out/smoke/firefox" : "out/smoke");
  fs.mkdirSync(shotDir, { recursive: true });
  const win = page.locator('.win[data-win="detail"]').first();
  if (await win.count()) await win.screenshot({ path: path.join(shotDir, "ideology-radar.png") });
  else await page.locator("[data-ideo-radar]").screenshot({ path: path.join(shotDir, "ideology-radar.png") });
});
