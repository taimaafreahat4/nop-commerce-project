(() => {
  'use strict';

  const home = document.querySelector('.home-page');
  const mascot = document.querySelector('#forge-ski-penguin');
  const footer = document.querySelector('.forge-footer-v2');
  if (!home || !mascot || !footer) return;

  const hero = home.querySelector('.forge-film');
  const sections = ['#forge-categories', '.forge-home-products', '.forge-home-guide', '.forge-home-help', '.forge-journal']
    .map(selector => home.querySelector(selector)).filter(Boolean);
  if (!hero || !sections.length) return;

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const isArabic = document.documentElement.lang.startsWith('ar');
  const captions = {
    grumpy: isArabic ? 'وين راح الثلج؟!' : 'Who took the snow?!',
    clap: isArabic ? 'يا سلام! رجع الثلج!' : 'The snow is back!',
  };
  const canvas = document.createElement('canvas');
  canvas.id = 'forge-snow-run';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.hidden = true;
  mascot.before(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const runway = document.createElement('div');
  runway.className = 'forge-ski-runway';
  runway.setAttribute('aria-hidden', 'true');
  footer.append(runway);

  const assets = new URL('.', home.querySelector('.forge-home-help img')?.src ||
    new URL('/forge-assistant/', location.href));
  const sprite = document.createElement('div');
  sprite.className = 'forge-ski-sprite';
  const caption = document.createElement('span');
  caption.className = 'ski-penguin-caption';
  const poses = ['ride', 'sulk', 'clap-open', 'clap-closed'];
  for (const pose of poses) {
    const image = new Image();
    image.className = 'forge-ski-pose';
    image.dataset.pose = pose;
    image.alt = '';
    image.draggable = false;
    image.decoding = 'async';
    image.src = new URL(`snow-run-${pose}.webp`, assets);
    sprite.append(image);
  }
  mascot.replaceChildren(sprite, caption);

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = t => t * t * (3 - 2 * t);
  const fract = value => value - Math.floor(value);
  const noise = seed => fract(Math.sin(seed * 73.841 + 5.31) * 43758.5453);
  const documentBox = element => {
    const bounds = element.getBoundingClientRect();
    return { top: bounds.top + scrollY, bottom: bounds.bottom + scrollY, left: bounds.left, right: bounds.right };
  };

  let route, samples, footerBox, width, height, size, maxScroll, finishAt;
  let frame = 0, resizeFrame = 0, lastTime = 0;
  let travel = scrollY, previous = scrollY;
  let finishTime = null;
  let displayedScene = '';
  let direction = 1;
  let scrollDirection = 1;

  function routePosition(scroll) {
    let index = 1;
    while (index < route.length - 1 && route[index].s < scroll) index++;
    const a = route[index - 1], b = route[index];
    const t = clamp((scroll - a.s) / (b.s - a.s || 1), 0, 1);
    return { x: mix(a.x, b.x, ease(t)), y: mix(a.y, b.y, t), dx: b.x - a.x, turn: Math.sin(t * Math.PI) };
  }

  function measure() {
    resizeFrame = 0;
    width = document.documentElement.clientWidth;
    height = innerHeight;
    if (width < 1 || height < 1) return;
    size = width < 600 ? 96 : width < 1100 ? 130 : 163;
    maxScroll = Math.max(1, document.documentElement.scrollHeight - height);
    footerBox = documentBox(footer);
    const heroBox = documentBox(hero);
    const left = size * .39 + 5;
    const right = width - left;
    const lead = Math.min(height * .64, 580);
    const startY = heroBox.bottom + 10;
    const startAt = Math.max(0, startY - lead);
    finishAt = Math.max(startAt + 1, maxScroll - 12);
    const runwayBox = documentBox(runway);
    const landingY = runwayBox.top + (runwayBox.bottom - runwayBox.top) * .68;
    const landingX = clamp(width * .68, left, right);
    route = [{ s: startAt, x: right, y: startY }];

    for (const [index, section] of sections.entries()) {
      const { top, bottom } = documentBox(section);
      const edge = (index % 2 === 1 || section.matches('.forge-journal')) ? right : left;
      const last = route.at(-1);
      if (last.x !== edge && top - last.y > 80) {
        const corner = top - 52;
        route.push({ s: Math.max(last.s + 12, corner - lead - 42), x: last.x, y: corner });
      }
      const s = Math.max(route.at(-1).s + (last.x === edge ? 16 : 45), top - lead);
      route.push({ s, x: edge, y: Math.max(last.y + 4, top - 11) });
      route.push({ s: Math.max(s + 38, bottom - lead), x: edge, y: bottom + 9 });
    }

    // Use the footer edge to stay clear of its main navigation, then turn into the skating area.
    const last = route.at(-1);
    const outerEdge = width - Math.max(20, size * .20);
    if (footerBox.top - last.y > 12)
      route.push({ s: last.s + 34, x: outerEdge, y: footerBox.top - 8 });
    route.push({
      s: Math.max(route.at(-1).s + 30, finishAt - 68),
      x: outerEdge,
      y: Math.max(route.at(-1).y + 6, runwayBox.top + 16),
    });
    const beforeFooter = route.at(-1).s;
    if (beforeFooter >= finishAt - 48) {
      const factor = Math.max(.01, (finishAt - startAt - 35) / (beforeFooter - startAt || 1));
      for (const point of route) point.s = startAt + (point.s - startAt) * factor;
    }
    route.push({ s: finishAt, x: landingX, y: Math.max(landingY, route.at(-1).y + 10) });

    const dpr = Math.min(devicePixelRatio || 1, 1.75);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    mascot.style.width = `${size}px`;

    samples = [];
    for (let index = 1; index < route.length; index++) {
      const a = route[index - 1], b = route[index];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 9));
      for (let step = 0; step < steps; step++) {
        const s = mix(a.s, b.s, step / steps);
        samples.push({ s, ...routePosition(s) });
      }
    }
    samples.push(route.at(-1));
    schedule();
  }

  function stroke(points, offset, color, weight) {
    ctx.beginPath();
    const distance = point => offset === 0 ? 0 : offset * (.9 + .1 * Math.sin(point.y * .04));
    points.forEach((point, index) => {
      const before = points[Math.max(0, index - 1)];
      const after = points[Math.min(points.length - 1, index + 1)];
      const dx = after.x - before.x, dy = after.y - before.y;
      const length = Math.hypot(dx, dy) || 1;
      const x = point.x - dy / length * distance(point);
      const y = point.y + dx / length * distance(point) - scrollY;
      if (index) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = weight;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  function snowTrack(position) {
    const top = scrollY - 30, bottom = scrollY + height + 30;
    const inView = point => point.y >= top && point.y <= bottom;
    const points = samples.filter(point => (point.s - position) * scrollDirection > 0 && inView(point));
    const skis = { s: position, ...routePosition(position) };
    if (inView(skis)) {
      if (scrollDirection > 0) points.unshift(skis);
      else points.push(skis);
    }
    if (points.length < 2) return;
    const radius = width < 600 ? 7 : 10;
    stroke(points, 0, 'rgba(37,119,158,.12)', radius * 3.1);
    stroke(points, 0, 'rgba(196,230,248,.88)', radius * 2.7);
    stroke(points, 0, 'rgba(247,253,255,.97)', radius * 2.2);
    for (const sign of [-1, 1]) {
      stroke(points, radius * .47 * sign, 'rgba(68,145,182,.46)', 1.5);
      stroke(points, (radius * .47 + 1) * sign, 'rgba(255,255,255,.98)', 1);
    }
    for (const point of points) {
      const seed = point.s;
      for (let i = 0; i < 4; i++) {
        const distance = radius * (1.2 + noise(seed + i * 19) * 1.3);
        const angle = noise(seed + 8 + i) * Math.PI * 2;
        ctx.beginPath();
        ctx.fillStyle = i % 2 ? 'rgba(140,194,226,.55)' : 'rgba(243,252,255,.95)';
        ctx.arc(point.x + Math.cos(angle) * distance, point.y - scrollY + Math.sin(angle) * distance, .75 + noise(seed + i) * 1.65, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function powder(x, y, time, strength) {
    for (let i = 0; i < 15; i++) {
      const phase = fract(time / (440 + noise(i + 36) * 350) + noise(i + 41));
      const spread = (noise(i + 8) - .5) * size * .15 * phase;
      const lift = Math.sin(phase * Math.PI) * (5 + noise(i + 90) * size * .17);
      ctx.beginPath();
      ctx.fillStyle = `rgba(224,248,255,${strength * (1 - phase) * .85})`;
      ctx.arc(x + spread, y - lift - 2, .8 + noise(i + 1) * 2.5, 0, 2 * Math.PI);
      ctx.fill();
    }
  }

  function snowfall(elapsed) {
    const top = footerBox.top - scrollY;
    const bottom = footerBox.bottom - scrollY;
    const left = footerBox.left, right = footerBox.right;
    if (bottom < 0 || top > height) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, right - left, bottom - top);
    ctx.clip();
    const fade = ease(clamp(elapsed / 610, 0, 1));
    const burst = Math.sin(Math.PI * clamp(elapsed / 1200, 0, 1));
    const snow = ctx.createLinearGradient(0, top, 0, bottom);
    snow.addColorStop(0, `rgba(138,208,242,${(.05 + burst * .16) * fade})`);
    snow.addColorStop(.6, 'rgba(138,208,242,0)');
    ctx.fillStyle = snow;
    ctx.fillRect(left, top, right - left, bottom - top);
    const count = width < 600 ? 62 : 132;
    const extent = bottom - top + 30;
    for (let i = 0; i < count; i++) {
      const rate = 28 + noise(i * 6 + 10) * 58;
      const depth = noise(i + 73);
      const fall = (elapsed * rate / 1000 + depth * extent) % extent;
      const x = left + noise(i * 5 + 8) * (right - left) + Math.sin(elapsed * .0014 + i) * (5 + depth * 14);
      const y = top + fall - 14;
      const radius = .65 + depth * 2.1 + burst * .4;
      if (y < 0 || y > height) continue;
      ctx.fillStyle = `rgba(232,249,255,${(.24 + depth * .57) * fade})`;
      ctx.beginPath();
      ctx.ellipse(x, y, radius, radius * .9, 0, 0, Math.PI * 2);
      ctx.fill();
      if (i % 11 === 0 && radius > 1.5) {
        ctx.fillRect(x - radius * 1.5, y - .35, radius * 3, .7);
        ctx.fillRect(x - .35, y - radius * 1.5, .7, radius * 3);
      }
    }
    ctx.restore();
  }

  function finale(now, landing) {
    const elapsed = now - finishTime;
    const y = landing.y - scrollY;
    if (elapsed < 570) return { scene: 'brake', pose: 'ride', x: landing.x, y, lean: -17 * Math.sin(Math.PI * elapsed / 570) };
    if (elapsed < 1770) return { scene: 'grumpy', pose: 'sulk', x: landing.x, y, lean: Math.sin(elapsed / 75) * 3 };
    snowfall(elapsed - 1770);
    if (elapsed < 3250) {
      const beat = Math.floor((elapsed - 1770) / 155);
      return { scene: 'clap', pose: beat % 2 ? 'clap-closed' : 'clap-open', x: landing.x, y: y - Math.abs(Math.sin(beat * .9)) * 5, lean: 0 };
    }
    const glide = (elapsed - 3250) / (width < 600 ? 3000 : 4300) * Math.PI;
    const distance = Math.min((landing.x - Math.max(41, size * .4)) / 2, width * .26, 375);
    const x = landing.x - (1 - Math.cos(glide)) * distance;
    const turn = Math.sin(glide);
    if (Math.abs(turn) > .025) direction = turn > 0 ? -1 : 1;
    const foot = y + Math.sin(glide * 2) * Math.min(14, size * .10);
    const nextTurn = (Math.floor(glide / Math.PI) + 1) * Math.PI;
    const track = [];
    for (let progress = glide; progress <= nextTurn; progress += .065)
      track.push({
        x: landing.x - (1 - Math.cos(progress)) * distance,
        y: landing.y + Math.sin(progress * 2) * Math.min(14, size * .10),
      });
    if (track.length > 1) {
      stroke(track, 0, 'rgba(158,220,245,.22)', 15);
      stroke(track, -3, 'rgba(222,249,255,.64)', 2);
      stroke(track, 3, 'rgba(222,249,255,.64)', 2);
    }
    powder(x, foot, now, .75);
    return { scene: 'glide', pose: 'ride', x, y: foot, lean: direction * Math.abs(turn) * 12 };
  }

  function draw(now) {
    frame = 0;
    if (!route || motion.matches || document.hidden) {
      mascot.hidden = canvas.hidden = true;
      return;
    }
    const scroll = clamp(scrollY, 0, maxScroll);
    const dt = lastTime ? Math.min(48, now - lastTime) : 16;
    lastTime = now;
    travel += (scroll - travel) * (1 - Math.exp(-dt / 57));
    if (Math.abs(scroll - travel) < .18) travel = scroll;
    const delta = travel - previous;
    if (Math.abs(delta) > .08) scrollDirection = Math.sign(delta);
    previous = travel;
    const start = route[0].s;
    if (scroll < start - 12) {
      mascot.hidden = canvas.hidden = true;
      scrollDirection = 1;
      finishTime = null;
      return;
    }
    canvas.hidden = false;
    ctx.clearRect(0, 0, width, height);
    if (scroll < finishAt - 65) finishTime = null;
    const landing = route.at(-1);
    if (travel >= finishAt - 1 && finishTime === null) finishTime = now;
    let current;
    if (finishTime !== null) {
      current = finale(now, landing);
      if (current.scene === 'brake') powder(current.x, current.y, now, 1);
    } else {
      const position = clamp(travel, start, finishAt);
      snowTrack(position);
      const point = routePosition(position);
      if (Math.abs(point.dx) > 1 && Math.abs(delta) > .08) direction = Math.sign(point.dx * delta);
      const y = point.y - scroll;
      const speed = clamp(Math.abs(delta) / 11, 0, 1);
      if (speed > .02) powder(point.x, y, now, speed);
      current = { scene: 'ride', pose: 'ride', x: point.x, y, lean: direction * point.turn * speed * 12 };
    }

    mascot.hidden = current.y < -20 || current.y > height + size;
    mascot.style.transform = `translate3d(${current.x - size / 2}px, ${current.y - size * .91}px, 0)`;
    mascot.style.setProperty('--ski-facing', String(current.scene === 'clap' || current.scene === 'grumpy' ? 1 : direction));
    mascot.style.setProperty('--ski-lean', `${current.lean}deg`);
    mascot.dataset.pose = current.pose;
    if (displayedScene !== current.scene) {
      displayedScene = current.scene;
      mascot.dataset.scene = displayedScene;
      caption.textContent = captions[displayedScene] || '';
    }
    if (finishTime !== null || Math.abs(scroll - travel) > .18) schedule();
  }

  function schedule() {
    if (!frame && !motion.matches && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function resize() {
    if (!resizeFrame) resizeFrame = requestAnimationFrame(measure);
  }

  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', resize, { passive: true });
  addEventListener('pageshow', () => {
    lastTime = 0;
    travel = previous = scrollY;
    measure();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else {
      lastTime = 0;
      schedule();
    }
  });
  motion.addEventListener('change', () => {
    finishTime = null;
    mascot.hidden = canvas.hidden = motion.matches;
    schedule();
  });
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(resize);
    observer.observe(home);
    observer.observe(footer);
  }
  measure();
})();
