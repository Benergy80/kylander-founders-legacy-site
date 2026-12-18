/* Kylander: Founders Legacy — hand-drawn lightning engine.
   Cel-style bolts that "boil" on twos (12 fps), rain, ground swirls and
   spirit faces for the Dark Quickening. No dependencies. */
(function () {
  'use strict';

  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);

  // ---------- canvas helper ----------
  function fit(canvas, maxDpr) {
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr || 1.75);
    const r = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width * dpr));
    const h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    return { w, h, dpr };
  }

  // ---------- bolt geometry ----------
  function displace(x0, y0, x1, y1, detail, rough) {
    let pts = [[x0, y0], [x1, y1]];
    let d = Math.hypot(x1 - x0, y1 - y0) * rough;
    for (let i = 0; i < detail; i++) {
      const next = [pts[0]];
      for (let j = 0; j < pts.length - 1; j++) {
        const a = pts[j], b = pts[j + 1];
        const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const len = Math.hypot(dx, dy) || 1;
        const o = rand(-d, d);
        next.push([mx - (dy / len) * o, my + (dx / len) * o], b);
      }
      pts = next; d *= 0.52;
    }
    return pts;
  }

  function makeBolt(x0, y0, x1, y1, o) {
    o = o || {};
    const detail = o.detail || 6;
    const main = displace(x0, y0, x1, y1, detail, o.rough || 0.2);
    const paths = [{ pts: main, w: 1 }];
    const nb = o.branches == null ? 3 : o.branches;
    for (let i = 0; i < nb; i++) {
      const k = Math.floor(rand(0.15, 0.75) * main.length);
      const p = main[k];
      const ang = Math.atan2(y1 - y0, x1 - x0) + rand(0.35, 0.9) * (Math.random() < 0.5 ? -1 : 1);
      const len = Math.hypot(x1 - x0, y1 - y0) * rand(0.12, 0.38);
      const br = displace(p[0], p[1], p[0] + Math.cos(ang) * len, p[1] + Math.sin(ang) * len, detail - 2, 0.28);
      paths.push({ pts: br, w: rand(0.35, 0.6) });
    }
    return paths;
  }

  // jittered stroke: "boiling" hand-drawn line, re-seeded at 12 fps
  function strokePath(ctx, pts, jit, seed) {
    let s = seed;
    const rnd = () => { s = (s * 16807) % 2147483647; return (s / 2147483647) - 0.5; };
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const jx = i === 0 || i === pts.length - 1 ? 0 : rnd() * jit;
      const jy = i === 0 || i === pts.length - 1 ? 0 : rnd() * jit;
      if (i === 0) ctx.moveTo(p[0] + jx, p[1] + jy); else ctx.lineTo(p[0] + jx, p[1] + jy);
    }
    ctx.stroke();
  }

  const STYLES = {
    fair: { glow: 'rgba(90,160,255,', outer: 'rgba(120,190,255,', core: 'rgba(246,252,255,', comp: 'lighter' },
    dark: { glow: 'rgba(179,36,43,', outer: 'rgba(214,58,70,', core: 'rgba(4,5,8,', comp: 'source-over' },
    pale: { glow: 'rgba(90,150,230,', outer: 'rgba(150,200,245,', core: 'rgba(230,244,255,', comp: 'lighter' }
  };

  function drawBolt(ctx, bolt, width, alpha, style, seed) {
    const st = STYLES[style] || STYLES.fair;
    ctx.save();
    ctx.lineJoin = 'miter'; ctx.lineCap = 'round'; ctx.miterLimit = 3;
    for (const p of bolt) {
      const w = width * p.w;
      const jit = Math.max(1, w * 0.9);
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = st.glow + (0.12 * alpha) + ')'; ctx.lineWidth = w * 9; strokePath(ctx, p.pts, jit * 2, seed + 7);
      ctx.strokeStyle = st.glow + (0.22 * alpha) + ')'; ctx.lineWidth = w * 4.5; strokePath(ctx, p.pts, jit * 1.5, seed + 3);
      ctx.globalCompositeOperation = st.comp;
      ctx.strokeStyle = st.outer + (0.95 * alpha) + ')'; ctx.lineWidth = w * 2.3; strokePath(ctx, p.pts, jit, seed);
      ctx.strokeStyle = st.core + Math.min(1, alpha * 1.1) + ')'; ctx.lineWidth = Math.max(1, w * 0.9); strokePath(ctx, p.pts, jit * 0.6, seed);
    }
    ctx.restore();
  }

  // ---------- spirit faces (cel "screaming skull" heads) ----------
  function drawFace(ctx, x, y, r, rot, alpha, style, seed) {
    const st = STYLES[style] || STYLES.fair;
    let s = seed;
    const rnd = () => { s = (s * 16807) % 2147483647; return (s / 2147483647) - 0.5; };
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    const ring = (rx, ry, cy, n) => {
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * TAU;
        const jx = rnd() * r * 0.08, jy = rnd() * r * 0.08;
        const px = Math.cos(a) * rx + jx, py = cy + Math.sin(a) * ry + jy;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };
    ctx.strokeStyle = st.glow + (0.25 * alpha) + ')'; ctx.lineWidth = r * 0.28;
    ring(r * 0.72, r, 0, 14); ctx.stroke();
    ctx.strokeStyle = st.outer + (0.9 * alpha) + ')'; ctx.lineWidth = Math.max(1.2, r * 0.08);
    ring(r * 0.72, r, 0, 14); ctx.stroke();
    // eye sockets and a long screaming mouth
    ctx.fillStyle = 'rgba(2,3,5,' + (0.85 * alpha) + ')';
    ctx.globalCompositeOperation = 'source-over';
    ring(r * 0.16, r * 0.2, -r * 0.3, 8); ctx.translate(-r * 0.26, 0); ctx.fill(); ctx.translate(r * 0.52, 0); ring(r * 0.16, r * 0.2, -r * 0.3, 8); ctx.fill(); ctx.translate(-r * 0.26, 0);
    ring(r * 0.2, r * 0.42, r * 0.36, 10); ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = st.core.indexOf('4,5,8') > -1 ? st.outer + (0.8 * alpha) + ')' : st.core + (0.7 * alpha) + ')';
    ctx.lineWidth = Math.max(1, r * 0.05);
    ring(r * 0.2, r * 0.42, r * 0.36, 10); ctx.stroke();
    ctx.restore();
  }

  // ---------- figure silhouette (the one receiving the Quickening) ----------
  function drawFigure(ctx, x, y, h, rim) {
    const u = h / 100;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#020305';
    ctx.beginPath();
    // head
    ctx.ellipse(0, -88 * u, 6.2 * u, 7.4 * u, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    // torso, arms flung up and out, legs braced
    ctx.moveTo(-9 * u, -78 * u);
    ctx.lineTo(-20 * u, -86 * u); ctx.lineTo(-34 * u, -104 * u); ctx.lineTo(-30 * u, -107 * u); ctx.lineTo(-15 * u, -92 * u);
    ctx.lineTo(-8 * u, -82 * u);
    ctx.lineTo(8 * u, -82 * u);
    ctx.lineTo(16 * u, -90 * u); ctx.lineTo(30 * u, -110 * u); ctx.lineTo(34 * u, -107 * u); ctx.lineTo(21 * u, -85 * u);
    ctx.lineTo(10 * u, -76 * u);
    ctx.lineTo(11 * u, -44 * u); ctx.lineTo(20 * u, -3 * u); ctx.lineTo(13 * u, 0); ctx.lineTo(3 * u, -36 * u);
    ctx.lineTo(-3 * u, -36 * u); ctx.lineTo(-13 * u, 0); ctx.lineTo(-20 * u, -3 * u); ctx.lineTo(-11 * u, -44 * u);
    ctx.closePath();
    ctx.fill();
    // sword in the raised right hand
    ctx.strokeStyle = '#020305'; ctx.lineWidth = 2.2 * u; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(31 * u, -108 * u); ctx.lineTo(52 * u, -150 * u); ctx.stroke();
    if (rim > 0.02) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(200,230,255,' + (0.6 * rim) + ')'; ctx.lineWidth = 1.4 * u;
      ctx.beginPath(); ctx.moveTo(31 * u, -108 * u); ctx.lineTo(52 * u, -150 * u); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, -88 * u, 6.2 * u, 7.4 * u, 0, -1.2, 1.2); ctx.stroke();
    }
    ctx.restore();
  }

  // ---------- loop manager: pauses offscreen and when hidden ----------
  function loop(canvas, frame) {
    let raf = 0, visible = false, running = false, last = 0;
    const tick = (t) => {
      if (!running) return;
      const dt = Math.min(64, t - (last || t)); last = t;
      frame(t, dt);
      raf = requestAnimationFrame(tick);
    };
    const start = () => { if (running || REDUCED) return; running = true; last = 0; raf = requestAnimationFrame(tick); };
    const stop = () => { running = false; cancelAnimationFrame(raf); };
    const io = new IntersectionObserver((es) => { visible = es[0].isIntersecting; (visible && !document.hidden) ? start() : stop(); }, { rootMargin: '80px' });
    io.observe(canvas);
    document.addEventListener('visibilitychange', () => { (visible && !document.hidden) ? start() : stop(); });
    return { start, stop, get running() { return running; } };
  }

  // ---------- Weather: rain + far lightning, drives a --flash variable ----------
  function Weather(canvas, opts) {
    opts = opts || {};
    const ctx = canvas.getContext('2d');
    const flashEl = opts.flashEl;
    let size = fit(canvas, 1.5), drops = [], bolts = [], next = rand(1500, 3500), flash = 0, flashT = -1;
    const mode = opts.mode || 'hero';
    function seedRain() {
      const n = opts.rain === false ? 0 : Math.round((size.w * size.h) / (mode === 'hero' ? 7000 : 11000) / size.dpr);
      drops = Array.from({ length: n }, () => ({ x: Math.random() * size.w, y: Math.random() * size.h, l: rand(10, 26) * size.dpr, v: rand(0.9, 1.6) * size.dpr, a: rand(0.06, 0.2) }));
    }
    seedRain();
    function spawn() {
      const w = size.w, h = size.h;
      let x0, y0, x1, y1, width;
      if (mode === 'mini') {
        const a = rand(0, TAU), r = Math.min(w, h) * 0.42;
        x0 = w / 2; y0 = h / 2; x1 = w / 2 + Math.cos(a) * r; y1 = h / 2 + Math.sin(a) * r; width = 1.6 * size.dpr;
        bolts.push({ b: makeBolt(x0, y0, x1, y1, { detail: 5, branches: 1, rough: 0.3 }), life: 0, dur: rand(160, 320), w: width });
        return;
      }
      x0 = rand(0.1, 0.9) * w; y0 = -10;
      x1 = x0 + rand(-0.25, 0.25) * w; y1 = rand(mode === 'storm' ? 0.55 : 0.35, mode === 'storm' ? 0.95 : 0.7) * h;
      width = (mode === 'hero' ? rand(1.4, 2.4) : rand(1.6, 2.8)) * size.dpr;
      bolts.push({ b: makeBolt(x0, y0, x1, y1, { detail: 7, branches: Math.round(rand(2, 5)), rough: 0.22 }), life: 0, dur: rand(260, 520), w: width });
      flashT = 0;
    }
    function flashCurve(t) {
      // double flicker: on, dip, on, fade
      if (t < 60) return 1; if (t < 110) return 0.25; if (t < 170) return 0.85; if (t < 520) return 0.85 * (1 - (t - 170) / 350); return 0;
    }
    function frame(t, dt) {
      ctx.clearRect(0, 0, size.w, size.h);
      // rain
      if (drops.length) {
        ctx.lineWidth = Math.max(1, size.dpr * 0.8); ctx.lineCap = 'round';
        for (const d of drops) {
          d.y += d.v * dt * 0.9; d.x -= d.v * dt * 0.14;
          if (d.y > size.h) { d.y = -d.l; d.x = Math.random() * size.w * 1.1; }
          if (d.x < -20) d.x = size.w + 10;
          ctx.strokeStyle = 'rgba(170,205,240,' + (d.a + flash * 0.25) + ')';
          ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.l * 0.16, d.y - d.l); ctx.stroke();
        }
      }
      // lightning
      next -= dt;
      if (next <= 0) {
        spawn();
        next = mode === 'mini' ? rand(90, 260) : mode === 'storm' ? rand(2200, 5200) : rand(4200, 9000);
        if (mode !== 'mini' && Math.random() < 0.3) setTimeout(spawn, rand(120, 260));
      }
      const step = Math.floor(t / 83); // on twos
      for (let i = bolts.length - 1; i >= 0; i--) {
        const B = bolts[i]; B.life += dt;
        const k = B.life / B.dur;
        if (k >= 1) { bolts.splice(i, 1); continue; }
        const a = k < 0.15 ? 1 : (1 - k) * 1.15;
        drawBolt(ctx, B.b, B.w, Math.min(1, a), 'fair', step * 31 + i * 97 + 1);
      }
      if (flashT >= 0) { flashT += dt; flash = flashCurve(flashT); if (flashT > 560) flashT = -1; }
      else flash = 0;
      if (flash > 0 && mode !== 'mini') {
        ctx.fillStyle = 'rgba(160,205,255,' + (flash * (mode === 'hero' ? 0.07 : 0.1)) + ')';
        ctx.fillRect(0, 0, size.w, size.h);
      }
      if (flashEl) flashEl.style.setProperty('--flash', flash.toFixed(3));
    }
    const L = loop(canvas, frame);
    new ResizeObserver(() => { size = fit(canvas, 1.5); seedRain(); }).observe(canvas);
    if (REDUCED) {
      // still frame: a single frozen bolt, no motion
      ctx.clearRect(0, 0, size.w, size.h);
      if (mode !== 'mini') drawBolt(ctx, makeBolt(size.w * 0.72, -10, size.w * 0.6, size.h * 0.6, { detail: 7, branches: 3 }), 1.6 * size.dpr, 0.55, 'fair', 11);
    }
    return { strike: spawn, loop: L };
  }

  // ---------- Quickening stage ----------
  function Quickening(canvas, opts) {
    opts = opts || {};
    const ctx = canvas.getContext('2d');
    let size = fit(canvas, 1.5);
    let mode = 'fair', burstT = -1, bolts = [], faces = [], flash = 0, idleNext = 600;
    const BURST = 3600;
    // with opts.focal the lightning aims at a figure inside a real plate image (CSS px in, device px out)
    const real = typeof opts.focal === 'function';
    const focal = () => {
      if (real) { const f = opts.focal(); return { x: f.x * size.dpr, y: f.y * size.dpr, h: f.h * size.dpr }; }
      return { x: size.w * (size.w > size.h * 1.1 ? 0.8 : 0.5), y: size.h * (size.w > size.h * 1.1 ? 0.8 : 0.9) };
    };
    const figH = () => real ? Math.max(20, focal().h) : Math.min(size.h * 0.34, size.w * 0.3);

    function addSkyBolt(strong) {
      const f = focal();
      const x0 = f.x + rand(-0.45, 0.45) * size.w, y0 = -20;
      const tx = f.x + rand(-0.02, 0.02) * size.w, ty = real ? f.y + figH() * rand(-0.3, 0.1) : f.y - figH() * rand(0.85, 1.4);
      bolts.push({ b: makeBolt(x0, y0, tx, ty, { detail: 7, branches: Math.round(rand(2, 5)), rough: 0.2 }), life: 0, dur: rand(240, 520), w: (strong ? rand(2.2, 3.4) : rand(1.2, 2)) * size.dpr });
    }
    function addGroundArc() {
      const f = focal();
      const a = rand(Math.PI * 1.05, Math.PI * 1.95);
      const r = figH() * rand(0.7, 1.6);
      bolts.push({ b: makeBolt(f.x, real ? f.y : f.y - figH() * 0.5, f.x + Math.cos(a) * r * 1.4, f.y + Math.sin(a) * r * 0.25 - figH() * 0.1, { detail: 5, branches: 1, rough: 0.32 }), life: 0, dur: rand(140, 280), w: rand(1, 1.8) * size.dpr });
    }
    function addFace() {
      if (real) return;
      faces.push({ a: rand(0, TAU), r0: figH() * rand(0.5, 1.1), life: 0, dur: rand(1200, 2000), size: figH() * rand(0.13, 0.22), spin: rand(0.0016, 0.0028) * (Math.random() < 0.5 ? -1 : 1) });
    }
    function swirl(t, k) {
      const f0 = focal(), H = figH();
      const f = real ? { x: f0.x, y: f0.y + H * 0.62 } : f0;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const rx = H * (0.6 + i * 0.42), ry = rx * 0.18;
        ctx.setLineDash([rx * 0.35, rx * 0.22]);
        ctx.lineDashOffset = -t * 0.06 * (i % 2 ? 1 : -1) * size.dpr;
        ctx.strokeStyle = (mode === 'dark' ? 'rgba(214,58,70,' : 'rgba(150,205,255,') + (0.5 * k / (i + 1)) + ')';
        ctx.lineWidth = (3 - i * 0.5) * size.dpr;
        ctx.beginPath(); ctx.ellipse(f.x, f.y, rx, ry, 0, 0, TAU); ctx.stroke();
      }
      ctx.setLineDash([]);
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, H * 1.6);
      g.addColorStop(0, (mode === 'dark' ? 'rgba(179,36,43,' : 'rgba(143,208,255,') + (0.35 * k) + ')');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(f.x - H * 1.6, f.y - H * 1.6, H * 3.2, H * 3.2);
      ctx.restore();
    }
    function frame(t, dt) {
      ctx.clearRect(0, 0, size.w, size.h);
      const f = focal(), H = figH();
      let k = 0;
      if (burstT >= 0) {
        burstT += dt; k = burstT < 300 ? burstT / 300 : burstT > BURST - 900 ? Math.max(0, (BURST - burstT) / 900) : 1;
        if (Math.random() < 0.22 * (dt / 16)) addSkyBolt(Math.random() < 0.4);
        if (Math.random() < 0.35 * (dt / 16)) addGroundArc();
        if (Math.random() < (mode === 'dark' ? 0.06 : 0.025) * (dt / 16)) addFace();
        flash = Math.max(flash * 0.86, Math.random() < 0.08 ? rand(0.4, 1) * k : 0);
        if (burstT >= BURST) { burstT = -1; if (opts.onEnd) opts.onEnd(mode); }
      } else {
        idleNext -= dt; flash *= 0.85;
        if (idleNext <= 0) { addGroundArc(); idleNext = rand(500, 1600); }
      }
      // sky tint
      if (flash > 0.01) {
        ctx.fillStyle = (mode === 'dark' ? 'rgba(120,20,30,' : 'rgba(150,200,255,') + (flash * 0.12) + ')';
        ctx.fillRect(0, 0, size.w, size.h);
      }
      swirl(t, Math.max(0.18, k));
      const step = Math.floor(t / 83);
      for (let i = faces.length - 1; i >= 0; i--) {
        const F = faces[i]; F.life += dt; const q = F.life / F.dur;
        if (q >= 1) { faces.splice(i, 1); continue; }
        F.a += F.spin * dt;
        const rr = F.r0 * (1 + q * 0.8);
        const fx = f.x + Math.cos(F.a) * rr * 1.3, fy = f.y - H * 0.6 - q * H * 1.1 + Math.sin(F.a) * rr * 0.35;
        const al = q < 0.2 ? q / 0.2 : (1 - q);
        drawFace(ctx, fx, fy, F.size * (0.8 + q * 0.6), Math.sin(F.a) * 0.4, al, mode, step * 13 + i * 7 + 3);
      }
      for (let i = bolts.length - 1; i >= 0; i--) {
        const B = bolts[i]; B.life += dt; const q = B.life / B.dur;
        if (q >= 1) { bolts.splice(i, 1); continue; }
        drawBolt(ctx, B.b, B.w, q < 0.2 ? 1 : (1 - q) * 1.2, mode, step * 31 + i * 101 + 5);
      }
      if (!real) drawFigure(ctx, f.x, f.y, H, Math.max(flash, k * 0.6));
      if (opts.flashEl) opts.flashEl.style.setProperty('--flash', flash.toFixed(3));
    }
    const L = loop(canvas, frame);
    new ResizeObserver(() => { size = fit(canvas, 1.5); if (REDUCED) still(); }).observe(canvas);

    function still() {
      // reduced motion: one composed frame
      size = fit(canvas, 1.5);
      ctx.clearRect(0, 0, size.w, size.h);
      bolts = []; faces = [];
      for (let i = 0; i < 4; i++) addSkyBolt(i === 0);
      if (mode === 'dark') for (let i = 0; i < 3; i++) addFace();
      swirl(0, burstT >= 0 ? 1 : 0.3);
      const f = focal(), H = figH();
      faces.forEach((F, i) => drawFace(ctx, f.x + Math.cos(F.a) * F.r0 * 1.3, f.y - H * (0.9 + i * 0.3), F.size, 0, 0.9, mode, 9 + i));
      bolts.forEach((B, i) => drawBolt(ctx, B.b, B.w, 0.9, mode, 17 + i));
      if (!real) drawFigure(ctx, f.x, f.y, H, 0.6);
      bolts = []; faces = [];
    }
    if (REDUCED) requestAnimationFrame(still);

    return {
      setMode(m) { mode = m; if (REDUCED) still(); },
      burst() {
        burstT = 0; flash = 1;
        for (let i = 0; i < 3; i++) addSkyBolt(true);
        if (REDUCED) { still(); burstT = -1; if (opts.onEnd) setTimeout(() => opts.onEnd(mode), 400); }
        else L.start();
      }
    };
  }

  // ---------- Eras: drifting terrain contour lines for the strategy poster ----------
  function Eras(canvas) {
    const ctx = canvas.getContext('2d');
    let size = fit(canvas, 1.5);
    function draw(t) {
      const { w, h } = size;
      ctx.clearRect(0, 0, w, h);
      const rows = 26;
      for (let r = 0; r < rows; r++) {
        const y0 = h * (0.2 + (r / rows) * 0.85);
        ctx.beginPath();
        for (let x = 0; x <= w; x += 6 * size.dpr) {
          const u = x / w;
          const env = Math.exp(-Math.pow((u - 0.62) * 2.2, 2)) * 0.9 + 0.1;
          const y = y0 - env * h * 0.12 * (Math.sin(u * 9 + r * 0.55 + t * 0.00018) * 0.6 + Math.sin(u * 23 - r * 0.3 + t * 0.00011) * 0.25 + 0.5);
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        const lit = r === 17;
        ctx.strokeStyle = lit ? 'rgba(179,36,43,.65)' : 'rgba(127,157,184,' + (0.08 + (r / rows) * 0.16) + ')';
        ctx.lineWidth = (lit ? 1.6 : 1) * size.dpr;
        ctx.stroke();
      }
    }
    const L = loop(canvas, (t) => draw(t));
    new ResizeObserver(() => { size = fit(canvas, 1.5); if (REDUCED) draw(0); }).observe(canvas);
    if (REDUCED) requestAnimationFrame(() => draw(0));
    return L;
  }

  window.KBolts = { Weather, Quickening, Eras, REDUCED, fit };
})();
