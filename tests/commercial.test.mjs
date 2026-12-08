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
      assert.match(html,/Waffo\.com Limited/);
      assert.doesNotMatch(html, /(?:knowhy\.net|noaitell\.com|uidesignmd\.com)/i);
      if (path === 'pricing/') {
        assert.match(html, /\$15 USD/);
        assert.match(html, /type="button" data-pack-buy/);
        assert.match(html, /<form data-pack-restore/);
        assert.match(html, /<label for="pack-order">/);
        assert.match(html, /<input id="pack-email" name="email" type="email"/);
      }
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

test('localized standards include every prohibited category and human reporting process', {skip: !existsSync('dist/terms/index.html')}, () => {
  const expected = {
    '': [/pornography/i, /graphic violence/i, /hate speech/i, /CSAM/, /deepfakes/i, /copyright or trademark/i, /human reviews/i, /2 business days/i, /immediately/i, /appeal/i],
    'zh/': [/色情/, /血腥暴力/, /仇恨言论/, /CSAM/, /深度伪造/, /版权或商标/, /人工审核/, /2 个工作日/, /立即/, /申诉/],
    'ja/': [/ポルノ/, /暴力/, /ヘイトスピーチ/, /CSAM/, /ディープフェイク/, /著作権または商標/, /人が審査/, /2営業日/, /直ちに/, /異議/],
    'ko/': [/음란물/, /폭력/, /혐오 발언/, /CSAM/, /딥페이크/, /저작권 또는 상표권/, /사람이 검토/, /2일/, /즉시/, /이의/],
    'es/': [/pornografía/i, /violencia gráfica/i, /discurso de odio/i, /CSAM/, /ultrafalsificaciones/i, /derechos de autor o marcas/i, /persona revisa/i, /2 días hábiles/i, /inmediatamente/i, /apelar/i],
  };
  for (const [prefix, patterns] of Object.entries(expected)) {
    const html = readFileSync(`dist/${prefix}terms/index.html`, 'utf8');
    const section = html;
    for (const pattern of patterns) assert.match(section, pattern, `${prefix} ${pattern}`);
    assert.match(section, /mailto:support@pixelartvfx\.com/);
  }
});

test('all four localized pages disclose local algorithms and offline Tripo asset provenance', {skip: !existsSync('dist/pricing/index.html')}, () => {
  for (const prefix of ['', 'zh/', 'ja/', 'ko/', 'es/']) for (const path of ['about/', 'pricing/', 'terms/', 'pixel-art-upscaler/']) {
    const html = readFileSync(`dist/${prefix}${path}index.html`, 'utf8');
    const section = html;
    for (const term of ['100%', 'Scale2x/EPX', 'xBR', 'Bayer', 'Sobel', 'Canvas2D', 'Tripo 3D', 'Blender/Three.js']) assert.ok(section.includes(term), `${prefix}${path} ${term}`);
  }
});
