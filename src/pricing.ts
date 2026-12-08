import './credits';
import './pricing.css';

const FILENAME = 'pixelartvfx-pro-pack.zip';

function post(endpoint: 'checkout' | 'download', data: Record<string, string>) {
  return fetch(`/api/waffo/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}

const buy = document.querySelector<HTMLButtonElement>('[data-pack-buy]');
const purchaseStatus = document.querySelector('#pack-purchase-status');
if (buy && purchaseStatus) {
  buy.disabled = false;
  buy.addEventListener('click', async () => {
    buy.disabled = true;
    purchaseStatus.textContent = buy.dataset.loading ?? '';
    try {
      const response = await post('checkout', { locale: document.documentElement.lang });
      if (!response.ok) throw new Error('Checkout unavailable');
      const { checkoutUrl } = await response.json();
      const url = new URL(checkoutUrl);
      if (url.protocol !== 'https:' || url.port || url.username || url.password ||
          !['pancake.waffo.ai', 'checkout.waffo.ai'].includes(url.hostname) ||
          url.searchParams.getAll('test').some(value => value.trim().toLowerCase() === 'true')) {
        throw new Error('Unexpected checkout destination');
      }
      window.location.assign(url);
    } catch {
      purchaseStatus.textContent = buy.dataset.unavailable ?? '';
      buy.disabled = false;
    }
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) {
      buy.disabled = false;
      purchaseStatus.textContent = '';
    }
  });
}

const form = document.querySelector<HTMLFormElement>('[data-pack-restore]');
const restoreStatus = document.querySelector('#pack-restore-status');
const submit = form?.querySelector<HTMLButtonElement>('button[type="submit"]');
if (form && restoreStatus && submit) {
  async function download(data: Record<string, string>, auto = false) {
    if (!form || !restoreStatus || !submit) return;
    submit.disabled = true;
    restoreStatus.textContent = (auto ? form.dataset.returning : form.dataset.checking) ?? '';
    try {
      let response = await post('download', data);
      // Waffo may redirect before the order is visible to GraphQL.
      if (auto && response.status === 403) {
        await new Promise(resolve => setTimeout(resolve, 1250));
        response = await post('download', data);
      }
      if (!response.ok || response.headers.get('Content-Type') !== 'application/zip') {
        throw new Error('Download unavailable');
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = FILENAME;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      restoreStatus.textContent = form.dataset.done ?? '';
    } catch {
      restoreStatus.textContent = form.dataset.denied ?? '';
    } finally {
      submit.disabled = false;
    }
  }

  submit.disabled = false;
  form.addEventListener('submit', event => {
    event.preventDefault();
    const values = new FormData(form);
    const order = String(values.get('order') ?? '').trim();
    const key = order.startsWith('PXV_') ? 'orderRef' : 'orderId';
    void download({ [key]: order, email: String(values.get('email') ?? '').trim() });
  });

  const url = new URL(window.location.href);
  if (url.searchParams.get('checkout') === 'success') {
    const orderId = url.searchParams.get('orderId');
    const orderRef = url.searchParams.get('orderRef');
    url.searchParams.delete('checkout');
    url.searchParams.delete('orderId');
    url.searchParams.delete('orderRef');
    history.replaceState(null, '', url.pathname + url.search + url.hash);
    document.querySelector<HTMLElement>('#pack-restore-title')?.focus();
    void download(orderId ? { orderId } : orderRef ? { orderRef } : {}, true);
  }
}
