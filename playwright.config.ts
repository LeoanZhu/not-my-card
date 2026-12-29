import { defineConfig } from "@playwright/test";

// M9: end-to-end tests. They start their own server and client on ports of
// their own, so they can run while you have `npm run dev` open.
const SERVER = "http://localhost:3101";
const CLIENT = "http://localhost:5273";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  // channel: use the Chrome that's already installed instead of downloading one
  use: { baseURL: CLIENT, channel: "chrome", screenshot: "only-on-failure" },
  webServer: [
    {
      command: "npx tsx src/index.ts",
      cwd: "server",
      env: { PORT: "3101", CLIENT_ORIGIN: CLIENT },
      url: `${SERVER}/socket.io/?EIO=4&transport=polling`,
    },
    {
      // the real production build, not the dev version
      command: "npx vite build --outDir dist-e2e && npx vite preview --outDir dist-e2e --port 5273 --strictPort",
      cwd: "client",
      env: { VITE_SERVER_URL: SERVER },
      url: CLIENT,
    },
  ],
});
