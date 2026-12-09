import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, generateKeyPairSync, verify } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const require = createRequire(import.meta.url);
const wranglerPackage = require.resolve('wrangler/package.json');
const { Miniflare, convertV4MiniflareOptions } = createRequire(wranglerPackage)('miniflare');
const wrangler = join(dirname(wranglerPackage), 'bin', 'wrangler.js');
const out = resolve('.wrangler/waffo-build');
await mkdir(out, { recursive: true });
execFileSync(process.execPath, [wrangler, 'pages', 'functions', 'build', '--project-directory', '.',
  '--build-metadata-path', join(out, 'metadata.json'), '--outdir', out, '--minify'], { stdio: 'inherit' });
const scriptPath = join(out, 'index.js');
const worker = await readFile(scriptPath);
const gzip = gzipSync(worker).length;
assert.ok(gzip < 1024 * 1024, `Pages Functions are ${gzip} bytes gzipped`);
const source = worker.toString('utf8');
assert.match(source, /from\s*["'](?:node:)?crypto["']/);
assert.doesNotMatch(source, /notImplemented\(["']crypto\.createSign|with\s*\{\s*type\s*:\s*["']json["']/);

const origin = 'https://pixelartvfx.com';
const filename = 'pixelartvfx-pro-pack.zip';
const orderId = 'ORD_WorkerdFixture';
const buyerEmail = 'buyer@example.test';
const storeId = 'STO_' + 's'.repeat(22);
const productId = 'PROD_' + 'p'.repeat(22);
const merchantId = 'MER_' + 'm'.repeat(22);
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const price = { currency: 'USD', priceInfo: { amount: '15.00' } };
const store = { id: storeId, prodEnabled: true, onetimeProducts: [{ id: productId, status: 'active', hasProdVersion: true, prices: [price] }] };
let orderRef;
let signedRequests = 0;
const mf = new Miniflare(convertV4MiniflareOptions({
  modules: true,
  scriptPath,
  compatibilityDate: '2026-11-04',
  compatibilityFlags: ['nodejs_compat'],
  d1Databases: { PAYMENTS_DB: 'local-payments-fixture' },
  r2Buckets: ['PRO_PACK'],
  bindings: {
    WAFFO_MERCHANT_ID: merchantId,
    WAFFO_STORE_ID: storeId,
    WAFFO_PRODUCT_PRO: productId,
    WAFFO_PRIVATE_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  },
  outboundService: async request => {
    const url = new URL(request.url);
    assert.equal(url.hostname, 'api.waffo.ai');
    assert.equal(request.headers.get('X-Merchant-Id'), merchantId);
    const raw = await request.text();
    const hash = createHash('sha256').update(raw).digest('base64');
    const content = ['POST', url.pathname, request.headers.get('X-Timestamp'), hash].join('\n');
    assert.ok(verify('RSA-SHA256', Buffer.from(content), publicKey, Buffer.from(request.headers.get('X-Signature'), 'base64')));
    signedRequests++;
    const body = JSON.parse(raw);
    if (url.pathname === '/v1/actions/checkout/create-session') {
      orderRef = body.orderMerchantExternalId;
      assert.equal(body.successUrl, origin + '/zh/pricing/?checkout=success');
      return Response.json({ data: { checkoutUrl: 'https://checkout.waffo.ai/session/fixture', sessionId: 'CHK_Fixture' } });
    }
    assert.equal(url.pathname, '/v1/graphql');
    const order = {
      id: orderId, buyerEmail, status: 'completed', testMode: false, orderMerchantExternalId: orderRef,
      priceSnapshot: { currency: 'USD', subtotal: '15.00' }, onetimeProduct: { id: productId },
      payments: [{ status: 'succeeded', refundStatus: 'none', createdAt: new Date().toISOString(), refunds: [] }],
    };
    return Response.json({ data: { store, byRef: [order] } });
  },
}));

try {
  const db = await mf.getD1Database('PAYMENTS_DB');
  const migration = await readFile('migrations/0001_payments.sql', 'utf8');
  await db.batch(migration.trim().split(/\r?\n\r?\n/).map(sql => db.prepare(sql)));
  const pack = await readFile(join('.pro-pack', filename));
  const bucket = await mf.getR2Bucket('PRO_PACK');
  await bucket.put(filename, pack);

  const post = (action, data, headers = {}) => mf.dispatchFetch(`${origin}/api/waffo/${action}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin, ...headers }, body: JSON.stringify(data),
  });
  const started = await post('checkout', { locale: 'zh' });
  assert.equal(started.status, 200);
  assert.equal((await started.json()).orderRef, orderRef);
  const cookie = started.headers.get('set-cookie').split(';')[0];
  const downloaded = await post('download', {}, { Cookie: cookie });
  assert.equal(downloaded.status, 200);
  assert.equal(Number(downloaded.headers.get('content-length')), pack.length);
  assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()), pack);
  assert.equal((await db.prepare("SELECT status FROM orders WHERE order_id=?").bind(orderId).first()).status, 'paid');
  assert.equal(signedRequests, 3);

  const send = async (id, type, status, eventTime) => db.prepare(`
    INSERT INTO payment_events (id, order_id, checkout_ref, event_type, email, product_id, status, event_time)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING
  `).bind(id, orderId, orderRef, type, buyerEmail, productId, status, eventTime).run();
  await send('REF_Fixture', 'refund.succeeded', 'refunded', Date.now());
  await send('REF_Fixture', 'refund.succeeded', 'refunded', Date.now());
  await send('PAY_LateFixture', 'order.completed', 'paid', Date.now() + 1000);
  assert.equal((await db.prepare("SELECT count(*) AS n FROM payment_events").first()).n, 2);
  assert.equal((await db.prepare("SELECT status FROM orders WHERE order_id=?").bind(orderId).first()).status, 'revoked');
  assert.equal((await post('download', { orderId, email: buyerEmail })).status, 403);
  assert.equal((await post('webhook', {}, { 'x-waffo-signature': 'invalid' })).status, 401);
  const mcp = await mf.dispatchFetch(origin + '/api/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
  });
  assert.equal((await mcp.json()).result.tools.length, 10);
  console.log(`Pages Functions: ${gzip} bytes gzipped (${(gzip / 1024).toFixed(2)} KiB). Native SDK RSA signing, D1 revocation, private R2 download and ten MCP tools passed in workerd.`);
} finally {
  await mf.dispose();
}
