/*!
 * FoxNetSoft Forge theme script (vanilla JS, no dependencies).
 * Sticky header state, "All products" department panel / mobile drawer, header counters, back-to-top,
 * catalogue quantity steppers, volume-pricing highlight, category band arrows, part-number copy buttons
 * the mobile add-to-cart bar and section links into SpeedTab tabs. Options are classes on <html> set by the optional companion plugin;
 * nothing here requires the plugin.
 */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  root.classList.add('forge-js');

  var desktop = window.matchMedia('(min-width: 1024px)');
  var wide = window.matchMedia('(min-width: 1280px)');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  function onMq(mq, fn) { if (mq.addEventListener) mq.addEventListener('change', fn); else if (mq.addListener) mq.addListener(fn); }
  function toInt(v, d) { var n = parseInt(String(v).replace(/[^\d]/g, ''), 10); return isNaN(n) ? d : n; }

  /* ---------- quantity for nop's catalog add-to-cart route: addproducttocart/catalog/{id}/{type}/{qty} ---------- */
  window.forgeQtyUrl = function (button, url) {
    var box = button && button.closest ? button.closest('.product-item') : null;
    var input = box ? box.querySelector('.forge-qty__input') : null;
    if (!input) return url;
    var min = toInt(input.getAttribute('data-min'), 1);
    var q = Math.max(min, toInt(input.value, min));
    return url.replace(/\/\d+(?=\/?(\?|$))/, '/' + q);
  };

  /* ---------- sticky header shadow ---------- */
  function initSticky() {
    var wrap = $('.forge-header-wrap');
    if (!wrap || !('IntersectionObserver' in window)) return;
    var sentinel = doc.createElement('div');
    sentinel.setAttribute('aria-hidden', 'true');
    sentinel.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:1px;pointer-events:none';
    doc.body.insertBefore(sentinel, doc.body.firstChild);
    new IntersectionObserver(function (entries) {
      var stuck = !entries[0].isIntersecting && root.classList.contains('forge-sticky-header');
      wrap.classList.toggle('is-stuck', stuck);
    }, { rootMargin: '120px 0px 0px 0px' }).observe(sentinel);
  }

  function initToolbar() {
    var list = $('.forge-toolbar__links');
    var current = list && $('[aria-current="page"]', list);
    if (!current) return;
    function reveal() {
      var viewport = list.getBoundingClientRect(), link = current.getBoundingClientRect();
      var distance = link.left < viewport.left ? link.left - viewport.left - 6
        : link.right > viewport.right ? link.right - viewport.right + 6 : 0;
      if (distance) list.scrollBy({ left: distance, behavior: 'instant' });
    }
    requestAnimationFrame(reveal);
    if ('ResizeObserver' in window) new ResizeObserver(reveal).observe(list);
  }

  /* ---------- "All products": department panel (desktop) and drawer (mobile) ---------- */
  var menuApi = { open: function () {}, close: function () {} };
  function initDrawer() {
    var drawer = $('#forge-drawer');
    if (!drawer) return;
    var buttons = $$('.forge-menu-button, .forge-allproducts, .forge-catband__all');
    var backdrop = $('.forge-drawer-backdrop'), closeBtn = $('.forge-drawer__close', drawer);
    var extra = $('.forge-drawer__extra', drawer);
    var selectors = $('.forge-topbar .header-selectors-wrapper');
    var selectorsHome = selectors ? selectors.parentNode : null;
    var lastFocus = null;

    // account, wishlist and buyer-toolbar links for the mobile drawer (copies without ids)
    if (extra && !extra.firstChild) {
      var list = doc.createElement('div');
      list.className = 'forge-drawer__links';
      $$('.header-links a.ico-account, .header-links a.ico-login, .header-links a.ico-inbox, .header-links a.ico-wishlist, .forge-toolbar__links a, .header-links a.ico-logout').forEach(function (a) {
        var c = doc.createElement('a');
        c.href = a.getAttribute('href');
        c.className = a.className.replace(/\bforge-hl__btn\b/, '').trim();
        if (a.hasAttribute('aria-current')) c.setAttribute('aria-current', a.getAttribute('aria-current'));
        var icon = a.querySelector('.forge-icon');
        if (icon) c.appendChild(icon.cloneNode(false));
        var label = a.querySelector('.forge-hl__label, .wishlist-label, .inbox-label');
        c.appendChild(doc.createTextNode(' ' + (label ? label.textContent : a.textContent).trim()));
        list.appendChild(c);
      });
      if (list.firstChild) extra.appendChild(list);
    }

    function placeSelectors() {
      if (!selectors || !extra) return;
      if (desktop.matches) { if (selectors.parentNode !== selectorsHome) selectorsHome.appendChild(selectors); }
      else if (selectors.parentNode !== extra) extra.appendChild(selectors);
    }
    placeSelectors();

    function focusables() {
      return $$('a[href], button:not([disabled]), select, input, [tabindex]:not([tabindex="-1"])', drawer)
        .filter(function (el) { return el.offsetParent !== null; });
    }
    function setExpanded(v) { buttons.forEach(function (b) { b.setAttribute('aria-expanded', v ? 'true' : 'false'); }); }
    function isOpen() { return drawer.classList.contains('is-open'); }
    function open(fromButton) {
      lastFocus = fromButton || doc.activeElement;
      drawer.classList.add('is-open');
      if (backdrop) { backdrop.hidden = false; requestAnimationFrame(function () { backdrop.classList.add('is-open'); }); }
      setExpanded(true);
      if (desktop.matches) {
        var first = $('.menu > .menu__item.menu-dropdown', drawer);
        if (first && !$('.menu > .menu__item.is-open', drawer)) menuSetOpen(first);
        if (fromButton && fromButton.classList.contains('forge-catband__all')) {
          var wrap = $('.forge-header-wrap');
          if (wrap && wrap.getBoundingClientRect().bottom < 0) window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
        }
        return;
      }
      root.classList.add('forge-drawer-open');
      drawer.setAttribute('aria-modal', 'true');
      drawer.setAttribute('role', 'dialog');
      setTimeout(function () { (closeBtn || focusables()[0] || drawer).focus(); }, 30);
    }
    function close(restore) {
      if (!isOpen()) return;
      drawer.classList.remove('is-open');
      drawer.removeAttribute('aria-modal');
      drawer.removeAttribute('role');
      if (backdrop) { backdrop.classList.remove('is-open'); setTimeout(function () { if (!isOpen()) backdrop.hidden = true; }, reduceMotion.matches ? 0 : 260); }
      root.classList.remove('forge-drawer-open');
      setExpanded(false);
      if (restore !== false && lastFocus && lastFocus.focus) lastFocus.focus();
    }
    menuApi = { open: open, close: close };
    buttons.forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.preventDefault();
        if (isOpen()) { close(); return; }
        open(b);
        // opened from the keyboard on desktop: move focus to the first department
        if (e.detail === 0 && desktop.matches) { var first = $('.menu > .menu__item .menu__link', drawer); if (first) first.focus(); }
      });
    });
    if (closeBtn) closeBtn.addEventListener('click', function () { close(); });
    if (backdrop) backdrop.addEventListener('click', function () { close(); });
    doc.addEventListener('keydown', function (e) {
      if (!isOpen()) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab' || desktop.matches) return;
      var f = focusables(); if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    doc.addEventListener('click', function (e) {
      if (!isOpen() || !desktop.matches) return;
      if (drawer.contains(e.target) || buttons.some(function (b) { return b.contains(e.target); })) return;
      close(false);
    });
    onMq(desktop, function () { close(false); placeSelectors(); });
  }

  /* ---------- department list: hover intent, touch, keyboard ---------- */
  var menuItems = [], menuOpenItem = null;
  function menuSetOpen(item) {
    if (menuOpenItem && menuOpenItem !== item) menuOpenItem.classList.remove('is-open');
    menuOpenItem = item;
    if (item) item.classList.add('is-open');
    menuItems.forEach(function (it) {
      var a = it.querySelector('.menu__item-toggle > .menu__link');
      if (a) a.setAttribute('aria-expanded', it === item ? 'true' : 'false');
    });
  }
  function initMenu() {
    menuItems = $$('#forge-drawer .menu > .menu__item');
    if (!menuItems.length) return;
    menuItems.forEach(function (item) {
      var timer;
      var hasPanel = item.classList.contains('menu-dropdown');
      item.addEventListener('mouseenter', function () {
        if (!desktop.matches) return;
        clearTimeout(timer);
        timer = setTimeout(function () { if (hasPanel) menuSetOpen(item); }, 90);
      });
      item.addEventListener('mouseleave', function () { clearTimeout(timer); });
      item.addEventListener('focusin', function () { if (desktop.matches && hasPanel) menuSetOpen(item); });
      var link = item.querySelector('.menu__item-toggle > .menu__link');
      if (link) link.addEventListener('click', function (e) {
        // first tap on a touch screen opens the department, the second follows the link
        if (desktop.matches && item.dataset.forgeTouch === '1' && menuOpenItem !== item) { e.preventDefault(); menuSetOpen(item); }
      });
      item.addEventListener('pointerdown', function (e) { item.dataset.forgeTouch = e.pointerType === 'touch' ? '1' : '0'; });
    });
  }

  /* ---------- header counters: "(3)" from nop's AJAX cart becomes "3" ---------- */
  function initCounters() {
    var box = $('.header-links');
    if (!box) return;
    function normalize() {
      $$('.cart-qty, .wishlist-qty, .inbox-unread', box).forEach(function (el) {
        var m = (el.textContent || '').match(/\d+/);
        var n = m ? m[0] : '0';
        if (el.textContent !== n) el.textContent = n;
        if (el.getAttribute('data-count') !== n) el.setAttribute('data-count', n);
        el.classList.add('forge-count');
      });
    }
    normalize();
    if ('MutationObserver' in window) new MutationObserver(function () { normalize(); }).observe(box, { childList: true, subtree: true, characterData: true });
  }

  /* ---------- back to top ---------- */
  function initToTop() {
    var btn = $('.forge-totop');
    if (!btn) return;
    var ticking = false;
    function update() { ticking = false; btn.classList.toggle('is-visible', window.scrollY > window.innerHeight * 1.5); }
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    btn.hidden = false;
    btn.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' }); var s = $('.skip'); if (s) s.focus({ preventScroll: true }); });
    update();
  }

  /* ---------- quantity steppers: product boxes (delegated) and the product page quantity box ---------- */
  function fire(input) { input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); }
  function initSteppers() {
    doc.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.forge-qty__btn') : null;
      if (!btn) return;
      var box = btn.closest('.forge-qty');
      var input = box && box.querySelector('input');
      if (!input) return;
      e.preventDefault();
      var min = toInt(input.getAttribute('data-min'), 1);
      var v = toInt(input.value, min);
      v = btn.classList.contains('forge-qty__btn--minus') ? Math.max(min, v - 1) : v + 1;
      input.value = v;
      fire(input);
    });
    doc.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || !e.target.classList || !e.target.classList.contains('forge-qty__input')) return;
      var item = e.target.closest('.product-item');
      var add = item && item.querySelector('.product-box-add-to-cart-button');
      if (add) { e.preventDefault(); add.click(); }
    });
    // product page: wrap nop's quantity text box (not the allowed-quantities drop-down) in a stepper
    $$('.add-to-cart-panel input.qty-input').forEach(function (input) {
      if (input.closest('.forge-qty')) return;
      var wrap = doc.createElement('div');
      wrap.className = 'forge-qty';
      input.parentNode.insertBefore(wrap, input);
      var minus = doc.createElement('button'), plus = doc.createElement('button');
      minus.type = plus.type = 'button';
      minus.className = 'forge-qty__btn forge-qty__btn--minus';
      plus.className = 'forge-qty__btn forge-qty__btn--plus';
      minus.tabIndex = plus.tabIndex = -1;
      minus.setAttribute('aria-hidden', 'true'); plus.setAttribute('aria-hidden', 'true');
      minus.textContent = '−'; plus.textContent = '+';
      wrap.appendChild(minus); wrap.appendChild(input); wrap.appendChild(plus);
    });
  }

  /* ---------- volume pricing: highlight the tier of the quantity entered ---------- */
  function initTiers() {
    var table = $('.product-details-page .tier-prices');
    if (!table) return;
    var rows = $$('tr[data-qty]', table);
    var input = $('.product-details-page .add-to-cart-panel .qty-input, .product-details-page .add-to-cart-panel .qty-dropdown');
    if (!rows.length || !input) return;
    function update() {
      var q = toInt(input.tagName === 'SELECT' ? (input.options[input.selectedIndex] || {}).text : input.value, 1);
      var active = null;
      rows.forEach(function (r) { if (toInt(r.getAttribute('data-qty'), 0) <= q) active = r; });
      rows.forEach(function (r) { r.classList.toggle('is-active', r === active); });
    }
    input.addEventListener('input', update);
    input.addEventListener('change', update);
    rows.forEach(function (r) {
      r.style.cursor = 'pointer';
      r.addEventListener('click', function () {
        if (input.tagName === 'SELECT') return;
        input.value = toInt(r.getAttribute('data-qty'), 1);
        fire(input);
      });
    });
    update();
  }

  /* ---------- category band: arrow buttons for the scroll-snap carousel ---------- */
  function initCatBand() {
    var band = $('.forge-catband');
    if (!band) return;
    var track = $('.item-grid', band), prev = $('.forge-catband__prev', band), next = $('.forge-catband__next', band);
    if (!track || !prev || !next) return;
    var rtl = getComputedStyle(track).direction === 'rtl';
    function pos() { return Math.abs(track.scrollLeft); }
    function update() {
      var max = track.scrollWidth - track.clientWidth - 2;
      prev.disabled = pos() <= 2;
      next.disabled = pos() >= max;
      band.classList.toggle('is-static', max <= 0);
    }
    function go(dir) { track.scrollBy({ left: dir * (rtl ? -1 : 1) * track.clientWidth * 0.85, behavior: reduceMotion.matches ? 'auto' : 'smooth' }); }
    prev.addEventListener('click', function () { go(-1); });
    next.addEventListener('click', function () { go(1); });
    track.addEventListener('scroll', function () { requestAnimationFrame(update); }, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  /* ---------- part numbers: copy buttons for SKU / MPN / GTIN on the product page ---------- */
  function initCopy() {
    if (!navigator.clipboard || !window.isSecureContext) return;
    $$('.product-details-page .additional-details .sku .value, .product-details-page .additional-details .manufacturer-part-number .value, .product-details-page .additional-details .gtin .value').forEach(function (v) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = 'forge-copy';
      var label = v.parentNode.querySelector('.label');
      b.setAttribute('aria-label', 'Copy ' + (label ? label.textContent.replace(':', '').trim() : ''));
      b.addEventListener('click', function () {
        navigator.clipboard.writeText((v.firstChild && v.firstChild.nodeType === 3 ? v.firstChild.nodeValue : v.textContent).trim()).then(function () {
          b.classList.add('is-done');
          setTimeout(function () { b.classList.remove('is-done'); }, 1400);
        });
      });
      v.appendChild(b);
    });
  }

  /* ---------- product page: mobile add-to-cart bar ---------- */
  function initBuyBar() {
    var page = $('.product-details-page');
    if (!page || !('IntersectionObserver' in window)) return;
    var real = $('.overview .add-to-cart-button', page) || $('.add-to-cart-button', page);
    var panel = real && (real.closest('.add-to-cart') || real.parentNode);
    if (!real || !panel) return;
    var name = $('.product-name h1', page);
    var bar = doc.createElement('div');
    bar.className = 'forge-buybar';
    bar.setAttribute('aria-hidden', 'true');
    bar.innerHTML = '<div class="forge-buybar__info"><span class="forge-buybar__name"></span><span class="forge-buybar__price"></span></div><button type="button" class="button-1 forge-buybar__button" tabindex="-1"></button>';
    $('.forge-buybar__name', bar).textContent = name ? name.textContent.trim() : '';
    $('.forge-buybar__button', bar).textContent = (real.textContent || '').trim();
    $('.forge-buybar__button', bar).addEventListener('click', function () {
      if (real.disabled) { panel.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
      real.click();
    });
    doc.body.appendChild(bar);
    function price() {
      var p = $('.overview .product-price [id^="price-value"], .overview .product-price span', page);
      $('.forge-buybar__price', bar).textContent = p ? p.textContent.trim() : '';
    }
    var shown = false, ticking = false;
    function update() {
      ticking = false;
      var show = !desktop.matches && panel.getBoundingClientRect().bottom < 0;
      if (show === shown) return;
      shown = show;
      if (show) price();
      bar.classList.toggle('is-visible', show);
      root.classList.toggle('forge-has-buybar', show);
    }
    function request() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', request);
    new IntersectionObserver(request).observe(panel);
    update();
  }

  /* ---------- product page: a buy box taller than the window sticks by its bottom edge ---------- */
  function initStickyBuyBox() {
    var box = $('.overview > .forge-buybox');
    if (!box) return;
    function update() {
      box.style.top = '';
      if (!wide.matches || getComputedStyle(box).position !== 'sticky') return;
      var top = parseFloat(getComputedStyle(box).top) || 0;
      var overflow = box.offsetHeight + top + 20 - window.innerHeight;
      if (overflow > 0) box.style.top = (top - overflow) + 'px';
    }
    update();
    window.addEventListener('resize', update);
    if ('ResizeObserver' in window) new ResizeObserver(function () { update(); }).observe(box);
  }

  /* ---------- product page: section links open the SpeedTab tab that now holds the section ----------
     The FoxNetSoft SpeedTab plugin (Storefront Pack) moves the description and the specifications into jQuery UI
     tabs (#speedtabs). A link to #forge-description / #forge-specs / #forge-reviews, or to anything inside a closed
     tab, would then point at an emptied or hidden section: the click selects the tab and scrolls to the tab strip. */
  function initSpeedTabLinks() {
    var tabs = $('#speedtabs');
    if (!tabs) return;
    var tabHref = { description: /^#speedtab_description$/, specs: /^#speedtab_productspecifications$/, reviews: /productreviews/i };
    function tabLink(re) { return $$(':scope > ul > li > a', tabs).filter(function (a) { return re.test(a.getAttribute('href') || ''); })[0]; }
    doc.addEventListener('click', function (e) {
      var link = e.target.closest && e.target.closest('a[href^="#"]');
      if (!link || link.closest('#speedtabs > ul')) return;
      var id = link.getAttribute('href').slice(1);
      var m = /^forge-(description|specs|reviews)$/.exec(id);
      var tab = m ? tabLink(tabHref[m[1]]) : null;
      if (!tab && id) {
        var target = doc.getElementById(id);
        var panel = target && target.closest('#speedtabs .ui-tabs-panel');
        var li = panel && $$(':scope > ul > li', tabs).filter(function (l) { return l.getAttribute('aria-controls') === panel.id; })[0];
        tab = li && $('a', li);
      }
      if (!tab) return;
      e.preventDefault();
      tab.click();
      tabs.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
    });
  }

  function init() {
    [initSticky, initToolbar, initDrawer, initMenu, initCounters, initToTop, initSteppers, initTiers, initCatBand, initCopy, initBuyBar, initStickyBuyBox, initSpeedTabLinks].forEach(function (fn) {
      try { fn(); } catch (err) { if (window.console) console.warn('Forge:', err); }
    });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})();

/* FORGE storefront appearance adapter for the installed Asyntai widget. */
(() => {
  'use strict';
  const marker='forge-asyntai-penguin-style';
  const imageUrl=new URL('/forge-assistant/penguin.png',location.origin).href;
  let timer=0, attempts=0;
  function brand(root){
    if(root.getElementById(marker))return true;
    const trigger=root.querySelector('.mccs-chat-trigger');
    const header=root.querySelector('.mccs-header-left');
    if(!trigger||!header)return false;
    const style=document.createElement('style');style.id=marker;
    style.textContent=`
      .mccs-chat-trigger{width:108px!important;height:128px!important;background:transparent!important;border:0!important;border-radius:22px!important;box-shadow:none!important;overflow:visible!important;bottom:18px!important;right:22px!important;left:auto!important;transition:transform .25s ease!important}
      .mccs-chat-trigger>svg,.mccs-chat-trigger>.mccs-trigger-custom-icon{display:none!important}
      .mccs-chat-trigger::before{content:'';position:absolute;inset:0;background:url('${imageUrl}') center/contain no-repeat;filter:drop-shadow(0 8px 7px #12303f30);pointer-events:none}
      .mccs-chat-trigger:hover{transform:translateY(-5px) rotate(-3deg)!important}
      .mccs-chat-trigger:focus-visible{outline:3px solid #23acc2!important;outline-offset:4px!important}
      .mccs-unread-badge{top:4px!important;right:0!important;background:#087e92!important;border:2px solid white!important}
      .mccs-chat-container{border:1px solid #c7e1e8!important;border-radius:24px!important;box-shadow:0 18px 70px #0d30482b!important;overflow:hidden!important;bottom:164px!important;right:22px!important;left:auto!important;max-height:calc(100dvh - 188px)!important}
      .mccs-chat-header{background:linear-gradient(120deg,#103548,#184c60)!important;border-bottom:3px solid #50ccdf!important;padding:15px 18px!important}
      .mccs-header-left{gap:10px!important}
      .forge-asyntai-avatar{width:45px!important;height:51px!important;object-fit:contain!important;flex:none;filter:drop-shadow(0 3px 3px #0003)}
      .mccs-profile-picture{display:none!important}
      .mccs-chat-header-info h2,.mccs-chat-header-info p,.mccs-ai-chip{color:#f1fcff!important}
      .mccs-chat-header .mccs-close-button{color:#fff!important;filter:brightness(0) invert(1)}
      .mccs-chat-messages{background:linear-gradient(180deg,#f5fbfd,#fff 65%)!important}
      .mccs-message.mccs-received{background:#ecf6fa!important;color:#13384b!important;border-color:#d1e7ed!important;border-radius:18px 18px 18px 5px!important}
      .mccs-message.mccs-sent{background:#123d50!important;color:white!important;border-radius:18px 18px 5px 18px!important}
      .mccs-chat-input{background:#f6fbfd!important;border-top-color:#d6eaf0!important}
      #mccs-submit-btn{background:#126c7d!important}
      .mccs-branding-footer{background:#f6fbfd!important}
      .mccs-notification-bubble,.mccs-auto-trigger-bubble,.mccs-trigger-input,.mccs-mobile-notification,.mccs-global-close-btn{display:none!important}
      @media(max-width:600px){.mccs-chat-trigger{width:78px!important;height:96px!important;bottom:12px!important;right:12px!important}.mccs-chat-container{right:10px!important;left:auto!important;bottom:120px!important;width:calc(100vw - 20px)!important;max-height:calc(100dvh - 140px)!important;border-radius:20px!important}.forge-asyntai-avatar{width:37px!important;height:44px!important}}
      @media(prefers-reduced-motion:reduce){.mccs-chat-trigger{transition:none!important}.mccs-chat-trigger:hover{transform:none!important}}
    `;
    root.appendChild(style);
    const avatar=document.createElement('img');avatar.className='forge-asyntai-avatar';avatar.src=imageUrl;avatar.alt='';avatar.width=45;avatar.height=51;header.prepend(avatar);
    const ar=document.documentElement.lang.toLowerCase().startsWith('ar');
    trigger.setAttribute('aria-label',ar?'افتح مساعد FORGE':'Open FORGE shopping assistant');
    const name=root.querySelector('#mccs-ai-name');if(name)name.textContent=ar?'مرشد FORGE':'FORGE Mountain Guide';
    const greeting=root.querySelector('[data-mccs-greeting="1"]');
    if(greeting)greeting.textContent=ar?'أهلًا! أنا مرشد FORGE 🐧 اسألني عن المعدات أو اطلب مني أضيف قطعة للسلة أو المفضّلة.':'Hi! I’m your FORGE guide 🐧 Ask me about gear or tell me what to add to your cart or wishlist.';
    return true;
  }
  function scan(){
    const hosts=[...document.querySelectorAll('[id^="asyntai-widget-host-"]')];
    const done=hosts.some(h=>h.shadowRoot&&brand(h.shadowRoot));
    if(done||attempts++>120){clearInterval(timer);timer=0;}
  }
  function start(){scan();if(!document.querySelector('[id^="asyntai-widget-host-"]')?.shadowRoot?.getElementById(marker)&&!timer){attempts=0;timer=setInterval(scan,500);}}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
  addEventListener('pagehide',()=>{clearInterval(timer);timer=0;});
  addEventListener('pageshow',start);
})();

/* Live visual shopping guide for the Asyntai chat. Product data comes from the
   public nopCommerce catalog, using the visitor's current language and currency. */
(() => {
    'use strict';
    const categories = [
        { path: '/skis-snowboards', en: 'Skis & snowboards', ar: 'التزلج والسنو بورد' },
        { path: '/boots-bindings', en: 'Boots & bindings', ar: 'الأحذية والروابط' },
        { path: '/protection-goggles', en: 'Protection & goggles', ar: 'الحماية والنظارات' },
        { path: '/clothing-accessories', en: 'Clothing & accessories', ar: 'الملابس والإكسسوارات' }
    ];
    const isArabic = value => /[\u0600-\u06ff]/.test(value || '');
    const pageArabic = document.documentElement.lang.toLowerCase().startsWith('ar');
    const localize = (ar, en, arabic) => ar ? arabic : en;
    const clean = value => String(value || '').toLowerCase().normalize('NFKD').replace(/[\u064b-\u065f]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/[٠-٩]/g, n => String(n.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, n => String(n.charCodeAt(0) - 1776));
    const types = [
        { terms: /\b(snowboards?|boards?)\b|سنو\s*بورد|سنوبورد|لوح/, match: /snowboard|board/, exclude: /boot|binding|pant|jacket|bag|glove/ },
        { terms: /\b(skis?|skiing)\b|تزلج|زلاجات|سكي/, match: /ski/, exclude: /boot|binding|pole|pant|jacket|bag|glove|sock|helmet|goggle/ },
        { terms: /\b(boots?|shoes?)\b|حذاء|احذية|بوط|جزمة/, match: /boot/ },
        { terms: /\b(bindings?)\b|روابط|مثبتات|رباط/, match: /binding/ },
        { terms: /\b(helmets?)\b|خوذ|خوده|خوذه|خودة|خوذة/, match: /helmet|protection set/ },
        { terms: /\b(goggles?|glasses)\b|نظار/, match: /goggle/ },
        { terms: /\b(gloves?|mittens?)\b|قفاز|كفوف/, match: /glove|mitten/ },
        { terms: /\b(jackets?|coats?)\b|جاكيت|معطف/, match: /jacket|coat/ },
        { terms: /\b(pants?|trousers?)\b|بنطلون|سروال/, match: /pant/ },
        { terms: /\b(poles?)\b|عصي|عصا/, match: /pole/ },
        { terms: /\b(bags?|backpacks?)\b|حقيبة|شنطة|شنط/, match: /bag|backpack/ },
        { terms: /\b(socks?)\b|جوارب|جرابات/, match: /sock/ },
        { terms: /\b(protection|pads?)\b|حماية|واقي/, match: /protection|guard|helmet|pad/ },
        { terms: /\b(beanies?|hats?)\b|قبعة|طاقية/, match: /beanie|hat/ }
    ];
    const otherTerms = [
        { terms: /\b(beginner|beginners|first time|novice)\b|مبتد|اول مرة|جديد/, match: /beginner|entry|first|basic|easy/ },
        { terms: /\b(intermediate)\b|متوسط/, match: /intermediate/ },
        { terms: /\b(advanced|expert|professional)\b|متقدم|محترف/, match: /advanced|expert|professional|performance/ },
        { terms: /\b(kids?|children|child|junior|youth)\b|اطفال|طفل|صغار|ولاد/, match: /junior|kids|youth|child/ },
        { terms: /\b(heated|warm|thermal)\b|مدف|داف|حراري/, match: /heated|warm|thermal|insulat/ },
        { terms: /\b(women|women's|ladies)\b|نسائي|نساء|بنات/, match: /women|ladies/ }
    ];
    const visualRequest = /\b(images?|photos?|pictures?|show me|recommend|suggest|compare|products?|gear|options?|kit|equipment)\b|صور|صوره|صورة|اعرض|فرج|ورج|رشح|اقترح|منتج|معدات|قارن|خيارات|تجهيز/;
    const policyRequest = /\b(shipping|delivery|return|refund|discount|coupon|payment|paypal|warranty|contact)\b|شحن|توصيل|استرجاع|استبدال|خصم|كوبون|دفع|ضمان|تواصل/;
    let catalogCache, loadedAt = 0;

    function sameStorePath(value) {
        if (!value || !String(value).trim()) return '';
        try {
            const url = new URL(value, location.href);
            if (url.origin === location.origin || (['localhost', '127.0.0.1'].includes(url.hostname) && ['localhost', '127.0.0.1'].includes(location.hostname))) {
                return url.pathname + url.search;
            }
        } catch { /* Ignore malformed URLs. */ }
        return '';
    }

    function priceValue(price) {
        const value = clean(price).replace(/\u066c/g, '').replace(/\u066b/g, '.');
        const number = value.match(/\d[\d,.]*/)?.[0];
        if (!number) return null;
        const parsed = Number(number.replace(/,/g, ''));
        return Number.isFinite(parsed) ? parsed : null;
    }

    async function catalogPage(path, category) {
        const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'text/html' } });
        if (!response.ok) throw new Error('Catalog unavailable');
        const page = new DOMParser().parseFromString(await response.text(), 'text/html');
        const products = Array.from(page.querySelectorAll('.product-item[data-productid]')).map(item => {
            const title = item.querySelector('.product-title a');
            const image = item.querySelector('.picture img');
            const price = item.querySelector('.actual-price')?.textContent.trim();
            const url = sameStorePath(title?.getAttribute('href'));
            const imagePath = sameStorePath(image?.getAttribute('src'));
            return title && price && url && imagePath && {
                id: item.dataset.productid, name: title.textContent.trim(), url, image: imagePath, price,
                amount: priceValue(price), category: category.path,
                description: item.querySelector('.description')?.textContent.trim() || '',
                stock: item.querySelector('.forge-stock')?.textContent.trim() || '',
                out: !!item.querySelector('.forge-stock--out')
            };
        }).filter(Boolean);
        const next = sameStorePath(page.querySelector('.pager .next-page a')?.getAttribute('href'));
        return { products, next };
    }

    async function readCategory(category) {
        let path = category.path;
        const seen = new Set(), products = [];
        while (path && !seen.has(path) && seen.size < 12) {
            seen.add(path);
            const result = await catalogPage(path, category);
            products.push(...result.products);
            path = result.next;
        }
        return products;
    }

    function catalog() {
        if (!catalogCache || Date.now() - loadedAt > 300000) {
            loadedAt = Date.now();
            catalogCache = Promise.allSettled(categories.map(readCategory)).then(results => {
                const byId = new Map();
                results.filter(result => result.status === 'fulfilled').flatMap(result => result.value).forEach(product => byId.set(product.id, product));
                if (!byId.size) throw new Error('No catalog products');
                return Array.from(byId.values());
            }).catch(error => { catalogCache = null; throw error; });
        }
        return catalogCache;
    }

    function budgetFrom(query) {
        const value = query.match(/(?:under|below|up to|max(?:imum)?|budget(?: of)?|less than|تحت|اقل من|بحدود|ميزاني(?:ة|تي)|حدود|لغاية|ما يزيد عن)\s*[:=]?\s*(?:jod|usd|\$|د\.ا\.)?\s*(\d+(?:[.,٫]\d+)?)/i);
        return value ? Number(value[1].replace(/[,٫]/, '.')) : null;
    }

    function selectProducts(products, question, answer, previous) {
        const original = clean(question), reply = clean(answer);
        const nameText = value => clean(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
        const replyNames = nameText(reply), questionNames = nameText(original);
        const initialTypes = types.filter(type => type.terms.test(original));
        const followUp = visualRequest.test(original) || budgetFrom(original) !== null || /\b(cheapest|cheaper|more|other|these|them)\b|ارخص|اخرى|غيرهم|كمان|هدول/.test(original);
        const context = !initialTypes.length && followUp ? clean(previous) : '';
        const query = `${context} ${original}`;
        const exact = products.filter(product => {
            const name = nameText(product.name);
            return name.length > 5 && (replyNames.includes(name) || questionNames.includes(name));
        });
        if (policyRequest.test(original) && !initialTypes.length && !exact.length) return [];
        if (!initialTypes.length && !followUp && !exact.length) return [];
        let requestedTypes = types.filter(type => type.terms.test(query));
        const wantsSnowboard = types[0].terms.test(query), wantsSki = types[1].terms.test(query);
        // "ski boots" names a boot, while "ski and snowboard" names both rides.
        if (requestedTypes.some(type => !type.exclude)) requestedTypes = requestedTypes.filter(type => !type.exclude);
        const preferences = otherTerms.filter(term => term.terms.test(query));
        const maximum = budgetFrom(original) ?? budgetFrom(context);
        const cheap = /\b(cheap|cheapest|lowest|affordable|cheaper)\b|ارخص|رخيص|اقتصادي/.test(query);
        const explicitCurrency = /\b(?:usd|dollars?)\b|دولار|\$/.test(query) ? 'USD' : /\bjod\b|دينار|د\.ا/.test(query) ? 'JOD' : '';
        const currencyMatches = !explicitCurrency || products.some(product => explicitCurrency === 'USD' ? /\$|USD/i.test(product.price) : /JOD|د\.\s*[أا]/i.test(product.price));
        if (maximum !== null && !currencyMatches) return [];
        let ranked = products.filter(p => !p.out && (maximum === null || p.amount !== null && p.amount <= maximum)).map(product => {
            const name = clean(product.name), details = `${name} ${clean(product.description)}`;
            if (requestedTypes.some(type => /boot|binding/.test(type.match.source))) {
                if (wantsSki && !wantsSnowboard && /snowboard/.test(name)) return null;
                if (wantsSnowboard && !wantsSki && /\bski\b/.test(name)) return null;
            }
            const matchingTypes = requestedTypes.filter(type => type.match.test(name) && !type.exclude?.test(name));
            const named = exact.includes(product);
            if (requestedTypes.length && !matchingTypes.length && !named) return null;
            if (preferences.some(term => /junior|women/.test(term.match.source)) && !preferences.filter(term => /junior|women/.test(term.match.source)).every(term => term.match.test(details)) && !named) return null;
            const score = (named ? 100 : 0) + matchingTypes.length * 20 + preferences.filter(term => term.match.test(details)).length * 7;
            return { product, score };
        }).filter(Boolean);
        if (!requestedTypes.length && exact.length) ranked = ranked.filter(item => exact.includes(item.product));
        if (!requestedTypes.length && !exact.length && !preferences.length && !visualRequest.test(original)) return [];
        ranked.sort((a, b) => cheap ? (a.product.amount ?? Infinity) - (b.product.amount ?? Infinity) || b.score - a.score : b.score - a.score || (a.product.amount ?? Infinity) - (b.product.amount ?? Infinity));
        return ranked.slice(0, 4).map(item => item.product);
    }

    function element(tag, className, value) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (value) node.textContent = value;
        return node;
    }

    function imageOf(product) {
        const image = element('img', 'forge-visual-photo');
        image.src = product.image; image.alt = product.name; image.loading = 'lazy'; image.decoding = 'async';
        return image;
    }

    function productLink(product, ar) {
        const link = element('a', 'forge-visual-link', localize(ar, 'View product ↗', 'عرض المنتج ↗'));
        link.href = product.url;
        return link;
    }

    let shopping;

    function gallery(products, ar, heading) {
        shopping?.remember(products);
        const section = element('section', 'forge-visual-results');
        section.dir = ar ? 'rtl' : 'ltr';
        section.setAttribute('aria-label', heading);
        section.append(element('strong', 'forge-visual-title', heading), element('small', 'forge-visual-subtitle', localize(ar, 'Current store prices & photos · Select two products to compare', 'صور وأسعار المتجر الحالية · اختر منتجين للمقارنة')));
        const grid = element('div', 'forge-visual-grid'), chosen = new Map(), controls = new Map();
        const comparison = element('div', 'forge-visual-comparison');
        const status = element('p', 'forge-visual-status'); status.setAttribute('aria-live', 'polite');
        function updateCompare() {
            comparison.replaceChildren();
            for (const [id, checkbox] of controls) checkbox.disabled = chosen.size === 2 && !chosen.has(id);
            if (chosen.size !== 2) {
                status.textContent = chosen.size ? localize(ar, 'Choose one more product.', 'اختار منتج ثاني.') : '';
                return;
            }
            status.textContent = localize(ar, 'Side-by-side comparison', 'مقارنة جنباً إلى جنب');
            const row = element('div', 'forge-visual-grid');
            for (const product of chosen.values()) {
                const detail = element('article', 'forge-visual-detail');
                detail.append(imageOf(product), element('b', '', product.name), element('strong', 'forge-visual-price', product.price), element('p', '', product.description || localize(ar, 'See product details.', 'راجع تفاصيل المنتج.')));
                if (product.stock) detail.append(element('small', '', product.stock));
                detail.append(productLink(product, ar)); row.append(detail);
            }
            comparison.append(row);
        }
        for (const product of products) {
            const card = element('article', 'forge-visual-card');
            const picture = element('a', 'forge-visual-picture'); picture.href = product.url; picture.append(imageOf(product));
            const title = element('a', 'forge-visual-name', product.name); title.href = product.url; title.dir = 'auto';
            const label = element('label', 'forge-visual-check');
            const checkbox = element('input'); checkbox.type = 'checkbox'; checkbox.setAttribute('aria-label', `${localize(ar, 'Compare', 'قارن')} ${product.name}`);
            checkbox.addEventListener('change', () => { if (checkbox.checked) chosen.set(product.id, product); else chosen.delete(product.id); updateCompare(); });
            controls.set(product.id, checkbox);
            label.append(checkbox, document.createTextNode(localize(ar, 'Compare', 'قارن')));
            card.append(picture, title, element('b', 'forge-visual-price', product.price), productLink(product, ar), label);
            if (shopping) card.append(shopping.buttons(product, ar));
            grid.append(card);
        }
        section.append(grid, status, comparison);
        return section;
    }

    function finder(form, messages) {
        const bar = element('div', 'forge-visual-toolbar');
        const open = element('button', 'forge-visual-open', localize(pageArabic, '✦ Find my gear', '✦ اختار تجهيزتي'));
        open.type = 'button'; open.setAttribute('aria-expanded', 'false');
        const panel = element('form', 'forge-visual-finder'); panel.hidden = true; panel.dir = pageArabic ? 'rtl' : 'ltr';
        const activity = element('select'), level = element('select'), budget = element('input');
        for (const choice of categories) { const option = element('option', '', pageArabic ? choice.ar : choice.en); option.value = choice.path; activity.append(option); }
        for (const [value, name, arabic] of [['any', 'Any level', 'أي مستوى'], ['beginner', 'Beginner', 'مبتدئ'], ['intermediate', 'Intermediate', 'متوسط'], ['advanced', 'Advanced', 'متقدم']]) { const option = element('option', '', localize(pageArabic, name, arabic)); option.value = value; level.append(option); }
        budget.type = 'number'; budget.min = '0'; budget.step = '0.01'; budget.placeholder = localize(pageArabic, 'Optional', 'اختياري');
        function field(text, node) { const label = element('label', 'forge-visual-field', text); label.append(node); return label; }
        const find = element('button', 'forge-visual-find', localize(pageArabic, 'Show matching products', 'اعرض المنتجات المناسبة')); find.type = 'submit';
        panel.append(field(localize(pageArabic, 'Collection', 'الفئة'), activity), field(localize(pageArabic, 'Experience', 'المستوى'), level), field(localize(pageArabic, 'Max price (display currency)', 'أعلى سعر (عملة العرض)'), budget), find);
        open.addEventListener('click', () => { panel.hidden = !panel.hidden; open.setAttribute('aria-expanded', String(!panel.hidden)); });
        panel.addEventListener('submit', async event => {
            event.preventDefault(); find.disabled = true;
            const status = element('p', 'forge-visual-results', localize(pageArabic, 'Finding gear…', 'جاري اختيار المعدات…')); messages.append(status); messages.scrollTop = messages.scrollHeight;
            try {
                const limit = budget.value === '' ? null : Number(budget.value);
                const results = (await catalog()).filter(p => p.category === activity.value && !p.out && (limit === null || p.amount !== null && p.amount <= limit) && (level.value === 'any' || clean(p.description).includes(level.value)));
                results.sort((a,b) => (a.amount ?? Infinity) - (b.amount ?? Infinity));
                if (results.length) status.replaceWith(gallery(results.slice(0, 6), pageArabic, localize(pageArabic, 'Your gear matches', 'معدات تناسب اختياراتك')));
                else status.textContent = localize(pageArabic, 'No matches. Try a higher budget or another level.', 'ما في نتائج مطابقة. جرّب ميزانية أعلى أو مستوى آخر.');
                panel.hidden = true; open.setAttribute('aria-expanded', 'false');
            } catch { status.textContent = localize(pageArabic, 'Could not load the catalog. Try again.', 'تعذر تحميل المنتجات. جرّب مرة ثانية.'); }
            finally { find.disabled = false; messages.scrollTop = messages.scrollHeight; }
        });
        bar.append(open); form.before(bar, panel);
    }

    function attach(root) {
        const messages = root.querySelector('.mccs-chat-messages');
        const form = root.querySelector('#mccs-chat-form');
        if (!messages || !form || root.getElementById('forge-visual-style')) return false;
        const style = element('style'); style.id = 'forge-visual-style';
        style.textContent = `
            .forge-visual-toolbar{padding:6px 16px;background:#f3f9fc;border-top:1px solid #d6e8ee}
            .forge-visual-open,.forge-visual-find{font:inherit;font-size:12px;font-weight:700;color:#0d5366;background:#e4f5f9;border:1px solid #abdce6;border-radius:20px;padding:7px 12px;cursor:pointer}
            .forge-visual-open:hover,.forge-visual-find:hover{background:#bceef4}
            .forge-visual-finder{padding:12px 16px;background:#f3f9fc;display:grid;grid-template-columns:1fr 1fr;gap:8px;color:#12394a}
            .forge-visual-finder[hidden]{display:none!important}.forge-visual-field{font-size:11px;font-weight:700;display:flex;flex-direction:column;gap:4px;min-width:0}
            .forge-visual-field input,.forge-visual-field select{width:100%;min-width:0;box-sizing:border-box;padding:7px;background:white;border:1px solid #b8d7e0;border-radius:7px;color:#12394a;font:inherit}
            .forge-visual-find{align-self:end;border-radius:8px;background:#125b70;color:white}.forge-visual-find:disabled{opacity:.6}
            .forge-visual-results{align-self:stretch;min-width:0;margin:0 0 4px;padding:12px;background:#eff8fa;color:#12394a;border:1px solid #cde4ea;border-radius:15px;box-sizing:border-box;font-size:13px;line-height:1.45}
            .forge-visual-title{font-size:14px;font-weight:750;display:block;margin-bottom:2px}.forge-visual-subtitle{display:block;color:#4a6977;font-size:11px;margin-bottom:9px}
            .forge-visual-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
            .forge-visual-card,.forge-visual-detail{min-width:0;display:flex;flex-direction:column;gap:5px;background:white;border:1px solid #d9e7eb;border-radius:12px;padding:8px;box-sizing:border-box;text-align:start;overflow:hidden}
            .forge-visual-picture{display:block}.forge-visual-photo{display:block;width:100%;height:100px;object-fit:contain;background:#f7fafc;border-radius:8px}
            .forge-visual-name{font-size:12px;font-weight:750;line-height:1.3;color:#12394a;text-decoration:none;overflow-wrap:anywhere;min-height:2.6em}
            .forge-visual-price{font-size:13px;color:#086d80;unicode-bidi:plaintext}.forge-visual-link{font-size:11px;display:block;text-align:center;background:#113f52;color:white!important;padding:6px;border-radius:7px;text-decoration:none!important;margin-top:auto}
            .forge-visual-check{display:flex;align-items:center;gap:5px;font-size:11px;cursor:pointer;color:#36576a}.forge-visual-check input{accent-color:#08768e;width:15px;height:15px;margin:0}
            .forge-visual-status{font-size:12px;font-weight:700;margin:6px 0 0}.forge-visual-status:empty{display:none}.forge-visual-comparison:not(:empty){margin-top:7px}.forge-visual-detail p{font-size:11px;line-height:1.4;margin:0}.forge-visual-detail b{font-size:12px}
            .forge-visual-card a:focus-visible,.forge-visual-open:focus-visible,.forge-visual-find:focus-visible{outline:2px solid #00a3b7;outline-offset:2px}
            @media(max-width:340px){.forge-visual-grid{grid-template-columns:1fr}.forge-visual-finder{grid-template-columns:1fr}}
        `;
        root.append(style); finder(form, messages);
        shopping = typeof createForgeChatShopping === 'function' ? createForgeChatShopping({
            root, form, messages, catalog, pageArabic,
            suggest: (products, question) => selectProducts(products, question, '', ''),
        }) : null;
        const completed = new WeakSet(); let timer;
        function scan() {
            const list = Array.from(messages.querySelectorAll('.mccs-message'));
            let lastQuestion = '', previousQuestion = '';
            for (const message of list) {
                if (message.hasAttribute('data-forge-shop')) continue;
                if (message.classList.contains('mccs-sent')) {
                    previousQuestion = lastQuestion; lastQuestion = message.textContent.trim(); continue;
                }
                if (!lastQuestion || !message.classList.contains('mccs-received') || message.matches('[data-mccs-greeting],.mccs-loading,.mccs-streaming') || completed.has(message)) continue;
                const answer = message.textContent.trim();
                if (!answer || message.querySelector('.mccs-product-card img') || message.querySelector('.mccs-order-card')) continue;
                const question = lastQuestion, previous = previousQuestion;
                const query = clean(question);
                if (!visualRequest.test(query) && budgetFrom(query) === null && !/\b(cheapest|cheaper|more|other|these|them)\b|ارخص|اخرى|غيرهم|كمان|هدول/.test(query) && !types.some(type => type.terms.test(query)) && !otherTerms.some(term => term.terms.test(query))) continue;
                completed.add(message);
                catalog().then(products => {
                    if (!message.isConnected || message.querySelector('.mccs-product-card img')) return;
                    const matches = selectProducts(products, question, message.textContent || answer, previous);
                    if (!matches.length) return;
                    const ar = isArabic(question);
                    message.after(gallery(matches, ar, localize(ar, 'Explore matching FORGE products', 'تصفّح المنتجات المناسبة من FORGE')));
                    if (message === Array.from(messages.querySelectorAll('.mccs-message')).at(-1)) messages.scrollTop = messages.scrollHeight;
                }).catch(() => completed.delete(message));
            }
        }
        const observer = new MutationObserver(mutations => {
            if (!mutations.some(mutation => mutation.target === messages || mutation.target.parentElement?.closest('.mccs-message'))) return;
            clearTimeout(timer); timer = setTimeout(scan, 700);
        });
        observer.observe(messages, { childList: true, subtree: true, characterData: true });
        scan();
        return true;
    }

    let tries = 0;
    const timer = setInterval(() => {
        const hosts = document.querySelectorAll('[id^="asyntai-widget-host-"]');
        for (const host of hosts) if (host.shadowRoot && attach(host.shadowRoot)) { clearInterval(timer); return; }
        if (++tries > 180) clearInterval(timer);
    }, 500);
})();
