import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

test('commercial pages, footer, home and discovery cover every locale', {skip: !existsSync('dist/pricing/index.html')}, () => {
  const sitemap=readFileSync('dist/sitemap.xml','utf8'), llms=readFileSync('dist/llms.txt','utf8');
  for (const prefix of ['', 'zh/', 'ja/', 'ko/', 'es/']) {
    for (const path of ['pricing/', 'refund/', 'terms/']) {
      const html=readFileSync(`dist/${prefix}${path}index.html`,'utf8');
      assert.match(html,/support@pixelartvfx\.com/);
      assert.match(html,/15/);
      assert.match(html,/<footer[\s\S]*?href="mailto:support@pixelartvfx\.com"/);
      if (path !== 'terms/') for (const file of [sitemap,llms]) assert.ok(file.includes(`https://pixelartvfx.com/${prefix}${path}`));
    }
    const home=readFileSync(`dist/${prefix}index.html`,'utf8');
    assert.match(home,/home-commercial[\s\S]*?\$15/);
    for (const forbidden of ['knowhy.net','uidesignmd.com','noaitell.com']) assert.ok(!home.includes(forbidden));
  }
  assert.match(readFileSync('dist/terms/index.html','utf8'),/Breach, Suspension, and Termination/);
  assert.match(readFileSync('dist/refund/index.html','utf8'),/14 calendar days/);
});
