import { defineConfig } from "@playwright/test";

// M9: end-to-end tests. They build the page and start their own server on
// its own port, the same way it runs online, so they can run while you have `npm run dev` open.
const GAME = "http://localhost:3101";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  // channel: use the Chrome that's already installed instead of downloading one
  use: { baseURL: GAME, channel: "chrome", screenshot: "only-on-failure" },
  webServer: {
    // the real production build, not the dev version
    command: "cd client && npx tsc -b && npx vite build --outDir dist-e2e && cd .. && npm start",
    env: { PORT: "3101", CLIENT_DIR: "../client/dist-e2e" },
    url: GAME,
  },
});
