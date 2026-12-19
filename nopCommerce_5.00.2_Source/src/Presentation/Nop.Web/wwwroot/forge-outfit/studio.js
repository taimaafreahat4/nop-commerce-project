(() => {
  'use strict';
  const root = document.querySelector('#forge-outfit');
  if (!root) return;
  const $ = selector => root.querySelector(selector);
  const L = (en, ar) => root.dataset.lang === 'ar' ? ar : en;
  const api = root.dataset.api.replace(/\/$/, '');
  const token = $('input[name="__RequestVerificationToken"]').value;
  const tabs = [...root.querySelectorAll('.fo-tab')];
  const dialog = $('#fo-dialog');
  const body = $('#fo-dialog-body');
  const selections = new Map();
  let fittingRoom;
  const preview = $('.fo-preview');
  const activate = () => {
    import(root.dataset.fitting).then(module => {
      fittingRoom = module.mountFittingRoom(preview, L);
      fittingRoom?.update(selections);
    }).catch(() => {
      $('#fo-fit-status').textContent = L('3D preview is unavailable. Your selected products are shown below.',
        'عرض 3D غير متاح حاليًا. القطع المختارة ظاهرة تحت.');
    });
  };
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      activate();
    }, { rootMargin: '140px' });
    observer.observe(preview);
  } else activate();
  const controls = ['#fo-search', '#fo-sort', '#fo-min', '#fo-max', '#fo-size', '#fo-color', '#fo-brand', '#fo-available'];
  let products = [], currency = '', signedIn = false, selectedSlot = tabs[0].dataset.slot;
  let savedId = '', dialogVersion = 0, requestId = null, adding = false;
  let locale = L('en-JO', 'ar-JO');
  const slotLabel = slot => tabs.find(tab => tab.dataset.slot === slot)?.dataset.label || slot;
  const money = value => currency ? new Intl.NumberFormat(locale, { style: 'currency', currency }).format(value) : '—';
  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const action = (label, handler, className = '') => {
    const button = element('button', label, className);
    button.type = 'button';
    button.addEventListener('click', handler);
    return button;
  };
  const link = (label, href, className = '') => {
    const anchor = element('a', label, className);
    anchor.href = href;
    return anchor;
  };
  const image = (url, alt = '') => {
    const picture = document.createElement('img');
    if (url) picture.src = url;
    picture.alt = alt;
    picture.loading = 'lazy';
    picture.decoding = 'async';
    return picture;
  };

  // nopCommerce sends PascalCase for typed models and preserves anonymous property names.
  function storefrontData(value) {
    if (Array.isArray(value)) return value.map(storefrontData);
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).map(([name, entry]) =>
      [name.replace(/^[A-Z]/, first => first.toLowerCase()), storefrontData(entry)]));
  }

  async function useApi(path, payload) {
    const options = { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } };
    if (payload !== undefined) {
      options.method = 'POST';
      options.headers['Content-Type'] = 'application/json';
      options.headers.RequestVerificationToken = token;
      options.body = JSON.stringify(payload);
    }
    const response = await fetch(api + path, options);
    let data;
    try { data = storefrontData(await response.json()); } catch { data = {}; }
    if (!response.ok) throw new Error(flatErrors(data.errors) || L('Please try again.', 'جرّبي مرة ثانية.'));
    return data;
  }

  function flatErrors(errors) {
    if (Array.isArray(errors)) return errors.join(' ');
    return errors ? Object.values(errors).flat().join(' ') : '';
  }

  function showDialog(title) {
    dialogVersion++;
    $('#fo-dialog-title').textContent = title;
    dialog.setAttribute('aria-labelledby', 'fo-dialog-title');
    body.replaceChildren();
    if (!dialog.open) dialog.showModal();
    return dialogVersion;
  }

  const budgetValue = () => Math.max(0, Number($('#fo-budget').value) || 0);
  const sum = () => {
    const fraction = currency === 'JOD' ? 1000 : 100;
    return [...selections.values()].reduce((total, item) => total + Math.round(item.price * fraction), 0) / fraction;
  };
  const getItems = () => [...selections.values()].map(item => ({ productId: item.product.id, options: item.options }));
  const storageKey = 'forge.outfits.v1';
  const isSize = control => /\bsize\b|مقاس|حجم/i.test(control.name);
  const isColor = control => /colou?r|لون/i.test(control.name) || control.values.some(value => value.hex);
  const variants = (product, filter) => product.controls.filter(filter).flatMap(control => control.values.map(value => value.label));
  const selectedNames = item => Object.values(item.values || {}).flat().join(' · ');

  function message(text, react = true) {
    const mascot = $('.fo-mascot');
    $('#fo-message').textContent = text;
    if (!react) return;
    mascot.classList.remove('is-reacting');
    void mascot.offsetWidth;
    mascot.classList.add('is-reacting');
  }

  function chooseSlot(slot, scroll = false) {
    if (slot !== selectedSlot) {
      selectedSlot = slot;
      ['#fo-brand', '#fo-color', '#fo-size'].forEach(selector => { $(selector).value = ''; });
    }
    renderCatalog();
    if (scroll && matchMedia('(max-width: 680px)').matches)
      $('.fo-catalog').scrollIntoView({ block: 'start' });
  }

  function filterChoices(field, stringValues) {
    const target = $('#' + field);
    const value = target.value;
    const options = [...new Set(stringValues)].filter(Boolean).sort();
    target.replaceChildren(new Option(L('All', 'الكل'), ''), ...options.map(name => new Option(name, name)));
    target.value = options.includes(value) ? value : '';
    $('#' + field + '-field').hidden = !options.length;
  }

  function card(product) {
    const isSelected = selections.get(product.slot)?.product.id === product.id;
    const node = element('article', null, 'fo-card' + (isSelected ? ' is-selected' : ''));
    const gallery = link('', product.url, 'fo-card-thumb');
    gallery.setAttribute('aria-label', product.name);
    gallery.append(image(product.image, product.name));
    const title = element('h3');
    title.append(link(product.name, product.url, 'fo-card-title'));
    const prices = element('p', null, 'fo-card-price');
    prices.append(element('span', money(product.price)));
    if (product.oldPrice > product.price) prices.append(element('del', money(product.oldPrice)));
    const sizes = variants(product, isSize), colors = variants(product, isColor);
    const description = [product.brand, sizes.length ? sizes.slice(0, 5).join(' / ') : '', ...colors.slice(0, 3)].filter(Boolean);
    node.append(gallery, title);
    if (description.length) node.append(element('p', description.join(' · '), 'fo-card-variants'));
    node.append(prices, element('p', product.available ? L('Available', 'متوفر') : L('Unavailable', 'غير متوفر'),
      'fo-card-state' + (product.available ? '' : ' is-unavailable')));
    if (!product.configurable)
      node.append(link(L('View product', 'صفحة المنتج'), product.url, 'fo-card-link'));
    else {
      const label = isSelected ? L('Edit selection', 'عدّل الاختيار') :
        selections.has(product.slot) ? L('Replace', 'استبدل') : L('Add to outfit', 'أضف للطقم');
      const button = action(label, () => configure(product), 'fo-primary');
      button.disabled = !product.available;
      node.append(button);
    }
    return node;
  }

  function renderCatalog() {
    const query = $('#fo-search').value.trim().toLocaleLowerCase();
    const candidates = query ? products : products.filter(product => product.slot === selectedSlot);
    filterChoices('fo-brand', candidates.map(product => product.brand));
    filterChoices('fo-size', candidates.flatMap(product => variants(product, isSize)));
    filterChoices('fo-color', candidates.flatMap(product => variants(product, isColor)));
    const brand = $('#fo-brand').value, size = $('#fo-size').value, color = $('#fo-color').value;
    const from = Number($('#fo-min').value) || 0, to = $('#fo-max').value === '' ? Infinity : Number($('#fo-max').value);
    const visible = candidates.filter(product => {
      const matchingText = [product.name, product.shortDescription, product.description, product.brand, slotLabel(product.slot)]
        .join(' ').toLocaleLowerCase();
      return (!query || query.split(/\s+/).every(word => matchingText.includes(word))) &&
        product.price >= from && product.price <= to && (!brand || product.brand === brand) &&
        (!size || variants(product, isSize).includes(size)) && (!color || variants(product, isColor).includes(color)) &&
        (!$('#fo-available').checked || product.available);
    });
    const avg = product => product.approvedTotalReviews ? product.approvedRatingSum / product.approvedTotalReviews : 0;
    const sorters = {
      low: (a,b) => a.price - b.price, high: (a,b) => b.price - a.price,
      new: (a,b) => Date.parse(b.createdOnUtc) - Date.parse(a.createdOnUtc),
      rated: (a,b) => avg(b) - avg(a) || b.approvedTotalReviews - a.approvedTotalReviews,
    };
    visible.sort(sorters[$('#fo-sort').value]);
    tabs.forEach(tab => {
      const slot = tab.dataset.slot;
      tab.setAttribute('aria-pressed', String(slot === selectedSlot));
      tab.classList.toggle('is-filled', selections.has(slot));
      tab.querySelector('[data-count]').textContent = products.filter(product => product.slot === slot && product.available).length;
    });
    $('#fo-results').textContent = L(`${visible.length} products`, `${visible.length} منتجات`);
    $('#fo-products').replaceChildren(...(visible.length ? visible.map(card) :
      [element('p', L('No products match these filters.', 'ما في منتجات مطابقة لهالتصفية.'), 'fo-empty')]));
  }

  function outfitLine(item, editable = true) {
    const line = element('div', null, 'fo-line');
    const copy = element('div');
    copy.append(element('strong', item.product.name), element('small', [selectedNames(item), money(item.price)].filter(Boolean).join(' · ')));
    const links = element('div', null, 'fo-item-actions');
    if (editable) {
      links.append(action(L('Edit', 'تعديل'), () => configure(item.product)),
        action(L('Remove', 'إزالة'), () => {
          selections.delete(item.product.slot);
          render();
          if (dialog.open) {
            if (selections.size) review();
            else if (!adding) dialog.close();
          }
          message(L("No worries! Let's try something else.", 'ولا يهمّك، منجرّب قطعة ثانية.'));
        }));
    }
    line.append(image(item.image || item.product.image), copy, links);
    return line;
  }

  function renderPreview() {
    fittingRoom?.update(selections);
    $('[data-action="show-fit"]').hidden = !selections.size;
    const pins = [];
    for (const slot of ['helmets','goggles','jackets','gloves','pants','boots']) {
      const item = selections.get(slot);
      const pin = action('', () => chooseSlot(slot, true), 'fo-pin' + (item ? ' is-selected' : ''));
      const label = item ? item.product.name : slotLabel(slot);
      pin.title = label;
      pin.setAttribute('aria-label', item ? `${slotLabel(slot)} · ${item.product.name}` : label);
      pin.append(item ? image(item.image || item.product.image) : element('span', '+', 'fo-pin-empty'),
        element('span', slotLabel(slot)));
      pins.push(pin);
    }
    $('#fo-pins').replaceChildren(...pins);
    $('#fo-progress').value = selections.size;
    $('#fo-progress-label').textContent = L(`${selections.size} of 6 categories`, `${selections.size} من ٦ أقسام`);
    $('#fo-percent').textContent = Math.round(selections.size / tabs.length * 100) + '%';
  }

  function showFit() {
    $('.fo-preview').scrollIntoView({
      block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

  function renderBudget() {
    const limit = budgetValue();
    const total = sum();
    const over = limit > 0 && total > limit;
    $('#fo-budget-row').hidden = !limit;
    $('#fo-budget-row').classList.toggle('is-over', over);
    $('#fo-budget-label').textContent = over ? L('Over budget', 'فوق الميزانية') : L('Remaining budget', 'المتبقي');
    $('#fo-balance').textContent = money(Math.abs(limit - total));
    $('.fo-mascot').classList.toggle('is-over', over);
    if (over) message(L(`We’re ${money(total - limit)} over. Want to swap a piece?`, `تجاوزنا الميزانية بـ ${money(total - limit)}. نبدّل قطعة؟`), false);
    return over;
  }

  function renderSummary() {
    $('#fo-items').replaceChildren(...(selections.size ? [...selections.values()].map(item => outfitLine(item)) :
      [element('p', L('Pick a piece to start your outfit.', 'اختاري أول قطعة حتى يبدأ طقمك.'), 'fo-empty')]));
    $('#fo-count').textContent = L(`${selections.size} items`, `${selections.size} قطع`);
    const total = sum();
    const saving = [...selections.values()].reduce((amount, item) => amount + Math.max(0, item.beforeDiscount - item.price), 0);
    $('#fo-subtotal').textContent = money(total + saving);
    $('#fo-saving-row').hidden = saving <= .0005;
    $('#fo-saving').textContent = money(saving);
    $('#fo-total').textContent = money(total);
    $('#fo-mobile-total').textContent = money(total);
    $('.fo-mobile-buy').hidden = !selections.size;
    renderBudget();
    root.querySelectorAll('[data-action="review"],[data-action="save"],[data-action="share"],[data-action="clear"]')
      .forEach(button => { button.disabled = !selections.size; });
  }

  function cheaperAndMissing() {
    const available = products.filter(product => product.available && product.configurable);
    const total = sum(), limit = budgetValue();
    if (limit && total > limit) {
      const cheaper = [...selections.values()].flatMap(item => available
        .filter(product => product.slot === item.product.slot && product.id !== item.product.id && product.price < item.price)
        .map(product => ({ product, adjusted: total - item.price + product.price })))
        .sort((a,b) => a.adjusted - b.adjusted);
      return cheaper.filter((candidate, index) => cheaper.findIndex(other => other.product.id === candidate.product.id) === index)
        .slice(0, 4).map(candidate => candidate.product);
    }
    const filled = [...selections.keys()];
    const partners = { jackets: ['pants','gloves'], pants: ['jackets','boots'], helmets: ['goggles','gloves'],
      goggles: ['helmets','gloves'], gloves: ['helmets','jackets'], boots: ['pants','jackets'] };
    const slots = [...new Set([...filled.flatMap(slot => partners[slot]), ...tabs.map(tab => tab.dataset.slot)])].filter(slot => !selections.has(slot));
    return slots.map(slot => available.filter(product => product.slot === slot && (!limit || total + product.price <= limit))
      .sort((a,b) => a.price - b.price)[0]).filter(Boolean).slice(0,4);
  }

  function renderRecommended() {
    const over = budgetValue() && sum() > budgetValue();
    const suggestions = cheaperAndMissing();
    $('#fo-recommend-note').textContent = over ? L('Cheaper replacements', 'بدائل بسعر أقل') : L('From the FORGE catalog', 'من كتالوج FORGE');
    $('#fo-recommendations').replaceChildren(...(suggestions.length ? suggestions.map(card) :
      [element('p', L('No matching suggestions right now.', 'ما في اقتراحات مناسبة حاليًا.'), 'fo-empty')]));
  }

  function render() {
    renderCatalog();
    renderPreview();
    renderSummary();
    renderRecommended();
  }

  function configure(product) {
    if (adding) return;
    const version = showDialog(product.name);
    const existing = selections.get(product.slot);
    const current = existing?.product.id === product.id ? existing.options : {};
    const intro = element('div', null, 'fo-dialog-product');
    const preview = image(existing?.product.id === product.id ? existing.image : product.image);
    const description = element('p', product.shortDescription || product.description || slotLabel(product.slot), 'fo-note');
    intro.append(preview, description);
    const form = element('form');
    const fields = element('div', null, 'fo-fields');
    const price = element('p', money(product.price), 'fo-card-price');
    const notice = element('p', '', 'fo-error');
    notice.setAttribute('role', 'status');
    const button = element('button', existing ? L('Save selection', 'احفظ الاختيار') : L('Add to outfit', 'أضف للطقم'), 'fo-primary');
    button.type = 'submit';
    const read = [];
    const choices = [];
    const swatches = [];
    let validated = null, change = 0;

    for (const control of product.controls) {
      const chosen = current[control.id] || control.values.filter(value => value.selected).map(value => value.id);
      if (control.multiple) {
        const group = element('fieldset');
        group.append(element('legend', control.name + (control.required ? ' *' : '')));
        const checks = element('div', null, 'fo-option-toggles');
        const inputs = [];
        for (const value of control.values) {
          const label = element('label');
          const input = element('input');
          input.type = 'checkbox';
          input.value = value.id;
          input.checked = chosen.includes(value.id);
          input.disabled = control.locked;
          inputs.push(input);
          label.append(input, document.createTextNode(value.label));
          checks.append(label);
        }
        group.append(checks);
        fields.append(group);
        read.push(() => [control.id, inputs.filter(input => input.checked).map(input => Number(input.value))]);
      } else {
        const label = element('label', null, 'fo-field');
        const select = element('select');
        select.required = control.required && !control.conditional;
        select.append(new Option(L('Choose an option', 'اختاري خيارًا'), ''));
        control.values.forEach(value => select.append(new Option(value.label, value.id)));
        select.value = chosen[0] || '';
        choices.push({ id: control.id, select });
        label.append(element('span', control.name + (control.required ? ' *' : '')), select);
        fields.append(label);
        if (isColor(control)) {
          const palette = element('div', null, 'fo-swatches');
          for (const value of control.values.filter(option => /^#[0-9a-f]{6}$/i.test(option.hex || ''))) {
            const swatch = action('', () => {
              select.value = value.id;
              select.dispatchEvent(new Event('change', { bubbles: true }));
            }, 'fo-swatch');
            swatch.style.setProperty('--swatch', value.hex);
            swatch.setAttribute('aria-label', value.label);
            swatch.title = value.label;
            swatches.push({ select, swatch, value: value.id });
            palette.append(swatch);
          }
          if (palette.childElementCount) fields.append(palette);
        }
        read.push(() => [control.id, select.value ? [Number(select.value)] : []]);
      }
    }

    async function refreshPrice() {
      const sequence = ++change;
      validated = null;
      button.disabled = true;
      const options = Object.fromEntries(read.map(get => get()));
      for (const choice of choices) {
        for (const option of choice.select.options) {
          if (!option.value || !product.variants.length) continue;
          const candidate = { ...options, [choice.id]: [Number(option.value)] };
          const matches = product.variants.filter(variant => Object.entries(candidate).every(([key, ids]) =>
            !ids.length || ids.every(id => (variant.options[key] || []).includes(id))));
          const fullySelected = choices.every(other => candidate[other.id]?.length || !other.select.required);
          const unavailable = product.onlyDefinedCombinations ? !matches.some(variant => variant.available)
            : fullySelected && matches.length > 0 && matches.every(variant => !variant.available);
          option.disabled = unavailable && !option.selected;
        }
      }
      for (const { swatch, select, value } of swatches) {
        swatch.disabled = Boolean([...select.options].find(option => Number(option.value) === value)?.disabled);
        swatch.setAttribute('aria-pressed', String(Number(select.value) === value));
      }
      if (!form.checkValidity()) {
        notice.textContent = L('Choose the required options to check availability.', 'اختاري الخيارات المطلوبة للتأكد من التوفر.');
        return;
      }
      notice.textContent = '';
      try {
        const result = await useApi('/quote', { productId: product.id, options });
        if (sequence !== change || version !== dialogVersion) return;
        if (!result.success) {
          notice.textContent = flatErrors(result.errors);
          return;
        }
        validated = { product, options, ...result };
        price.textContent = money(result.price);
        if (result.image) preview.src = result.image;
        button.disabled = false;
      } catch (error) {
        if (sequence === change && version === dialogVersion) notice.textContent = error.message;
      }
    }
    form.addEventListener('change', refreshPrice);
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!validated) return;
      const firstSelection = !selections.size;
      selections.set(product.slot, validated);
      dialog.close();
      render();
      if (firstSelection && matchMedia('(max-width: 680px)').matches) showFit();
      if (!renderBudget()) message(selections.size === tabs.length ?
        L("Looking awesome! You’re ready for the mountain!", 'هيك تجهيزك اكتمل! على الجبل!') :
        L('Nice choice! Your look is coming together.', 'اختيار حلو! طقمك عم يتجهّز.'));
    });
    form.append(fields, price, notice, button, link(L('Product details', 'تفاصيل المنتج'), product.url, 'fo-card-link'));
    body.append(intro);
    if (product.specifications?.length) {
      const specs = element('ul', null, 'fo-note');
      for (const spec of product.specifications)
        specs.append(element('li', [spec.name, spec.values.join(' / ')].join(' · ')));
      body.append(specs);
    }
    body.append(form);
    refreshPrice();
  }

  function review() {
    if (!selections.size || adding) return;
    const version = showDialog(L('Review your outfit', 'راجعي الطقم'));
    const notice = element('p', '', 'fo-error');
    notice.setAttribute('role', 'status');
    const rows = [...selections.values()].map(item => outfitLine(item));
    const reviewTotal = element('p', L('Outfit total ', 'إجمالي الطقم ') + money(sum()), 'fo-card-price');
    const button = action(L('Add complete outfit to cart', 'أضف الطقم كاملًا للسلة'), async () => {
      if (adding || version !== dialogVersion) return;
      adding = true;
      button.disabled = true;
      notice.textContent = L('Checking prices and stock…', 'جاري التأكد من الأسعار والمخزون…');
      requestId ||= crypto.randomUUID();
      const sending = [...selections.values()];
      try {
        const result = await useApi('/cart', {
          requestId, items: getItems(), currency,
          reviewedPrices: Object.fromEntries(sending.map(item => [item.product.id, item.price])),
        });
        requestId = null;
        for (const item of sending) {
          if (result.added.includes(item.product.id)) selections.delete(item.product.slot);
          if (Object.hasOwn(result.updated, item.product.id)) item.price = result.updated[item.product.id];
        }
        render();
        if (result.added.length === sending.length) {
          showDialog(L('Your outfit is ready!', 'طقمك جاهز!'));
          const celebration = element('div', null, 'fo-mascot is-reacting');
          celebration.append(image(root.querySelector('.fo-mascot img').src), element('p',
            L(`${result.added.length} items were added to your cart.`, `انضافت ${result.added.length} قطع إلى سلتك.`)));
          body.append(celebration, ...sending.map(item => outfitLine(item, false)));
          if (result.cartTotal != null) body.append(element('p', L('Cart total ', 'إجمالي السلة ') + money(result.cartTotal), 'fo-card-price'));
          const actions = element('div', null, 'fo-dialog-actions');
          actions.append(link(L('Review cart and checkout', 'راجع السلة وكمّل الطلب'), result.cartUrl || root.dataset.cart, 'fo-primary'),
            action(L('Continue shopping', 'تابع التسوّق'), () => dialog.close(), 'fo-outline'));
          body.append(actions);
          message(L('Your gear is in the cart!', 'المعدات صارت بالسلة!'));
        } else {
          if (result.added.length) {
            rows.forEach((row, i) => { row.hidden = result.added.includes(sending[i].product.id); });
          }
          reviewTotal.textContent = L('Still in outfit ', 'المتبقي بالطقم ') + money(sum());
          const failures = sending.filter(item => result.errors[item.product.id])
            .map(item => item.product.name + ' — ' + result.errors[item.product.id].join(' ')).join(' ');
          const updated = Object.keys(result.updated).length;
          notice.textContent = [
            result.added.length ? L(`Added to cart: ${sending.filter(i=>result.added.includes(i.product.id)).map(i=>i.product.name).join(', ')}.`,
              `انضاف للسلة ${sending.filter(i=>result.added.includes(i.product.id)).map(i=>i.product.name).join('، ')}.`) : '',
            updated ? L('Prices changed. Review the updated total and try again.', 'تغيّر السعر. راجعي المجموع الجديد وجرّبي مرة ثانية.') : '',
            failures,
          ].filter(Boolean).join(' ');
        }
      } catch (error) {
        notice.textContent = error.message;
      } finally {
        adding = false;
        button.disabled = false;
      }
    }, 'fo-primary');
    body.append(...rows, reviewTotal, notice, button);
  }

  function localSaved() {
    try { return JSON.parse(localStorage.getItem(storageKey)) || []; }
    catch { return []; }
  }

  async function loadOutfit(items, id = '') {
    const limited = Array.isArray(items) ? items.slice(0, 6) : [];
    const loaded = await Promise.all(limited.map(async entry => {
      const product = products.find(item => item.id === entry?.productId);
      if (!product || !product.available || !product.configurable) return null;
      try {
        const options = entry.options || {};
        const quote = await useApi('/quote', { productId: product.id, options });
        return quote.success ? { product, options, ...quote } : null;
      } catch { return null; }
    }));
    selections.clear();
    loaded.filter(Boolean).forEach(item => selections.set(item.product.slot, item));
    savedId = id;
    render();
    if (loaded.includes(null)) message(L('Some saved items or options are no longer available.', 'بعض القطع أو الخيارات المحفوظة ما عادت متوفرة.'));
    else if (!renderBudget()) message(L('Your outfit is ready to edit.', 'طقمك جاهز للتعديل.'));
  }

  async function showSaved() {
    const version = showDialog(L('Saved outfits', 'الأطقم المحفوظة'));
    body.append(element('p', L('Loading…', 'جاري التحميل…'), 'fo-note'));
    try {
      const saved = signedIn ? await useApi('/saved') : localSaved();
      if (version !== dialogVersion) return;
      body.replaceChildren();
      if (!saved.length) body.append(element('p', L('No saved outfits yet.', 'ما في أطقم محفوظة لسه.'), 'fo-empty'));
      for (const item of saved) {
        const row = element('div', null, 'fo-line');
        row.append(element('span', new Date(item.createdAt).toLocaleDateString(locale), 'fo-note'), element('strong', item.name));
        const buttons = element('div', null, 'fo-item-actions');
        buttons.append(action(L('Open', 'افتح'), async () => {
          dialog.close();
          await loadOutfit(item.items, item.id);
        }), action(L('Delete', 'حذف'), async () => {
          if (!window.confirm(L('Delete this saved outfit?', 'تحذفي هذا الطقم المحفوظ؟'))) return;
          try {
            if (signedIn) await useApi('/saved/' + item.id + '/delete', {});
            else localStorage.setItem(storageKey, JSON.stringify(localSaved().filter(savedItem => savedItem.id !== item.id)));
            if (savedId === item.id) savedId = '';
            showSaved();
          } catch (error) { body.append(element('p', error.message, 'fo-error')); }
        }));
        row.append(buttons);
        body.append(row);
      }
    } catch (error) { body.replaceChildren(element('p', error.message, 'fo-error')); }
  }

  async function saveOutfit() {
    const version = showDialog(L('Save your outfit', 'احفظي الطقم'));
    const notice = element('p', '', 'fo-error');
    const form = element('form');
    const label = element('label', L('Outfit name', 'اسم الطقم'), 'fo-field');
    const name = element('input');
    name.required = true;
    name.maxLength = 60;
    const button = element('button', L('Save', 'حفظ'), 'fo-primary');
    button.type = 'submit';
    label.append(name);
    form.append(label, notice, button);
    body.append(form);
    if (savedId) {
      try {
        const saved = signedIn ? await useApi('/saved') : localSaved();
        if (version === dialogVersion && !name.value) name.value = saved.find(item => item.id === savedId)?.name || '';
      } catch { /* Leave the name editable if the previous title could not be loaded. */ }
    }
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!name.value.trim()) return;
      button.disabled = true;
      try {
        const outfit = { id: savedId || crypto.randomUUID(), name: name.value.trim(), items: getItems(), createdAt: new Date().toISOString() };
        if (signedIn) {
          const saved = await useApi('/saved/save', outfit);
          savedId = saved.id;
        } else {
          localStorage.setItem(storageKey, JSON.stringify([outfit, ...localSaved().filter(item => item.id !== outfit.id)].slice(0,12)));
          savedId = outfit.id;
        }
        dialog.close();
        message(L('Saved! Your look is ready for next time.', 'تم الحفظ! طقمك جاهز للمرة الجاية.'));
      } catch (error) { notice.textContent = error.message; }
      finally { button.disabled = false; }
    });
  }

  function shareOutfit() {
    showDialog(L('Share your outfit', 'شاركي الطقم'));
    const url = new URL(location.href);
    url.hash = 'outfit=' + encodeURIComponent(JSON.stringify(getItems()));
    const label = element('label', L('Outfit link', 'رابط الطقم'), 'fo-field');
    const input = element('input');
    input.readOnly = true;
    input.value = url.href;
    label.append(input);
    const notice = element('p', '', 'fo-note');
    notice.setAttribute('role', 'status');
    body.append(label, action(L('Copy link', 'انسخي الرابط'), async () => {
      try {
        await navigator.clipboard.writeText(input.value);
        notice.textContent = L('Link copied.', 'اننسخ الرابط.');
      } catch {
        input.select();
        notice.textContent = L('The link is selected. Copy it with your keyboard.', 'الرابط محدد وجاهز للنسخ.');
      }
    }, 'fo-primary'), notice);
  }

  tabs.forEach(tab => tab.addEventListener('click', () => {
    $('#fo-search').value = '';
    chooseSlot(tab.dataset.slot);
  }));
  controls.forEach(selector => $(selector).addEventListener('input', renderCatalog));
  $('#fo-budget').addEventListener('input', () => {
    if (!renderBudget()) message(budgetValue()
      ? L('Your picks are within budget.', 'اختياراتك ضمن الميزانية.')
      : L('Set a budget whenever you’re ready.', 'حددي الميزانية بأي وقت.'), false);
    renderRecommended();
  });
  root.querySelectorAll('[data-action="review"]').forEach(button => button.addEventListener('click', review));
  root.querySelector('[data-action="saved"]').addEventListener('click', showSaved);
  $('[data-action="show-fit"]').addEventListener('click', showFit);
  root.querySelector('[data-action="save"]').addEventListener('click', saveOutfit);
  root.querySelector('[data-action="share"]').addEventListener('click', shareOutfit);
  root.querySelector('[data-action="clear"]').addEventListener('click', () => {
    selections.clear();
    savedId = '';
    requestId = null;
    render();
    message(L('Ready for a fresh look?', 'نبدأ طقم جديد؟'));
  });
  root.querySelector('[data-action="close"]').addEventListener('click', () => { if (!adding) dialog.close(); });
  dialog.addEventListener('cancel', event => { if (adding) event.preventDefault(); });
  dialog.addEventListener('close', () => dialogVersion++);

  async function start() {
    try {
      const data = await useApi('/catalog');
      products = data.products;
      currency = data.currency;
      signedIn = data.signedIn;
      $('#fo-currency').textContent = currency;
      render();
      const shared = new URLSearchParams(location.hash.slice(1)).get('outfit');
      if (shared && shared.length < 2500) {
        try { await loadOutfit(JSON.parse(shared)); }
        catch { message(L('This outfit link is no longer valid.', 'رابط الطقم غير صالح.')); }
      }
    } catch {
      $('#fo-products').replaceChildren(
        element('p', L('We could not load the catalog.', 'تعذّر تحميل الكتالوج.'), 'fo-empty'),
        action(L('Try again', 'حاول مرة ثانية'), start, 'fo-outline'));
    } finally { $('#fo-products').setAttribute('aria-busy', 'false'); }
  }

  start();
})();
