import { randomUUID } from 'node:crypto';
import type { CashierLanguage } from '@waffo/pancake-ts';
import { CLAIM_COOKIE, PACK_FILENAME, json, readJson, signClaim, unavailable, type PaymentContext } from '../../lib/payments.ts';
import { productBelongsToStore, validatedCheckoutUrl, waffoClient } from '../../lib/waffo.ts';

const languages = { en: 'en', zh: 'zh-Hans', ja: 'ja-JP', ko: 'ko-KR', es: 'es-MX' } as const satisfies Record<string, CashierLanguage>;

export async function onRequestPost({ request, env }: PaymentContext) {
  const body = await readJson(request);
  if (body instanceof Response) return body;
  const { locale } = body;
  if (Object.keys(body).length !== 1 || typeof locale !== 'string' || !Object.hasOwn(languages, locale)) {
    return json({ error: 'invalid_request' }, 400);
  }

  const { WAFFO_PRODUCT_PRO: product, WAFFO_STORE_ID: store, WAFFO_PRIVATE_KEY: key, PAYMENTS_DB: db, PRO_PACK: pack } = env;
  if (!product || !store || !key || !db || !pack) return unavailable();

  try {
    await db.prepare('SELECT 1 FROM orders LIMIT 1').first();
    if (!await pack.head(PACK_FILENAME)) return unavailable();
    const client = waffoClient(env);
    if (!await productBelongsToStore(client, store, product)) return unavailable();

    const orderRef = 'PXV_' + randomUUID().replaceAll('-', '');
    const path = locale === 'en' ? '/pricing/' : `/${locale}/pricing/`;
    const origin = new URL(request.url).origin;
    const secure = origin.startsWith('https:') ? '; Secure' : '';
    const { checkoutUrl } = await client.checkout.anonymous.create({
      productId: product,
      currency: 'USD',
      successUrl: `${origin}${path}?checkout=success`,
      language: languages[locale as keyof typeof languages],
      orderMerchantExternalId: orderRef,
    });
    const validatedUrl = validatedCheckoutUrl(checkoutUrl);
    if (!validatedUrl) return unavailable();

    const result = json({ checkoutUrl: validatedUrl, orderRef });
    result.headers.set('Set-Cookie', `${CLAIM_COOKIE}=${orderRef}.${signClaim(orderRef, key)}; Path=/api/waffo; HttpOnly; SameSite=Strict; Max-Age=7200${secure}`);
    return result;
  } catch {
    return unavailable();
  }
}
