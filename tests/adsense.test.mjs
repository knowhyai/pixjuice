import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const source = readFileSync("public/adsense.js", "utf8");
const key = "pixelartvfx_no_ads";

function run(hostname, { search = "", privacy = false, preferences = new Map(), blocked = false } = {}) {
  const appended = [];
  const window = {
    location: { hostname, search },
    localStorage: {
      setItem: (name, value) => preferences.set(name, value),
      removeItem: (name) => preferences.delete(name),
      getItem: (name) => {
        if (blocked) throw Error("storage disabled");
        return preferences.get(name) ?? null;
      },
    },
  };
  runInNewContext(source, {
    window, URLSearchParams, navigator: { globalPrivacyControl: privacy },
    document: {
      createElement: (tag) => ({ tag }),
      head: { append: (script) => appended.push({
        ...script,
        paused: window.adsbygoogle.pauseAdRequests,
        defaultConsent: window.dataLayer[0][1],
      }) },
    },
  });
  return { window, appended };
}

test("AdSense only initiates a third-party script request on the exact production hostname", () => {
  for (const host of ["localhost", "127.0.0.1", "preview.pages.dev", "www.pixelartvfx.com", "pixelartvfx.com.example.org"]) {
    assert.deepEqual(run(host).appended, [], host);
  }
  assert.deepEqual(run("pixelartvfx.com").appended, [{
    tag: "script",
    src: "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6985995128507886",
    async: true,
    crossOrigin: "anonymous",
    paused: 1,
    defaultConsent: "default",
  }]);
});

test("Consent Mode v2 denies all four types of storage/data consent in all 32 EEA, UK and Swiss regions", () => {
  const { window } = run("pixelartvfx.com");
  const [command, state, consent] = window.dataLayer[0];
  assert.equal(command, "consent");
  assert.equal(state, "default");
  const { region, ...defaults } = consent;
  assert.deepEqual(defaults, {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    analytics_storage: "denied",
  });
  assert.equal(new Set(region).size, 32);
  assert.equal([...region].sort().join(" "), "AT BE BG CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LI LT LU LV MT NL NO PL PT RO SE SI SK");
});

test("noads persists on previews, clears explicitly, and never overrides GPC or a storage failure", () => {
  const preferences = new Map();
  assert.deepEqual(run("localhost", { search: "?noads=1", preferences }).appended, []);
  assert.equal(preferences.get(key), "1");
  assert.deepEqual(run("pixelartvfx.com", { preferences }).appended, []);
  assert.equal(run("pixelartvfx.com", { search: "?noads=0", preferences }).appended.length, 1);
  assert.equal(preferences.has(key), false);
  assert.deepEqual(run("pixelartvfx.com", { search: "?noads=0", privacy: true }).appended, []);
  assert.deepEqual(run("pixelartvfx.com", { blocked: true }).appended, []);
});
