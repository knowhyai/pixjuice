import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign, verify } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, test } from 'node:test';
import { strToU8, zipSync } from 'fflate';
import { onRequestPost as checkout } from '../functions/api/waffo/checkout.ts';
import { onRequestPost as webhook } from '../functions/api/waffo/webhook.ts';
import { onRequestPost as download } from '../functions/api/waffo/download.ts';
import { PACK_FILENAME, signClaim } from '../functions/lib/payments.ts';
import { validatedCheckoutUrl, waffoClient } from '../functions/lib/waffo.ts';

const orderId = 'ORD_Fixture';
const orderRef = 'PXV_' + 'a'.repeat(32);
const buyerEmail = 'buyer@example.test';
const productId = 'PROD_' + 'p'.repeat(22);
const storeId = 'STO_Fixture';
const merchantId = 'MER_' + 'm'.repeat(22);
const checkoutUrl = 'https://pancake.waffo.ai/checkout/fixture';
const time = '2026-11-30T00:00:00.000Z';
const migration = readFileSync(new URL('../migrations/0001_payments.sql', import.meta.url), 'utf8');
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' });
const publicPem = publicKey.export({ type: 'spki', format: 'pem' });
const zip = zipSync({ 'README.txt': strToU8('private verification fixture') });

let db;
let env;
let remoteOrder;
let store;
let waffoUrl;
let afterLookup;
let signedRequests;

beforeEach(t => {
  db = new DatabaseSync(':memory:');
  db.exec(migration);
  env = {
    WAFFO_MERCHANT_ID: merchantId, WAFFO_PRIVATE_KEY: privatePem, WAFFO_STORE_ID: storeId, WAFFO_PRODUCT_PRO: productId,
    PAYMENTS_DB: {
      prepare(query) {
        const statement = db.prepare(query);
        const bind = (...values) => ({
          bind,
          async first() { return statement.get(...values) ?? null; },
          async run() {
            statement.run(...values);
            return { success: true };
          },
        });
        return bind();
      },
    },
    PRO_PACK: {
      async head(filename) {
        assert.equal(filename, PACK_FILENAME);
        return { size: zip.byteLength };
      },
      async get(filename) {
        assert.equal(filename, PACK_FILENAME);
        return { body: new Blob([zip]).stream(), size: zip.byteLength };
      },
    },
  };
  remoteOrder = {
    id: orderId, buyerEmail, status: 'completed', testMode: false,
    orderMerchantExternalId: orderRef, onetimeProduct: { id: productId },
    priceSnapshot: { currency: 'USD', subtotal: '15.00' },
    payments: [{ status: 'succeeded', refundStatus: 'none', createdAt: time, refunds: [] }],
  };
  store = {
    id: storeId, prodEnabled: true,
    onetimeProducts: [{ id: productId, status: 'active', hasProdVersion: true, prices: [{ currency: 'USD', priceInfo: { amount: '15.00' } }] }],
  };
  waffoUrl = checkoutUrl;
  afterLookup = undefined;
  signedRequests = [];

  // Use real SDK verification with only the vendor trust anchor replaced in this fixture.
  const webhooks = Object.getPrototypeOf(waffoClient(env).webhooks);
  const originalVerify = webhooks.verify;
  t.mock.method(webhooks, 'verify', function (raw, header, options) {
    assert.equal(options.environment, 'prod');
    return originalVerify.call(this, raw, header, { ...options, publicKey: publicPem });
  });

  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const path = new URL(url).pathname;
    const headers = new Headers(init.headers);
    const body = JSON.parse(init.body);
    const digest = createHash('sha256').update(init.body).digest('base64');
    const signed = ['POST', path, headers.get('X-Timestamp'), digest].join('\n');
    assert.equal(headers.get('X-Merchant-Id'), merchantId);
    assert.ok(verify('RSA-SHA256', Buffer.from(signed), publicKey, Buffer.from(headers.get('X-Signature'), 'base64')));
    signedRequests.push([path, body]);
    if (path === '/v1/graphql') {
      if (body.query.includes('byRef:') || body.query.includes('byId:')) {
        const data = { store, byId: remoteOrder, byRef: remoteOrder ? [remoteOrder] : [] };
        await afterLookup?.();
        return Response.json({ data });
      }
      assert.match(body.query, /prodEnabled/);
      assert.equal(body.variables.storeId, storeId);
      return Response.json({ data: { store } });
    }
    assert.equal(path, '/v1/actions/checkout/create-session');
    return Response.json({ data: { checkoutUrl: waffoUrl, sessionId: 'CHK_Fixture' } });
  });
});

afterEach(() => db.close());

function browserRequest(action, data, options = {}) {
  const origin = options.origin ?? 'https://pixelartvfx.com';
  return new Request(`${origin}/api/waffo/${action}`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json', ...options.headers },
    body: options.raw ?? JSON.stringify(data),
  });
}

function eventRequest(type = 'order.completed', options = {}) {
  const body = JSON.stringify({
    id: 'EVT_' + type, eventType: type, timestamp: time, mode: 'prod', storeId,
    data: { orderId, buyerEmail: ' BUYER@Example.TEST ', orderStatus: 'completed', paymentStatus: 'succeeded' },
    ...options.event,
  }, null, 2);
  const now = Date.now();
  const signature = sign('RSA-SHA256', Buffer.from(`${now}.${body}`), privateKey).toString('base64');
  return new Request('https://pixelartvfx.com/api/waffo/webhook', {
    method: 'POST',
    headers: { 'x-waffo-signature': `t=${now},v1=${signature}` },
    body: options.tamper ? body + ' ' : body,
  });
}

const purchase = (lang = 'en', options) => checkout({ request: browserRequest('checkout', { locale: lang }, options), env });
const emit = (type, options) => webhook({ request: eventRequest(type, options), env });
const restore = (data, options) => download({ request: browserRequest('download', data, options), env });
const allOrders = () => db.prepare('SELECT * FROM orders').all();
const events = () => db.prepare('SELECT count(*) AS n FROM payment_events').get().n;
const cookie = () => ({ headers: { Cookie: `pxv_checkout=${orderRef}.${signClaim(orderRef, env.WAFFO_PRIVATE_KEY)}` } });

test('checkout accepts only same-origin PixelArtVFX and localhost requests with a supported locale', async () => {
  assert.equal((await purchase('en', { headers: { Origin: 'https://example.test' } })).status, 403);
  assert.equal((await purchase('en', { origin: 'https://preview.pages.dev' })).status, 403);
  assert.equal((await purchase('en', { raw: '{' })).status, 400);
  assert.equal((await purchase('en', { raw: '{"locale":"en","product":"other"}' })).status, 400);
  assert.equal((await purchase('xx')).status, 400);
  assert.equal((await purchase('en', { raw: ' '.repeat(4200) })).status, 413);
  assert.equal(signedRequests.length, 0);
  const local = await purchase('ja', { origin: 'http://127.0.0.1:4193' });
  assert.equal(local.status, 200);
  assert.equal(signedRequests.at(-1)[1].successUrl, 'http://127.0.0.1:4193/ja/pricing/?checkout=success');
});

test('all five locales create anonymous checkout with USD, a matching return route and signed claim cookie', async () => {
  for (const [locale, language] of Object.entries({ en: 'en', zh: 'zh-Hans', ja: 'ja-JP', ko: 'ko-KR', es: 'es-MX' })) {
    const response = await purchase(locale);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const data = await response.json();
    assert.equal(data.checkoutUrl, checkoutUrl);
    assert.match(data.orderRef, /^PXV_[a-f0-9]{32}$/);
    const body = signedRequests.at(-1)[1];
    assert.deepEqual(body, {
      productId, currency: 'USD', language,
      successUrl: `https://pixelartvfx.com${locale === 'en' ? '' : '/' + locale}/pricing/?checkout=success`,
      orderMerchantExternalId: data.orderRef,
    });
    const claim = signClaim(data.orderRef, privatePem);
    assert.equal(response.headers.get('set-cookie'), `pxv_checkout=${data.orderRef}.${claim}; Path=/api/waffo; HttpOnly; SameSite=Strict; Max-Age=7200; Secure`);
  }
});

test('real SDK signs Waffo requests with raw Base64 PKCS#8, single-line and multiline PEM', async () => {
  for (const key of [
    privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64'),
    privatePem.replaceAll('\n', ''),
    privatePem.replaceAll('\n', '\\n'),
    privatePem,
  ]) {
    env.WAFFO_PRIVATE_KEY = key;
    assert.equal((await purchase()).status, 200);
  }
  assert.equal(signedRequests.length, 8);
});

test('checkout URL rejects insecure, non-Waffo, spoofed and test URLs', async () => {
  for (const value of [
    'http://pancake.waffo.ai/x', 'https://pancake.waffo.ai.example.test/x',
    'https://pancake.waffo.ai:444/x', 'https://user@checkout.waffo.ai/x',
    'https://evil.example/x', 'https://pancake.waffo.ai/x?test=false&test=true',
    'https://checkout.waffo.ai/x?test=%54RUE', 'garbage',
  ]) assert.equal(validatedCheckoutUrl(value), null, value);
  assert.equal(validatedCheckoutUrl('https://checkout.waffo.ai/x'), 'https://checkout.waffo.ai/x');
  waffoUrl = 'https://checkout.waffo.ai/x?test=true';
  assert.equal((await purchase()).status, 503);
});

test('checkout fails closed if D1, private archive, credentials or the active $15 store product is missing', async () => {
  for (const name of Object.keys(env)) {
    const previous = env[name];
    env[name] = undefined;
    assert.equal((await purchase()).status, 503, name);
    env[name] = previous;
  }
  env.PRO_PACK.head = async () => null;
  assert.equal((await purchase()).status, 503);
  assert.equal(signedRequests.length, 0);
  env.PRO_PACK.head = async () => ({ size: zip.byteLength });
  for (const change of [
    () => { store.prodEnabled = false; },
    () => { store.id = 'STO_Other'; },
    () => { store.onetimeProducts[0].hasProdVersion = false; },
    () => { store.onetimeProducts[0].prices[0].priceInfo.amount = '15.01'; },
    () => { store.onetimeProducts[0].id = 'PROD_Other'; },
  ]) {
    const original = structuredClone(store);
    change();
    const res = await purchase();
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { error: 'unavailable' });
    assert.equal(signedRequests.at(-1)[0], '/v1/graphql');
    store = original;
  }
});

test('webhook verifies the raw RSA signature and rejects tampering and test deliveries', async () => {
  assert.equal((await emit('order.completed', { tamper: true })).status, 401);
  assert.equal((await emit('order.completed', { event: { mode: 'test' } })).status, 403);
  assert.equal((await emit('order.completed', { event: { testMode: true } })).status, 403);
  assert.equal((await emit('order.completed', { event: { storeId: 'STO_Other' } })).status, 403);
  assert.equal(events(), 0);
  assert.equal(signedRequests.length, 0);
});

test('concurrent repeat deliveries only project one paid order and normalize the buyer email', async () => {
  const responses = await Promise.all(Array.from({ length: 10 }, () => emit('order.completed')));
  assert.ok(responses.every(({ status }) => status === 200));
  assert.equal(events(), 1);
  assert.deepEqual(allOrders().map(row => [row.order_id, row.checkout_ref, row.email, row.status]), [[orderId, orderRef, buyerEmail, 'paid']]);
});

test('refund before completion is permanent and payment events remain auditable', async () => {
  assert.equal((await emit('refund.succeeded')).status, 200);
  assert.equal((await emit('order.completed', { event: { timestamp: '2026-12-01T00:00:00.000Z' } })).status, 200);
  assert.equal((await emit('chargeback.filed')).status, 200);
  assert.equal(events(), 3);
  assert.equal(allOrders()[0].status, 'revoked');
  assert.throws(() => db.exec("UPDATE orders SET status='paid', revoked_at=NULL, paid_at=1"), /permanent/);
  assert.throws(() => db.exec('DELETE FROM orders'), /retained/);
  assert.throws(() => db.exec(`INSERT OR REPLACE INTO orders VALUES ('${orderId}', NULL, '${buyerEmail}', '${productId}', 'paid', 1, NULL, 1)`), /permanent/);
  assert.equal((await restore({ orderId, email: buyerEmail })).status, 403);
  assert.equal((await restore({ orderRef }, cookie())).status, 403);
});

test('a late dispute revokes a previously downloadable paid order', async () => {
  assert.equal((await emit()).status, 200);
  assert.equal((await restore({ orderId, email: buyerEmail })).status, 200);
  assert.equal((await emit('chargeback.filed')).status, 200);
  assert.equal(allOrders()[0].status, 'revoked');
  assert.equal((await restore({ orderId, email: buyerEmail })).status, 403);
});

test('signed events for a different product are ignored and missing orders request a retry', async () => {
  remoteOrder.onetimeProduct.id = 'PROD_Other';
  assert.equal((await emit()).status, 200);
  assert.equal(events(), 0);
  remoteOrder = null;
  assert.equal((await emit()).status, 503);
  assert.equal(events(), 0);
});

test('return claim works by signed cookie, checkout reference or Waffo order ID before webhook', async () => {
  const response = await restore({}, cookie());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'application/zip');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('content-disposition'), `attachment; filename="${PACK_FILENAME}"`);
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), zip);
  assert.equal(allOrders()[0].status, 'paid');
  assert.equal((await restore({ orderRef }, cookie())).status, 200);
  assert.equal((await restore({ orderId }, cookie())).status, 200);
  assert.equal(signedRequests.length, 1);
});

test('a public reference alone and a forged claim cookie cannot download', async () => {
  await emit();
  assert.equal((await restore({ orderRef })).status, 400);
  assert.equal((await restore({ orderId }, { headers: { Cookie: `pxv_checkout=${orderRef}.${'0'.repeat(64)}` } })).status, 400);
  assert.equal((await restore({ orderId: 'ORD_Other' }, cookie())).status, 403);
  assert.equal((await restore({ orderRef: 'PXV_' + 'b'.repeat(32) }, cookie())).status, 403);
});

test('existing buyers restore with either reference plus normalized purchase email', async () => {
  assert.equal((await restore({ orderId, email: ' BUYER@Example.TEST ' })).status, 200);
  assert.equal((await restore({ orderRef, email: buyerEmail })).status, 200);
  assert.equal((await restore({ orderRef, email: 'other@example.test' })).status, 403);
  assert.equal(signedRequests.length, 1);
});

test('fallback denies a foreign, unpaid, underpaid, refunded or test-mode order', async () => {
  const valid = structuredClone(remoteOrder);
  for (const changes of [
    { status: 'pending' }, { testMode: true }, { onetimeProduct: { id: 'PROD_Other' } },
    { priceSnapshot: { currency: 'USD', subtotal: '9.00' } },
    { payments: [{ ...valid.payments[0], refundStatus: 'pending' }] },
    { payments: [{ ...valid.payments[0], refundStatus: 'refunded' }] },
    { payments: [{ ...valid.payments[0], refunds: [{ status: 'succeeded' }] }] },
  ]) {
    remoteOrder = { ...valid, ...changes };
    assert.equal((await restore({ orderId, email: buyerEmail })).status, 403);
  }
  assert.equal(allOrders().length, 0);
});

test('fallback rechecks entitlement if a refund wins the GraphQL or archive fetch race', async () => {
  let refundId = 'REF_Race';
  const refund = () => db.prepare(`INSERT INTO payment_events
    (id, order_id, checkout_ref, event_type, email, product_id, status, event_time)
    VALUES (?, ?, ?, 'refund.succeeded', ?, ?, 'refunded', ?)`)
    .run(refundId, orderId, orderRef, buyerEmail, productId, Date.parse(time));
  const get = env.PRO_PACK.get;
  env.PRO_PACK.get = async filename => {
    refund();
    return get(filename);
  };
  assert.equal((await restore({ orderId, email: buyerEmail })).status, 403);

  // Create a second order to exercise the earlier lookup race independently.
  db.exec('DELETE FROM payment_events');
  refundId = 'REF_Lookup';
  const secondId = 'ORD_Second';
  remoteOrder.id = secondId;
  remoteOrder.orderMerchantExternalId = 'PXV_' + 'b'.repeat(32);
  afterLookup = () => db.prepare(`INSERT INTO payment_events
    (id, order_id, checkout_ref, event_type, email, product_id, status, event_time)
    VALUES (?, ?, ?, 'refund.succeeded', ?, ?, 'refunded', ?)`)
    .run(refundId, secondId, remoteOrder.orderMerchantExternalId, buyerEmail, productId, Date.parse(time));
  assert.equal((await restore({ orderId: secondId, email: buyerEmail })).status, 403);
});

test('the compiled static output contains no private ZIP, archive staging files or checkout source', { skip: !existsSync('dist') }, () => {
  for (const name of readdirSync('dist', { recursive: true })) {
    assert.doesNotMatch(name, /(^|\/)(\.pro-pack|pixelartvfx-pro-pack\.zip|0001_payments\.sql)(\/|$)/i);
  }
});
