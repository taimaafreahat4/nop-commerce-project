'use strict';

// Explicit shopping requests are handled in the storefront. Asyntai continues
// to handle the conversation and is never given a way to mutate a guest's cart.
function createForgeChatShopping({ root, form, messages, catalog, suggest, pageArabic }) {
  const routes = document.getElementById('forge-chat-shop')?.dataset;
  const input = form.querySelector('textarea');
  if (!routes?.cart || !routes?.wishlist || !input) return null;

  let recent = [], knownProducts = [], pending = null, busy = false;
  const normalize = value => String(value || '').toLowerCase().normalize('NFKD')
    .replace(/[\u064b-\u065f]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[٠-٩۰-۹]/g, n => String(n.charCodeAt(0) - (n <= '٩' ? 1632 : 1776)))
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const includes = (text, phrase) => phrase && ` ${text} `.includes(` ${phrase} `);
  const arabic = text => /[\u0600-\u06ff]/.test(text);
  const L = (ar, en, translated) => ar ? translated : en;
  const nameOf = (target, ar) => target === 'cart' ? L(ar, 'cart', 'السلة') : L(ar, 'wishlist', 'المفضّلة');

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function button(text, handler) {
    const node = make('button', 'forge-shop-button', text);
    node.type = 'button';
    node.addEventListener('click', handler);
    return node;
  }

  function storePath(value) {
    if (!value) return '';
    try {
      const url = new URL(value, location.href);
      return url.origin === location.origin ? url.pathname + url.search : '';
    } catch {
      return '';
    }
  }

  function openLink(text, url) {
    const link = make('a', 'forge-shop-button forge-shop-link', text);
    link.href = storePath(url);
    return link;
  }

  function productRow(product, detail) {
    const row = make('div', 'forge-shop-product');
    const copy = make('div');
    const title = make('strong', 'forge-shop-product-name', product.name);
    title.dir = 'auto';
    copy.append(title);
    if (detail) copy.append(make('small', 'forge-shop-detail', detail));
    const src = storePath(product.image);
    if (src) {
      const photo = make('img');
      photo.src = src;
      photo.alt = '';
      photo.width = 50;
      photo.height = 50;
      row.append(photo);
    }
    row.append(copy);
    return row;
  }

  function addTurn(text, sent = false) {
    const node = make('div', `mccs-message ${sent ? 'mccs-sent' : 'mccs-received'} forge-shop-turn`, text);
    node.dir = 'auto';
    node.setAttribute('data-forge-shop', '');
    messages.append(node);
    scroll();
    return node;
  }

  function scroll() {
    messages.scrollTop = messages.scrollHeight;
  }

  function clearPending() {
    if (pending?.controls) pending.controls.querySelectorAll('button, input, select').forEach(control => control.disabled = true);
    pending = null;
  }

  function intent(text) {
    const q = normalize(text);
    if (/\b(?:how|why|explain|dont|not|remove|delete|without|never)\b|\b(?:don t|can i|should i|what happens)\b|كيف|ليش|بدون|لا\s+(?:تضيف|تحط)|ما\s+(?:تضيف|تحط)|احذف|شيل/.test(q))
      return null;
    if (!/\b(?:add|put|save|favorite|favourite)\b|(?:^|\s)(?:ضيف|اضيف|اضف|ضف|ضيفي|اضيفي|تضيف|حط|حطي|احفظ|حفظ|خلي)(?:ها|ه|لي|يلي|لنا)?(?=\s|$)/.test(q))
      return null;
    const targets = [];
    if (/\b(?:cart|basket)\b|سل(?:ه|تي)/.test(q)) targets.push('cart');
    if (/\b(?:wish ?list|favorites?|favourites?)\b|مفضل(?:ه|تي)|قائمه الامنيات|الرغبات/.test(q)) targets.push('wishlist');
    if (!targets.length) return null;
    const requestedQty = q.match(/(?:\b(?:qty|quantity)|(?:ال)?عدد|(?:الكميه|كميه))\s+(\d+)(?=\s|$)/)?.[1]
      || q.match(/(?:\badd|(?:^|\s)(?:ضيفلي|ضيفي|ضيف|اضيف|اضف|ضفلي|ضف|حطلي|حط))\s+(\d+)\s+(?=\p{L})/u)?.[1];
    return { text, q, targets, ar: arabic(text), quantity: requestedQty ? Number(requestedQty) : null };
  }

  function matches(products, q) {
    const exact = products.filter(product => includes(q, normalize(product.name)));
    // A complete, more specific name takes precedence over a name it contains.
    return exact.filter(product => !exact.some(other => other.id !== product.id &&
      includes(normalize(other.name), normalize(product.name))));
  }

  const ordinal = q => {
    if (/\bfirst\b|الاول(?:ى|ي)?/.test(q)) return 0;
    if (/\bsecond\b|الثاني(?:ه)?/.test(q)) return 1;
    if (/\bthird\b|الثالث(?:ه)?/.test(q)) return 2;
    const number = q.match(/(?:^|\b(?:option|number|item)\s+|رقم\s+)([1-6])$/);
    return number ? Number(number[1]) - 1 : -1;
  };

  function clearlyRefersBack(q) {
    return /\b(?:it|that one|this one|this product|last one)\b|(?:^|\s)(?:هاد|هذا|هاذ|هاي|هذي|هدا|هيدا)(?:\s|$)|ضيفه|حطه|احفظه/.test(q);
  }

  function offer(products, request, turn, emptyText) {
    turn.replaceChildren(make('p', 'forge-shop-copy', products.length
      ? L(request.ar, 'Which product should I add?', 'أي قطعة بدك أضيف؟') : emptyText));
    const controls = make('div', 'forge-shop-choices');
    for (const product of products) {
      controls.append(button(product.name, () => {
        if (busy || pending?.controls !== controls) return;
        clearPending();
        prepare(product, request);
      }));
    }
    if (products.length) turn.append(controls);
    pending = { kind: 'product', request, products, controls };
    scroll();
  }

  async function resolveProduct(request) {
    clearPending();
    busy = true;
    const turn = addTurn(L(request.ar, 'Finding the product…', 'عم أدوّر على القطعة…'));
    let product;
    try {
      const products = await catalog();
      knownProducts = products;
      const exact = matches(products, request.q);
      if (exact.length === 1) {
        [product] = exact;
        turn.remove();
      } else {
        const number = ordinal(request.q);
        const reference = clearlyRefersBack(request.q);
        const currentId = document.querySelector('#product-details-form > article[data-productid]')?.dataset.productid;
        const currentProduct = currentId && products.find(candidate => String(candidate.id) === currentId);
        const referenced = reference && !recent.length && currentProduct;
        const alternatives = exact.length > 1 ? exact
          : number >= 0 && recent[number] ? [recent[number]]
            : reference && recent.length ? recent : referenced ? [referenced] : suggest(products, request.text);
        if (!exact.length && alternatives.length === 1 && (referenced ||
            (recent.includes(alternatives[0]) && (number >= 0 || reference)))) {
          [product] = alternatives;
          turn.remove();
        } else {
          offer(alternatives.slice(0, 6), request, turn,
            L(request.ar, 'Tell me the product name and I’ll find it for you.', 'اكتبي اسم المنتج وبلاقيه إلك.'));
        }
      }
    } catch {
      turn.textContent = L(request.ar, 'I couldn’t load the catalog. Try again in a moment.', 'تعذّر تحميل المنتجات. جرّبي بعد شوي.');
    } finally {
      busy = false;
    }
    if (product) await prepare(product, request);
  }

  function sizeFrom(option, text, waiting = false) {
    if (!/\bsize\b|مقاس|قياس|حجم/.test(normalize(option.label))) return null;
    const q = normalize(text);
    const typed = q.match(/(?:\bsize|\beu|\bmondo|(?:ال)?مقاس|(?:ال)?قياس)\s+(?:eu\s+)?([\da-z]+)(?=\s|$)/)?.[1] ||
      (waiting && /^(?:[\d]{1,3}|x{0,2}[sml])$/.test(q) ? q : '');
    if (!typed) return null;
    return option.values.find(value => normalize(value.label) === typed ||
      normalize(value.label).replace(/^(?:eu|mondo)\s+/, '') === typed) || null;
  }

  async function prepare(product, request) {
    if (busy) return;
    clearPending();
    busy = true;
    const turn = addTurn(L(request.ar, 'Checking the product…', 'عم أتأكّد من خيارات القطعة…'));
    let order;
    try {
      const path = storePath(product.url);
      if (!path) throw new Error();
      const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) throw new Error();
      const productPage = new DOMParser().parseFromString(await response.text(), 'text/html');
      const options = JSON.parse(productPage.querySelector('#forge-chat-product')?.dataset.options || 'null');
      const token = productPage.querySelector('#product-details-form input[name="__RequestVerificationToken"]')?.value;
      if (!options || String(options.id) !== String(product.id) || !token || !options.supported) {
        turn.replaceChildren(make('p', 'forge-shop-copy',
          L(request.ar, 'Open the product page to choose its options.', 'افتحي صفحة المنتج عشان تختاري خياراته.')),
        openLink(product.name, product.url));
        return;
      }
      const unavailable = request.targets.filter(target => !storePath(options[target]));
      if (unavailable.length) turn.textContent = L(request.ar,
        `This item can’t be added to: ${unavailable.map(target => nameOf(target, false)).join(', ')}.`,
        `الإضافة غير متاحة لهالمنتج في ${unavailable.map(target => nameOf(target, true)).join(' و')}.`);
      const targets = request.targets.filter(target => !unavailable.includes(target));
      if (!targets.length) return;
      const picks = new Map(options.options.map(option =>
        [option.id, (sizeFrom(option, request.text) || sizeFrom(option, request.initialText))?.id]).filter(([, id]) => id));
      const quantity = request.quantity ?? Math.max(options.quantity, 1);
      // A named item with complete requested options can be added immediately.
      order = { product, request: { ...request, targets }, options, token, turn: unavailable.length ? addTurn('') : turn, picks, quantity };
      if (options.options.some(option => !picks.has(option.id)) || (quantity !== 1 && request.quantity === null) ||
          (options.quantities.length && !options.quantities.includes(String(quantity)))) {
        chooseOptions(order);
        order = null;
      }
    } catch {
      turn.textContent = L(request.ar, 'I couldn’t open the product. Please try again.', 'تعذّر فتح المنتج. جرّبي مرة ثانية.');
      order = null;
    } finally {
      busy = false;
      scroll();
    }
    if (order) await add(order);
  }

  function chooseOptions(order) {
    const { turn, product, request, options, picks } = order, ar = request.ar;
    const panel = make('div', 'forge-shop-options');
    const fields = make('form', 'forge-shop-fields');
    const note = make('p', 'forge-shop-copy', L(ar, 'Choose your options for', 'اختاري خيارات'));
    const controls = new Map();

    for (const option of options.options) {
      const label = make('label', 'forge-shop-field', option.label);
      const select = make('select');
      select.name = `product_attribute_${option.id}`;
      select.required = option.required;
      select.multiple = option.multiple;
      if (!option.multiple) select.append(new Option(L(ar, 'Choose an option', 'اختاري خيار'), ''));
      for (const value of option.values)
        select.append(new Option([value.label, value.adjustment].filter(Boolean).join(' · '), String(value.id)));
      if (picks.has(option.id)) select.value = picks.get(option.id);
      label.append(select);
      controls.set(option.id, select);
      fields.append(label);
    }
    const qtyLabel = make('label', 'forge-shop-field', L(ar, 'Quantity', 'الكمية'));
    const qty = make(options.quantities.length ? 'select' : 'input');
    if (options.quantities.length)
      for (const value of options.quantities) qty.append(new Option(value, value));
    else {
      qty.type = 'number';
      qty.required = true;
      qty.min = '1';
      qty.step = '1';
    }
    qty.value = options.quantities.length && !options.quantities.includes(String(order.quantity))
      ? options.quantities[0] : order.quantity;
    qtyLabel.append(qty);
    const actions = make('div', 'forge-shop-buttons');
    const submit = make('button', 'forge-shop-button forge-shop-primary',
      L(ar, 'Add to ', 'أضف إلى ') + request.targets.map(target => nameOf(target, ar)).join(L(ar, ' & ', ' و')));
    submit.type = 'submit';
    const cancel = button(L(ar, 'Cancel', 'إلغاء'), () => {
      if (pending?.controls !== panel) return;
      cancelPending(ar);
    });
    actions.append(submit, cancel);
    fields.append(qtyLabel, actions);
    panel.append(note, productRow(product, options.price), fields, openLink(L(ar, 'Product details ↗', 'تفاصيل المنتج ↗'), product.url));
    turn.replaceChildren(panel);
    pending = { kind: 'options', request, controls: panel, order, fields, selects: controls };
    fields.addEventListener('submit', event => {
      event.preventDefault();
      if (busy || pending?.controls !== panel || !fields.reportValidity()) return;
      order.quantity = Number(qty.value);
      order.picks = new Map([...controls].map(([id, select]) => [id, [...select.selectedOptions].map(option => option.value).filter(Boolean)]));
      clearPending();
      add(order);
    });
  }

  async function add(order) {
    const { turn, product, request, options, token, picks, quantity } = order, ar = request.ar;
    if (busy) return;
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 2147483647) {
      turn.textContent = L(ar, 'Enter a valid quantity and try again.', 'اختاري كمية صحيحة وجرّبي مرة ثانية.');
      return;
    }
    busy = true;
    turn.textContent = L(ar, 'Adding your gear…', 'عم أضيف معداتك…');
    const body = new URLSearchParams({
      __RequestVerificationToken: token,
      [`addtocart_${product.id}.EnteredQuantity`]: String(quantity),
    });
    for (const [id, values] of picks)
      for (const value of [].concat(values)) body.append(`product_attribute_${id}`, String(value));
    const successes = [], failed = [];
    try {
      for (const target of request.targets) {
        try {
          const response = await fetch(storePath(options[target]), {
            method: 'POST', body, credentials: 'same-origin', redirect: 'error',
            headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' },
          });
          if (!response.ok) throw new Error();
          const result = await response.json();
          if (result.success === true || storePath(result.redirect) === storePath(routes[target])) {
            successes.push(target);
            window.AjaxCart?.success_process?.({
              updatetopcartsectionhtml: result.updatetopcartsectionhtml,
              updatetopwishlistsectionhtml: result.updatetopwishlistsectionhtml,
              updateflyoutcartsectionhtml: result.updateflyoutcartsectionhtml,
            });
          } else {
            const detail = Array.isArray(result.message) ? result.message.join(' ') : result.message;
            failed.push(detail || L(ar, `Couldn’t add to your ${nameOf(target, false)}.`, `تعذّرت الإضافة إلى ${nameOf(target, true)}.`));
          }
        } catch {
          failed.push(L(ar, `I couldn’t confirm the ${nameOf(target, false)} update. Open it to check.`,
            `تعذّر تأكيد تحديث ${nameOf(target, true)}. افتحيها وتحقّقي منها.`));
        }
      }
    } finally {
      busy = false;
    }
    turn.replaceChildren();
    turn.dataset.shopResult = successes.join(' ');
    if (successes.length) {
      const chosen = options.options.flatMap(option => option.values.filter(value =>
        [].concat(picks.get(option.id) ?? []).map(String).includes(String(value.id))).map(value => value.label));
      turn.append(make('p', 'forge-shop-success',
        L(ar, '✓ Added to ', '✓ انضاف إلى ') + successes.map(target => nameOf(target, ar)).join(L(ar, ' & ', ' و'))),
      productRow(product, [`×${quantity}`, ...chosen].join(' · ')));
      recent = [product];
    }
    for (const warning of failed) turn.append(make('p', 'forge-shop-copy', warning));
    const links = make('div', 'forge-shop-buttons');
    for (const target of request.targets) links.append(openLink(
      L(ar, 'View ', 'عرض ') + nameOf(target, ar), routes[target]));
    turn.append(links);
    scroll();
  }

  function cancelPending(ar) {
    clearPending();
    addTurn(L(ar, 'Okay, I’ve cancelled that selection.', 'تمام، ألغيت هالاختيار.'));
  }

  function routeMessage(text) {
    const action = intent(text);
    if (busy) return action ? () => addTurn(L(action.ar, 'One moment, I’m still working on your last request.',
      'لحظة، لسه عم أشتغل على طلبك السابق.')) : null;
    if (action) return () => resolveProduct(action);
    if (!pending) return null;
    const active = pending, q = normalize(text);
    if (/^(?:cancel|stop|الغاء|الغي|خلص|لا شكرا)$/.test(q)) return () => cancelPending(active.request.ar);
    if (active.kind === 'options') {
      const selections = active.order.options.options.map(option => [option, sizeFrom(option, text, true)])
        .filter(([, value]) => value);
      if (!selections.length) {
        if (/^(?:(?:size(?:\s+eu)?|eu|المقاس|مقاس|قياس)\s+[\da-z]{1,4}|\d{1,3}|x{0,2}[sml])$/.test(q))
          return () => addTurn(L(active.request.ar,
            'That size isn’t listed for this item. Choose one of the sizes above.',
            'هالمقاس مش ضمن خيارات القطعة. اختاري من المقاسات المعروضة فوق.'));
        return null;
      }
      return () => {
        for (const [option, value] of selections) active.selects.get(option.id).value = String(value.id);
        if (active.fields.checkValidity() && active.order.options.options.every(option => active.selects.get(option.id).value))
          active.fields.requestSubmit();
        else scroll();
      };
    }
    const index = ordinal(q);
    const exact = matches(active.products, q);
    const selection = exact.length === 1 ? exact[0] : active.products[index];
    if (selection) return () => prepare(selection, active.request);
    // A later answer such as a complete product name can resolve the request.
    if (matches(knownProducts, q).length ||
        (!/[?؟]/.test(text) && q.length >= 5 && knownProducts.some(product => includes(normalize(product.name), q))))
      return () => resolveProduct({ ...active.request, initialText: active.request.text, text, q });
    return null;
  }

  function intercept(event) {
    if (event.type === 'keydown' && (event.key !== 'Enter' || event.shiftKey || event.isComposing)) return;
    if (event.type === 'click' && !event.target.closest('#mccs-submit-btn')) return;
    const text = input.value.trim();
    if (!text || text.length > 500) return;
    const handle = routeMessage(text);
    if (!handle) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    addTurn(text, true);
    handle();
  }

  form.addEventListener('submit', intercept, true);
  form.addEventListener('click', intercept, true);
  form.addEventListener('keydown', intercept, true);
  const style = make('style');
  style.textContent = `
    .forge-shop-turn{line-height:1.45}.forge-shop-copy{margin:0 0 7px;white-space:normal;overflow-wrap:anywhere}
    .forge-shop-product{display:grid;grid-template-columns:50px minmax(0,1fr);align-items:center;gap:8px;margin-block:5px;white-space:normal}
    .forge-shop-product img{width:50px;height:50px;object-fit:contain;background:white;border-radius:8px}
    .forge-shop-product-name{display:block;margin-bottom:3px;font-weight:750;overflow-wrap:anywhere}
    .forge-shop-detail{display:block;color:#3c6575;font-size:12px}
    .forge-shop-success{font-weight:750;color:#176344;margin:0 0 4px}
    .forge-shop-choices,.forge-shop-buttons{display:flex;flex-wrap:wrap;gap:5px;margin-block:5px}
    .forge-shop-choices{display:grid}.forge-shop-options{width:min(290px,100%);white-space:normal}
    .forge-shop-fields,.forge-shop-field{display:grid;gap:5px;font:inherit}
    .forge-shop-fields{margin-block:8px}.forge-shop-field{font-weight:650}
    .forge-shop-field :is(select,input){border:1px solid #add2dc;border-radius:8px;background:white;color:#143a4c;min-width:0;width:100%;padding:7px;box-sizing:border-box;font:inherit}
    .forge-shop-button{border:1px solid #aad6e0;color:#105267;background:#e9f7fa;border-radius:8px;cursor:pointer;font:inherit;font-size:12px;font-weight:700;padding:6px 9px;text-align:start}
    .forge-shop-button:hover:not(:disabled){background:#d1eff5}.forge-shop-button:disabled{opacity:.6;cursor:default}
    .forge-shop-button:focus-visible{outline:2px solid #00899e;outline-offset:2px}
    .forge-shop-primary,.forge-shop-primary:hover:not(:disabled){background:#116a7b;color:white}
    .forge-shop-link{text-decoration:none;display:inline-block}.forge-visual-card .forge-shop-buttons{margin:3px 0 0}
  `;
  root.append(style);

  return {
    remember(products) { recent = products; },
    buttons(product, ar = pageArabic) {
      const group = make('div', 'forge-shop-buttons');
      const want = target => () => prepare(product, { targets: [target], ar, text: '', quantity: null });
      group.append(button(L(ar, '+ Cart', '+ السلة'), want('cart')), button(L(ar, '♡ Wishlist', '♡ المفضّلة'), want('wishlist')));
      return group;
    },
  };
}
