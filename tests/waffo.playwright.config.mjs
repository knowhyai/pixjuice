import base from './dungeon-props.playwright.config.mjs';

const url = 'http://127.0.0.1:4193';
export default {
  ...base,
  testMatch: 'waffo.browser.spec.mjs',
  use: { ...base.use, baseURL: url, acceptDownloads: true },
  webServer: { command: 'npm run preview -- --host 127.0.0.1 --port 4193 --strictPort', url },
};
