import { expect, test } from "@playwright/test";
test("shared record, related actions, no copy control and unavailable record", async ({ page }) => {
  await page.goto("./?incident=memory-1");
  await expect(page.locator("#details")).toContainText(
    "A neighborhood remembers",
  );
  await expect(page.locator('[data-mode="memory"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("#details .related-record")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Copy Link", exact: true })).toHaveCount(0);
  await page.locator("#details .related-record").click();
  await expect(page.locator('[data-mode="action"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("#details")).toContainText(
    "An evening of shared memory",
  );
  await page.reload();
  await page.locator("#record-list").evaluate((e) => e.open = true);
  await expect(page.locator("#details")).toContainText(
    "An evening of shared memory",
  );
  await page.goto("./?event=online-1");
  await expect(page.locator("#details")).toContainText("Online");
  await expect(page.locator("#details")).toContainText("A collective letter");
  await page.goto("./?incident=not-published");
  await expect(page.locator("#link-status")).toContainText(
    "does not exist or is not published",
  );
  await expect(page.locator("#details")).toBeHidden();
});
test("civic palette, tabs keyboard, compact filters and Chinese core form", async ({ page }) => {
  await page.goto("./");
  await page.locator("#record-list").evaluate((e) => e.open = true);
  await expect(page.locator(".record")).toHaveCount(12);
  expect(
    await page.locator("#sidebar").evaluate((el) =>
      Math.round(el.getBoundingClientRect().width)
    ),
  ).toBe(388);
  expect(
    await page.locator("body").evaluate((el) =>
      getComputedStyle(el).fontFamily
    ),
  ).not.toMatch(/Georgia|Caslon/);
  await expect(page.locator(".brand")).toContainText("Asian Voices Atlas");
  await expect(page.locator(".ava-logo")).toHaveText("AVA");
  await expect(page.locator(".brand-mark,.map-heading")).toHaveCount(0);
  await expect(page.locator("#filter-panel")).not.toHaveAttribute("open");
  await page.locator('[data-mode="memory"]').focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('[data-mode="action"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator('[data-mode="memory"]').click();
  await page.locator("#filter-panel summary").click();
  await expect(page.locator("#format")).toBeHidden();
  await expect(page.locator("#timing")).toBeHidden();
  await page.locator("#language").click();
  await expect(page.locator("#submit-event")).toContainText("暂未开放");
  await expect(page.locator("#filter-panel")).toContainText("事件类型");
  await page.locator("#submit-event").click();
  await expect(page.locator("#submission")).toContainText("官方公开活动链接");
  await expect(page.locator("#submission")).toContainText("不保存");
});
