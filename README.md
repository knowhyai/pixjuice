# PixelArtVFX

[Open PixelArtVFX](https://pixelartvfx.com/)

Recolor, preview, and export pixel skill effects for games — entirely in the browser.

PixelArtVFX wraps the [pixelfx](https://github.com/patch-gg/pixelfx) effect library by Patch and
Hugo Duprez (MIT License) with a live editor: pick an effect from the catalog, recolor it with
palette presets or your own three-color ramp, dial in seed / mirror / angle / glow / speed, then
export sprite sheets, Aseprite-style JSON, animated GIFs, single frames, and chip-style WAV sound
effects. No backend, no accounts — everything renders client-side.

## Run it

```sh
pnpm i        # install dependencies
pnpm dev      # local dev server (Vite)
pnpm build    # type-check (tsc --noEmit) + production build into dist/
pnpm preview  # serve the production build locally
```

## Render coordinated 2D and 3D game assets

Use the Tripo batch script with one baked PBR GLB per slug. Register public assets
in `src/data/dungeon-props.mjs` with a five-language name and summary. Set
`assetKind` to `building` or `character` to enable that type in the catalog.
Props are the default. The batch renders one model at a time.

```sh
node scripts/process-tripo-batch.mjs /path/to/raw-models castle-gate
node scripts/process-tripo-batch.mjs --views-only chest-wood
```

The first command generates the optimized GLB, existing thumbnails and sprite
sheets, and the six views in three PNG sizes. The second regenerates only those
views and their CC0 ZIP from an existing LOD0. Registered assets update the
manifest automatically. Set `CHROME_PATH` if you use a local Chromium executable
instead of Playwright's installed Chromium.

## Hosting

The Vite build produces a static site in `dist/`. The canonical origin is
`https://pixelartvfx.com/` for every build, including previews. The AdSense
bootstrap requests the review script only on that hostname, with ad requests
paused. Site contact is [hello@pixelartvfx.com](mailto:hello@pixelartvfx.com).

## Remote MCP

Open the setup and live Inspector at `/mcp/`. The Pages Function at `/api/mcp`
uses Streamable HTTP and reads the catalog indexes generated into `dist/api/`
during the regular build. Pages serves the indexes, setup pages, and registry
manifest statically. The Function has no database, API key, or external service
dependency.

To preview the live endpoint and run the browser checks from the repository root:

```sh
npm run build
npx wrangler@4 pages dev dist --ip 127.0.0.1 --port 4186
```

In a second terminal, run `npx playwright test --config tests/mcp.playwright.config.mjs`.
Set `MCP_SCREENSHOT_DIR` to save the desktop, mobile, Inspector, and homepage
captures.

## Studio Pack checkout

The $15 USD Studio Pack is a one-time live Waffo checkout. Order state lives in
D1 and revocations are permanent. The buyer's browser has a short-lived signed
claim for the checkout return. Returning buyers can verify their purchase with
the order ID or checkout reference and the purchase email.

Build and verify the private archive with Node 22 and FFmpeg on PATH.

```sh
npm run build
npm run build:pro-pack
npm run test:waffo:worker
npx playwright test --config tests/waffo.playwright.config.mjs --workers=1
```

The ZIP lands in `.pro-pack/`, outside the public `dist/` directory. The dry-run
Worker check builds with Wrangler 4 and exercises a fixture checkout, local
D1 and a local R2 copy of the archive. Preview deployments have no payment
bindings.

### Before an authorized production release

1. Configure the live $15 USD one-time product in the approved PixelArtVFX store.
   Register the production webhook at `https://pixelartvfx.com/api/waffo/webhook`
   for one-time completion, successful refunds, and chargebacks. Confirm the
   actual provider event shapes in release QA.
2. Create D1 `pixelartvfx-payments-live`, apply `migrations/0001_payments.sql`,
   and set its actual ID in the release configuration. Bind the private
   `pixelartvfx-pro-pack-private` R2 bucket as `PRO_PACK`. Keep public access
   and custom domains disabled. Upload `pixelartvfx-pro-pack.zip` to that bucket
   under the same name. Upload updated editions to the same private key so
   existing orders can fetch the current pack.
3. Set `WAFFO_MERCHANT_ID`, `WAFFO_STORE_ID`, and `WAFFO_PRODUCT_PRO` on the
   production Pages environment. Add `WAFFO_PRIVATE_KEY` as an encrypted secret.
4. Use `npx wrangler@4 pages deploy dist` with the authorized production
   project and branch. Wrangler 3.114.17 uses a `crypto.createSign` stub and
   cannot sign Waffo requests reliably. Run the purchase, restore, and refund
   acceptance on the authorized release.

## Layout

```
index.html            catalog: every effect playing live, search + category chips
editor/index.html     the editor (?fx=ice/frost-nova) — loads src/editor.ts
credits/index.html    attribution + licenses (pixelfx MIT LICENSE & NOTICE)
404.html              served by the host for unknown routes
src/main.ts           catalog page logic
src/editor.ts         editor: wires every control to the libs below
src/lib/catalog.ts    normalized list of all pixelfx effects
src/lib/player.ts     live canvas player (palette, seed, flip, angle, glow, backdrop, transport)
src/lib/exports.ts    sprite-sheet PNG, Aseprite-style JSON, GIF, single-frame PNG, downloads
src/lib/sfx.ts        Web Audio chip SFX per effect family + offline WAV render
src/lib/zip.ts        minimal stored-ZIP writer (sheet + JSON in one click)
public/licenses/      upstream LICENSE and NOTICE files
```

## Credits

- Effects: [pixelfx](https://github.com/patch-gg/pixelfx) by Patch and Hugo Duprez — MIT License
  (full text in [`public/licenses/pixelfx-LICENSE.txt`](public/licenses/pixelfx-LICENSE.txt)).
- GIF encoding: [gifenc](https://github.com/mattdesl/gifenc) — MIT License.

The PixelArtVFX app is MIT licensed. Game UI template code and PixelArtVFX game assets, including the wooden chest models and sprites, are CC0 1.0 Universal: commercial use, modification, redistribution and resale without attribution. Template fonts (Cinzel, Cormorant and Silkscreen) remain SIL OFL 1.1; their license files are in `public/licenses/` and the downloadable template ZIPs.

`/free-resources/` lists seven additional game asset sources, with per-source license guidance. Static English, Chinese, Japanese, Korean and Spanish pages are generated by `scripts/localize-pages.mjs`.

## Effect landing pages and batch export

Every effect also has a static landing page at `/effects/<slug>/` (English) and `/zh/effects/<slug>/`
(简体中文): frame facts, the preview card, the editor link with quick recolor looks, Godot 4 / Phaser 3 /
Unity notes, the MIT license, an FAQ and related links, all read from the effect module at build time.

```sh
node scripts/render-fx-previews.mjs          # real stills -> public/previews/fx/<slug>.png (skips existing)
node scripts/render-fx-previews.mjs --force  # after a pixelfx upgrade; tests fail if a card is stale
npm run build                                # ... then scripts/gen-effect-pages.mjs stamps the 488 pages into dist/
```

The library's **Batch export** mode ticks up to 24 effects and downloads one ZIP with a single palette
(each effect's own, a preset ramp, or a personal palette saved in the editor): one folder per effect
with the PNG sheet plus the ticked Aseprite JSON / Godot 4 `.tres` / Phaser 3 atlas, a `manifest.json`
and pixelfx's MIT license. `src/lib/batch-export.ts` drives the same render pipeline as the editor,
yielding between frames so the export can be cancelled; moves keep their own colors because they
chain effects that carry their own ramps.

## Game Feel sandbox (`/game-feel/`)

An interactive parameter sandbox on a 160×90 pixel stage: hit stop (ms), screen shake (amplitude,
decay, frequency), hit flash (frames + color), knockback (force, damping), squash & stretch and
directional sparks. `src/feel/sandbox-params.ts` is the single source of truth; `sandbox-sim.ts` is the
DOM-free simulation the canvas draws from (real clock for freeze / flash / shake, sim clock for the
rest); `sandbox-share.ts` packs a tune into `?recipe=`; `sandbox-codegen.ts` rebuilds Godot 4
GDScript, Unity C# (+ `HitFlash.shader`) and Phaser 3 JS from the live numbers. Subtle / Crisp / Heavy
presets, reset, `Trigger hit` or `Space`, Copy recipe link, and copy with a legacy-clipboard fallback.
The page ships in five languages with a static guide, a starting-ranges table, an FAQ (FAQPage JSON-LD)
and links to the impact effect landing pages.

```sh
node --test tests/game-feel.test.mjs                      # model, sim, share, codegen, locales, dist
node --test tests/game-feel.browser.mjs                   # 1440×900 + 390×844 on `vite preview` (see the file header)
```
