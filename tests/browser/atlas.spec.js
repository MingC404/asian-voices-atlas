import { expect, test } from "@playwright/test";
test("map, filters, selection and preview", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await page.locator("#record-list").evaluate((e) => e.open = true);
  await expect(page.locator(".record")).toHaveCount(12);
  await expect(page.locator("#map-status")).toBeHidden({ timeout: 45000 });
  const fullyVisible = await page.locator("#results").evaluate((list) => {
    const b = list.getBoundingClientRect();
    return [...list.querySelectorAll(".record")].filter((r) => {
      const x = r.getBoundingClientRect();
      return x.top >= b.top && x.bottom <= b.bottom;
    }).length;
  });
  expect(fullyVisible).toBeGreaterThanOrEqual(3);
  await page.locator('[data-mode="action"]').click();
  await expect(page.locator(".record")).toHaveCount(8);
  await page.locator(".record").first().click();
  await expect(page.locator("#details")).toBeVisible();
  await page.waitForTimeout(1800);
  await page.getByRole("button", { name: "Close", exact: true }).click();
  const canvas = page.locator("#map canvas"), box = await canvas.boundingBox();
  await canvas.click({ position: { x: box.width / 2, y: box.height / 2 } });
  await expect(page.locator("#details")).toContainText(
    "A neighborhood remembers",
  );
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.locator('[data-mode="action"]').click();
  await page.locator('[data-mode="memory"]').click();
  await expect(page.locator("#timing")).toHaveValue("all");
  await expect(page.locator(".record")).toHaveCount(4);
  await page.locator('[data-mode="action"]').click();
  await page.locator("#search").fill("collective letter");
  await expect(page.locator(".record")).toHaveCount(1);
  await page.locator(".record").click();
  await expect(page.locator("#details")).toContainText("Online");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.locator("#clear").click();
  await page.locator('[data-mode="action"]').click();
  await page.locator("#search").fill("New York");
  await expect(page.locator(".record")).toHaveCount(1);
  await page.locator("#clear").click();
  await page.locator("#filter-panel summary").click();
  await page.locator("#type").selectOption("Memorial");
  await expect(page.locator(".record")).toHaveCount(1);
  await page.locator("#clear").click();
  await page.locator("#timing").selectOption("past");
  await expect(page.locator(".record")).toHaveCount(6);
  await page.locator("#submit-event").click();
  const form = page.locator("#submission form");
  await form.locator('[name="title"]').fill("<img src=x onerror=alert(1)>");
  await form.locator('[name="format"]').selectOption("Online");
  await expect(form.locator('[name="city"]')).toBeHidden();
  await form.locator('[name="start"]').fill("2027-03-01T12:00");
  await form.locator('[name="end"]').fill("2027-03-01T13:00");
  await form.locator('[name="organizer"]').fill("Demo organizer");
  await form.locator('[name="url"]').fill("https://example.org");
  await form.locator('[name="description"]').fill("Fictional browser test");
  await form.locator('[name="announced"]').check();
  await form.locator('[name="public_venue_confirmed"]').check();
  await form.getByRole("button", { name: "Preview submission" }).click();
  await expect(page.locator("#preview")).toContainText("NOT SAVED");
  await expect(page.locator("#preview h2")).toHaveText(
    "<img src=x onerror=alert(1)>",
  );
  await expect(page.locator("#preview img")).toHaveCount(0);
  expect(errors).toEqual([]);
  await page.locator("#submission .close").click();
  await page.locator("#clear").click();
  await page.locator("#filter-panel summary").click();
  await page.locator("#nation").click();
  await page.waitForTimeout(1800);
  await page.screenshot({ path: "test-results/desktop.png" });
});
test("submission validation and optional public map location", async ({ page }) => {
  await page.goto("./");
  await page.locator("#record-list").evaluate((e) => e.open = true);
  await expect(page.locator(".record")).toHaveCount(12);
  await page.locator("#submit-event").click();
  const form = page.locator("#submission form");
  await expect(form.locator('[name="city"]')).toHaveAttribute("required", "");
  await form.locator('[name="start"]').fill("2027-03-02T12:00");
  await form.locator('[name="end"]').fill("2027-03-01T12:00");
  await form.evaluate((el) =>
    el.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }))
  );
  await expect(form.locator('[name="end"]')).toHaveJSProperty(
    "validationMessage",
    "End time must be after start time.",
  );
  await form.locator("#pick-location").click();
  await expect(page.locator("#submission")).not.toBeVisible();
  await page.locator("#map canvas").click({ position: { x: 300, y: 300 } });
  await expect(page.locator("#submission")).toBeVisible();
  await expect(page.locator("#coordinates")).toContainText(
    "Selected public location",
  );
});
test("mobile results, selection, language and dialogs", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./");
  await page.locator("#record-list").evaluate((e) => e.open = true);
  await page.locator("#mobile-toggle").click();
  await expect(page.locator(".record")).toHaveCount(12);
  await page.locator(".record").first().click();
  await expect(page.locator("#details")).toBeVisible();
  await expect(page.locator("#sidebar")).toBeHidden();
  await page.locator("#details .close-details").click();
  await page.locator("#mobile-toggle").click();
  await page.locator("#language").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "zh");
  expect(
    await page.evaluate(() =>
      document.documentElement.scrollWidth <= innerWidth
    ),
  ).toBe(true);
  await page.screenshot({ path: "test-results/mobile.png" });
});
