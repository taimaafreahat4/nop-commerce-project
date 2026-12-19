(() => {
  'use strict';
  const hero = document.querySelector('.forge-film');
  if (!hero) return;
  const video = hero.querySelector('video');
  const toggle = hero.querySelector('.forge-film__toggle');
  const label = toggle.querySelector('span');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const connection = navigator.connection;
  const events = new AbortController();
  const on = (target, event, fn) => target.addEventListener(event, fn, {signal: events.signal});
  let wanted = !reduced.matches && !connection?.saveData;
  let visible = true;
  let failed = false;
  const update = () => {
    const playing = !video.paused;
    hero.classList.toggle('is-playing', playing);
    label.textContent = playing ? toggle.dataset.pause : toggle.dataset.play;
    toggle.setAttribute('aria-label', label.textContent);
    toggle.setAttribute('aria-pressed', String(playing));
  };
  const play = async () => {
    if (failed) return;
    if (!video.getAttribute('src')) video.src = video.dataset.src;
    try { await video.play(); if (!wanted || !visible || document.hidden) video.pause(); }
    catch { update(); }
  };
  const sync = () => {
    if (wanted && visible && !document.hidden) void play();
    else video.pause();
  };
  on(toggle, 'click', () => {wanted = video.paused; sync();});
  on(video, 'playing', () => {hero.classList.add('has-frame'); update();});
  on(video, 'pause', update);
  on(video, 'error', () => {failed = true; hero.classList.remove('has-frame','is-playing'); toggle.hidden = true;});
  on(document, 'visibilitychange', sync);
  on(reduced, 'change', () => {wanted = !reduced.matches && !connection?.saveData; sync();});
  const observer = new IntersectionObserver(entries => {visible = entries[0].isIntersecting; sync();}, {threshold: .08});
  observer.observe(hero);
  toggle.hidden = false;
  update();
  sync();
  document.querySelectorAll('[data-forge-open-guide]').forEach(link => {
    on(link, 'click', event => {
      const assistant = window.AsyntaiWidget;
      if (!assistant || typeof assistant.open !== 'function') return;
      event.preventDefault();
      assistant.open();
    });
  });
  on(window, 'pagehide', event => {
    video.pause();
    if (!event.persisted) {observer.disconnect(); events.abort();}
  });
  on(window, 'pageshow', sync);
})();
