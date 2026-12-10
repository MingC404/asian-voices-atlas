import { chromium, expect, test } from "@playwright/test";
import { eventInput } from "../fixtures.js";
test.use({ baseURL: "http://127.0.0.1:5205/asian-voices-atlas/" });
const id = "11111111-1111-4111-8111-111111111111";
const published = {
  id,
  title: "TEST shared online forum",
  action_type: "Community Forum",
  format: "Online",
  start_datetime: "2027-02-15T23:00:00Z",
  end_datetime: null,
  timezone: "America/New_York",
  city: null,
  state: null,
  public_location: null,
  longitude: null,
  latitude: null,
  organizer: "TEST organizer",
  description: "TEST record; browser transport is mocked, no remote writes.",
  official_url: "https://example.org/test",
  source_type: "community_submission",
  last_verified: "2026-12-09T12:00:00Z",
  event_status: "scheduled",
};
async function mockDatabase(page, read = () => [published]) {
  await page.route("https://ava-test.invalid/rest/v1/**", async (route) => {
    const url = new URL(route.request().url());
    expect(url.searchParams.get("publication_status")).toBe("eq.published");
    expect(url.searchParams.get("source_type")).toBe("neq.test");
    await route.fulfill({
      json: url.pathname.endsWith("/events") ? read() : [],
    });
  });
  await page.route(
    "https://challenges.cloudflare.com/turnstile/v0/api.js*",
    (route) =>
      route.fulfill({
        contentType: "application/javascript",
        body:
          'window.turnstile={render:(node,options)=>{options.callback("TEST_CAPTCHA");return "test";},remove:()=>{},reset:()=>{}};',
      }),
  );
}
async function preview(page) {
  await page.locator("#submit-event").click();
  const form = page.locator("#submission form");
  await form.locator('[name="title"]').fill(eventInput.title);
  await form.locator('[name="format"]').selectOption("Online");
  for (
    const [name, value] of Object.entries({
      start: eventInput.start_local,
      organizer: eventInput.organizer,
      url: eventInput.official_url,
      description: eventInput.description,
    })
  ) await form.locator(`[name="${name}"]`).fill(value);
  await form.locator('[name="announced"]').check();
  await form.locator('[name="public_venue_confirmed"]').check();
  await form.getByRole("button", { name: "Preview submission" }).click();
}
test("live empty and database errors never substitute demo data", async ({ page }) => {
  await mockDatabase(page, () => []);
  await page.goto("./");
  await page.locator("#record-list").evaluate((e) => e.open = true);
  await expect(page.locator("#data-status")).toBeHidden();
  await expect(page.locator("#results")).toContainText("No matching records");
  await expect(page.locator("#dataset-state")).toContainText("Live data");
  await expect(page.locator(".record")).toHaveCount(0);
  await page.unroute("https://ava-test.invalid/rest/v1/**");
  await page.route(
    "https://ava-test.invalid/rest/v1/**",
    (route) =>
      route.fulfill({
        status: 503,
        json: { message: "TEST connection failure" },
      }),
  );
  await page.reload();
  await page.locator("#record-list").evaluate((e) => e.open = true);
  await expect(page.locator("#data-status")).toContainText(
    "could not be loaded",
    { timeout: 20000 },
  );
  await expect(page.locator("#data-status")).toContainText(
    "Demo data has not been substituted",
  );
  await expect(page.locator(".record")).toHaveCount(0);
  await expect(page.locator("#submit-event")).toBeDisabled();
});
test("real confirmation requires successful server response; failed write is not success", async ({ page }) => {
  await mockDatabase(page);
  let success = false;
  await page.route("https://intake-test.invalid/", async (route) => {
    const body = route.request().postDataJSON();
    expect(body.payload.moderation_status).toBeUndefined();
    expect(body.payload.publicly_announced).toBe(true);
    await route.fulfill(
      success ? { status: 201, json: { id, status: "pending" } } : {
        status: 503,
        json: { error: "Database write failed. No success was confirmed." },
      },
    );
  });
  await page.goto("./");
  await page.locator("#record-list").evaluate((e) => e.open = true);
  await expect(page.locator(".record")).toHaveCount(1);
  await preview(page);
  await page.getByRole("button", { name: "Send for review", exact: true })
    .click();
  await expect(page.locator("#preview")).toContainText("Database write failed");
  await expect(page.locator("#preview")).not.toContainText(
    "Submission received.",
  );
  await page.getByRole("button", { name: "Back to editing" }).click();
  success = true;
  await page.locator("#submission form").getByRole("button", {
    name: "Preview submission",
  }).click();
  await page.getByRole("button", { name: "Send for review", exact: true })
    .click();
  await expect(page.locator("#preview")).toContainText(
    `Submission received. Reference: ${id}`,
  );
  await expect(page.locator("#preview")).toContainText(
    "only after approval",
  );
});
test("Chrome user A pending submission stays hidden; Edge user B sees approved shared records (mock transport)", async ({ page }) => {
  let approved = false, pending = false;
  await mockDatabase(page, () => approved ? [published] : []);
  await page.route("https://intake-test.invalid/", async (route) => {
    pending = true;
    await route.fulfill({ status: 201, json: { id, status: "pending" } });
  });
  await page.goto("./");
  await page.locator("#record-list").evaluate((e) => e.open = true);
  await expect(page.locator("#submit-event")).toBeEnabled();
  await preview(page);
  await page.getByRole("button", { name: "Send for review", exact: true })
    .click();
  await expect(page.locator("#preview")).toContainText("Submission received");
  expect(pending).toBe(true);
  const edge = await chromium.launch({
    channel: "msedge",
    args: [
      "--enable-webgl",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
    ],
  });
  try {
    const b = await edge.newPage();
    await mockDatabase(b, () => approved ? [published] : []);
    await b.goto("http://127.0.0.1:5205/asian-voices-atlas/");
    await b.locator("#record-list").evaluate((e) => e.open = true);
    await expect(b.locator("#results")).toContainText("No matching records");
    approved = true;
    await b.reload();
    await b.locator("#record-list").evaluate((e) => e.open = true);
    await expect(b.locator(".record")).toHaveCount(1);
    await expect(b.locator(".record")).toContainText(
      "Action",
    );
    await expect(b.locator(".record")).toContainText("Online");
    await page.reload();
    await page.locator("#record-list").evaluate((e) => e.open = true);
    await expect(page.locator(".record")).toHaveCount(1);
    await expect(page.locator(".record h3")).toHaveText(
      await b.locator(".record h3").textContent(),
    );
    await b.locator(".record").click();
    await b.getByRole("button", { name: "Report a correction" }).click();
    await expect(b.locator("#correction")).toBeVisible();
  } finally {
    await edge.close();
  }
});
