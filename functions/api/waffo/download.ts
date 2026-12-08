import {
  PACK_FILENAME, claimReference, emailAddress, isOrderId, isCheckoutRef, json, privateHeaders, readJson,
  readOrder, unavailable, type PaymentContext,
} from '../../lib/payments.ts';
import { confirmedPaidAt, findProOrder } from '../../lib/waffo.ts';

export async function onRequestPost({ request, env }: PaymentContext) {
  const body = await readJson(request);
  if (body instanceof Response) return body;
  if (Object.keys(body).some(key => !['orderId', 'orderRef', 'email'].includes(key)) ||
      (body.orderId !== undefined && body.orderRef !== undefined)) return json({ error: 'invalid_request' }, 400);

  const claim = claimReference(request, env.WAFFO_PRIVATE_KEY);
  const entered = body.orderRef ?? body.orderId;
  const reference = typeof entered === 'string' ? entered.trim() : entered === undefined ? claim : null;
  const email = emailAddress(body.email);
  if ((!isOrderId(reference) && !isCheckoutRef(reference)) ||
      (body.email !== undefined ? !email : !claim)) return json({ error: 'invalid_request' }, 400);
  if (!email && isCheckoutRef(reference) && reference !== claim) return json({ error: 'order_not_available' }, 403);

  const { PAYMENTS_DB: db, WAFFO_PRODUCT_PRO: product, WAFFO_STORE_ID: store, PRO_PACK: pack } = env;
  if (!db || !product || !store || !pack) return unavailable();

  const denied = () => json({ error: 'order_not_available' }, 403);
  try {
    let local = await readOrder(db, reference);
    if (!local) {
      const remote = await findProOrder(env, reference, store, product);
      if (!remote || !isOrderId(remote.id)) return denied();
      const buyer = emailAddress(remote.buyerEmail);
      const ref = isCheckoutRef(remote.orderMerchantExternalId) ? remote.orderMerchantExternalId : null;
      if (!buyer || (email ? email !== buyer : claim !== ref)) return denied();
      const paidAt = confirmedPaidAt(remote);
      if (paidAt === null) return denied();
      const result = await db.prepare(`
        INSERT INTO orders (order_id, checkout_ref, email, product_id, status, paid_at, updated_at)
        SELECT ?, ?, ?, ?, 'paid', ?, ? WHERE NOT EXISTS (
          SELECT 1 FROM orders WHERE order_id = ?
        ) ON CONFLICT(order_id) DO NOTHING
      `).bind(remote.id, ref, buyer, product, paidAt, paidAt, remote.id).run();
      if (!result.success) return unavailable();
      // Read again because a refund may have been recorded during the lookup.
      local = await readOrder(db, remote.id);
    }

    if (local?.status !== 'paid' || local.product_id !== product ||
        (email ? local.email !== email : local.checkout_ref !== claim)) return denied();
    const object = await pack.get(PACK_FILENAME);
    if (!object) return unavailable();
    if ((await readOrder(db, local.order_id))?.status !== 'paid') {
      await object.body.cancel();
      return denied();
    }
    return new Response(object.body, { headers: {
      ...privateHeaders,
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${PACK_FILENAME}"`,
      'Content-Length': String(object.size),
    } });
  } catch {
    return unavailable();
  }
}
