(() => {
  'use strict';
  const dialog = document.getElementById('forge-wheel');
  if (!dialog) return;
  const t = (en, ar) => dialog.lang === 'ar' ? ar : en;
  const wheel = dialog.querySelector('[data-wheel-disc]');
  const button = dialog.querySelector('[data-wheel-go]');
  const result = dialog.querySelector('[data-wheel-result]');
  const actions = dialog.querySelector('[data-wheel-actions]');
  const link = actions.querySelector('a');
  const token = dialog.querySelector('input[name="__RequestVerificationToken"]').value;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const title = dialog.querySelector('#fp-wheel-title');
  const copy = dialog.querySelector('.fp-wheel-copy');
  const path = url => new URL(url, location.href).pathname.replace(/\/$/, '');
  const homepage = path(location.href) === path(dialog.dataset.home);
  const internalNavigation = document.referrer && new URL(document.referrer).origin === location.origin;
  if (!homepage && internalNavigation) return;
  let segments = [], spinning = false, loading = false;

  function draw(prizes) {
    segments = [...prizes, ...prizes];
    const step = 360 / segments.length;
    const colors = ['#197f9c', '#12475e', '#216988', '#236e89', '#15465e', '#218ba2'];
    const wedges = segments.map((value, i) => `${colors[i % colors.length]} ${i*step}deg ${(i+1)*step}deg`);
    wheel.style.background = `conic-gradient(from ${-step/2}deg,${wedges.join(',')})`;
    wheel.replaceChildren(...segments.map((value, i) => {
      const label = document.createElement('b');
      label.textContent = `${value}%`;
      label.style.setProperty('--angle', `${i*step}deg`);
      label.style.setProperty('--reverse', `${-i*step}deg`);
      return label;
    }));
  }

  function animateTo(percent) {
    const i = segments.indexOf(percent);
    if (i < 0 || reduced.matches) return Promise.resolve();
    const roll = 1800 - i * 360 / segments.length;
    return new Promise(resolve => {
      const timeout = setTimeout(resolve, 3370);
      wheel.addEventListener('transitionend', () => { clearTimeout(timeout); resolve(); }, { once: true });
      wheel.style.transform = `rotate(${roll}deg)`;
    });
  }

  for (const close of dialog.querySelectorAll('[data-wheel-close]'))
    close.addEventListener('click', () => { if (!spinning) dialog.close(); });
  dialog.addEventListener('cancel', event => { if (spinning) event.preventDefault(); });

  function showPrevious(award) {
    title.textContent = t('Your FORGE prize', 'جائزتك من FORGE');
    copy.textContent = t('Welcome back!', 'أهلًا برجعتك!');
    result.textContent = award?.code
      ? award.applied
        ? t(`Your code ${award.code} is on your cart.`, `كودك ${award.code} موجود بسلّتك.`)
        : t(`Your previous code was ${award.code}.`, `كود جائزتك السابق هو ${award.code}.`)
      : t('The welcome spin was already used in this browser.', 'سبق استخدام اللفة الترحيبية بهالمتصفح.');
    button.hidden = true;
    actions.hidden = false;
  }

  button.addEventListener('click', async () => {
    if (spinning) return;
    spinning = button.disabled = true;
    result.textContent = t('Drawing your prize…', 'عم نختار جائزتك…');
    try {
      const response = await fetch(dialog.dataset.spin, { method: 'POST',
        credentials: 'same-origin', headers: { RequestVerificationToken: token } });
      if (response.status === 409) {
        showPrevious();
        return;
      }
      if (!response.ok) throw new Error();
      const prize = await response.json();
      await animateTo(prize.percentage);
      result.textContent = t(`You won ${prize.percentage}%! ${prize.code} is applied to your cart.`,
        `ربحتي خصم ${prize.percentage}٪! انضاف كود ${prize.code} على سلّتك.`);
      link.href = prize.cart;
      button.hidden = true;
      actions.hidden = false;
      link.focus();
    } catch {
      result.textContent = t('Couldn’t confirm the spin. Try again in a moment.', 'تعذّر تأكيد اللفة. جرّبي بعد شوي.');
    } finally {
      spinning = button.disabled = false;
    }
  });

  async function showForVisit() {
    if (loading || spinning || document.querySelector('dialog[open]')) return;
    loading = true;
    try {
      const response = await fetch(dialog.dataset.status, { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json();
      if ((!data.eligible && !data.claimed) || document.querySelector('dialog[open]')) return;
      const prizes = [...new Set([...data.prizes, data.award?.percentage].filter(Number.isFinite))];
      if (prizes.length) {
        draw(prizes);
        const index = prizes.indexOf(data.award?.percentage);
        wheel.style.transform = index < 0 ? '' : `rotate(${-index * 180 / prizes.length}deg)`;
      }
      if (data.claimed) showPrevious(data.award);
      dialog.showModal();
      (data.claimed ? link : button).focus();
    } catch { /* A promotion should never interrupt browsing if its service is unavailable. */ }
    finally { loading = false; }
  }

  setTimeout(showForVisit, 500);
  addEventListener('pageshow', event => { if (event.persisted) showForVisit(); });
})();
