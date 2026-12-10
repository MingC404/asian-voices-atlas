import { expect, test } from "@playwright/test";
test("NYC statistics remain separate, missing years, ZIP navigation and incident return", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await page.locator("#record-list").evaluate((e) => e.open = true);
  await page.locator("#stats-heading").click();
  await expect(page.locator("#stats-summary")).toContainText(
    "381 reported complaints",
  );
  await expect(page.locator("#stats-note")).toContainText("counted separately");
  await expect(page.locator("#precinct-table button")).toHaveCount(78);
  await expect(page.locator("#results")).toBeVisible();
  await page.locator("#filter-panel summary").click();
  await page.locator("#year").fill("2017");
  await expect(page.locator("#stats-summary")).toContainText(
    "Missing years: 2017",
  );
  await expect(page.locator("#precinct-table button").first()).toContainText(
    "Missing",
  );
  await page.locator("#year").fill("2021");
  await expect(page.locator("#stats-summary")).toContainText(
    "134 reported complaints",
  );
  await page.locator("#precinct-table button").first().click();
  await expect(page.locator("#precinct-detail")).toContainText("Precinct 1");
  await page.locator("#search").fill("10001");
  await page.locator("#search").press("Tab");
  await expect(page.locator("#zip-status")).toContainText(
    "Navigation to a Census ZCTA",
  );
  await expect(page.locator("#stats-summary")).toContainText(
    "134 reported complaints",
  );
  await page.locator("#filter-panel summary").click();
  await expect(page.locator("#map-status")).toBeHidden({ timeout: 45000 });
  await page.waitForTimeout(1600);
  await page.locator("#precinct-detail").evaluate((e) =>
    e.scrollIntoView({ block: "nearest" })
  );
  await page.screenshot({ path: "test-results/phase4-statistics.png" });
  await page.locator("#clear").click();
  await page.locator('[data-mode="action"]').click();
  await expect(page.locator(".record")).toHaveCount(8);
  expect(errors).toEqual([]);
});
test("admin static route exposes only sign-in, no private queue before authorization", async ({ page }) => {
  await page.goto("./admin.html");
  await expect(page.locator("#login")).toBeVisible();
  await expect(page.locator("#workspace")).toBeHidden();
  await expect(page.locator("#admin-status")).toContainText("authorized staff");
  await page.screenshot({ path: "test-results/phase4-admin-login.png" });
});
test("moderator sign-in, safe record rendering, held review and approval use authenticated RPC (mock)", async ({ page }) => {
  const row = {
    submission_id: "22222222-2222-4222-8222-222222222222",
    title: "<img src=x onerror=alert(1)> TEST",
    description: "TEST local transport only",
    organizer: "TEST",
    official_url: "https://example.org/test",
    moderation_status: "pending",
    submitted_at: "2026-12-09T10:00:00Z",
    updated_at: "2026-12-09T10:00:00Z",
    start_datetime: "2027-01-01T12:00:00Z",
    end_datetime: null,
    timezone: "America/New_York",
    action_type: "Rally",
    format: "Online",
  };
  const calls = [];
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
            id: "11111111-1111-4111-8111-111111111111",
            email: "test@example.org",
            aud: "authenticated",
            role: "authenticated",
          },
        },
      }),
  );
  await page.route("https://ava-test.invalid/rest/v1/rpc/**", async (route) => {
    const name = new URL(route.request().url()).pathname.split("/").pop(),
      body = route.request().postDataJSON();
    if (name === "admin_identity") {
      return route.fulfill({
        json: {
          user_id: "11111111-1111-4111-8111-111111111111",
          role: "moderator",
        },
      });
    }
    if (name === "admin_list") {
      return route.fulfill({
        json: body.p_kind === "submissions" ? [row] : [],
      });
    }
    if (name === "admin_review") {
      expect(route.request().headers().authorization).toBe(
        "Bearer TEST_ACCESS_TOKEN",
      );
      calls.push(body);
      row.moderation_status = body.p_decision === "hold" ? "held" : "approved";
      return route.fulfill({ json: row.submission_id });
    }
    return route.fulfill({
      status: 403,
      json: { message: "Permission denied", code: "42501" },
    });
  });
  page.on("dialog", (d) => d.accept());
  await page.goto("http://127.0.0.1:5205/asian-voices-atlas/admin.html");
  await page.locator('[name="email"]').fill("test@example.org");
  await page.locator('[name="password"]').fill("TEST local only");
  await page.locator("#login button").click();
  await expect(page.locator("#workspace")).toBeVisible();
  await expect(page.locator("#roles")).toBeHidden();
  await page.locator("#admin-list article button").click();
  await expect(page.locator("#editor img")).toHaveCount(0);
  await page.locator("#review-notes").fill(
    "TEST hold for source check",
  );
  await page.locator("#editor").getByRole("button", {
    name: "Hold",
    exact: true,
  }).click();
  await expect(page.locator("#admin-list")).not.toContainText(row.title);
  await page.locator('[data-submission-view="held"]').click();
  await expect(page.locator("#admin-list")).toContainText("On hold");
  await page.locator("#admin-list article button").click();
  await page.locator("#review-notes").fill("TEST source checked");
  await page.locator("#editor").getByRole("button", {
    name: "Approve",
    exact: true,
  }).click();
  await page.locator('[data-submission-view="reviewed"]').click();
  await expect(page.locator("#admin-list")).toContainText("Approved");
  expect(calls.map((c) => c.p_decision)).toEqual(["hold", "approve"]);
});
