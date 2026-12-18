/* Kylander: Founders Legacy — site behaviour. No dependencies. */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NARROW = window.matchMedia('(max-width: 900px)');
  const B = window.KBolts;
  const root = document.documentElement;

  /* ---------- which file to stream ----------
     Every film with a -720 rendition gets it on narrow screens and on slow or metered connections
     (navigator.connection, where the browser has it). Everything else gets the 1080p file. */
  // effectiveType and Save-Data only: Chrome's raw downlink figure starts as a guess (headless Chrome reports
  // 1.45 Mbps on localhost), which would send the small file to every fresh desktop visit.
  function slowLink() {
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!c) return false;
    return !!c.saveData || /(^|-)2g$|^3g$/.test(c.effectiveType || '');
  }
  const pick = (hi, lo) => (lo && (NARROW.matches || slowLink()) ? lo : hi);

  /* ---------- load sequence ---------- */
  const fontsReady = document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1200))]) : Promise.resolve();
  fontsReady.then(() => requestAnimationFrame(() => {
    root.classList.add('is-loaded');
  }));

  /* ---------- the blade cut on major headings: two stacked copies, sliced like the wordmark ---------- */
  const CUT_DEG = 8, CUT_TAN = Math.tan(CUT_DEG * Math.PI / 180), CUT_COS = Math.cos(CUT_DEG * Math.PI / 180);
  const bladed = $$('.display, .sec-h, .rules-title, .codex-title, .stranger-txt .display-sm');
  bladed.forEach((h) => {
    const html = h.innerHTML;
    h.classList.add('bladed');
    h.innerHTML = '<span class="blade-b">' + html + '</span><span class="blade-a" aria-hidden="true">' + html + '</span><span class="blade-seam" aria-hidden="true"></span>';
  });
  const shapeCut = (h) => {
    const W = h.offsetWidth, H = h.offsetHeight;
    if (!W || !H) return;
    const cy = H * 0.54;
    const yAt = (x) => cy + (W / 2 - x) * CUT_TAN; // the stroke rises to the right
    h.style.setProperty('--cut-l', yAt(-0.1 * W).toFixed(1) + 'px');
    h.style.setProperty('--cut-r', yAt(1.1 * W).toFixed(1) + 'px');
    h.style.setProperty('--cut-y', cy.toFixed(1) + 'px');
    h.style.setProperty('--cut-len', (W * 1.16 / CUT_COS).toFixed(1) + 'px');
  };
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver((es) => es.forEach((e) => shapeCut(e.target)));
    bladed.forEach((h) => ro.observe(h));
  } else bladed.forEach(shapeCut);
  if (!REDUCED && 'IntersectionObserver' in window) {
    root.classList.add('cut-anim');
    const cutIO = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('is-cut');
      cutIO.unobserve(e.target);
    }), { rootMargin: '0px 0px -10% 0px' });
    bladed.forEach((h) => cutIO.observe(h));
  }

  /* ---------- header ---------- */
  const head = $('[data-head]');
  const hero = $('[data-hero]');
  const navLinks = $$('.head-nav a');
  const navTargets = navLinks.map((a) => document.getElementById(a.getAttribute('href').slice(1)));
  // the link for whichever section crosses the line 45% down the screen; none over the hero or between sections
  function syncNav() {
    const y = window.innerHeight * 0.45;
    let cur = -1;
    navTargets.forEach((s, i) => { if (!s) return; const r = s.getBoundingClientRect(); if (r.top <= y && r.bottom > y) cur = i; });
    navLinks.forEach((a, i) => { if (i === cur) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  }
  let headTick = false;
  const onScroll = () => {
    if (headTick) return;
    headTick = true;
    requestAnimationFrame(() => {
      headTick = false;
      head.classList.toggle('is-solid', window.scrollY > hero.offsetHeight * 0.55);
      syncNav();
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  onScroll();

  /* ---------- dialogs ---------- */
  function openDialog(d, opener) {
    d._opener = opener || document.activeElement;
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    document.body.style.overflow = 'hidden';
  }
  function closeDialog(d) {
    if (typeof d.close === 'function') d.close(); else { d.removeAttribute('open'); d.dispatchEvent(new Event('close')); }
  }
  $$('dialog').forEach((d) => {
    d.addEventListener('close', () => {
      document.body.style.overflow = '';
      if (d._opener && document.contains(d._opener)) d._opener.focus({ preventScroll: true });
      d.dispatchEvent(new CustomEvent('closed'));
    });
    $$('[data-close]', d).forEach((b) => b.addEventListener('click', () => closeDialog(d)));
  });

  const menu = $('#menu');
  $$('[data-open-menu]').forEach((b) => b.addEventListener('click', () => openDialog(menu, b)));
  $$('a', menu).forEach((a) => a.addEventListener('click', () => { menu._opener = null; closeDialog(menu); }));

  /* ---------- weather + bolts ---------- */
  if (B) {
    const w = $('[data-weather]');
    if (w) B.Weather(w, { flashEl: hero, mode: 'hero' });
    $$('[data-bolts]').forEach((c) => {
      const mode = c.dataset.boltsMode || 'ambient';
      B.Weather(c, { mode, rain: false });
    });
  }

  const pauseOthers = (keep) => $$('video').forEach((o) => { if (o !== keep && !o.paused) o.pause(); });

  /* ---------- inline film players: nothing loads until Play ---------- */
  $$('[data-player]').forEach((p) => {
    const v = $('video', p), btn = $('[data-play]', p);
    v.controls = false; v.tabIndex = -1;
    const live = () => { p.classList.add('is-playing'); v.controls = true; v.tabIndex = 0; };
    btn.addEventListener('click', () => {
      pauseOthers(v);
      if (!v.getAttribute('src')) v.src = pick(p.dataset.src, p.dataset.srcLow);
      live();
      v.play().catch(() => {});
      v.focus({ preventScroll: true });
    });
    v.addEventListener('play', live);
  });

  /* ---------- the video modal: trailers and cuts at 16:9, commercials at 9:16 ---------- */
  const modal = $('#trailer-modal');
  const modalBody = $('[data-modal-body]');
  const modalExtra = $('[data-modal-extra]');
  function playInModal(o, opener) {
    pauseOthers(null);
    modal.classList.toggle('is-vertical', !!o.vertical);
    modalExtra.hidden = !o.vertical;
    modal.setAttribute('aria-label', o.label);
    modalBody.innerHTML = '';
    const v = document.createElement('video');
    v.src = pick(o.src, o.low);
    v.controls = true; v.autoplay = true; v.playsInline = true;
    if (o.poster) v.poster = o.poster;
    v.setAttribute('aria-label', o.label);
    v.addEventListener('error', () => {
      modalBody.innerHTML = '<p class="modal-msg">' + (o.missing || 'This cut is missing from this copy of the site.') + '</p>';
    });
    modalBody.appendChild(v);
    if (!modal.open) openDialog(modal, opener);
    v.play().catch(() => {});
    v.focus();
    return v;
  }
  // a click on the black around the video closes it, like the close button and Escape
  modal.addEventListener('click', (e) => { if (e.target === modal || e.target === modalBody) closeDialog(modal); });
  modal.addEventListener('closed', () => { modalBody.innerHTML = ''; modal.classList.remove('is-vertical'); });

  const lead = $('[data-lead]');
  $$('[data-open-trailer]').forEach((b) => b.addEventListener('click', () => playInModal({
    src: lead.dataset.src, low: lead.dataset.srcLow, poster: lead.dataset.poster, label: lead.dataset.title
  }, b)));
  $$('[data-open-video]').forEach((b) => b.addEventListener('click', () => playInModal({
    src: b.dataset.openVideo, low: b.dataset.srcLow, poster: b.dataset.poster, label: b.dataset.title
  }, b)));

  /* ---------- a horizontal rail: arrow buttons, arrow keys, and a cue while there is more to see ---------- */
  function rail(track, prev, next, wrap, also) {
    const step = () => { const li = track.querySelector('li'); return li ? li.getBoundingClientRect().width + 16 : track.clientWidth * 0.8; };
    const by = (dir) => track.scrollBy({ left: dir * step(), behavior: REDUCED ? 'auto' : 'smooth' });
    if (prev) prev.addEventListener('click', () => by(-1));
    if (next) next.addEventListener('click', () => by(1));
    track.addEventListener('keydown', (e) => {
      if (e.target !== track) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); by(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); by(-1); }
    });
    const sync = () => {
      const max = track.scrollWidth - track.clientWidth;
      const more = max > 4 && track.scrollLeft < max - 4;
      if (wrap) wrap.classList.toggle('has-more', more);
      if (also) also.classList.toggle('has-more', more);
      if (prev) prev.disabled = track.scrollLeft <= 4;
      if (next) next.disabled = !more;
      if (prev && next && prev.parentElement) prev.parentElement.hidden = max <= 4;
    };
    track.addEventListener('scroll', sync, { passive: true });
    if ('ResizeObserver' in window) new ResizeObserver(sync).observe(track);
    sync();
    return sync;
  }

  /* ---------- commercials: built from media/ads/ads.json, hidden if it lists nothing ---------- */
  const ads = $('[data-ads]');
  if (ads) {
    const track = $('[data-ads-track]', ads);
    const inAds = (f) => (!f ? '' : /^(https?:)?\/|\//.test(f) ? f : 'media/ads/' + f);
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    // build the strip once the visitor reaches the cuts above it, so its ten posters stay off the first load
    const nearAds = new Promise((resolve) => {
      const mark = $('#trailer .earlier') || $('#trailer');
      if (!('IntersectionObserver' in window) || !mark) return resolve();
      const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) { io.disconnect(); resolve(); } }, { rootMargin: '0px 0px 25% 0px' });
      io.observe(mark);
    });
    nearAds.then(() => fetch('media/ads/ads.json', { cache: 'no-cache' }))
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        const list = (Array.isArray(data) ? data : (data && data.ads) || []).filter((a) => a && a.file);
        // film spots first, game spots last
        const order = list.filter((a) => a.kind !== 'game').concat(list.filter((a) => a.kind === 'game'));
        if (!order.length) return;
        track.innerHTML = order.map((a, i) => {
          const game = a.kind === 'game';
          const title = esc(a.title || 'Commercial ' + (i + 1));
          return '<li class="ad">' +
            '<button class="ad-card" type="button" data-ad="' + i + '">' +
              '<span class="ad-thumb">' +
                (a.poster ? '<img src="' + esc(inAds(a.poster)) + '" alt="" loading="lazy" decoding="async" width="540" height="960">' : '<span class="ad-missing">' + title + '</span>') +
                '<span class="play-disc" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M4 2.5v11l9-5.5z"/></svg></span>' +
              '</span>' +
              '<span class="ad-kind' + (game ? ' is-game' : '') + '">' + (game ? 'Game' : 'Film') + '</span>' +
              '<span class="ad-title">' + title + '</span>' +
              '<span class="sr-only">, play the commercial</span>' +
            '</button>' +
            (game ? '<a class="link-arrow" href="#game">Play the game</a>' : '') +
          '</li>';
        }).join('');
        $$('.ad-thumb img', track).forEach((img) => img.addEventListener('error', () => {
          img.replaceWith(Object.assign(document.createElement('span'), { className: 'ad-missing', textContent: 'Poster on its way' }));
        }));
        ads.hidden = false;
        const sync = rail(track, $('[data-ads-prev]', ads), $('[data-ads-next]', ads), $('[data-ads-rail]', ads), ads);
        requestAnimationFrame(sync);

        let at = 0;
        const title = $('[data-modal-title]'), count = $('[data-modal-count]'), gameLink = $('[data-modal-game]');
        const show = (i, opener) => {
          at = (i + order.length) % order.length;
          const a = order[at];
          const v = playInModal({
            src: inAds(a.file), poster: inAds(a.poster), vertical: true,
            label: (a.title || 'Commercial') + ', commercial ' + (at + 1) + ' of ' + order.length,
            missing: 'This commercial is not in this copy of the site yet.'
          }, opener);
          title.textContent = a.title || 'Commercial';
          count.textContent = (at + 1) + ' of ' + order.length;
          gameLink.hidden = a.kind !== 'game';
          $('[data-modal-prev]').hidden = $('[data-modal-next]').hidden = order.length < 2;
          return v;
        };
        $$('[data-ad]', track).forEach((b) => b.addEventListener('click', () => show(+b.dataset.ad, b)));
        $('[data-modal-prev]').addEventListener('click', () => show(at - 1));
        $('[data-modal-next]').addEventListener('click', () => show(at + 1));
        gameLink.addEventListener('click', () => { modal._opener = null; closeDialog(modal); });
        modal.addEventListener('keydown', (e) => {
          if (!modal.classList.contains('is-vertical') || order.length < 2) return;
          if (e.target.tagName === 'VIDEO') return; // the player keeps its own arrow keys
          if (e.key === 'ArrowRight') { e.preventDefault(); show(at + 1); }
          if (e.key === 'ArrowLeft') { e.preventDefault(); show(at - 1); }
        });
      })
      .catch(() => {});
  }

  /* ---------- stills gallery ---------- */
  const track = $('[data-stills-track]');
  if (track) rail(track, $('[data-stills-prev]'), $('[data-stills-next]'), null);

  /* ---------- the Stranger: declassify ---------- */
  const dec = $('[data-declassify]');
  if (dec) dec.addEventListener('click', () => {
    const c = document.getElementById(dec.getAttribute('aria-controls'));
    const open = dec.getAttribute('aria-expanded') === 'true';
    dec.setAttribute('aria-expanded', String(!open));
    c.hidden = open;
    $('span', dec).textContent = open ? 'Declassify the casting rumour' : 'Reclassify';
  });

  /* ---------- Dark Quickening: fires only when asked ---------- */
  const qc = $('[data-quick-canvas]');
  const cap = $('[data-quick-caption]');
  const burstBtn = $('[data-quick-burst]');
  const LINES = {
    fair: ['One on one. The lightning is clean.', 'A Quickening. He will sleep fine tonight.'],
    dark: ['Two on one. Watch what comes back with it.', 'A Dark Quickening. Something came with it. It is still in there.']
  };
  const PICK = { fair: 'Choose a fight, then release it.', dark: 'Two swords. One head. Release it.' };
  if (qc && B) {
    const quick = $('[data-quick]');
    const plate = $('[data-quick-plate]');
    // the figure inside the sphere of light sits at 51% x 60% of windows.jpg
    const FIG = { x: 0.51, y: 0.6 };
    const focal = () => {
      const cr = qc.getBoundingClientRect(), pr = plate.getBoundingClientRect();
      const iw = plate.naturalWidth || 1920, ih = plate.naturalHeight || 804;
      const sc = Math.max(pr.width / iw, pr.height / ih);
      const dw = iw * sc, dh = ih * sc;
      const pos = getComputedStyle(plate).objectPosition.split(' ').map((v) => parseFloat(v) / 100);
      const ox = (pr.width - dw) * (isNaN(pos[0]) ? 0.5 : pos[0]);
      const oy = (pr.height - dh) * (isNaN(pos[1]) ? 0.5 : pos[1]);
      return { x: pr.left - cr.left + ox + dw * FIG.x, y: pr.top - cr.top + oy + dh * FIG.y, h: dh * 0.32 };
    };
    let mode = 'fair', fired = null, pending = null;
    const stage = B.Quickening(qc, {
      flashEl: quick,
      focal,
      // report the fight that was released, not whatever the switch says now
      onEnd: () => {
        const m = fired || mode;
        fired = null;
        cap.textContent = LINES[m][1];
        burstBtn.disabled = false;
        quick.classList.remove('is-dark-burst');
        if (pending) { mode = pending; pending = null; stage.setMode(mode); }
      }
    });
    $$('input[name="qmode"]').forEach((r) => r.addEventListener('change', () => {
      if (fired) { pending = r.value; return; } // wait for the burst on screen to finish
      mode = r.value; stage.setMode(mode);
      cap.textContent = PICK[mode];
    }));
    burstBtn.addEventListener('click', () => {
      fired = mode;
      burstBtn.disabled = true; cap.textContent = LINES[mode][0];
      quick.classList.toggle('is-dark-burst', mode === 'dark');
      stage.burst();
    });
  }

  /* ---------- merchandise: larger view ---------- */
  const fv = $('#figure-view');
  const cards = $$('[data-figure]');
  if (fv && cards.length) {
    let fi = 0;
    const show = (i) => {
      fi = (i + cards.length) % cards.length;
      const c = cards[fi];
      const img = $('[data-fv-img]', fv);
      img.src = c.dataset.full; img.alt = $('img', c).alt;
      $('[data-fv-name]', fv).textContent = c.dataset.name;
      $('[data-fv-line]', fv).textContent = c.dataset.line;
      $('[data-fv-status]', fv).textContent = c.dataset.status;
    };
    cards.forEach((c, i) => c.addEventListener('click', () => { show(i); openDialog(fv, c); $('[data-fv-next]', fv).focus(); }));
    $('[data-fv-prev]', fv).addEventListener('click', () => show(fi - 1));
    $('[data-fv-next]', fv).addEventListener('click', () => show(fi + 1));
    fv.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); show(fi + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(fi - 1); }
    });
    fv.addEventListener('click', (e) => { if (e.target === fv || e.target.classList.contains('fv-body') || e.target.classList.contains('fv-fig')) closeDialog(fv); });
  }

  /* ---------- comic reader ---------- */
  const reader = $('#reader');
  const PAGES = 25;
  const pad = (n) => String(n).padStart(2, '0');
  const pagesEl = $('[data-r-pages]'), thumbsEl = $('[data-r-thumbs]'), nowEl = $('[data-r-now]');
  const prevBtn = $('[data-r-prev]'), nextBtn = $('[data-r-next]'), modeBtn = $('[data-r-mode]');
  let page = 1, spread = false, thumbsBuilt = false;
  function buildThumbs() {
    if (thumbsBuilt) return;
    thumbsBuilt = true;
    for (let i = 1; i <= PAGES; i++) {
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('role', 'listitem');
      b.innerHTML = '<img src="img/comic/thumbs/p-' + pad(i) + '.jpg" alt="" loading="lazy" width="160" height="247"><span class="sr-only">Page ' + i + '</span>';
      b.addEventListener('click', () => go(i));
      thumbsEl.appendChild(b);
    }
  }
  function group(p) {
    if (!spread || p === 1) return [p];
    const a = p % 2 === 0 ? p : p - 1;
    return a + 1 <= PAGES ? [a, a + 1] : [a];
  }
  function render() {
    const g = group(page);
    pagesEl.classList.toggle('is-spread', g.length > 1);
    pagesEl.innerHTML = g.map((n) => '<img src="img/comic/p-' + pad(n) + '.jpg" alt="Issue #1, page ' + n + ' of ' + PAGES + '" width="1100" height="1699">').join('');
    nowEl.textContent = g.length > 1 ? g[0] + '\u2013' + g[1] : String(g[0]);
    prevBtn.disabled = g[0] <= 1; nextBtn.disabled = g[g.length - 1] >= PAGES;
    $$('button', thumbsEl).forEach((t, i) => t.setAttribute('aria-current', g.includes(i + 1) ? 'true' : 'false'));
    const cur = thumbsEl.children[g[0] - 1];
    if (cur) cur.scrollIntoView({ block: 'nearest', inline: 'center', behavior: REDUCED ? 'auto' : 'smooth' });
    [g[g.length - 1] + 1, g[g.length - 1] + 2, g[0] - 1].forEach((n) => { if (n >= 1 && n <= PAGES) { const im = new Image(); im.src = 'img/comic/p-' + pad(n) + '.jpg'; } });
  }
  function go(p) { page = Math.max(1, Math.min(PAGES, p)); render(); }
  const step = (d) => { const g = group(page); go(d > 0 ? g[g.length - 1] + 1 : (spread && g[0] > 2 ? g[0] - 2 : g[0] - 1)); };
  prevBtn.addEventListener('click', () => step(-1));
  nextBtn.addEventListener('click', () => step(1));
  modeBtn.addEventListener('click', () => { spread = !spread; modeBtn.setAttribute('aria-pressed', String(spread)); render(); });
  reader.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); step(-1); }
    else if (e.key === 'Home') { e.preventDefault(); go(1); }
    else if (e.key === 'End') { e.preventDefault(); go(PAGES); }
  });
  let sx = null;
  pagesEl.addEventListener('pointerdown', (e) => { sx = e.clientX; });
  pagesEl.addEventListener('pointerup', (e) => { if (sx == null) return; const dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1); });
  pagesEl.addEventListener('click', (e) => {
    if (e.target.tagName !== 'IMG') return;
    const r = pagesEl.getBoundingClientRect();
    step(e.clientX > r.left + r.width / 2 ? 1 : -1);
  });
  $$('[data-reader-open]').forEach((b) => b.addEventListener('click', () => {
    buildThumbs();
    spread = window.innerWidth >= 1100 && window.innerWidth / window.innerHeight > 1.25;
    modeBtn.setAttribute('aria-pressed', String(spread));
    page = parseInt(b.dataset.readerOpen, 10) || 1;
    openDialog(reader, b);
    render();
    nextBtn.focus();
  }));

  /* ---------- full screen, where the browser allows it for a plain element (iPhone Safari does not) ---------- */
  const fsOf = (el) => el.requestFullscreen || el.webkitRequestFullscreen || null;
  const goFull = (el) => { const f = fsOf(el); if (!f) return; const r = f.call(el); if (r && r.catch) r.catch(() => {}); };

  /* ---------- the 2025 fighting game: embed after a click ---------- */
  $$('[data-embed="reckoning"]').forEach((game) => {
    const src = game.dataset.src;
    const W = +game.dataset.w, H = +game.dataset.h;
    const stage = $('[data-stage]', game);
    const poster = $('[data-poster]', game);
    const loading = $('[data-loading]', game);
    const frame = $('[data-frame]', game);
    const fsBtn = $('[data-fullscreen]', game);
    stage.style.setProperty('--ar', W + ' / ' + H);
    stage.style.width = 'min(100%, calc(82vh * ' + (W / H).toFixed(4) + '))';

    function fitFrame() {
      const f = $('iframe', frame);
      if (!f) return;
      const r = stage.getBoundingClientRect();
      const s = Math.min(r.width / W, r.height / H);
      f.style.width = W + 'px'; f.style.height = H + 'px';
      f.style.transform = 'translate(' + ((r.width - W * s) / 2) + 'px,' + ((r.height - H * s) / 2) + 'px) scale(' + s + ')';
    }
    if ('ResizeObserver' in window) new ResizeObserver(fitFrame).observe(stage);
    if (fsBtn) fsBtn.addEventListener('click', () => goFull(stage));

    const msg = $('[data-load-msg]', game), time = $('[data-load-time]', game), fb = $('[data-fallback]', game);
    $('[data-load]', game).addEventListener('click', () => {
      game.classList.add('is-active');
      poster.hidden = true; loading.hidden = false;
      const t0 = Date.now(); let done = false;
      const f = document.createElement('iframe');
      f.title = 'Kylander 2: The Reckoning (playable)';
      f.src = src;
      f.setAttribute('allow', 'autoplay; fullscreen; gamepad');
      f.setAttribute('referrerpolicy', 'no-referrer');
      frame.appendChild(f);
      frame.hidden = false;
      frame.style.opacity = '0';
      fitFrame();
      const tick = () => {
        if (done) return;
        const s = Math.floor((Date.now() - t0) / 1000);
        time.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
        if (s === 12) msg.textContent = 'Still waking. Free hosting, slow coffee.';
        if (s === 30) { msg.textContent = 'Nearly there. It usually takes about a minute.'; fb.hidden = false; }
        if (s === 80) msg.textContent = 'Taking longer than usual.';
        if (s === 150) { msg.textContent = 'The Reckoning is not answering. Try it in a new tab.'; fb.hidden = false; }
      };
      const iv = setInterval(tick, 1000);
      f.addEventListener('load', () => {
        done = true; clearInterval(iv);
        loading.hidden = true; frame.style.opacity = '';
        stage.classList.add('is-live');
        if (fsBtn && fsOf(stage)) fsBtn.hidden = false;
        fitFrame();
        try { f.focus(); } catch (e) {}
      });
      // fast failure: unreachable host or offline
      fetch(src, { mode: 'no-cors', cache: 'no-store' }).catch(() => {
        if (done) return;
        msg.textContent = 'Can\u2019t reach the server from here.'; fb.hidden = false;
      });
    });
  });

  /* ---------- the new game: footage reel, era clips, and the game itself ---------- */
  const gx = $('[data-gx]');
  if (gx) {
    const video = $('[data-gx-video]', gx), still = $('[data-gx-still]', gx), capEl = $('[data-gx-cap]', gx);
    const chips = $$('[data-clip]', gx), pauseBtn = $('[data-gx-pause]', gx), pauseLbl = $('[data-gx-pause-label]', gx);
    const screen = $('[data-gx-screen]', gx);
    video.muted = true;
    // muted loops roll by themselves only when motion is welcome and the connection can carry them
    let held = REDUCED || slowLink();
    let inView = false;
    let current = chips.find((c) => c.getAttribute('aria-pressed') === 'true') || chips[0];
    const setHeld = (h) => {
      held = h;
      pauseBtn.setAttribute('aria-pressed', String(h));
      pauseLbl.textContent = h ? 'Play the gameplay footage' : 'Pause the gameplay footage';
    };
    setHeld(held);
    const roll = () => {
      if (!video.getAttribute('src')) video.src = current.dataset.clip;
      const p = video.play();
      if (p && p.catch) p.catch(() => {});
    };
    video.addEventListener('playing', () => gx.classList.add('is-rolling'));
    const choose = (chip) => {
      current = chip;
      chips.forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
      gx.classList.remove('is-rolling');
      still.src = chip.dataset.still;
      capEl.textContent = chip.dataset.caption;
      if (video.getAttribute('src')) { video.pause(); video.src = chip.dataset.clip; }
    };
    chips.forEach((c) => c.addEventListener('click', () => { choose(c); setHeld(false); roll(); }));
    // on phones the era chips are a sideways row: start it with the chosen era in view
    const chipRow = current && current.closest('.gx-chips');
    if (chipRow && chipRow.scrollWidth > chipRow.clientWidth + 4) {
      chipRow.scrollLeft += current.getBoundingClientRect().left - chipRow.getBoundingClientRect().left - (chipRow.clientWidth - current.offsetWidth) / 2;
    }
    pauseBtn.addEventListener('click', () => {
      if (held || video.paused) { setHeld(false); roll(); }
      else { setHeld(true); video.pause(); }
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((es) => {
        inView = es[0].isIntersecting;
        if (inView && !held) roll();
        else if (!inView && !video.paused) video.pause();
      }, { threshold: 0.35 }).observe(screen);
    }

    // play in the page (computers only; the CSS hides this on phones and narrow tablets)
    const inlineBtn = $('[data-gx-inline]', gx), wrap = $('[data-gx-embed]', gx), stage = $('[data-gx-stage]', gx);
    const fsBtn = $('[data-gx-fs]', gx), closeBtn = $('[data-gx-close]', gx);
    if (fsBtn) fsBtn.addEventListener('click', () => goFull(stage));
    inlineBtn.addEventListener('click', () => {
      video.pause(); setHeld(true);
      wrap.hidden = false;
      gx.classList.add('is-embedded');
      let f = $('iframe', stage);
      if (!f) {
        f = document.createElement('iframe');
        f.title = 'Kylander: The Long Gathering (playable)';
        f.src = gx.dataset.src;
        f.setAttribute('allow', 'autoplay; fullscreen; gamepad');
        f.addEventListener('load', () => { try { f.focus(); } catch (e) {} });
        stage.appendChild(f);
      }
      if (fsBtn) fsBtn.hidden = !fsOf(stage);
      wrap.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'center' });
    });
    closeBtn.addEventListener('click', () => {
      stage.innerHTML = '';
      wrap.hidden = true;
      gx.classList.remove('is-embedded');
      inlineBtn.focus({ preventScroll: false });
    });

    // phones: Play now opens the game in a new tab; this hands the link to a computer instead
    const shareBtn = $('[data-gx-share]', gx), shareMsg = $('[data-gx-share-msg]', gx);
    if (shareBtn) shareBtn.addEventListener('click', () => {
      const url = new URL(gx.dataset.src, location.href).href;
      const title = 'Kylander: The Long Gathering';
      const text = 'A free strategy game. It plays by touch too, but there is more room on a computer.';
      if (navigator.share) {
        navigator.share({ title, text, url }).catch(() => {});
      } else {
        location.href = 'mailto:?subject=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(text + '\n\n' + url);
        shareMsg.textContent = 'If no mail app opened, the link is ' + url;
      }
    });
  }
})();
