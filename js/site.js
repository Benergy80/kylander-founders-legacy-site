/* Kylander: Founders Legacy — site behaviour. No dependencies. */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const B = window.KBolts;
  const root = document.documentElement;

  async function exists(url) {
    try {
      const r = await fetch(url, { method: 'HEAD', cache: 'no-store' });
      return r.ok;
    } catch (e) { return false; }
  }

  /* ---------- load sequence ---------- */
  const fontsReady = document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1200))]) : Promise.resolve();
  fontsReady.then(() => requestAnimationFrame(() => {
    root.classList.add('is-loaded');
  }));

  /* ---------- the blade cut on major headings: two stacked copies, sliced like the wordmark ---------- */
  $$('.display, .sec-h, .rules-title, .codex-title, .stranger-txt .display-sm').forEach((h) => {
    const html = h.innerHTML;
    h.classList.add('bladed');
    h.innerHTML = '<span class="blade-b">' + html + '</span><span class="blade-a" aria-hidden="true">' + html + '</span><span class="blade-seam" aria-hidden="true"></span>';
  });

  /* ---------- header ---------- */
  const head = $('[data-head]');
  const hero = $('[data-hero]');
  const onScroll = () => head.classList.toggle('is-solid', window.scrollY > hero.offsetHeight * 0.55);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const navLinks = $$('.head-nav a');
  const navIO = new IntersectionObserver((es) => {
    es.forEach((e) => {
      if (!e.isIntersecting) return;
      navLinks.forEach((a) => a.setAttribute('aria-current', a.getAttribute('href') === '#' + e.target.id ? 'true' : 'false'));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  ['story', 'suspects', 'universe', 'play', 'merch'].forEach((id) => { const el = document.getElementById(id); if (el) navIO.observe(el); });

  /* ---------- dialogs ---------- */
  function openDialog(d, opener) {
    d._opener = opener || document.activeElement;
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    document.body.style.overflow = 'hidden';
  }
  function closeDialog(d) {
    if (typeof d.close === 'function') d.close(); else d.removeAttribute('open');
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
    $$('[data-eras]').forEach((c) => B.Eras(c));
  }

  /* ---------- inline film players ---------- */
  $$('[data-player]').forEach((p) => {
    const v = $('video', p), btn = $('[data-play]', p);
    v.controls = false; v.tabIndex = -1;
    v.addEventListener('play', () => { v.controls = true; v.tabIndex = 0; });
    btn.addEventListener('click', () => {
      $$('video').forEach((o) => { if (o !== v && !o.paused) o.pause(); });
      p.classList.add('is-playing');
      v.play().catch(() => {});
      v.focus({ preventScroll: true });
    });
    v.addEventListener('play', () => p.classList.add('is-playing'));
  });

  /* ---------- trailer ---------- */
  const TRAILER = 'media/trailer.mp4';
  const POSTER = 'img/stills/poster-group.jpg';
  const modal = $('#trailer-modal');
  const modalBody = $('[data-modal-body]');
  const playFull = (src, poster, label, opener) => {
    $$('video').forEach((o) => { if (!o.paused) o.pause(); });
    modalBody.innerHTML = '';
    const v = document.createElement('video');
    v.src = src; v.controls = true; v.autoplay = true; v.playsInline = true; v.poster = poster;
    v.setAttribute('aria-label', label);
    v.addEventListener('error', () => {
      modalBody.innerHTML = '<p class="modal-msg">This cut is missing from this copy of the site.</p>';
    });
    modalBody.appendChild(v);
    openDialog(modal, opener);
    v.play().catch(() => {});
    v.focus();
  };
  $$('[data-open-trailer]').forEach((b) => b.addEventListener('click', () => playFull(TRAILER, POSTER, 'Kylander: Founders Legacy, official trailer', b)));
  $$('[data-open-video]').forEach((b) => b.addEventListener('click', () => playFull(b.dataset.openVideo, b.dataset.poster, b.dataset.title, b)));
  // the remastered teaser card appears only once its file exists. The folder listing is asked first
  // (the local server has one, so a missing file causes no 404); a plain HEAD request is the fallback.
  const optional = $$('[data-optional-cut]');
  if (optional.length) {
    const reveal = (li) => { const img = $('img[data-src]', li); if (img) img.src = img.dataset.src; li.hidden = false; };
    fetch('media/', { cache: 'no-store' }).then((r) => r.ok ? r.text() : null).then((listing) => {
      optional.forEach((li) => {
        const file = li.dataset.optionalCut.split('/').pop();
        if (listing !== null) { if (listing.includes('href="' + file + '"')) reveal(li); return; }
        fetch(li.dataset.optionalCut, { method: 'HEAD', cache: 'no-store' }).then((h) => { if (h.ok) reveal(li); }).catch(() => {});
      });
    }).catch(() => {});
  }
  modal.addEventListener('closed', () => { modalBody.innerHTML = ''; });

  /* ---------- stills gallery ---------- */
  const track = $('[data-stills-track]');
  if (track) {
    const by = (dir) => {
      const item = track.querySelector('li');
      const step = item ? item.getBoundingClientRect().width + 16 : track.clientWidth * 0.8;
      track.scrollBy({ left: dir * step, behavior: REDUCED ? 'auto' : 'smooth' });
    };
    $('[data-stills-prev]').addEventListener('click', () => by(-1));
    $('[data-stills-next]').addEventListener('click', () => by(1));
    track.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); by(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); by(-1); }
    });
  }

  /* ---------- the Stranger: declassify ---------- */
  const dec = $('[data-declassify]');
  if (dec) dec.addEventListener('click', () => {
    const c = document.getElementById(dec.getAttribute('aria-controls'));
    const open = dec.getAttribute('aria-expanded') === 'true';
    dec.setAttribute('aria-expanded', String(!open));
    c.hidden = open;
    $('span', dec).textContent = open ? 'Declassify the casting rumour' : 'Reclassify';
  });

  /* ---------- Dark Quickening ---------- */
  const qc = $('[data-quick-canvas]');
  const cap = $('[data-quick-caption]');
  const burstBtn = $('[data-quick-burst]');
  const LINES = {
    fair: ['One on one. The lightning is clean.', 'A Quickening. He will sleep fine tonight.'],
    dark: ['Two on one. Watch what comes back with it.', 'A Dark Quickening. Something came with it. It is still in there.']
  };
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
    const stage = B.Quickening(qc, {
      flashEl: quick,
      focal,
      onEnd: (m) => { cap.textContent = LINES[m][1]; burstBtn.disabled = false; quick.classList.remove('is-dark-burst'); }
    });
    let mode = 'fair';
    $$('input[name="qmode"]').forEach((r) => r.addEventListener('change', () => {
      mode = r.value; stage.setMode(mode);
      cap.textContent = mode === 'dark' ? 'Two swords. One head. Release it.' : 'Choose a fight, then release it.';
    }));
    const fire = () => {
      burstBtn.disabled = true; cap.textContent = LINES[mode][0];
      quick.classList.toggle('is-dark-burst', mode === 'dark');
      stage.burst();
    };
    burstBtn.addEventListener('click', fire);
    if (!REDUCED) {
      const qio = new IntersectionObserver((es) => {
        if (es[0].isIntersecting) { qio.disconnect(); setTimeout(() => { if (!burstBtn.disabled) fire(); }, 700); }
      }, { threshold: 0.45 });
      qio.observe(quick);
    }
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
  }

  /* ---------- comic reader ---------- */
  const reader = $('#reader');
  const PAGES = 25;
  const pad = (n) => String(n).padStart(2, '0');
  const pagesEl = $('[data-r-pages]'), thumbsEl = $('[data-r-thumbs]'), nowEl = $('[data-r-now]');
  const prevBtn = $('[data-r-prev]'), nextBtn = $('[data-r-next]'), modeBtn = $('[data-r-mode]');
  let page = 1, spread = false;
  for (let i = 1; i <= PAGES; i++) {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('role', 'listitem');
    b.innerHTML = '<img src="img/comic/thumbs/p-' + pad(i) + '.jpg" alt="" loading="lazy" width="160" height="247"><span class="sr-only">Page ' + i + '</span>';
    b.addEventListener('click', () => go(i));
    thumbsEl.appendChild(b);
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
    spread = window.innerWidth >= 1100 && window.innerWidth / window.innerHeight > 1.25;
    modeBtn.setAttribute('aria-pressed', String(spread));
    page = parseInt(b.dataset.readerOpen, 10) || 1;
    openDialog(reader, b);
    render();
    nextBtn.focus();
  }));

  /* ---------- game embeds ---------- */
  $$('[data-embed]').forEach((game) => {
    const kind = game.dataset.embed;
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
      if (!f || frame.classList.contains('is-fluid')) return;
      const r = stage.getBoundingClientRect();
      const s = Math.min(r.width / W, r.height / H);
      f.style.width = W + 'px'; f.style.height = H + 'px';
      f.style.transform = 'translate(' + ((r.width - W * s) / 2) + 'px,' + ((r.height - H * s) / 2) + 'px) scale(' + s + ')';
    }
    new ResizeObserver(fitFrame).observe(stage);

    if (fsBtn && stage.requestFullscreen) {
      fsBtn.addEventListener('click', () => stage.requestFullscreen().catch(() => {}));
    }

    function makeFrame(title) {
      const f = document.createElement('iframe');
      f.title = title;
      f.src = src;
      f.setAttribute('allow', 'autoplay; fullscreen; gamepad');
      f.setAttribute('referrerpolicy', 'no-referrer');
      frame.appendChild(f);
      frame.hidden = false;
      return f;
    }

    if (kind === 'reckoning') {
      const msg = $('[data-load-msg]', game), time = $('[data-load-time]', game), fb = $('[data-fallback]', game);
      $('[data-load]', game).addEventListener('click', () => {
        game.classList.add('is-active');
        poster.hidden = true; loading.hidden = false;
        const t0 = Date.now(); let done = false;
        const f = makeFrame('Kylander 2: The Reckoning (playable)');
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
          if (fsBtn) fsBtn.hidden = false;
          fitFrame();
          try { f.focus(); } catch (e) {}
        });
        // fast failure: unreachable host or offline
        fetch(src, { mode: 'no-cors', cache: 'no-store' }).catch(() => {
          if (done) return;
          msg.textContent = 'Can not reach the server from here.'; fb.hidden = false;
        });
      });
    }

    if (kind === 'strategy') {
      frame.classList.add('is-fluid');
      const offline = $('[data-offline]', game);
      const titleEl = $('[data-game-title]', game);
      (async () => {
        let ok = false, name = '';
        try {
          const r = await fetch(src, { cache: 'no-store' });
          ok = r.ok;
          if (ok) {
            const html = await r.text();
            const m = html.match(/<title>([^<]+)<\/title>/i);
            if (m) name = m[1].trim();
          }
        } catch (e) { ok = false; }
        if (name) {
          titleEl.textContent = name;
          const fl = $('[data-game-title-link]'); if (fl) fl.textContent = name;
        }
        if (!ok) {
          poster.hidden = true; offline.hidden = false;
          $$('[data-strat-link], [data-load]', game).forEach((el) => { el.hidden = true; });
        }
      })();
      $('[data-load]', game).addEventListener('click', () => {
        game.classList.add('is-active');
        poster.hidden = true;
        const f = makeFrame((titleEl.textContent || 'Strategy game') + ' (playable)');
        stage.classList.add('is-live');
        if (fsBtn) fsBtn.hidden = false;
        f.addEventListener('load', () => { try { f.focus(); } catch (e) {} });
        game.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'start' });
      });
    }
  });
})();
