import { WaffoPancake } from '@waffo/pancake-ts';
import { isCheckoutRef, type PaymentEnv } from './payments.ts';

export function storeId(env: PaymentEnv) {
  return env.WAFFO_STORE_ID;
}

export function productId(env: PaymentEnv) {
  return env.WAFFO_PRODUCT_PRO;
}

export function waffoClient(env: PaymentEnv) {
  const merchantId = env.WAFFO_MERCHANT_ID;
  const key = env.WAFFO_PRIVATE_KEY;
  if (!merchantId || !key) throw new Error('Waffo credentials unavailable');
  return new WaffoPancake({
    merchantId,
    // The SDK normalizes raw Base64 PKCS#8 and both single-line and multiline PEM.
    privateKey: key,
    environment: 'prod',
    fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(8000) }),
  });
}

type Store = { id: string; prodEnabled: boolean; onetimeProducts: {
  id: string;
  status?: string;
  hasProdVersion?: boolean;
  prices?: { currency: string; priceInfo: { amount: string } }[];
}[] };
const storeFields = 'store(id: $storeId) { id onetimeProducts { id } }';
const hasProduct = (store: Store | null | undefined, storeId: string, productId: string) =>
  store?.id === storeId && Array.isArray(store.onetimeProducts) && store.onetimeProducts.some(({ id }) => id === productId);

export async function productBelongsToStore(client: WaffoPancake, storeId: string, productId: string) {
  const { data, errors } = await client.graphql.query<{ store: Store | null }>({
    query: `query ($storeId: String!) { store(id: $storeId) { id prodEnabled onetimeProducts { id status hasProdVersion prices { currency priceInfo { amount } } } } }`,
    variables: { storeId },
  });
  if (!data || errors?.length) throw new Error('Waffo catalog unavailable');
  if (!hasProduct(data.store, storeId, productId) || data.store?.prodEnabled !== true) return false;
  const product = data.store.onetimeProducts.find(({ id }) => id === productId);
  return product?.status === 'active' && product.hasProdVersion === true && product.prices?.some(
    ({ currency, priceInfo }) => currency === 'USD' && isPackPrice(priceInfo?.amount),
  ) === true;
}

type RemoteOrder = {
  id: string;
  buyerEmail: string;
  priceSnapshot: { currency: string; subtotal: string } | null;
  status: string;
  testMode: boolean;
  orderMerchantExternalId: string | null;
  onetimeProduct: { id: string } | null;
  payments: Array<{
    status: string;
    refundStatus: string;
    createdAt: string;
    refunds: { status: string }[];
  }>;
};

export async function findProOrder(env: PaymentEnv, reference: string, storeId: string, productId: string) {
  const byCheckout = isCheckoutRef(reference);
  const lookup = byCheckout
    ? 'byRef: onetimeOrders(storeId: $storeId, filter: { orderMerchantExternalId: { eq: $ref } }, limit: 2)'
    : 'byId: onetimeOrder(id: $ref)';
  const { data, errors } = await waffoClient(env).graphql.query<{
    store: Store | null;
    byRef?: RemoteOrder[];
    byId?: RemoteOrder | null;
  }>({
    query: `query ($storeId: String!, $ref: String!) {
      ${storeFields}
      ${lookup} {
        id buyerEmail status testMode orderMerchantExternalId
        onetimeProduct { id }
        priceSnapshot { currency subtotal }
        payments { status refundStatus createdAt refunds { status } }
      }
    }`,
    variables: { storeId, ref: reference },
  });
  if (!data || errors?.length) throw new Error('Waffo order lookup unavailable');

  // Order details identify the product. Resolve the product's store via Waffo's Store relationship.
  const order = byCheckout && data.byRef?.length === 1 ? data.byRef[0] : data.byId;
  if (!order) return undefined;
  if (order.testMode !== false || order.onetimeProduct?.id !== productId ||
      !hasProduct(data.store, storeId, productId) ||
      (byCheckout ? order.orderMerchantExternalId !== reference : order.id !== reference)) return null;

  return order;
}

export function confirmedPaidAt(order: RemoteOrder) {
  if (order.testMode !== false || order.priceSnapshot?.currency !== 'USD' ||
      !isPackPrice(order.priceSnapshot.subtotal) || order.status !== 'completed' || !Array.isArray(order.payments) ||
      order.payments.some((payment) =>
        ['pending', 'refunded'].includes(payment.refundStatus) ||
        !Array.isArray(payment.refunds) ||
        payment.refunds.some(({ status }) => ['pending', 'succeeded'].includes(status))
      )) return null;
  const payment = order.payments.find(({ status, refundStatus }) =>
    status === 'succeeded' && (refundStatus === 'none' || refundStatus === 'failed')
  );
  const paidAt = Date.parse(payment?.createdAt ?? '');
  return Number.isFinite(paidAt) ? paidAt : null;
}


const isPackPrice = (amount: unknown) => typeof amount === 'string' && /^15(?:\.0{1,2})?$/.test(amount);

export function validatedCheckoutUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.port || url.username || url.password ||
        !['pancake.waffo.ai', 'checkout.waffo.ai'].includes(url.hostname) ||
        url.searchParams.getAll('test').some(value => value.trim().toLowerCase() === 'true')) return null;
    return url.href;
  } catch {
    return null;
  }
}
