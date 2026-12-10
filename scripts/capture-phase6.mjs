// Explicitly invoked read-only screenshots of the existing local Live frontend.
// No form submits, account sign-in, remote writes or credential logging.
import { chromium, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
if (process.argv[2] !== "--live-read-only") throw Error("Use --live-read-only");
mkdirSync("docs/screenshots", { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  args: [
    "--enable-webgl",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  await page.goto("http://127.0.0.1:5173/asian-voices-atlas/");
  await expect(page.locator("#data-status")).toBeHidden({ timeout: 30000 });
  await expect(page.locator("#dataset-state")).toContainText("Live data");
  await expect(page.locator("#submit-event")).toContainText("Closed");
  await page.locator("#ny").click();
  await expect(page.locator("#map-status")).toBeHidden({ timeout: 45000 });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: "docs/screenshots/phase6-live-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#mobile-toggle").click();
  await page.screenshot({
    path: "docs/screenshots/phase6-live-mobile-navigation.png",
  });
  console.log(
    "Saved read-only Live screenshots; public intake remains closed.",
  );
} finally {
  await browser.close();
}
