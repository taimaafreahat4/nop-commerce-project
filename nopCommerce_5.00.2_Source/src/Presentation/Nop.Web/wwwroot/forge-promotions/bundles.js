(() => {
  'use strict';
  const page = document.getElementById('forge-bundles');
  if (!page) return;
  const t = (en, ar) => page.lang === 'ar' ? ar : en;
  const token = page.querySelector('input[name="__RequestVerificationToken"]').value;
  const money = (amount, currency) => new Intl.NumberFormat(page.lang, { style: 'currency', currency }).format(amount);

  for (const form of page.querySelectorAll('.fp-card')) {
    const action = form.querySelector('button[type="submit"]');
    const status = form.querySelector('[role="status"]');
    let requestId;
    form.addEventListener('change', () => { status.textContent = ''; });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (action.disabled || !form.reportValidity()) return;
      requestId ||= crypto.randomUUID();
      const items = [...form.querySelectorAll('[data-product]')].map(row => ({
        productId: Number(row.dataset.product),
        options: Object.fromEntries([...row.querySelectorAll('select')].filter(select => select.value)
          .map(select => [select.dataset.option, [Number(select.value)]])),
      }));
      action.disabled = true;
      status.textContent = t('Checking your sizes and current price…', 'عم نتأكد من المقاسات والسعر الحالي…');
      try {
        const reply = await fetch(page.dataset.add, {
          method: 'POST', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', RequestVerificationToken: token },
          body: JSON.stringify({ key: form.dataset.key, requestId, items,
            total: Number(form.dataset.total), currency: page.dataset.currency }),
        });
        if (!reply.ok) throw new Error();
        const data = await reply.json();
        requestId = null;
        if (data.success) {
          location.assign(data.cartUrl);
          return;
        }
        if (data.review) {
          form.dataset.total = data.total;
          page.dataset.currency = data.currency;
          for (const [field, amount] of [['separate',data.separate], ['saving',data.saving], ['total-display',data.total]])
            form.querySelector(`[data-${field}]`).textContent = money(amount, data.currency);
          status.textContent = t('The price has changed. Review the new total and try again.', 'تغيّر السعر. راجعي المجموع الجديد وجرّبي مرة ثانية.');
        } else status.textContent = data.errors?.join(' ') || t('This bundle is unavailable right now.', 'هالباقة غير متاحة حاليًا.');
      } catch {
        status.textContent = t('Couldn’t confirm the addition. Try again or open the cart.', 'تعذّر تأكيد الإضافة. جرّبي مرة ثانية أو افتحي السلة.');
      } finally { action.disabled = false; }
    });
  }
})();
