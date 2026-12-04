// Routing parity for `vite preview`: make the local static server behave like
// the Cloudflare Pages deployment instead of Vite's SPA fallback (which serves
// the homepage with 200 for every unknown path):
//   1. a real directory page without its trailing slash 301s to the slashed URL
//   2. /en/<path> 301s to the unprefixed <path> — English is the default locale
//      and never has a prefix (mirrors the /en rules in dist/_redirects)
//   3. any other extensionless unknown path serves 404.html with status 404
// Shared with tests/routing.test.mjs so the rules stay locked down.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Keep old links to the outfit guides working after canonicalizing their URLs.
export const GUIDE_REDIRECTS = new Map(["godot", "unity"].map((engine) => [
  `/guides/outfits-${engine}.html`, `/guides/outfits-${engine}/`,
]));

const legacyAssetRoots = new Map(["", "/zh", "/ja", "/ko", "/es", "/en"].flatMap(prefix =>
  ["", "/"].map(slash => [prefix + "/assets" + slash, (prefix === "/en" ? "" : prefix) + "/free-assets/"])));

const hasExtension = (pathname) => pathname.split('/').pop().includes('.');

// Resolve a URL path against a dist tree. `exists` takes a slashed directory
// path like '/feel/hit/' and answers whether dist/feel/hit/index.html exists.
// Returns { type: 'redirect', location }, { type: 'next' } (let the static
// server handle it) or { type: 'notfound' } (serve 404.html as 404).
export function resolveRoute(pathname, exists) {
  // English is the unprefixed default locale: every /en URL is a mistaken
  // prefix and canonicalizes in a single hop, slash included.
  const guide = GUIDE_REDIRECTS.get(pathname) ?? legacyAssetRoots.get(pathname);
  if (guide && exists(guide)) return { type: 'redirect', location: guide };
  const isEn = pathname === '/en' || pathname.startsWith('/en/');
  const target = isEn ? pathname.slice(3) || '/' : pathname;
  const needsSlash = target !== '/' && !target.endsWith('/') && exists(`${target}/`);
  if (isEn || needsSlash) {
    return { type: 'redirect', location: needsSlash ? `${target}/` : target };
  }
  // Real slashed pages pass through; file paths are checked against the dist
  // tree by the middleware (vite would SPA-fallback missing files to the
  // homepage too, so they must be 404ed before it).
  if (target === '/' || hasExtension(target) || exists(target)) {
    return { type: 'next' };
  }
  return { type: 'notfound' };
}

// Connect-style middleware for vite's configurePreviewServer. distRoot is the
// absolute build output directory (served by vite's own sirv after this runs).
export function createRoutingMiddleware(distRoot) {
  // Cloudflare applies exact rules before serving an existing HTML file.
  const redirectFile = join(distRoot, "_redirects");
  const explicitRedirects = new Map();
  if (existsSync(redirectFile)) {
    for (const line of readFileSync(redirectFile, "utf8").split("\n")) {
      const [from, to, status] = line.trim().split(/\s+/);
      if (status === "301" && from.startsWith("/") && !from.includes("*") && to.startsWith("/") && !explicitRedirects.has(from)) {
        explicitRedirects.set(from, to);
      }
    }
  }
  let notFoundPage;
  return function routing(req, res, next) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const url = String(req.url);
    const queryStart = url.indexOf('?');
    const pathname = queryStart === -1 ? url : url.slice(0, queryStart);
    const search = queryStart === -1 ? '' : url.slice(queryStart);
    // route every site path; only traversal attempts and internal @-paths
    // (none exist in preview) fall through to vite's own handlers
    if (pathname.includes('..') || pathname.startsWith('/@')) return next();
    const explicit = explicitRedirects.get(pathname);
    const route = explicit ? { type: 'redirect', location: explicit } :
      resolveRoute(pathname, (dir) => existsSync(join(distRoot, dir, 'index.html')));
    if (route.type === 'redirect') {
      res.statusCode = 301;
      res.setHeader('Location', `${route.location}${search}`);
      res.end();
      return;
    }
    // only real dist files reach vite's static server; vite's SPA fallback
    // would happily serve the homepage for any miss, files included
    if (route.type === 'next' && (!hasExtension(pathname) || existsSync(join(distRoot, pathname)))) {
      return next();
    }
    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    notFoundPage ??= readFileSync(join(distRoot, '404.html'));
    res.end(req.method === 'HEAD' ? undefined : notFoundPage);
  };
}
