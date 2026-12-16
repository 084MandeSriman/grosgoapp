import { defineConfig } from "@playwright/test";

const port = Number(process.env.SHIPPING_BROWSER_PORT || 5188);
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: "./test",
  testMatch: "shipping.spec.js",
  use: { baseURL, channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || undefined },
  webServer: process.env.SHIPPING_BROWSER_EXTERNAL === "1" ? undefined : {
    command: `node ./node_modules/vite/bin/vite.js --host 127.0.0.1 --port ${port} --strictPort --configLoader runner`,
    url: baseURL,
    reuseExistingServer: false,
  },
});
