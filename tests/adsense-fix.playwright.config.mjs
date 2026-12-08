import { defineConfig } from '@playwright/test';
export default defineConfig({ testMatch: 'adsense-fix.browser.spec.mjs', workers: 1, timeout: 45000,
  outputDir: '/tmp/pixelads-playwright', use: { baseURL: 'http://127.0.0.1:4193', channel: 'chrome', launchOptions: { args: ['--enable-unsafe-swiftshader'] } } });
