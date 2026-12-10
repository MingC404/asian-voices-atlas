import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
const read = (p) =>
  JSON.parse(readFileSync(new URL("../../" + p, import.meta.url), "utf8"));
test("release preview, popup bounds, online discovery, reduced motion and independent totals", async ({ page }) => {
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const baseline = read("data/staging/phase5_public_snapshot.json");
  const updates = read("data/curated/phase6_memory_updates.json");
  const incidents = baseline.incidents.map((r) => ({
    ...r,
    ...updates.find((u) => u.payload.id === r.id)?.payload,
  }));
  const events = [
    ...baseline.events,
    ...read("data/curated/phase6_actions_publish.json"),
  ];
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route(
    "https://ava-test.invalid/rest/v1/**",
    (route) =>
      route.fulfill({
        json: new URL(route.request().url()).pathname.endsWith("/events")
          ? events
          : incidents,
      }),
  );
  await page.goto("http://127.0.0.1:5205/asian-voices-atlas/");
  await expect(page.locator("#counter-memory")).toHaveText("16");
  await expect(page.locator("#counter-action")).toHaveText(String(events.length));
  await expect(page.locator("#counter-complaints")).toHaveText("381");
  await expect(page.locator("#record-list")).not.toHaveAttribute("open");
  await page.locator("#ny").click();
  await expect(page.locator("#map-status")).toBeHidden({ timeout: 45000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "test-results/phase6-desktop.png" });
  await page.locator('[data-counter="memory"]').click();
  await page.locator('[data-id="851dbddc-4e04-5d7a-b30c-8a9fb90da899"]')
    .click();
  await expect(page.locator("#details")).toBeVisible();
  await expect(page.locator("#sidebar #details")).toHaveCount(0);
  await expect(page.locator("#details")).toContainText("B13");
  await page.waitForTimeout(1200);
  const box = await page.locator("#details").boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(1441);
  expect(box.y + box.height).toBeLessThanOrEqual(901);
  await page.screenshot({ path: "test-results/phase6-popup.png" });
  await page.locator("#details .close-details").click();
  await page.locator("#period").selectOption("2017");
  await expect(page.locator("#counter-complaints")).toHaveText("No data");
  await page.locator("#clear").click();
  await expect(page.locator("#counter-complaints")).toHaveText("381");
  await page.locator("#nation").click();
  await expect(page.locator("#counter-action")).toHaveText(String(events.length));
  await page.locator('[data-counter="action"]').click();
  await page.locator("#filter-panel summary").click();
  await page.locator("#format").selectOption("Online");
  const online=events.filter(r=>r.format==='Online');
  await expect(page.locator(".record")).toHaveCount(online.length);
  await expect(page.locator("#counter-action")).toHaveText(String(online.length));
  const onlineId=online.find(r=>r.official_url.includes('rally-online')).id;
  await page.locator(`[data-id="${onlineId}"]`).click();
  await expect(page.locator("#details")).toContainText("Online");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#details .close-details").click();
  await page.locator("#mobile-toggle").click();
  await page.locator(`[data-id="${onlineId}"]`).click();
  await expect(page.locator("#sidebar")).toBeHidden();
  const mobile = await page.locator("#details").boundingBox();
  expect(mobile.y + mobile.height).toBeLessThanOrEqual(845);
  expect(
    await page.evaluate(() =>
      document.documentElement.scrollWidth <= innerWidth
    ),
  ).toBe(true);
  await page.screenshot({ path: "test-results/phase6-mobile.png" });
  expect(errors).toEqual([]);
});
