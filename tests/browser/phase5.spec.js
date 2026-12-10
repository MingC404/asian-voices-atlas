import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
test("category selection, reset, independent Memory sublayers and counters", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await expect(page.locator(".record")).toHaveCount(12);
  await expect(page.locator('[data-mode="both"]')).toHaveCount(0);
  await expect(page.locator("#counter-memory")).toHaveText("4");
  await expect(page.locator("#counter-action")).toHaveText("8");
  await expect(page.locator("#counter-complaints")).toHaveText("381");
  await page.locator('[data-mode="memory"]').click();
  await expect(page.locator(".record")).toHaveCount(4);
  await page.locator('[data-mode="memory"]').click();
  await expect(page.locator(".record")).toHaveCount(12);
  await page.locator('[data-mode="action"]').click();
  await expect(page.locator(".record")).toHaveCount(8);
  await expect(page.locator("#statistics-map-legend")).toBeHidden();
  await page.locator('[data-mode="action"]').click();
  await expect(page.locator(".record")).toHaveCount(12);
  await page.locator("#view-incidents").click();
  await expect(page.locator(".record")).toHaveCount(8);
  await expect(page.locator("#statistics-map-legend")).toBeVisible();
  await page.locator("#view-statistics").click();
  await expect(page.locator("#statistics-map-legend")).toBeHidden();
  await page.locator("#clear").click();
  await expect(page.locator(".record")).toHaveCount(12);
  await expect(page.locator("#view-incidents")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("#view-statistics")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator('[data-counter="action"]').click();
  await expect(page.locator("#record-list")).toHaveAttribute("open");
  await expect(page.locator(".record")).toHaveCount(8);
  await expect(page.locator("#timing")).toHaveValue("all");
  expect(errors).toEqual([]);
});

test("public interface and statistics switch languages; source-matched records receive faithful translations (mock live)", async ({ page }) => {
  const snapshot = JSON.parse(
    readFileSync(
      new URL(
        "../../data/staging/phase5_public_snapshot.json",
        import.meta.url,
      ),
      "utf8",
    ).replace(/^\uFEFF/, ""),
  );
  await page.route(
    "https://ava-test.invalid/rest/v1/**",
    (route) =>
      route.fulfill({
        json: new URL(route.request().url()).pathname.endsWith("/events")
          ? snapshot.events
          : snapshot.incidents,
      }),
  );
  await page.goto("http://127.0.0.1:5205/asian-voices-atlas/");
  await page.locator("#record-list").evaluate((e) => e.open = true);
  await expect(page.locator(".record")).toHaveCount(19);
  await page.locator("#stats-heading").click();
  expect(await page.locator("#statistics-panel").innerText()).not.toMatch(
    /[\u4e00-\u9fff]/,
  );
  await page.locator("#language").click();
  await expect(page.locator("#stats-note")).toContainText("独立计数");
  await page.locator("#search").fill("加州外侨");
  await expect(page.locator(".record")).toHaveCount(1);
  await page.locator(".record").click();
  await expect(page.locator("#details")).toContainText("不具入籍资格");
  await expect(page.locator("#details")).toContainText("历史州立法");
  await page.keyboard.press("Escape");
  await page.locator("#language").click();
  await page.locator(".record").click();
  await expect(page.locator("#details")).toContainText(
    "California alien land ownership restriction",
  );
});
test("Owner dashboard has localized navigation, account identity and a Team-only role form (mock)", async ({ page }) => {
  const uid = "11111111-1111-4111-8111-111111111111";
  await page.route(
    "https://ava-test.invalid/auth/v1/token**",
    (route) =>
      route.fulfill({
        json: {
          access_token: "TEST_ACCESS_TOKEN",
          token_type: "bearer",
          expires_in: 3600,
          refresh_token: "TEST_REFRESH_TOKEN",
          user: {
            id: uid,
            email: "owner@example.org",
            aud: "authenticated",
            role: "authenticated",
          },
        },
      }),
  );
  await page.route("https://ava-test.invalid/rest/v1/rpc/**", (route) => {
    const url = route.request().url(), b = route.request().postDataJSON();
    return route.fulfill({
      json: url.endsWith("admin_identity")
        ? { user_id: uid, role: "owner" }
        : b.p_kind === "staff"
        ? [{ user_id: uid, role: "owner" }]
        : [],
    });
  });
  await page.goto("http://127.0.0.1:5205/asian-voices-atlas/admin.html");
  await page.locator("[name=email]").fill("owner@example.org");
  await page.locator("[name=password]").fill("TEST only");
  await page.locator("#login button").click();
  await expect(page.locator("#workspace")).toBeVisible();
  await expect(page.locator("#identity")).not.toContainText(uid);
  await expect(page.locator("#roles")).toBeHidden();
  await expect(page.locator("#admin-list")).toContainText("No records");
  await page.getByRole("button", { name: "Team & Roles", exact: true }).click();
  await expect(page.locator("#roles")).toBeVisible();
  await page.locator("#admin-language").click();
  await expect(page.locator("#collections")).toContainText("团队与权限");
  await expect(page.locator("#roles")).toContainText("账号编号");
  await page.getByRole("button", { name: "待审提交", exact: true }).click();
  await expect(page.locator("#roles")).toBeHidden();
  await expect(page.locator("#admin-list")).toContainText("没有记录");
  await page.screenshot({ path: "test-results/phase5-admin.png" });
});
