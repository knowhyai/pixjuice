const copy = {
  en: {
    buy: 'Buy studio pack · $15 USD', loading: 'Opening secure checkout…',
    unavailable: 'Checkout is temporarily unavailable. Please try again later.',
    title: 'Already purchased?', intro: 'Use the order ID or checkout reference from your purchase and the email you paid with.',
    reference: 'Order ID or checkout reference', email: 'Purchase email', download: 'Download studio pack',
    checking: 'Verifying your purchase…', done: 'Your ZIP download has started.',
    denied: 'We couldn’t verify this purchase. If you just paid, wait a moment and try again. For help, contact support.',
    returning: 'Waiting for payment confirmation…', retry: 'Check payment status again',
    service: 'Download service temporarily unavailable. Please try again later.', receipt: 'No need to buy again. For manual recovery, use the order ID on your receipt and your purchase email. Need help?',
    merchant: 'Waffo.com Limited is the Merchant of Record and processes the one-time payment.',
  },
  zh: {
    buy: '购买工作室套装 · 15 美元', loading: '正在打开安全结账页面…',
    unavailable: '结账暂时不可用，请稍后重试。',
    title: '已经购买？', intro: '请填写购买时的订单号或结账参考号，以及付款邮箱。',
    reference: '订单号或结账参考号', email: '购买邮箱', download: '下载工作室套装',
    checking: '正在验证购买记录…', done: 'ZIP 文件已开始下载。',
    denied: '暂时无法确认购买记录。如果刚完成付款，请稍候再试。如需帮助，请联系客服。',
    returning: '正在等待付款确认…', retry: '再次检查付款状态',
    service: '下载服务暂时不可用，请稍后重试。', receipt: '无需重复购买。手动恢复请填写收据上的订单号和付款邮箱。如需帮助，请联系',
    merchant: 'Waffo.com Limited 是名义商户，负责处理这笔一次性付款。',
  },
  ja: {
    buy: 'スタジオパックを購入 · 15米ドル', loading: '安全な決済画面を開いています…',
    unavailable: '現在決済をご利用いただけません。時間をおいてお試しください。',
    title: '購入済みの方へ', intro: '購入時の注文番号または決済参照番号と、購入時のメールアドレスを入力してください。',
    reference: '注文番号または決済参照番号', email: '購入時のメールアドレス', download: 'スタジオパックをダウンロード',
    checking: '購入を確認しています…', done: 'ZIP のダウンロードを開始しました。',
    denied: '購入を確認できませんでした。お支払い直後の場合は、少し待ってからお試しください。必要に応じてサポートへご連絡ください。',
    returning: 'お支払いの確認を待っています…', retry: '支払い状況を再確認',
    service: '現在ダウンロードできません。後でもう一度お試しください。', receipt: '再購入は不要です。手動で復元するには領収書の注文番号と購入時のメールアドレスを入力してください。お問い合わせ先',
    merchant: 'Waffo.com Limited が販売主体（Merchant of Record）として、今回の決済を処理します。',
  },
  ko: {
    buy: '스튜디오 팩 구매 · 미화 15달러', loading: '보안 결제 페이지를 여는 중…',
    unavailable: '현재 결제를 이용할 수 없습니다. 잠시 후 다시 시도해 주세요.',
    title: '이미 구매하셨나요?', intro: '구매할 때 받은 주문 ID 또는 결제 참조 번호와 결제에 사용한 이메일을 입력하세요.',
    reference: '주문 ID 또는 결제 참조 번호', email: '구매 이메일', download: '스튜디오 팩 다운로드',
    checking: '구매 내역을 확인하는 중…', done: 'ZIP 다운로드를 시작했습니다.',
    denied: '구매 내역을 확인할 수 없습니다. 방금 결제했다면 잠시 후 다시 시도하거나 지원팀에 문의해 주세요.',
    returning: '결제 확인을 기다리고 있습니다…', retry: '결제 상태 다시 확인',
    service: '일시적으로 다운로드할 수 없습니다. 나중에 다시 시도하세요.', receipt: '다시 구매할 필요가 없습니다. 수동 복구 시 영수증의 주문 ID와 결제 이메일을 입력하세요. 문의',
    merchant: 'Waffo.com Limited가 판매 주체(Merchant of Record)로서 일회성 결제를 처리합니다.',
  },
  es: {
    buy: 'Comprar el paquete · 15 USD', loading: 'Abriendo el pago seguro…',
    unavailable: 'El pago no está disponible en este momento. Vuelve a intentarlo más tarde.',
    title: '¿Ya lo compraste?', intro: 'Introduce el ID del pedido o la referencia del pago y el correo que usaste al comprar.',
    reference: 'ID del pedido o referencia del pago', email: 'Correo de la compra', download: 'Descargar el paquete',
    checking: 'Verificando tu compra…', done: 'La descarga del ZIP ha comenzado.',
    denied: 'No pudimos verificar la compra. Si acabas de pagar, espera un momento y vuelve a intentarlo. Si necesitas ayuda, contacta con soporte.',
    returning: 'Esperando la confirmación del pago…', retry: 'Volver a comprobar el pago',
    service: 'Servicio de descarga temporalmente no disponible. Inténtalo más tarde.', receipt: 'No hace falta volver a comprar. Para recuperar la descarga, usa el ID del pedido del recibo y el correo de compra. ¿Necesitas ayuda?',
    merchant: 'Waffo.com Limited es el comerciante registrado (Merchant of Record) y procesa el pago único.',
  },
};

export const merchantDisclosure = lang => `<p>${copy[lang].merchant}</p>`;

export function purchaseButton(lang) {
  const c = copy[lang];
  return `<button class="pack-purchase" type="button" data-pack-buy aria-describedby="pack-purchase-status" data-loading="${c.loading}" data-unavailable="${c.unavailable}" disabled>${c.buy}</button>
  <p id="pack-purchase-status" class="pack-status" role="status"></p>
  <a href="#pack-restore-title">${c.title}</a>`;
}

export function restoreForm(lang) {
  const c = copy[lang];
  return `<section class="pack-restore" aria-labelledby="pack-restore-title">
    <h2 id="pack-restore-title" tabindex="-1">${c.title}</h2>
    <p>${c.intro}</p>
    <form data-pack-restore data-service="${c.service}" data-checking="${c.checking}" data-returning="${c.returning}" data-done="${c.done}" data-denied="${c.denied}" aria-describedby="pack-restore-status">
      <div class="pack-restore-fields">
        <div><label for="pack-order">${c.reference}</label><input id="pack-order" name="order" type="text" maxlength="84" spellcheck="false" autocapitalize="off" required></div>
        <div><label for="pack-email">${c.email}</label><input id="pack-email" name="email" type="email" autocomplete="email" maxlength="254" required></div>
      </div>
      <button class="pack-download" type="submit" disabled>${c.download}</button>
      <p id="pack-restore-status" class="pack-status" role="status"></p>
    </form>
    <button type="button" class="pack-download" data-pack-retry hidden>${c.retry}</button>
    <p>${c.receipt} <a href="mailto:support@pixelartvfx.com">support@pixelartvfx.com</a></p>
  </section>`;
}
