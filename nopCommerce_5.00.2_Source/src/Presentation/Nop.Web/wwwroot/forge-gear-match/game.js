(() => {
  'use strict';
  const game = document.getElementById('forge-gear-match');
  if (!game) return;
  const find = selector => game.querySelector(selector);
  const board = find('#gm-board'), intro = find('#gm-start-panel'), result = find('#gm-results');
  const products = JSON.parse(game.dataset.products);
  const scoreKey = `forge-gear-match-best:${products.map(product => product.id).join('.')}`;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const mountain = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="m2 40 17-30 9 16 5-8 13 22Z" fill="#4fd1e8"/><path d="m19 10 6 11-4-2-4 4Z" fill="#fff" opacity=".86"/></svg>';
  const text = {
    en: {
      intro: 'Find the matching pairs and discover the gear.', restart: 'Restart', sound: 'Sound',
      moves: 'Moves', time: 'Time', pairs: 'Pairs', best: 'Best',
      ready: 'Ready to gear up?', count: (cards, pairs) => `${cards} cards, ${pairs} pairs of FORGE gear.`,
      step1: 'Memorize the cards during a quick two-second preview.', step2: 'Flip two cards to find a matching pair.',
      step3: 'Match every pair in the fewest moves to earn three stars.', start: 'Start game',
      won: 'You nailed it!', record: 'New personal best!', reward: '10% off with this code, subject to store terms.',
      products: 'Explore the gear you matched', copy: 'Copy code', copied: 'Code copied.',
      copyManual: 'Code selected. Copy it from the screen.',
      shop: 'Shop all gear', again: 'Play again', close: 'Close',
      memorize: 'Memorize the cards…', pick: 'Pick a card', second: 'Now pick a second card',
      match: 'It’s a match!', miss: 'Try another pair', streak: 'pairs in a row!',
      hidden: 'Hidden card', open: 'Card', board: 'Game cards', progress: 'Matched pairs',
      stars: count => `${count} out of 3 stars`, nextLang: 'العربية', langLabel: 'تغيير اللغة إلى العربية',
    },
    ar: {
      intro: 'طابقي الأزواج وتعرّفي على معدات FORGE.', restart: 'إعادة', sound: 'الصوت',
      moves: 'الحركات', time: 'الوقت', pairs: 'الأزواج', best: 'الأفضل',
      ready: 'جاهزة للتحدّي؟', count: (cards, pairs) => `${cards} بطاقة، ${pairs} أزواج من معدات FORGE.`,
      step1: 'احفظي أماكن البطاقات خلال ثانيتين.', step2: 'اقلبي بطاقتين لتلاقي زوج متطابق.',
      step3: 'طابقي كل الأزواج بأقل عدد حركات لتحصلي على ثلاث نجوم.', start: 'ابدئي اللعب',
      won: 'برافو عليك!', record: 'رقم قياسي جديد!', reward: 'خصم ١٠٪ بالكود حسب شروط المتجر.',
      products: 'تصفّحي المعدات اللي طابقتيها', copy: 'انسخي الكود', copied: 'تم نسخ الكود.',
      copyManual: 'الكود محدّد. انسخيه من الشاشة.',
      shop: 'تسوّقي كل المعدات', again: 'العبي مرة ثانية', close: 'إغلاق',
      memorize: 'احفظي أماكن البطاقات…', pick: 'اختاري بطاقة', second: 'هلأ اختاري البطاقة الثانية',
      match: 'متطابقين!', miss: 'جرّبي زوج ثاني', streak: 'أزواج متتالية!',
      hidden: 'بطاقة مخفية', open: 'بطاقة', board: 'بطاقات اللعبة', progress: 'الأزواج المتطابقة',
      stars: count => `${count} من ٣ نجوم`, nextLang: 'English', langLabel: 'Switch to English',
    },
  };

  function read(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  function store(key, value) {
    try { localStorage.setItem(key, value); } catch { /* The game still works with storage disabled. */ }
  }

  function readScore() {
    try { return JSON.parse(read(scoreKey)); } catch { return null; }
  }

  let lang = read('forge-gm-lang');
  if (lang !== 'ar' && lang !== 'en') lang = game.lang === 'ar' ? 'ar' : 'en';
  let sound = read('forge-gm-sound') !== 'off';
  const t = key => text[lang][key];
  const name = product => product[lang];
  const count = products.length;
  const timers = new Set();
  let cards = [], first, busy = true, moves = 0, matched = 0, streak = 0;
  let started = 0, timer, animation, audio, notice = [];
  let score = readScore(), lastResult;

  function schedule(callback, delay) {
    const id = setTimeout(() => {
      timers.delete(id);
      callback();
    }, delay);
    timers.add(id);
  }

  function el(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value != null) node.textContent = value;
    return node;
  }

  function photo(product) {
    if (!product.image) return el('span', 'gm-photo-fallback', name(product));
    const img = el('img');
    img.src = product.image;
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    img.addEventListener('error', () => img.replaceWith(el('span', 'gm-photo-fallback', name(product))), { once: true });
    return img;
  }

  function shuffle(deck) {
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  function label(card) {
    const label = card.open ? `${t('open')}: ${name(card.product)}` : `${t('hidden')} ${card.number}`;
    card.button.setAttribute('aria-label', label + (card.matched ? ' ✓' : ''));
    card.button.setAttribute('aria-pressed', String(card.open));
  }

  function flip(card, open) {
    card.open = open;
    label(card);
  }

  function makeBoard() {
    cards = shuffle(products.flatMap(product => [product, product])).map((product, index) => {
      const button = el('button', 'gm-card');
      button.type = 'button';
      const inner = el('span', 'gm-inner');
      const back = el('span', 'gm-face gm-back');
      back.innerHTML = mountain;
      const front = el('span', 'gm-face gm-front');
      front.append(photo(product));
      inner.setAttribute('aria-hidden', 'true');
      inner.append(back, front);
      button.append(inner);
      const card = { product, button, number: index + 1, open: false, matched: false };
      label(card);
      button.addEventListener('click', () => turn(card));
      return card;
    });
    board.replaceChildren(...cards.map(card => card.button));
  }

  function status(key, tone = '', detail) {
    notice = [key, tone, detail];
    const message = find('#gm-status');
    message.textContent = key ? [t(key), detail?.()].filter(Boolean).join(' ') : '';
    message.dataset.tone = tone;
  }

  function tone(frequency, duration = .12, offset = 0) {
    if (!sound) return;
    try {
      audio ||= new AudioContext();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
      const oscillator = audio.createOscillator(), gain = audio.createGain();
      const start = audio.currentTime + offset;
      oscillator.frequency.value = frequency;
      oscillator.type = 'triangle';
      gain.gain.setValueAtTime(.06, start);
      gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + duration);
    } catch { /* Sound is optional. */ }
  }

  const time = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const elapsed = () => started ? Math.floor((performance.now() - started) / 1000) : 0;

  function turn(card) {
    if (busy || card.open || card.matched) return;
    if (!started) {
      started = performance.now();
      timer = setInterval(() => { find('#gm-time').textContent = time(elapsed()); }, 250);
    }
    tone(520, .085);
    flip(card, true);
    if (!first) {
      first = card;
      status('second');
      return;
    }
    const previous = first;
    first = null;
    busy = true;
    find('#gm-moves').textContent = ++moves;
    if (previous.product.id === card.product.id) {
      schedule(() => {
        for (const item of [previous, card]) {
          item.matched = true;
          item.button.dataset.matched = '';
          item.button.setAttribute('aria-disabled', 'true');
          label(item);
        }
        tone(660);
        tone(880, .17, .08);
        streak++;
        find('#gm-pairs').textContent = `${++matched}/${count}`;
        find('#gm-progress').value = matched;
        status(streak > 1 ? 'streak' : 'match', 'good', () => streak > 1 ? `×${streak}` : name(card.product));
        if (matched === count) finish();
        else busy = false;
      }, reduced.matches ? 120 : 440);
    } else {
      streak = 0;
      tone(220, .19);
      status('miss', 'bad');
      schedule(() => {
        flip(previous, false);
        flip(card, false);
        busy = false;
        status('pick');
      }, 950);
    }
  }

  function start() {
    timers.forEach(clearTimeout);
    timers.clear();
    clearInterval(timer);
    cancelAnimationFrame(animation);
    if (result.open) result.close();
    first = null;
    moves = matched = streak = started = 0;
    busy = true;
    intro.hidden = true;
    board.inert = true;
    find('#gm-restart').disabled = false;
    find('#gm-pairs').textContent = `0/${count}`;
    find('#gm-moves').textContent = '0';
    find('#gm-time').textContent = '0:00';
    find('#gm-progress').value = 0;
    makeBoard();
    tone(420, .08);
    status('memorize');
    cards.forEach(card => flip(card, true));
    schedule(() => {
      cards.forEach(card => flip(card, false));
      schedule(() => {
        board.inert = false;
        busy = false;
        status('pick');
        if (game.contains(document.activeElement) || document.activeElement === document.body)
          cards[0].button.focus({ preventScroll: true });
      }, reduced.matches ? 0 : 450);
    }, 2000);
  }

  function showResult() {
    const { seconds, stars } = lastResult;
    const starText = find('#gm-stars');
    starText.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    starText.setAttribute('aria-label', text[lang].stars(stars));
    find('#gm-result-stats').textContent = `${t('moves')} ${moves} · ${t('time')} ${time(seconds)} · ${t('best')} ${score.moves}`;
    const grid = find('#gm-products');
    grid.replaceChildren(...products.map(product => {
      const link = el('a');
      link.href = product.url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.append(photo(product), el('strong', '', name(product)));
      if (product.price) link.append(el('small', '', product.price));
      return link;
    }));
  }

  function finish() {
    clearInterval(timer);
    const seconds = elapsed();
    const isBest = !score || moves < score.moves || (moves === score.moves && seconds < score.time);
    if (isBest) {
      score = { moves, time: seconds };
      store(scoreKey, JSON.stringify(score));
    }
    const stars = moves <= Math.floor(count * 1.4) ? 3 : moves <= count * 2 ? 2 : 1;
    lastResult = { seconds, stars };
    find('#gm-best').textContent = score.moves;
    find('#gm-time').textContent = time(seconds);
    find('#gm-record').hidden = !isBest;
    find('#gm-reward').hidden = !game.dataset.coupon || stars < 2;
    showResult();
    result.showModal();
    find('#gm-again').focus();
    [523,659,784,1047].forEach((note, index) => tone(note, .22, index * .12));
    celebrate();
  }

  function celebrate() {
    if (reduced.matches) return;
    const canvas = find('#gm-confetti'), ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = result.clientWidth;
    canvas.height = result.clientHeight;
    const colors = ['#4fd1e8','#ffffff','#6ff1be','#ffdc78'];
    const pieces = Array.from({ length: 62 }, (_, index) => ({
      x: Math.random() * canvas.width, y: -Math.random() * canvas.height * .6,
      speed: 2 + Math.random() * 4, size: 3 + Math.random() * 5, color: colors[index % colors.length],
    }));
    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!result.open || pieces.every(piece => piece.y >= canvas.height)) return;
      for (const piece of pieces) {
        piece.y += piece.speed;
        ctx.fillStyle = piece.color;
        ctx.fillRect(piece.x + 9 * Math.sin(piece.y / 38), piece.y, piece.size, piece.size * .58);
      }
      animation = requestAnimationFrame(draw);
    }
    draw();
  }

  function applyLanguage() {
    game.lang = lang;
    game.dir = lang === 'ar' ? 'rtl' : 'ltr';
    result.dir = game.dir;
    for (const node of game.querySelectorAll('[data-text]')) node.textContent = t(node.dataset.text);
    find('#gm-count').textContent = text[lang].count(count * 2, count);
    find('#gm-language').textContent = t('nextLang');
    find('#gm-language').setAttribute('aria-label', t('langLabel'));
    board.setAttribute('aria-label', t('board'));
    find('#gm-progress').setAttribute('aria-label', t('progress'));
    cards.forEach(label);
    if (notice.length) status(...notice);
    if (result.open && lastResult) showResult();
  }

  find('#gm-language').addEventListener('click', () => {
    lang = lang === 'ar' ? 'en' : 'ar';
    store('forge-gm-lang', lang);
    applyLanguage();
  });
  function soundState() {
    find('#gm-sound').setAttribute('aria-pressed', String(sound));
  }
  find('#gm-sound').addEventListener('click', () => {
    sound = !sound;
    store('forge-gm-sound', sound ? 'on' : 'off');
    soundState();
    tone(520, .08);
  });
  for (const id of ['#gm-start','#gm-restart','#gm-again']) find(id).addEventListener('click', start);
  find('#gm-close').addEventListener('click', () => result.close());
  result.addEventListener('close', () => {
    cancelAnimationFrame(animation);
    find('#gm-restart').focus({ preventScroll: true });
  });
  find('#gm-copy').addEventListener('click', async () => {
    let message = t('copied');
    try {
      await navigator.clipboard.writeText(game.dataset.coupon);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(find('#gm-reward code'));
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      message = t('copyManual');
    }
    find('#gm-copy-status').textContent = message;
    find('#gm-copy').textContent = message;
    schedule(() => { find('#gm-copy').textContent = t('copy'); }, 1600);
  });

  makeBoard();
  applyLanguage();
  soundState();
  find('#gm-best').textContent = score?.moves ?? '–';
})();
