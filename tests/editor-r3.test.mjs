// R3 editor/library additions: favorites store, look-link reader, and 5-locale string parity.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const transpile = (src) =>
  ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

test("r3: favorites persist, toggle, survive corrupt storage and notify listeners", () => {
  const store = new Map([["pixjuice-favs", "{not json"]]);
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const exports = {};
  runInNewContext(transpile(fs.readFileSync("src/lib/favorites.ts", "utf8")), {
    exports, localStorage, addEventListener: () => {},
  });
  assert.equal(exports.favCount(), 0);
  let calls = 0;
  exports.onFavChange(() => calls++);
  assert.equal(exports.toggleFav("fire/fireball"), true);
  assert.equal(exports.isFav("fire/fireball"), true);
  assert.deepEqual(JSON.parse(store.get("pixjuice-favs")), ["fire/fireball"]);
  assert.equal(exports.toggleFav("fire/fireball"), false);
  assert.equal(exports.favCount(), 0);
  assert.equal(calls, 2);
});

test("r3: every new editor and library string exists in all five locales", () => {
  const ed = ["favTitle", "favAdd", "favOn", "toolsAria", "stepAria", "prevFrame", "nextFrame", "frameOf", "speedAria",
    "zoom", "zoomAria", "zoomFit", "keys", "kPlay", "kStep", "kReplay", "kBg", "kZoom", "kFav", "kBack", "bgHint",
    "resetLook", "resetLookTitle", "lookLink", "lookLinkTitle", "noteReset", "noteLook", "specSheet", "specFrames",
    "specGif", "specBig"];
  const effects = ["fav", "favAdd", "favRemove", "favEmpty"];
  const en = fs.readFileSync("src/lib/locales/en.ts", "utf8");
  for (const lang of ["en", "zh", "ja", "ko", "es"]) {
    const src = fs.readFileSync(`src/lib/locales/${lang}.ts`, "utf8");
    const block = (name) => src.slice(src.indexOf(`\n  ${name}: {`), src.indexOf("\n  },", src.indexOf(`\n  ${name}: {`)));
    for (const k of ed) assert.match(block("ed"), new RegExp(`\\n    ${k}: "`), `${lang} ed.${k}`);
    for (const k of effects) assert.match(block("effects"), new RegExp(`\\n    ${k}: "`), `${lang} effects.${k}`);
    if (lang !== "en") {
      // translated, not copied: the visible labels differ from English
      for (const k of ["favAdd", "keys", "resetLook", "lookLink"]) {
        const val = (s) => new RegExp(`\\n    ${k}: ("[^"]*")`).exec(s.slice(s.indexOf("\n  ed: {")))[1];
        assert.notEqual(val(src), val(en), `${lang} ed.${k} is untranslated`);
      }
    }
  }
});

test("r3: editor markup carries the preview tools, look actions and export spec", () => {
  const html = fs.readFileSync("editor/index.html", "utf8");
  for (const id of ["fav", "step-prev", "step-next", "frame-lbl", "speed-seg", "zoom-seg", "keys", "look-reset", "look-link", "exp-spec", "speed-row"])
    assert.match(html, new RegExp(`id="${id}"`), id);
  assert.doesNotMatch(html, /for="speed2"/, "dangling label target");
  const editor = fs.readFileSync("src/editor.ts", "utf8");
  // a shared look link only accepts known presets / 6-digit hex ramps, never raw strings
  assert.match(editor, /PRESET_KEYS\.has\(pal\)/);
  assert.match(editor, /ramp\.every\(\(h\) => HEX6\.test\(h\)\)/);
  // the scrubber no longer freezes just because it kept focus
  assert.doesNotMatch(editor, /scrub\.addEventListener\("focus"/);
});
