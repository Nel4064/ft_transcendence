import { defineConfig } from '@playwright/test';

// The video is VIDEO pixels. The browser page is ZOOM_OUT times bigger, and Playwright shrinks
// each frame to fit the video: like a browser at 80% zoom, more of each page fits on screen.
const VIDEO = { width: 1500, height: 1200 };
const ZOOM_OUT = 1;             // 1 = no zoom-out; 1.25 ≈ 80% zoom; 1.5 ≈ 67% zoom
const SIZE = { width: Math.round(VIDEO.width * ZOOM_OUT), height: Math.round(VIDEO.height * ZOOM_OUT) };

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
    video: { mode: 'on', size: VIDEO },
    actionTimeout: 10_000,      // a wrong selector fails after 10 s instead of freezing the video
    navigationTimeout: 15_000,
    launchOptions: { slowMo: 100 }, // every action waits 100 ms, so it looks human (keep in step with SPEED)
  },
});
