import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/browser",
  timeout: 60000,
  workers: 1,
  webServer: [{
    command: "node scripts/test-server.js demo",
    url: "http://127.0.0.1:5204/asian-voices-atlas/",
    reuseExistingServer: false,
  }, {
    command: "node scripts/test-server.js live",
    url: "http://127.0.0.1:5205/asian-voices-atlas/",
    reuseExistingServer: false,
  }],
  use: {
    channel: "chrome",
    baseURL: "http://127.0.0.1:5204/asian-voices-atlas/",
    launchOptions: {
      args: [
        "--enable-webgl",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
      ],
    },
  },
});
