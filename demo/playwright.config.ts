import { defineConfig } from '@playwright/test';

const SIZE = { width: 1500, height: 1300 }; // the page and the video have the same size

export default defineConfig({
  testDir: '.',
  outputDir: 'videos',          // the .webm lands in videos/<test-name>/video.webm
  timeout: 10 * 60_000,         // the whole tour, slow on purpose
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: process.env.DEMO_URL ?? 'https://localhost:8443',
    ignoreHTTPSErrors: true,    // self-signed certs from `make certs`
    locale: 'en-US',            // forces English UI through i18n detection
    viewport: SIZE,
    video: { mode: 'on', size: SIZE },
    actionTimeout: 10_000,      // a wrong selector fails after 10 s instead of freezing the video
    navigationTimeout: 15_000,
    launchOptions: { slowMo: 100 }, // every action waits 100 ms, so it looks human (keep in step with SPEED)
  },
});
