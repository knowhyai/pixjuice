import { createHmac, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';

type Statement = {
  bind(...values: (string | number | null)[]): Statement;
  first<Row>(): Promise<Row | null>;
  run(): Promise<{ success: boolean }>;
};

export type PaymentEnv = {
  PRO_PACK?: {
    head(key: string): Promise<unknown>;
    get(key: string): Promise<{ body: ReadableStream; size: number } | null>;
  };
  PAYMENTS_DB?: { prepare(sql: string): Statement };
  WAFFO_MERCHANT_ID?: string;
  WAFFO_PRIVATE_KEY?: string;
  WAFFO_STORE_ID?: string;
  WAFFO_PRODUCT_PRO?: string;
};

export type PaymentContext = { request: Request; env: PaymentEnv };
export type Database = NonNullable<PaymentEnv['PAYMENTS_DB']>;
export type Order = { order_id: string; checkout_ref: string | null; email: string; product_id: string; status: 'paid' | 'revoked' };

export const privateHeaders = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: privateHeaders });
export const unavailable = () => json({ error: 'unavailable' }, 503);

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function emailAddress(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@\u0000-\u001f\u007f]+@[^\s@\u0000-\u001f\u007f]+\.[^\s@\u0000-\u001f\u007f]+$/u.test(email) ? email : null;
}

export function isOrderId(value: unknown): value is string {
  return typeof value === 'string' && /^ORD_[a-zA-Z0-9]{1,80}$/.test(value);
}

export function isCheckoutRef(value: unknown): value is string {
  return typeof value === 'string' && /^PXV_[a-f0-9]{32}$/.test(value);
}

export async function readJson(request: Request): Promise<Record<string, unknown> | Response> {
  const origin = request.headers.get('Origin');
  if (!sameSiteOrigin(request, origin)) return json({ error: 'forbidden' }, 403);
  if (request.headers.get('Content-Type')?.split(';')[0].trim() !== 'application/json') {
    return json({ error: 'invalid_request' }, 415);
  }
  if (Number(request.headers.get('Content-Length')) > 4096) return json({ error: 'invalid_request' }, 413);
  try {
    const text = await boundedText(request, 4096);
    if (text === null) return json({ error: 'invalid_request' }, 413);
    const data: unknown = JSON.parse(text);
    if (isRecord(data)) return data;
  } catch {
    // Return the same error for malformed and missing JSON.
  }
  return json({ error: 'invalid_request' }, 400);
}

export function readOrder(db: Database, reference: string) {
  const column = isOrderId(reference) ? 'order_id' : 'checkout_ref';
  return db.prepare(`SELECT order_id, checkout_ref, email, product_id, status FROM orders WHERE ${column} = ?`)
    .bind(reference).first<Order>();
}

export const PACK_FILENAME = 'pixelartvfx-pro-pack.zip';
export const CLAIM_COOKIE = 'pxv_checkout';

export function sameSiteOrigin(request: Request, origin: string | null) {
  const url = new URL(request.url);
  return origin === url.origin && (
    url.origin === 'https://pixelartvfx.com' ||
    (['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) && ['http:', 'https:'].includes(url.protocol))
  );
}

export async function boundedText(request: Request, limit: number): Promise<string | null> {
  if (Number(request.headers.get('Content-Length')) > limit) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  let size = 0;
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

export function signClaim(reference: string, key: string) {
  return createHmac('sha256', key).update(`pixelartvfx:checkout-claim:${reference}`).digest('hex');
}

export function claimReference(request: Request, key: string | undefined) {
  if (!key) return null;
  const cookies = request.headers.get('Cookie')?.split(';').map(value => value.trim()) ?? [];
  const encoded = cookies.find(value => value.startsWith(CLAIM_COOKIE + '='))?.slice(CLAIM_COOKIE.length + 1);
  const [reference, signature, extra] = encoded?.split('.') ?? [];
  if (!isCheckoutRef(reference) || !signature || !/^[a-f0-9]{64}$/.test(signature) || extra !== undefined) return null;
  return timingSafeEqual(Buffer.from(signClaim(reference, key), 'hex'), Buffer.from(signature, 'hex')) ? reference : null;
}
