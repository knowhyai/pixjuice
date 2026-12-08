import { describe, expect, it } from 'vitest';
import { Parser } from 'htmlparser2';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

async function htmlFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  return (await Promise.all(entries.map(entry => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? htmlFiles(path) : entry.name.endsWith('.html') ? [path] : [];
  }))).flat();
}

function exposedKeys(html) {
  let ignored = 0;
  const hits = [];
  const excluded = new Set(['script', 'style', 'pre', 'code', 'template', 'noscript']);
  const parser = new Parser({
    onopentag(name) { if (excluded.has(name)) ignored++; },
    onclosetag(name) { if (excluded.has(name)) ignored--; },
    ontext(text) {
      if (ignored) return;
      // mcp.json is a documented configuration filename, not an i18n key.
      const words = text.replace(/\bmcp\.json\b/g, '');
      hits.push(...(words.match(/\b(?:vfx|r2|r3|nav|footer|home|common|mcp|tools|freeAssets)\.[a-zA-Z0-9_]+\b/g) ?? []));
    },
  });
  parser.end(html);
  return hits;
}

describe('built HTML translations', () => {
  it('contains no untranslated keys in visible text across all locales', async () => {
    const files = await htmlFiles('dist');
    expect(files.length).toBeGreaterThan(100);
    for (const prefix of ['', 'zh/', 'ja/', 'ko/', 'es/']) {
      expect(files).toContain(`dist/${prefix}normal-map/index.html`);
      expect(files).toContain(`dist/${prefix}privacy/index.html`);
    }
    const failures = [];
    for (const file of files) {
      const keys = exposedKeys(await readFile(file, 'utf8'));
      if (keys.length) failures.push(`${file}: ${[...new Set(keys)].join(', ')}`);
    }
    expect(failures).toEqual([]);
  }, 60000);
});
