// Kylander: The Long Gathering — input, HUD and screens
(function () {
'use strict';
const K = window.K;
const TILE = K.TILE;
const A = K.art;

const UI = K.ui = {
  screen: 'title', LW: 1280, LH: 720, regions: [], prevRegions: [], mouse: { x: 640, y: 360, down: false, btn: 0, inside: false },
  keys: {}, mode: null, t: 0, tip: null, drag: null, miniDrag: false, lastClick: { t: 0, id: 0 }, sel: { node: 0 },
  draft: null, toast: null, buildMenu: false, zoom: 1,
};
const FONT = '"Avenir Next", "Segoe UI", system-ui, -apple-system, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';
const C = { bg: '#07090d', panel: 'rgba(10,14,22,0.92)', panel2: 'rgba(16,22,34,0.95)', edge: '#3c5a78', edgeL: '#6f9cc8', text: '#dfeaf5', dim: '#8aa0b8', elec: '#bfe8ff', red: '#b3242b', gold: '#ffe080', dark: '#a070ff' };
UI.C = C;

// ------------------------------------------------------------------ helpers
function region(x, y, w, h, opts) { UI.regions.push(Object.assign({ x, y: y - (UI.scrollY || 0), w, h }, opts)); }
function inRect(px, py, r) { return px >= r.x && py >= r.y && px < r.x + r.w && py < r.y + r.h; }
function hit(x, y, w, h) { if (UI.touch && !UI.touchDown) return false; return inRect(UI.mouse.x, UI.mouse.y + (UI.scrollY || 0), { x, y, w, h }); }
function panel(ctx, x, y, w, h, opts) {
  opts = opts || {};
  ctx.fillStyle = opts.fill || C.panel; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = opts.edge || C.edge; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  if (opts.accent) { ctx.fillStyle = opts.accent; ctx.fillRect(x, y, w, 2); }
}
// compact screens never draw type below 11 logical px (about 12 CSS px at the compact scale)
function fnt(f) { return UI.compact ? f.replace(/(\d+(?:\.\d+)?)px/, (m, n) => (+n < 11 ? 11 : +n) + 'px') : f; }
UI.fnt = fnt;
// on a touch screen the words follow the fingers: tap, long-press, no right-clicks
function tc(s) {
  if (!UI.touch || !s) return s;
  return String(s)
    .replace(/RIGHT-CLICK/g, 'TAP').replace(/Right-click/g, 'Tap').replace(/right-click/g, 'tap')
    .replace(/Double-click/g, 'Double-tap').replace(/double-click/g, 'double-tap')
    .replace(/Shift-click: remove\./g, '').replace(/Left-drag: select/g, 'Long-press and drag: select')
    .replace(/(?<!and )Drag a box/g, 'Long-press and drag a box').replace(/(?<!and )drag a box/g, 'long-press and drag a box')
    .replace(/(?<!and )Drag to select/g, 'Long-press and drag to select')
    .replace(/\bClick\b/g, 'Tap').replace(/\bclick\b/g, 'tap').replace(/\bclicks\b/g, 'taps').replace(/\bCLICK\b/g, 'TAP');
}
UI.tc = tc;
function text(ctx, s, x, y, opts) {
  opts = opts || {};
  s = tc(s);
  ctx.font = fnt(opts.font || ('500 13px ' + FONT));
  ctx.textAlign = opts.align || 'left'; ctx.textBaseline = opts.base || 'alphabetic';
  if (opts.ls !== undefined && 'letterSpacing' in ctx) ctx.letterSpacing = opts.ls + 'px';
  if (opts.shadow) { ctx.fillStyle = 'rgba(0,0,0,0.8)'; ctx.fillText(s, x + 1, y + 2); }
  ctx.fillStyle = opts.col || C.text; ctx.fillText(s, x, y);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
}
function wrapText(ctx, s, x, y, w, lh, opts) {
  ctx.font = fnt((opts && opts.font) || ('500 13px ' + FONT));
  const lines = K.wrap(ctx, tc(s), w);
  lines.forEach((l, i) => text(ctx, l, x, y + i * lh, opts));
  return lines.length * lh;
}
function button(ctx, x, y, w, h, label, onClick, opts) {
  opts = opts || {};
  const hov = hit(x, y, w, h) && !opts.disabled;
  ctx.fillStyle = opts.disabled ? 'rgba(20,24,32,0.8)' : hov ? 'rgba(60,90,120,0.95)' : (opts.primary ? 'rgba(36,58,84,0.95)' : 'rgba(18,26,38,0.95)');
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = opts.disabled ? '#2a3442' : hov ? C.elec : (opts.primary ? C.edgeL : C.edge); ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  if (opts.primary && !opts.disabled) { ctx.fillStyle = C.red; ctx.fillRect(x, y, 3, h); }
  text(ctx, label, x + w / 2, y + h / 2 + 1, { align: 'center', base: 'middle', font: (opts.font || ('600 14px ' + FONT)), col: opts.disabled ? '#5a6878' : (hov ? '#ffffff' : C.text), ls: opts.ls });
  region(x, y, w, h, { onClick: opts.disabled ? null : onClick, cursor: 'move', tip: opts.tip, label });
}
UI.toastMsg = function (s) { UI.toast = { s, t: 2.2 }; };
// say how short you are, and that the workers are on it
function short(cost) { const G = K.game, have = G ? Math.floor(G.res.qe) : 0; return 'Not enough Quickening: need ' + cost + ', you have ' + have + '.' + (G && G.ents.some((e) => e.alive && e.worker && e.owner === 0 && e.order.t === 'gather') ? ' Your workers are bringing more in.' : ' Put your workers on a glowing stone.'); }
UI.h = { region, button, text, panel, hit, wrapText: (...a) => wrapText(...a), FONT, SERIF };

// ------------------------------------------------------------------ input
UI.attach = function (canvas) {
  UI.canvas = canvas;
  const toLogical = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * UI.LW, y: (e.clientY - r.top) / r.height * UI.LH };
  };
  const fromTouch = () => performance.now() - (UI.lastTouchT || -1e9) < 900;
  canvas.addEventListener('mousemove', (e) => { if (fromTouch()) return; if (UI.touch && !UI.touchDevice) UI.touch = false; const p = toLogical(e); UI.mouse.x = p.x; UI.mouse.y = p.y; UI.mouse.inside = true; onMove(); });
  canvas.addEventListener('mouseleave', () => { UI.mouse.inside = false; });
  canvas.addEventListener('mouseenter', () => { UI.mouse.inside = true; });
  canvas.addEventListener('mousedown', (e) => { if (fromTouch()) { e.preventDefault(); return; } UI.touch = false; canvas.focus(); K.audio.init(); const p = toLogical(e); UI.mouse.x = p.x; UI.mouse.y = p.y; UI.mouse.inside = true; onDown(e.button, e.shiftKey, e.ctrlKey || e.metaKey); e.preventDefault(); });
  window.addEventListener('mouseup', (e) => { if (fromTouch()) return; const p = toLogical(e); UI.mouse.x = p.x; UI.mouse.y = p.y; onUp(e.button, e.shiftKey); });
  // any pointer movement over the page counts as being inside (some input tools never send mouseenter)
  window.addEventListener('mousemove', (e) => { if (e.target !== canvas || fromTouch()) return; const p = toLogical(e); UI.mouse.x = p.x; UI.mouse.y = p.y; UI.mouse.inside = true; });
  canvas.addEventListener('pointerover', (e) => { if (e.pointerType !== 'touch') UI.mouse.inside = true; });
  attachTouch(canvas, toLogical);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    if (UI.screen === 'game' && K.game) { const z = UI.zoom || 1; K.game.cam.x += e.deltaX * 0.8 / z; K.game.cam.y += e.deltaY * 0.8 / z; K.clampCam(); e.preventDefault(); }
    else if (UI.contentH && UI.contentH[UI.screen] > UI.LH) { UI.scroll[UI.screen] = (UI.scroll[UI.screen] || 0) + e.deltaY; e.preventDefault(); }
  }, { passive: false });
  window.addEventListener('keydown', (e) => {
    K.audio.init();
    const k = e.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Tab'].includes(k) || (UI.screen === 'game' && /^[0-9]$/.test(k) && (e.ctrlKey || e.metaKey))) e.preventDefault();
    UI.keys[k.toLowerCase()] = true;
    onKey(k, e);
  });
  window.addEventListener('keyup', (e) => { UI.keys[e.key.toLowerCase()] = false; });
  window.addEventListener('blur', () => { UI.keys = {}; });
};

// ------------------------------------------------------------------ touch
// tap = what a left click does on buttons and units, and what a right-click does on the field once
// something is selected (move, gather, attack, rally, take a head, question); long-press and drag = box;
// one finger drags the view, two fingers pan and pinch to zoom; long-press a button = its tooltip
const finger = new Map();
let gest = null;
function attachTouch(canvas, toLogical) {
  const down = (e) => {
    if (e.pointerType !== 'touch') return;
    e.preventDefault();
    UI.touch = true; UI.lastTouchT = performance.now(); K.audio.init();
    const p = toLogical(e);
    finger.set(e.pointerId, { x: p.x, y: p.y });
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointers may not capture */ }
    if (finger.size === 1) {
      UI.touchDown = true; UI.mouse.x = p.x; UI.mouse.y = p.y; UI.mouse.inside = false;
      const r = regionAt(p.x, p.y);
      gest = { kind: 'pending', id: e.pointerId, x0: p.x, y0: p.y, x: p.x, y: p.y, t0: performance.now(), region: r };
      if (r && r.mini) { UI.miniDrag = true; if (!(UI.mode && UI.mode.t === 'amove')) miniToCam(); gest.kind = 'mini'; }
    } else if (finger.size === 2) {
      const [a, b] = [...finger.values()];
      UI.drag = null; UI.miniDrag = false;
      gest = { kind: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: UI.zoom || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
    }
  };
  const move = (e) => {
    if (e.pointerType !== 'touch' || !finger.has(e.pointerId)) return;
    e.preventDefault();
    UI.lastTouchT = performance.now();
    const p = toLogical(e), f = finger.get(e.pointerId);
    const dx = p.x - f.x, dy = p.y - f.y;
    f.x = p.x; f.y = p.y;
    const G = UI.screen === 'game' ? K.game : null;
    if (!gest) return;
    if (gest.kind === 'pinch' && finger.size >= 2) {
      const [a, b] = [...finger.values()];
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      if (G) {
        const z = UI.zoom || 1;
        G.cam.x -= (cx - gest.cx) / z; G.cam.y -= (cy - gest.cy) / z; K.clampCam();
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        UI.setZoom(gest.z0 * d / gest.d0); UI.zoomed = true;
      } else if (UI.contentH[UI.screen] > UI.LH) UI.scroll[UI.screen] = (UI.scroll[UI.screen] || 0) - (cy - gest.cy);
      gest.cx = cx; gest.cy = cy;
      return;
    }
    if (e.pointerId !== gest.id) return;
    UI.mouse.x = p.x; UI.mouse.y = p.y;
    gest.x = p.x; gest.y = p.y;
    if (gest.kind === 'mini') { miniToCam(); return; }
    if (gest.kind === 'box') return; // the box follows UI.mouse
    if (gest.kind === 'tip') { UI.mouse.inside = true; return; }
    const moved = Math.hypot(p.x - gest.x0, p.y - gest.y0);
    if (gest.kind === 'pending' && moved > 12) gest.kind = 'pan';
    if (gest.kind === 'pan') {
      if (G && !(gest.region && gest.region.y > UI.LH - hb() - 2)) { const z = UI.zoom || 1; G.cam.x -= dx / z; G.cam.y -= dy / z; K.clampCam(); }
      else if (UI.contentH[UI.screen] > UI.LH) UI.scroll[UI.screen] = (UI.scroll[UI.screen] || 0) - dy;
    }
  };
  const up = (e) => {
    if (e.pointerType !== 'touch' || !finger.has(e.pointerId)) return;
    e.preventDefault();
    UI.lastTouchT = performance.now();
    const p = toLogical(e);
    finger.delete(e.pointerId);
    if (finger.size) { if (gest && gest.kind === 'pinch') gest = { kind: 'done' }; return; }
    UI.touchDown = false; UI.miniDrag = false;
    const g = gest; gest = null;
    UI.mouse.x = p.x; UI.mouse.y = p.y; UI.mouse.inside = false;
    if (!g) return;
    if (g.kind === 'pending' || (g.kind === 'mini' && Math.hypot(p.x - g.x0, p.y - g.y0) < 12)) tapAt(p.x, p.y);
    else if (g.kind === 'box') {
      UI.drag = null;
      const G = K.game;
      if (G && UI.screen === 'game') boxSelect(G, g.x0, g.y0, p.x, p.y, false);
    }
  };
  canvas.addEventListener('pointerdown', down, { passive: false });
  canvas.addEventListener('pointermove', move, { passive: false });
  canvas.addEventListener('pointerup', up, { passive: false });
  canvas.addEventListener('pointercancel', (e) => { if (e.pointerType !== 'touch') return; finger.delete(e.pointerId); if (!finger.size) { gest = null; UI.drag = null; UI.touchDown = false; UI.miniDrag = false; } });
  canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
}
// a held finger turns into a box (on the field) or a tooltip (on a button)
UI.touchTick = function () {
  if (!gest || gest.kind !== 'pending') return;
  if (performance.now() - gest.t0 < 420) return;
  const r = gest.region;
  if (r && r.tip) { gest.kind = 'tip'; UI.mouse.inside = true; return; }
  if (UI.screen === 'game' && K.game && !r && !UI.mode && !K.game.over && !UI.paused) {
    gest.kind = 'box';
    UI.drag = { x: gest.x0, y: gest.y0, shift: false };
    if (navigator.vibrate) try { navigator.vibrate(12); } catch (err) { /* ignore */ }
  }
};
// the heart of touch play
UI.showTouches = /[?&]showtouches=1/.test(location.search);
UI.touchMarks = [];
function tapAt(x, y) {
  UI.mouse.x = x; UI.mouse.y = y;
  if (UI.showTouches) UI.touchMarks.push({ x, y, t: 0 });
  const r = regionAt(x, y);
  const G = UI.screen === 'game' ? K.game : null;
  if (r && r.mini && G && UI.mode && UI.mode.t === 'amove') { onDown(0, false, false); return; }
  if (r) {
    if (r.onClick) { K.audio.sfx('click'); r.onClick(false, false); }
    else if (r.onDownLeft) r.onDownLeft(false);
    return;
  }
  if (!G || G.over || UI.paused || G.cine) return;
  const w = screenToWorld(x, y);
  if (UI.mode) { useMode(w, false); return; }
  const units = selectedUnits(G);
  if (units.length) {
    const foe = entityAt(G, w.x, w.y, true, (e) => e.npc || (K.hostile(units[0], e) && (e.downed || K.targetable(e))));
    if (foe) { contextOrder(G, w, false, foe); return; }
  }
  const t = entityAt(G, w.x, w.y, true);
  const now = performance.now();
  if (t && t.kind === 'unit' && t.owner === 0 && !t.npc) {
    if (UI.lastTap && UI.lastTap.id === t.id && now - UI.lastTap.t < 380) {
      G.sel = G.ents.filter((o) => o.alive && o.kind === 'unit' && o.owner === 0 && o.type === t.type && o.x > G.cam.x && o.x < G.cam.x + G.cam.w && o.y > G.cam.y && o.y < G.cam.y + G.cam.h).map((o) => o.id);
      UI.lastTap = null; ackSelect(G); return;
    }
    UI.lastTap = { id: t.id, t: now };
    G.sel = [t.id]; UI.buildMenu = false; ackSelect(G);
    return;
  }
  if (t && t.kind === 'building' && t.owner === 0) {
    const ws = units.filter((u) => u.worker);
    if (ws.length && (!t.done || (t.def.dropoff && ws.some((u) => u.carry > 0)))) { contextOrder(G, w, false); return; }
    G.sel = [t.id]; UI.buildMenu = false; ackSelect(G);
    return;
  }
  const selB = selectedEnts(G).find((e) => e.kind === 'building' && e.owner === 0 && e.def.trains);
  if (units.length || selB) { contextOrder(G, w, false); return; }
  if (t) { G.sel = [t.id]; ackSelect(G); }
}
UI.tapAt = tapAt;

function regionAt(x, y) {
  for (let i = UI.prevRegions.length - 1; i >= 0; i--) { const r = UI.prevRegions[i]; if (inRect(x, y, r)) return r; }
  return null;
}

function onMove() {
  if (UI.miniDrag && UI.miniRect) miniToCam();
}
function onDown(btn, shift, ctrl) {
  const r = regionAt(UI.mouse.x, UI.mouse.y);
  if (r && r.mini && btn === 0 && UI.mode && UI.mode.t === 'amove' && K.game) {
    const mm = UI.miniRect, G = K.game;
    const wx = (UI.mouse.x - mm.mx) / mm.sc * TILE, wy = (UI.mouse.y - mm.my) / mm.sc * TILE;
    const us = selectedUnits(G);
    if (us.length) { K.order(us, { t: 'amove', x: wx, y: wy }); K.audio.sfx('order'); G.marks.push({ x: wx, y: wy, t: 0, col: '#ff6a6a' }); }
    if (!shift) UI.mode = null;
    return;
  }
  if (r) {
    if (btn === 0 && r.onClick) { K.audio.sfx('click'); r.onClick(shift, ctrl); }
    else if (btn === 2 && r.onRight) r.onRight(shift);
    else if (btn === 0 && r.onDownLeft) r.onDownLeft(shift);
    if (r.block !== false) return;
  }
  if (UI.screen !== 'game' || !K.game || K.game.over || UI.paused || K.game.cine) return;
  const G = K.game;
  const w = screenToWorld(UI.mouse.x, UI.mouse.y);
  if (btn === 0) {
    if (UI.mode) { useMode(w, shift); return; }
    UI.drag = { x: UI.mouse.x, y: UI.mouse.y, shift, ctrl };
  } else if (btn === 2) {
    if (UI.mode) { UI.mode = null; return; }
    contextOrder(G, w, shift);
  }
}
function onUp(btn, shift) {
  UI.miniDrag = false;
  if (btn !== 0 || !UI.drag) return;
  const d = UI.drag; UI.drag = null;
  if (UI.screen !== 'game' || !K.game) return;
  const G = K.game;
  const dx = Math.abs(UI.mouse.x - d.x), dy = Math.abs(UI.mouse.y - d.y);
  if (dx > 6 || dy > 6) boxSelect(G, d.x, d.y, UI.mouse.x, UI.mouse.y, d.shift || shift);
  else clickSelect(G, d.shift || shift);
}

function screenToWorld(x, y) { const G = K.game, z = UI.zoom || 1; return { x: x / z + G.cam.x, y: y / z + G.cam.y }; }
function worldToScreen(x, y) { const G = K.game, z = UI.zoom || 1; return { x: (x - G.cam.x) * z, y: (y - G.cam.y) * z }; }
// zoom the battlefield (portrait screens start zoomed in); keeps the centre of the view where it was
UI.setZoom = function (z) {
  const G = K.game;
  z = K.clamp(z, 0.8, 2.4);
  if (G) {
    const old = UI.zoom || 1, cx = G.cam.x + UI.LW / old / 2, cy = G.cam.y + (UI.LH - hb()) / old / 2;
    UI.zoom = z; K.centerCam(cx, cy);
  } else UI.zoom = z;
};
UI.worldToScreen = worldToScreen;

function entityAt(G, wx, wy, finger, only) {
  // in a crowd, heroes win (then a fallen immortal, then whoever is already selected), and a finger gets a
  // larger reach than a mouse pointer
  let best = null, bd = 1e9;
  const reach = finger ? 1.45 : 1;
  for (const e of G.ents) {
    if (!e.alive) continue;
    if (e.kind === 'unit') {
      if (e.owner !== 0 && !e.npc && !K.visibleAt(e.x, e.y)) continue;
      if (only && !only(e)) continue;
      const cy = e.downed ? e.y - 6 : e.y - 20 * e.scale;
      const d = Math.hypot(wx - e.x, (wy - cy) * 0.8);
      const r = (e.downed ? 22 : e.hero ? 22 : 18) * e.scale * reach;
      const score = d - (e.hero ? 8 : 0) - (e.downed && e.immortal && e.owner !== 0 ? 10 : 0) - (G.sel.includes(e.id) ? 4 : 0);
      if (d < r && score < bd) { bd = score; best = e; }
    }
  }
  if (best || only) return best;
  for (const e of G.ents) {
    if (!e.alive) continue;
    if (e.kind === 'building') {
      if (e.owner !== 0 && !K.exploredAt(e.x, e.y)) continue;
      if (wx >= e.tx * TILE && wx < (e.tx + e.tw) * TILE && wy >= e.ty * TILE - A.ROOF * 2 + 6 && wy < (e.ty + e.th) * TILE) return e;
    } else if (e.kind === 'stone') {
      if (!K.exploredAt(e.x, e.y)) continue;
      if (wx >= e.tx * TILE - 2 && wx < (e.tx + 1) * TILE + 2 && wy >= (e.ty + 1) * TILE - 56 && wy < (e.ty + 1) * TILE) return e;
    } else if (e.kind === 'ley') {
      if (Math.hypot(wx - e.x, wy - e.y) < 26) return e;
    }
  }
  return null;
}
UI.entityAt = entityAt;

function selectedUnits(G) { return G.sel.map((id) => G.byId.get(id)).filter((e) => e && e.alive && e.kind === 'unit' && e.owner === 0 && !e.npc); }
function selectedEnts(G) { return G.sel.map((id) => G.byId.get(id)).filter((e) => e && e.alive); }

function boxSelect(G, x0, y0, x1, y1, add) {
  const a = screenToWorld(Math.min(x0, x1), Math.min(y0, y1)), b = screenToWorld(Math.max(x0, x1), Math.max(y0, y1));
  const picked = G.ents.filter((e) => e.alive && e.kind === 'unit' && e.owner === 0 && !e.npc && e.x >= a.x - 8 && e.x <= b.x + 8 && e.y - 16 >= a.y - 24 && e.y - 16 <= b.y + 8);
  if (!picked.length) { if (!add) G.sel = []; return; }
  if (add) { for (const e of picked) if (!G.sel.includes(e.id)) G.sel.push(e.id); }
  else G.sel = picked.map((e) => e.id);
  UI.buildMenu = false;
  ackSelect(G);
}
function clickSelect(G, add) {
  const w = screenToWorld(UI.mouse.x, UI.mouse.y);
  const e = entityAt(G, w.x, w.y);
  if (!e) { if (!add) G.sel = []; UI.buildMenu = false; return; }
  const now = performance.now();
  if (now - UI.lastClick.t < 320 && UI.lastClick.id === e.id && e.kind === 'unit' && e.owner === 0) {
    // double-click: everything of that type on screen
    G.sel = G.ents.filter((o) => o.alive && o.kind === 'unit' && o.owner === 0 && o.type === e.type && o.x > G.cam.x && o.x < G.cam.x + G.cam.w && o.y > G.cam.y && o.y < G.cam.y + G.cam.h).map((o) => o.id);
    UI.lastClick.t = 0; ackSelect(G); return;
  }
  UI.lastClick = { t: now, id: e.id };
  if (add && e.kind === 'unit' && e.owner === 0) {
    const i = G.sel.indexOf(e.id);
    if (i >= 0) G.sel.splice(i, 1); else G.sel.push(e.id);
  } else G.sel = [e.id];
  UI.buildMenu = false;
  ackSelect(G);
}
function ackSelect(G) {
  const us = selectedEnts(G);
  if (!us.length) return;
  const h = us.find((u) => u.hero);
  if (h) {
    K.audio.sfx('heroSelect');
    if (Math.random() < 0.08) K.say(h.hero, K.HEROES[h.hero].name, K.pick(K.HEROES[h.hero].quotes), 2.5);
  } else K.audio.sfx('select');
}

function contextOrder(G, w, shift, forced) {
  const units = selectedUnits(G);
  const target = forced || entityAt(G, w.x, w.y);
  const ents = selectedEnts(G);
  if (!units.length) {
    const b = ents.find((e) => e.kind === 'building' && e.owner === 0 && e.def.trains);
    if (b) { b.rally = target && target.kind === 'stone' ? { x: target.x, y: target.y, id: target.id } : { x: w.x, y: w.y }; K.audio.sfx('order'); G.marks.push({ x: w.x, y: w.y, t: 0, col: '#a8d4ff' }); }
    return;
  }
  K.audio.sfx('order');
  if (target) {
    if (target.kind === 'unit' && target.downed && K.hostile(units[0], target)) {
      const bh = units.filter((u) => u.canBehead);
      const rest = units.filter((u) => !u.canBehead);
      if (bh.length) { K.order([bh[0]], { t: 'behead', id: target.id }); if (bh.length > 1) K.order(bh.slice(1), { t: 'move', x: target.x, y: target.y }); }
      else UI.toastMsg('Only a hero can take a head.');
      if (rest.length) K.order(rest, { t: 'move', x: target.x, y: target.y });
      G.marks.push({ x: target.x, y: target.y, t: 0, col: '#ffffff' });
      return;
    }
    if (target.kind === 'unit' && target.npc) {
      const h = units.find((u) => u.hero);
      if (h) { K.order([h], { t: 'question', id: target.id }); K.order(units.filter((u) => u !== h), { t: 'move', x: target.x, y: target.y + 40 }); }
      else { UI.toastMsg('Send a hero to ask questions.'); K.order(units, { t: 'move', x: target.x, y: target.y + 40 }); }
      G.marks.push({ x: target.x, y: target.y, t: 0, col: '#ffe080' });
      return;
    }
    if (K.hostile(units[0], target) && K.targetable(target)) {
      K.order(units, { t: 'attack', id: target.id });
      G.marks.push({ x: target.x, y: target.y, t: 0, col: '#ff6a6a' });
      if (K.holyAt(target.x, target.y)) UI.toastMsg('That one is standing on Holy Ground. Nobody can fight there.');
      return;
    }
    if (target.kind === 'stone') {
      const ws = units.filter((u) => u.worker), rest = units.filter((u) => !u.worker);
      if (ws.length) K.order(ws, { t: 'gather', id: target.id });
      if (rest.length) K.order(rest, { t: 'move', x: target.x, y: target.y + 40 });
      G.marks.push({ x: target.x, y: target.y, t: 0, col: '#7fe6ff' });
      return;
    }
    if (target.kind === 'building' && target.owner === 0) {
      const ws = units.filter((u) => u.worker), rest = units.filter((u) => !u.worker);
      if (!target.done && ws.length) { K.order(ws, { t: 'build', id: target.id }); if (rest.length) K.order(rest, { t: 'move', x: w.x, y: w.y }); return; }
      if (target.def.dropoff && ws.some((u) => u.carry > 0)) {
        for (const u of ws) { if (u.carry > 0) { const s = G.ents.find((e) => e.kind === 'stone' && e.alive); if (s) { K.setOrder(u, { t: 'gather', id: s.id }); u.order.phase = 'back'; } } }
        return;
      }
    }
  }
  K.order(units, { t: 'move', x: w.x, y: w.y });
  G.marks.push({ x: w.x, y: w.y, t: 0, col: '#8fe08f' });
}

function useMode(w, shift) {
  const G = K.game, m = UI.mode;
  if (m.t === 'build') {
    const tx = Math.floor(w.x / TILE - K.BUILDINGS[m.type].w / 2 + 0.5), ty = Math.floor(w.y / TILE - K.BUILDINGS[m.type].h / 2 + 0.5);
    const ws = selectedUnits(G).filter((u) => u.worker);
    const err = K.placeBuilding(m.type, tx, ty, ws.length ? ws : []);
    if (err) { K.audio.sfx('deny'); UI.toastMsg(err); return; }
    if (!shift) { UI.mode = null; UI.buildMenu = false; }
  } else if (m.t === 'amove') {
    const units = selectedUnits(G);
    const target = entityAt(G, w.x, w.y);
    if (target && K.hostile(units[0], target) && K.targetable(target)) K.order(units, { t: 'attack', id: target.id });
    else K.order(units, { t: 'amove', x: w.x, y: w.y });
    G.marks.push({ x: w.x, y: w.y, t: 0, col: '#ff6a6a' }); K.audio.sfx('order');
    if (!shift) UI.mode = null;
  } else if (m.t === 'ability') {
    const h = G.byId.get(m.hero);
    if (!h || !h.alive) { UI.mode = null; return; }
    const target = entityAt(G, w.x, w.y);
    const err = K.cast(h, m.ab, w.x, w.y, target);
    if (err) { K.audio.sfx('deny'); UI.toastMsg(err); if (err === 'Pick an enemy.' || err === 'Too far.') return; }
    UI.mode = null;
  }
}

// ------------------------------------------------------------------ keys
function onKey(k, e) {
  const lower = k.toLowerCase();
  if (lower === 'm' && !e.ctrlKey && !e.metaKey) { toggleMute(); return; }
  if (UI.screen === 'title') { if (k === 'Enter') { titleContinue(); } return; }
  if (UI.screen === 'timeline') { if (k === 'Enter') beginSelected(); if (k === 'Escape') UI.go('title'); if (k === 'ArrowRight') UI.sel.node = Math.min(K.save.unlocked - 1, UI.sel.node + 1); if (k === 'ArrowLeft') UI.sel.node = Math.max(0, UI.sel.node - 1); return; }
  if (UI.screen === 'howto' || UI.screen === 'options') { if (k === 'Escape' || k === 'Enter') UI.go(UI.backTo || 'title'); return; }
  if (UI.screen === 'debrief') { if (k === 'Enter') UI.debriefNext(); return; }
  if (UI.screen === 'shithead') { K.sh.key(k, e); return; }
  if (UI.screen !== 'game' || !K.game) return;
  const G = K.game;
  if (G.over) { if (k === 'Enter' && G.over.t > 1.5) UI.finishMission(); return; }
  if (G.cine) return;
  if (k === 'Escape') { if (UI.mode) { UI.mode = null; return; } if (UI.buildMenu) { UI.buildMenu = false; return; } UI.paused = !UI.paused; G.paused = UI.paused; return; }
  if (lower === 'p') { UI.paused = !UI.paused; G.paused = UI.paused; return; }
  if (UI.paused) return;
  if (k === 'Tab') { cycleHero(G, e.shiftKey); return; }
  if (k === 'F2' || (k === '`')) { e.preventDefault && e.preventDefault(); UI.selectArmy(G); return; }
  if (k === ' ') { centerSelection(G); return; }
  if (k === '=' || k === '+') { UI.setZoom((UI.zoom || 1) * 1.15); UI.zoomed = true; return; }
  if (k === '-' || k === '_') { UI.setZoom((UI.zoom || 1) / 1.15); UI.zoomed = true; return; }
  if (/^[1-9]$/.test(k)) {
    if (e.ctrlKey || e.metaKey) { G.groups[k] = G.sel.slice(); UI.toastMsg('Group ' + k + ' set.'); }
    else if (G.groups[k]) {
      const now = performance.now();
      G.sel = G.groups[k].filter((id) => { const x = G.byId.get(id); return x && x.alive; });
      if (UI.lastGroup && UI.lastGroup.k === k && now - UI.lastGroup.t < 350) centerSelection(G);
      UI.lastGroup = { k, t: now };
      ackSelect(G);
    }
    return;
  }
  if (e.ctrlKey || e.metaKey) return;
  // command card hotkeys
  const cmds = UI.commands(G);
  const c = cmds.find((x) => x && x.key && x.key.toLowerCase() === lower);
  if (c) { if (c.enabled) { K.audio.sfx('click'); c.action(); } else { K.audio.sfx('deny'); if (c.why) UI.toastMsg(c.why); } }
}
function toggleMute() {
  K.audio.setMuted(!K.audio.muted);
  K.save.settings.mute = K.audio.muted; K.persist();
  UI.toastMsg(K.audio.muted ? 'Sound off (M)' : 'Sound on (M)');
}
function cycleHero(G, back) {
  const hs = K.HERO_ORDER.map((k) => G.heroes[k]).filter((h) => h && h.alive);
  if (!hs.length) return;
  const cur = hs.findIndex((h) => G.sel.length === 1 && G.sel[0] === h.id);
  const n = hs[(cur + (back ? -1 : 1) + hs.length) % hs.length];
  G.sel = [n.id]; K.centerCam(n.x, n.y); ackSelect(G);
}
function centerSelection(G) {
  const us = selectedEnts(G);
  if (us.length) { const x = us.reduce((s, u) => s + u.x, 0) / us.length, y = us.reduce((s, u) => s + u.y, 0) / us.length; K.centerCam(x, y); }
  else if (G.lastAlertPos) K.centerCam(G.lastAlertPos.x, G.lastAlertPos.y);
}

// ------------------------------------------------------------------ command card
UI.commands = function (G) {
  const ents = selectedEnts(G);
  const units = ents.filter((e) => e.kind === 'unit' && e.owner === 0 && !e.npc);
  const out = [];
  const pad = (n) => { while (out.length < n) out.push(null); };
  const N = G.eraDef.names;
  if (units.length) {
    const workers = units.filter((u) => u.worker);
    const hero = K.HERO_ORDER.map((k) => G.heroes[k]).find((h) => h && units.includes(h));
    if (UI.buildMenu && workers.length) {
      for (const type of ['house', 'barracks', 'tower', 'hq']) {
        const def = K.BUILDINGS[type];
        const cost = K.costOf(type);
        const ok = G.res.qe >= cost;
        out.push({ key: def.key, label: N[type], short: N[type], cost, icon: { b: type }, desc: def.desc + ' ' + G.eraDef.year + ' price: ' + cost + '.', enabled: ok, why: short(cost), action: () => { UI.mode = { t: 'build', type }; } });
      }
      out.push({ key: 'Escape', keyLabel: 'Esc', label: 'Back', short: 'Back', icon: { g: 'back' }, desc: 'Back to orders.', enabled: true, action: () => { UI.buildMenu = false; } });
      pad(8);
      return out;
    }
    if (hero) {
      for (const ab of K.HEROES[hero.hero].abilities) {
        const cd = hero.abil[ab.id] || 0;
        const locked = hero.level < ab.lvl;
        let cost = ab.cost || 0;
        if (ab.id === 'mead' && (K.holyAt(hero.x, hero.y) || G.perks.mead)) cost = 0;
        const enabled = !locked && cd <= 0 && G.res.qe >= cost && !hero.downed;
        out.push({
          key: ab.key, label: ab.name + ' (' + K.HEROES[hero.hero].name + ')', short: ab.name.split(' ').slice(-1)[0], cost: cost || null, icon: { a: ab.id },
          desc: (locked ? '[Unlocks at level ' + ab.lvl + '] ' : '') + ab.desc + ' Recharges in ' + ab.cd + 's.' + (ab.target === 'enemy' ? ' Then click an enemy.' : ab.target === 'point' ? ' Then click the ground.' : ''),
          cd, cdMax: ab.cd * (1 - (hero.cdr || 0)), locked, lockLvl: ab.lvl, enabled,
          why: locked ? 'Unlocks at level ' + ab.lvl + '.' : cd > 0 ? 'Not ready yet.' : short(ab.cost || 0),
          action: () => {
            if (ab.target === 'self') { const err = K.cast(hero, ab.id); if (err) { K.audio.sfx('deny'); UI.toastMsg(err); } }
            else UI.mode = { t: 'ability', hero: hero.id, ab: ab.id, target: ab.target, name: ab.name };
          },
        });
      }
      pad(4);
    } else if (workers.length) {
      out.push({ key: 'B', label: 'Build', short: 'Build', icon: { g: 'hammer' }, desc: 'Raise a building: ' + N.house + ', ' + N.barracks + ', ' + N.tower + ' or a new ' + N.hq + '.', enabled: true, action: () => { UI.buildMenu = true; } });
      out.push({ key: 'G', label: 'Gather', short: 'Gather', icon: { g: 'bolt' }, desc: 'Send to the nearest lightning-struck stone (or right-click a stone).', enabled: true, action: () => { for (const w of workers) K.autoGather(w); } });
      pad(4);
    } else pad(4);
    if (hero && workers.length) out.push({ key: 'B', label: 'Build', short: 'Build', icon: { g: 'hammer' }, desc: 'Raise a building.', enabled: true, action: () => { UI.buildMenu = true; } });
    else out.push(null);
    out.push({ key: 'A', label: 'Attack-move', short: 'Attack', icon: { g: 'sword' }, desc: 'Move to a spot, fighting anything on the way. Press A, then click the ground or the minimap.', enabled: true, action: () => { UI.mode = { t: 'amove' }; } });
    out.push({ key: 'S', label: 'Stop', short: 'Stop', icon: { g: 'stop' }, desc: 'Stop what they are doing.', enabled: true, action: () => { for (const u of units) K.setOrder(u, { t: 'idle' }); } });
    out.push({ key: 'H', label: 'Hold ground', short: 'Hold', icon: { g: 'hold' }, desc: 'Stand still and only fight what is in reach.', enabled: true, action: () => { for (const u of units) K.setOrder(u, { t: 'hold' }); } });
    return out;
  }
  const b = ents.find((e) => e.kind === 'building' && e.owner === 0);
  if (b && b.def.trains && b.done) {
    const keys = ['Q', 'W', 'E'];
    b.def.trains.forEach((role, i) => {
      const def = K.roleDef(role);
      const ok = G.res.qe >= def.cost && b.queue.length < 5;
      const nm = def.name || N[role];
      out.push({ key: keys[i], label: 'Train ' + nm, short: nm.split(' ').slice(-1)[0], cost: def.cost, icon: { u: def.look }, desc: roleDesc(role, G), enabled: ok, why: b.queue.length >= 5 ? 'Queue is full.' : short(def.cost), action: () => { const err = K.train(b, role); if (err) { K.audio.sfx('deny'); UI.toastMsg(err); } else K.audio.sfx('click'); } });
    });
    pad(4);
    if (b.def.upgrades) {
      G.upg = G.upg || {};
      for (const k of ['weapons', 'armour', 'drill']) {
        const up = K.UPGRADES[k], nm = K.UPGRADE_NAMES[G.era][k];
        const done = G.upg[k] === true, busy = b.research && b.research.k === k;
        out.push({ key: up.key, label: nm + (done ? ' (done)' : ''), short: done ? 'Done' : nm.split(' ')[0], cost: done ? null : up.cost, icon: { up: k }, desc: up.desc + ' Research takes 18 seconds.', done,
          cd: busy ? b.research.need - b.research.t : 0, cdMax: 18,
          enabled: !done && !b.research && G.res.qe >= up.cost, why: done ? 'Already done.' : b.research ? 'Already researching something.' : short(up.cost),
          action: () => { const err = K.researchUpgrade(b, k); if (err) { K.audio.sfx('deny'); UI.toastMsg(err); } } });
      }
    } else if (b.type === 'hq') {
      const own = K.ownedItems();
      (K.SHOP[G.era] || []).forEach(([id, cost], i) => {
        const it = K.ITEMS[id];
        const has = own.has(id);
        out.push({ key: ['Z', 'X'][i], label: 'Buy ' + it.name + (has ? ' (owned)' : ''), short: has ? 'Owned' : it.name.split(' ').slice(-1)[0], cost: has ? null : cost, icon: { item: id }, desc: it.desc + ' Hero gear: it goes to the first hero with a free ' + it.slot + ' slot, stays with him across eras, and can be swapped on the timeline.', enabled: !has && G.res.qe >= cost, why: has ? 'Already yours.' : short(cost), action: () => { const err = K.buyGear(id, cost); if (err) { K.audio.sfx('deny'); UI.toastMsg(err); } } });
      });
    }
    pad(8);
  }
  return out;
};
function roleDesc(role, G) {
  const r = K.roleDef(role);
  if (role === 'worker') return 'Gathers Quickening from struck stones and raises buildings. ' + (r.desc || '') + ' ' + r.hp + ' health.';
  if (r.desc) return r.desc + ' ' + Math.round(r.hp) + ' health.';
  const extra = { flash: ' Camera flash can stun.', ball: ' Slow to reload, hits hard.', paint: ' Fast and annoying.', zap: ' Long reach.' }[r.proj] || '';
  return (r.ranged ? 'Fights from range (' + r.range + ' tiles).' : 'Fights up close.') + ' ' + Math.round(r.hp) + ' health, ' + r.dmg + ' damage, ' + (r.armor || 0) + ' armour.' + extra;
}

// ------------------------------------------------------------------ HUD
const HUD_H = 116;
UI.HUD_H = HUD_H;
const hb = () => UI.hudBottom || HUD_H; // bottom HUD height: compact layouts use a taller two-row panel
// every fighter you have (heroes included, workers not): F2, or the ARMY button
UI.selectArmy = function (G) {
  G.sel = G.ents.filter((e) => e.alive && e.kind === 'unit' && e.owner === 0 && !e.npc && !e.worker && !e.downed).map((e) => e.id);
  UI.buildMenu = false; UI.mode = null;
  if (!G.sel.length) UI.toastMsg('No fighters yet.'); else ackSelect(G);
  const now = performance.now();
  if (UI.lastArmy && now - UI.lastArmy < 400) centerSelection(G);
  UI.lastArmy = now;
};
UI.clearSel = function (G) { G.sel = []; UI.mode = null; UI.buildMenu = false; };

// ------------------------------------------------------------------ compact HUD (phones, tablets held upright)
// laid out for a narrow screen: a short top bar, a small map and a goals chip, and at the bottom one row of
// hero chips with ARMY and CLEAR, then a 4x2 command card of finger-sized buttons
const CTOP = 46;
function drawHUDCompact(ctx, G) {
  const LW = UI.LW, LH = UI.LH, z = UI.zoom || 1, BOT = hb();
  G.hudH = BOT / z; G.hudTop = CTOP / z;
  // top bar: era, Quickening, kin, time, Menu
  ctx.fillStyle = 'rgba(6,9,14,0.94)'; ctx.fillRect(0, 0, LW, CTOP);
  ctx.fillStyle = C.edge; ctx.fillRect(0, CTOP, LW, 1);
  text(ctx, G.mission.date, 10, 30, { font: '700 18px ' + SERIF, col: C.elec, ls: 1 });
  let x = 66;
  A.icon(ctx, 'bolt', x, 15, 2, '#7fe6ff');
  text(ctx, String(Math.floor(G.res.qe)), x + 16, 30, { font: '700 16px ' + FONT, col: '#7fe6ff' });
  x += 74;
  A.icon(ctx, 'kin', x, 16, 2, '#a8d4ff');
  text(ctx, G.pop + '/' + G.popCap, x + 17, 30, { font: '700 15px ' + FONT, col: G.pop >= G.popCap ? '#ff9a9a' : C.text });
  x += 70;
  if (LW >= 420) { text(ctx, K.fmtTime(G.time), x, 30, { font: '600 14px ' + FONT, col: C.dim }); x += 56; }
  if (K.sandboxed && LW >= 560) text(ctx, 'PRACTICE · NOT SAVED', x, 30, { font: '700 11px ' + FONT, col: C.gold, ls: 1 });
  button(ctx, LW - 74, 1, 70, 44, 'Menu', () => { UI.paused = true; G.paused = true; }, { font: '600 14px ' + FONT });
  // minimap and the goals chip, top left
  const mmw = LW < 520 ? 112 : 150, mmh = Math.round(mmw * 0.7), mmx = 6, mmy = CTOP + 6;
  panel(ctx, mmx - 2, mmy - 2, mmw + 4, mmh + 4, { fill: 'rgba(6,9,14,0.9)' });
  const mm = K.render.minimap(ctx, G, mmx, mmy, mmw, mmh);
  UI.miniRect = mm;
  region(mm.mx, mm.my, mm.mw, mm.mh, { mini: true, onDownLeft: () => { UI.miniDrag = true; miniToCam(); }, cursor: 'move' });
  const objs = G.objectives.filter((o) => !o.hidden);
  const left = objs.filter((o) => !o.done && !o.optional).length;
  // the goals list opens when something changes, then folds away after ten seconds
  const sig = objs.map((o) => o.id + (o.done ? 1 : 0)).join();
  if (UI.objSig !== sig) { UI.objSig = sig; UI.objOpenUntil = G.time < 2 ? 0 : UI.t + 5; } // on a phone the list stays folded at the start (the briefing said it), and opens briefly on a change
  const open = UI.objOpenUntil > UI.t;
  const oy = mmy + mmh + 6;
  if (!open) {
    button(ctx, 4, oy, mmw + 4, 42, 'Goals · ' + left + ' to go', () => { UI.objOpenUntil = UI.t + 12; }, { font: '700 12px ' + FONT });
    UI.objBottom = oy + 42; UI.leftPanelW = mmw + 14;
  } else {
    const ow = Math.min(LW - 70, 330), tw = ow - 40;
    ctx.font = fnt('500 12px ' + FONT);
    const lay = objs.map((o) => { const l = K.wrap(ctx, tc(o.text) + (o.progress && !o.done ? '  ·  ' + o.progress : ''), tw); return l; });
    const ph = 36 + lay.reduce((n, l) => n + l.length * 16 + 4, 0);
    panel(ctx, 4, oy, ow, ph, { fill: 'rgba(6,9,14,0.9)' });
    text(ctx, 'GOALS  ·  tap to fold', 14, oy + 22, { font: '700 11px ' + FONT, col: C.dim, ls: 1.5 });
    let yy = oy + 42;
    objs.forEach((o, i) => {
      const col = o.done ? '#8fe0a0' : o.failed ? '#8a7a7a' : o.optional ? '#b8c4d0' : C.text;
      ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.strokeRect(12.5, yy - 9.5, 9, 9);
      if (o.done) { ctx.fillStyle = col; ctx.fillRect(14, yy - 8, 6, 6); }
      lay[i].forEach((l, j) => text(ctx, l, 28, yy + j * 16, { font: (o.optional ? 'italic 500 12px ' : '500 12px ') + FONT, col }));
      yy += lay[i].length * 16 + 4;
    });
    region(4, oy, ow, ph, { onClick: () => { UI.objOpenUntil = 0; } });
    UI.objBottom = oy + ph; UI.leftPanelW = ow + 10;
  }
  // dark quickening, a thin gauge on the right
  drawDarkGauge(ctx, G, LW - 24, CTOP + 10, 16, 120);
  // ---- bottom panel
  const by = LH - BOT;
  ctx.fillStyle = 'rgba(8,12,19,0.97)'; ctx.fillRect(0, by, LW, BOT);
  ctx.fillStyle = C.edge; ctx.fillRect(0, by, LW, 1);
  ctx.fillStyle = 'rgba(179,36,43,0.8)'; ctx.fillRect(0, by, 90, 2);
  region(0, by, LW, BOT, {});
  // row 1: hero chips, ARMY, CLEAR
  const hs = K.HERO_ORDER.map((k) => G.heroes[k]).filter((h) => h);
  const n = hs.length + 2, gap = 4, cw = (LW - 12 - (n - 1) * gap) / n, ch = 52, ry = by + 6;
  hs.forEach((u, i) => {
    const cx = 6 + i * (cw + gap), sel = G.sel.includes(u.id);
    panel(ctx, cx, ry, cw, ch, { fill: sel ? 'rgba(30,48,70,0.95)' : 'rgba(14,20,30,0.95)', edge: u.downed ? '#c04040' : sel ? C.elec : C.edge });
    ctx.imageSmoothingEnabled = false;
    if (u.downed) ctx.globalAlpha = 0.45;
    ctx.drawImage(A.portrait(u.look, 0), cx + 3, ry + 3, 34, 34);
    ctx.globalAlpha = 1;
    text(ctx, String(u.level), cx + cw - 6, ry + 18, { align: 'right', font: '700 15px ' + SERIF, col: C.gold });
    const name = K.HEROES[u.hero].name.replace('The ', '');
    ctx.font = fnt('700 11px ' + FONT);
    let nm = name; while (ctx.measureText(nm).width > cw - 8 && nm.length > 3) nm = nm.slice(0, -1);
    text(ctx, nm, cx + 4, ry + 48, { font: '700 11px ' + FONT, col: C.text });
    ctx.fillStyle = '#1a2230'; ctx.fillRect(cx + 40, ry + 26, cw - 46, 5);
    ctx.fillStyle = u.downed ? '#a03030' : '#6fd08a'; ctx.fillRect(cx + 40, ry + 26, (cw - 46) * Math.max(0, u.hp / u.maxHp), 5);
    if (u.downed) text(ctx, 'DOWN ' + Math.ceil(u.downT), cx + 20, ry + 24, { align: 'center', font: '700 11px ' + FONT, col: '#ff8080', shadow: true });
    region(cx, ry, cw, ch, { label: 'hero:' + u.hero, onClick: () => {
      const now = performance.now();
      if (UI.lastCard && UI.lastCard.id === u.id && now - UI.lastCard.t < 400) K.centerCam(u.x, u.y);
      UI.lastCard = { id: u.id, t: now };
      G.sel = [u.id]; UI.buildMenu = false; ackSelect(G);
    }, tip: { t: K.HEROES[u.hero].name + ' · level ' + u.level, d: K.HEROES[u.hero].title + ' Tap to select, double-tap to find.' } });
  });
  const ax = 6 + hs.length * (cw + gap);
  button(ctx, ax, ry, cw, ch, 'ARMY', () => UI.selectArmy(G), { font: '700 12px ' + FONT, primary: true, tip: { t: 'Select your army', d: 'Every fighter you have, heroes included, workers not. Double-tap to find them. (F2)' } });
  button(ctx, ax + cw + gap, ry, cw, ch, 'CLEAR', () => UI.clearSel(G), { font: '700 12px ' + FONT, tip: { t: 'Clear', d: 'Deselect everything and cancel the current order.' } });
  // rows 2-3: the command card, finger-sized
  drawCommandCard(ctx, G, 6, ry + ch + 6, { w: (LW - 12 - 3 * gap) / 4, h: 46, gap });
  // a strip above the panel says what is selected
  UI.selStrip = false;
  let stackY = by - 6;
  const ents = selectedEnts(G);
  if (ents.length) { UI.selStrip = true; stackY = drawSelStrip(ctx, G, ents, by) - 6; }
  // modes get a banner with a Cancel button; then the toast, the newest message, the tutorial note
  if (UI.mode) {
    const s = UI.mode.t === 'build' ? 'Tap the ground to place the ' + G.eraDef.names[UI.mode.type] :
      UI.mode.t === 'amove' ? 'Attack-move: tap a spot or an enemy' : (UI.mode.name + ': ' + (UI.mode.target === 'enemy' ? 'tap an enemy' : 'tap the ground'));
    const bw = LW - 12;
    panel(ctx, 6, stackY - 44, bw, 44, { fill: 'rgba(8,14,24,0.94)', edge: C.elec });
    ctx.font = fnt('600 13px ' + FONT);
    const lines = K.wrap(ctx, UI.touch ? s : s.replace('tap', 'click'), bw - 110);
    lines.slice(0, 2).forEach((l, i) => text(ctx, l, 16, stackY - 44 + (lines.length > 1 ? 18 : 27) + i * 16, { font: '600 13px ' + FONT, col: C.elec }));
    button(ctx, 6 + bw - 92, stackY - 42, 90, 40, 'Cancel', () => { UI.mode = null; }, { font: '600 13px ' + FONT });
    stackY -= 50;
  }
  if (UI.toast && UI.toast.t > 0) {
    ctx.globalAlpha = Math.min(1, UI.toast.t * 2);
    ctx.font = fnt('600 13px ' + FONT);
    const lines = K.wrap(ctx, tc(UI.toast.s), LW - 40);
    const h = 14 + lines.length * 17;
    panel(ctx, 10, stackY - h, LW - 20, h, { fill: 'rgba(8,12,20,0.92)' });
    lines.forEach((l, i) => text(ctx, l, LW / 2, stackY - h + 19 + i * 17, { align: 'center', font: '600 13px ' + FONT, col: C.gold }));
    ctx.globalAlpha = 1;
    stackY -= h + 6;
  }
  const m = G.msgs[0];
  if (m) {
    const a = Math.min(1, (m.life - m.age) * 2, m.age * 6);
    ctx.globalAlpha = a * 0.96;
    const hasPor = m.key && K.HEROES[m.key];
    ctx.font = fnt('500 13px ' + FONT);
    const lns = K.wrap(ctx, tc(m.text), LW - 20 - (hasPor ? 54 : 22));
    const h = Math.max(hasPor ? 46 : 0, 26 + lns.length * 17);
    panel(ctx, 10, stackY - h, LW - 20, h, { fill: 'rgba(8,12,20,0.88)', edge: m.name === 'Alert' ? '#7a2a2a' : 'rgba(60,90,120,0.7)' });
    let tx = 20;
    if (hasPor) { ctx.imageSmoothingEnabled = false; ctx.drawImage(A.portrait(K.HEROES[m.key].look, 0), 14, stackY - h + 5, 36, 36); tx = 58; }
    text(ctx, m.name, tx, stackY - h + 16, { font: '700 11px ' + FONT, col: m.name === 'Alert' ? '#ff9a9a' : C.gold, ls: 1 });
    lns.forEach((l, i) => text(ctx, l, tx, stackY - h + 33 + i * 17, { font: '500 13px ' + FONT }));
    ctx.globalAlpha = 1;
    stackY -= h + 6;
  }
  UI.stackTop = stackY;
  if (G.hint) drawHint(ctx, G, stackY);
}

// what is selected, in one strip above the compact panel: portrait, name, health, what it is doing
function drawSelStrip(ctx, G, ents, by) {
  const LW = UI.LW, h = 46, y = by - h - 4;
  panel(ctx, 6, y, LW - 12, h, { fill: 'rgba(10,16,26,0.9)' });
  const e = ents[0];
  ctx.fillStyle = '#0a0e16'; ctx.fillRect(10, y + 4, 38, 38);
  unitPortrait(ctx, e, 11, y + 5, 36);
  const many = ents.length > 1;
  const title = many ? ents.length + ' selected' + (ents.some((u) => u.hero) ? ' · ' + ents.filter((u) => u.hero).length + ' hero' + (ents.filter((u) => u.hero).length > 1 ? 'es' : '') : '') : (e.hero ? K.HEROES[e.hero].name : e.name || '');
  text(ctx, title, 56, y + 18, { font: '700 14px ' + SERIF, col: e.owner === 1 ? '#ff9a9a' : C.text });
  let sub = '';
  if (!many) {
    if (e.kind === 'unit') sub = e.npc ? 'A suspect: tap him with a hero selected.' : e.hero ? 'Level ' + e.level + ' · ' + Math.ceil(Math.max(0, e.hp)) + '/' + e.maxHp : e.worker && e.owner === 0 ? (e.order.t === 'gather' ? 'Gathering' : e.order.t === 'build' ? 'Building' : 'Idle') + (e.carry ? ' (' + e.carry + ')' : '') : Math.ceil(Math.max(0, e.hp)) + '/' + e.maxHp + (e.immortal ? ' · immortal' : '');
    else if (e.kind === 'building') sub = !e.done ? 'Going up: ' + Math.floor(e.built * 100) + '%' : e.owner === 0 && e.def.trains ? (e.queue.length ? '' : 'Tap the ground to set where new units go.') : e.def.special ? 'Must not fall.' : '';
    else if (e.kind === 'stone') sub = 'Holds ' + Math.floor(e.amount) + ' Quickening.';
  } else sub = 'Tap the ground to move, an enemy to attack.';
  if (sub) { ctx.font = fnt('500 12px ' + FONT); let ss = tc(sub); while (ctx.measureText(ss).width > LW - 80 && ss.length > 4) ss = ss.slice(0, -2); text(ctx, ss, 56, y + 36, { font: '500 12px ' + FONT, col: C.dim }); }
  if (!many && e.kind !== 'stone' && e.maxHp > 1) {
    const bw = Math.min(140, LW - 220);
    if (bw > 40) { ctx.fillStyle = '#1a2230'; ctx.fillRect(LW - 18 - bw, y + 10, bw, 6); ctx.fillStyle = e.owner === 0 ? '#6fd08a' : '#e05050'; ctx.fillRect(LW - 18 - bw, y + 10, bw * Math.max(0, e.hp / e.maxHp), 6); }
  }
  if (!many && e.kind === 'building' && e.owner === 0 && e.queue.length) {
    for (let i = 0; i < e.queue.length; i++) {
      const qx = 56 + i * 44, qy = y + 2;
      if (qx + 42 > LW - 10) break;
      const role = e.queue[i];
      ctx.fillStyle = '#0e141e'; ctx.fillRect(qx, qy, 42, 42); ctx.strokeStyle = i === 0 ? C.elec : C.edge; ctx.strokeRect(qx + 0.5, qy + 0.5, 41, 41);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(A.sprite(K.ROSTER[G.era][role].look, 0, 'idle', 0), 4, 0, 16, 16, qx + 3, qy + 3, 36, 36);
      if (i === 0) { ctx.fillStyle = '#7fd3ff'; ctx.fillRect(qx, qy + 39, 42 * e.prodT / K.roleDef(role).time, 3); }
      region(qx, qy, 42, 42, { onClick: () => K.cancelTrain(e, i), tip: { t: 'Cancel ' + G.eraDef.names[role], d: 'Tap to cancel and get the Quickening back.' } });
    }
  }
  if (many) region(6, y, LW - 12, h, { tip: { t: 'Selection', d: 'Tap a portrait on the bottom row to pick one hero.' } });
  return y;
}

function drawHUD(ctx, G) {
  if (UI.compact) return drawHUDCompact(ctx, G);
  const LW = UI.LW, LH = UI.LH;
  G.hudH = HUD_H / (UI.zoom || 1); G.hudTop = 33 / (UI.zoom || 1);
  // top bar
  const tg = ctx.createLinearGradient(0, 0, 0, 34); tg.addColorStop(0, 'rgba(6,9,14,0.95)'); tg.addColorStop(1, 'rgba(6,9,14,0.7)');
  ctx.fillStyle = tg; ctx.fillRect(0, 0, LW, 32);
  ctx.fillStyle = C.edge; ctx.fillRect(0, 32, LW, 1);
  text(ctx, G.mission.date, 12, 21, { font: '700 15px ' + SERIF, col: C.elec, ls: 2 });
  text(ctx, G.eraDef.title.toUpperCase() + '  ·  ' + G.mission.name, 62, 21, { font: '600 12px ' + FONT, col: C.dim, ls: 1.5 });
  if (K.sandboxed) { ctx.font = '600 12px ' + FONT; const ttl = G.eraDef.title.toUpperCase() + '  ·  ' + G.mission.name; const nw = 62 + ctx.measureText(ttl).width + ttl.length * 1.5 + 24; text(ctx, 'PRACTICE · NOT SAVED', nw, 21, { font: '700 10px ' + FONT, col: C.gold, ls: 1.5 }); region(nw - 4, 6, 150, 22, { tip: { t: 'Practice run', d: 'You jumped straight to this era, so nothing here touches your saved campaign. Go back to the title to return to it.' } }); }
  // resources (right)
  let x = LW - 12;
  button(ctx, LW - 74, 5, 64, 22, 'Menu', () => { UI.paused = true; G.paused = true; }, { font: '600 12px ' + FONT, tip: { t: 'Menu', d: 'Pause, options, restart. (Esc or P)' } });
  x = LW - 90;
  text(ctx, K.fmtTime(G.time), x, 21, { align: 'right', font: '600 13px ' + FONT, col: C.dim });
  x -= 62;
  const popTxt = G.pop + '/' + G.popCap;
  text(ctx, popTxt, x, 21, { align: 'right', font: '700 14px ' + FONT, col: G.pop >= G.popCap ? '#ff9a9a' : C.text });
  A.icon(ctx, 'kin', x - ctx.measureText(popTxt).width - 20, 10, 2, '#a8d4ff');
  region(x - 70, 4, 74, 24, { tip: { t: 'Kin', d: 'Units you have / room for. Build a ' + G.eraDef.names.house + ' for more.' } });
  x -= 92;
  const qeTxt = String(Math.floor(G.res.qe));
  text(ctx, qeTxt, x, 21, { align: 'right', font: '700 15px ' + FONT, col: '#7fe6ff' });
  A.icon(ctx, 'bolt', x - ctx.measureText(qeTxt).width - 18, 8, 2, '#7fe6ff');
  region(x - 80, 4, 84, 24, { tip: { t: 'Quickening', d: 'Your only resource. Gather it from lightning-struck stones, or take it from beheaded immortals.' } });

  // minimap
  const mmx = 10, mmy = 42, mmw = 206, mmh = 144;
  panel(ctx, mmx - 4, mmy - 4, mmw + 8, mmh + 8, { fill: 'rgba(6,9,14,0.92)' });
  const mm = K.render.minimap(ctx, G, mmx, mmy, mmw, mmh);
  UI.miniRect = mm;
  region(mm.mx, mm.my, mm.mw, mm.mh, {
    mini: true,
    onDownLeft: () => { UI.miniDrag = true; miniToCam(); },
    onRight: () => {
      const wx = (UI.mouse.x - mm.mx) / mm.sc * TILE, wy = (UI.mouse.y - mm.my) / mm.sc * TILE;
      const us = selectedUnits(G); if (us.length) { K.order(us, { t: 'move', x: wx, y: wy }); K.audio.sfx('order'); }
    },
    cursor: 'move',
  });
  // objectives: the text always keeps the panel's full width; a progress readout sits beside the
  // last line when it fits and gets its own line when it does not (long ones used to squeeze the
  // text into a one-word column)
  const objs = G.objectives.filter((o) => !o.hidden);
  const ow = 250, tw = ow - 44;
  const lay = objs.map((o) => {
    ctx.font = (o.optional ? 'italic 500 12px ' : '500 12px ') + FONT;
    const l = K.wrap(ctx, o.text, tw);
    const last = ctx.measureText(l[l.length - 1]).width;
    ctx.font = '700 11px ' + FONT;
    const pw = (o.progress && !o.done) ? ctx.measureText(o.progress).width : 0;
    const own = pw > 0 && last + pw + 14 > tw;
    return { l, pw, own };
  });
  let oh = 26;
  for (const L of lay) oh += (L.l.length + (L.own ? 1 : 0)) * 15 + 4;
  // the list folds itself away ten seconds after anything changes; a click pins it open (or shut)
  const sig = objs.map((o) => o.id + (o.done ? 1 : 0)).join();
  if (UI.objSig !== sig) { UI.objSig = sig; UI.objOpenUntil = UI.t + 10; }
  const collapsed = UI.objPinned === true ? false : !(UI.objOpenUntil > UI.t);
  const left = objs.filter((o) => !o.done && !o.optional).length;
  if (collapsed) oh = 26;
  panel(ctx, 6, mmy + mmh + 10, ow, oh, { fill: 'rgba(6,9,14,0.78)' });
  text(ctx, 'OBJECTIVES' + (collapsed ? '  ·  ' + left + ' to go' : ''), 16, mmy + mmh + 28, { font: '700 10px ' + FONT, col: C.dim, ls: 2 });
  text(ctx, collapsed ? '▸ show' : '▾ hide', ow - 4, mmy + mmh + 28, { align: 'right', font: '600 10px ' + FONT, col: hit(6, mmy + mmh + 10, ow, 24) ? '#fff' : C.dim });
  region(6, mmy + mmh + 10, ow, 24, { onClick: () => { if (collapsed) UI.objPinned = true; else { UI.objPinned = false; UI.objOpenUntil = 0; } }, tip: { t: 'Objectives', d: collapsed ? 'Click to keep the list open.' : 'Click to fold the list away. It opens by itself when something changes.' } });
  let oy = mmy + mmh + 46;
  UI.objBottom = mmy + mmh + 10 + oh;
  if (!collapsed) objs.forEach((o, i) => {
    const col = o.done ? '#8fe0a0' : o.failed ? '#8a7a7a' : o.optional ? '#b8c4d0' : C.text;
    const L = lay[i];
    ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.strokeRect(16.5, oy - 9.5, 9, 9);
    if (o.done) { ctx.fillStyle = col; ctx.fillRect(18, oy - 8, 6, 6); }
    if (o.failed) { ctx.beginPath(); ctx.moveTo(16, oy - 10); ctx.lineTo(26, oy); ctx.stroke(); }
    L.l.forEach((l, j) => text(ctx, l, 32, oy + j * 15, { font: (o.optional ? 'italic 500 12px ' : '500 12px ') + FONT, col }));
    const rows = L.l.length + (L.own ? 1 : 0);
    if (L.pw) text(ctx, o.progress, ow - 4, oy + (rows - 1) * 15, { align: 'right', font: '700 11px ' + FONT, col: C.elec });
    oy += rows * 15 + 4;
  });

  // dark quickening gauge
  drawDarkGauge(ctx, G, LW - 38, 46, 24, 210);

  // messages (compact, newest last, at most three)
  let my = 40;
  for (const m of G.msgs.slice(0, 2)) { // a queue: at most two lines at once, the rest wait their turn
    const a = Math.min(1, (m.life - m.age) * 2, m.age * 6);
    ctx.globalAlpha = a * 0.96;
    const w = 470, mx = (LW - w) / 2;
    const hasPor = m.key && K.HEROES[m.key];
    ctx.font = '500 13px ' + FONT;
    const lns = K.wrap(ctx, m.text, w - (hasPor ? 62 : 22));
    const h = Math.max(hasPor ? 44 : 0, 24 + lns.length * 16);
    panel(ctx, mx, my, w, h, { fill: 'rgba(8,12,20,0.82)', edge: m.name === 'Alert' ? '#7a2a2a' : 'rgba(60,90,120,0.7)' });
    let tx = mx + 11;
    if (hasPor) { ctx.imageSmoothingEnabled = false; ctx.drawImage(A.portrait(K.HEROES[m.key].look, 0), mx + 5, my + 4, 36, 36); tx = mx + 50; }
    text(ctx, m.name, tx, my + 15, { font: '700 10px ' + FONT, col: m.name === 'Alert' ? '#ff9a9a' : C.gold, ls: 1 });
    lns.forEach((l, i) => text(ctx, l, tx, my + 31 + i * 16, { font: '500 13px ' + FONT }));
    my += h + 4;
    ctx.globalAlpha = 1;
  }

  // bottom panel
  const by = LH - HUD_H;
  const bg = ctx.createLinearGradient(0, by, 0, LH); bg.addColorStop(0, 'rgba(10,14,22,0.94)'); bg.addColorStop(1, 'rgba(5,7,11,0.98)');
  ctx.fillStyle = bg; ctx.fillRect(0, by, LW, HUD_H);
  ctx.fillStyle = C.edge; ctx.fillRect(0, by, LW, 1);
  ctx.fillStyle = 'rgba(179,36,43,0.8)'; ctx.fillRect(0, by, 120, 2);
  region(0, by, LW, HUD_H, {});
  const heroW = drawHeroCards(ctx, G, 8, by + 7);
  const cardW = 4 * 53 + 4;
  drawCommandCard(ctx, G, LW - cardW - 6, by + 7);
  // ARMY (F2) and CLEAR beside the hero cards
  const abh = (HUD_H - 14 - 4) / 2;
  button(ctx, 8 + heroW, by + 7, 58, abh, 'ARMY', () => UI.selectArmy(G), { font: '700 11px ' + FONT, primary: true, tip: { t: 'Select your army  [F2]', d: 'Every fighter you have, heroes included, workers not. Press twice to find them.' } });
  button(ctx, 8 + heroW, by + 7 + abh + 4, 58, abh, 'CLEAR', () => UI.clearSel(G), { font: '700 11px ' + FONT, tip: { t: 'Clear selection', d: 'Deselect everything and cancel the current order.' } });
  drawSelection(ctx, G, 8 + heroW + 66, by + 7, LW - cardW - heroW - 92, HUD_H - 14);

  // stacked above the bottom panel: placement banner, toast, tutorial hint
  let stackY = by - 10;
  if (UI.mode) {
    const s = UI.mode.t === 'build' ? 'Place the ' + G.eraDef.names[UI.mode.type] + '  ·  right-click cancels, Shift places more' :
      UI.mode.t === 'amove' ? 'Attack-move: click a spot or an enemy' : (UI.mode.name + ': ' + (UI.mode.target === 'enemy' ? 'click an enemy' : 'click the ground'));
    text(ctx, s, LW / 2, stackY, { align: 'center', font: '600 13px ' + FONT, col: C.elec, shadow: true });
    stackY -= 24;
  }
  if (UI.toast && UI.toast.t > 0) {
    ctx.globalAlpha = Math.min(1, UI.toast.t * 2);
    ctx.font = '600 13px ' + FONT;
    const w = ctx.measureText(UI.toast.s).width + 30;
    panel(ctx, (LW - w) / 2, stackY - 24, w, 28, { fill: 'rgba(8,12,20,0.9)' });
    text(ctx, UI.toast.s, LW / 2, stackY - 5, { align: 'center', font: '600 13px ' + FONT, col: C.gold });
    ctx.globalAlpha = 1;
    stackY -= 36;
  }
  if (G.hint) drawHint(ctx, G, stackY);
}

function miniToCam() {
  const G = K.game, mm = UI.miniRect; if (!G || !mm) return;
  const wx = (UI.mouse.x - mm.mx) / mm.sc * TILE, wy = (UI.mouse.y - mm.my) / mm.sc * TILE;
  K.centerCam(wx, wy);
}

function drawDarkGauge(ctx, G, x, y, w, h) {
  const k = G.dark / 100;
  panel(ctx, x - 4, y - 4, w + 8, h + 30, { fill: 'rgba(6,9,14,0.85)', edge: G.dark >= 50 ? '#6a4aa0' : C.edge });
  ctx.fillStyle = '#120c1c'; ctx.fillRect(x, y, w, h);
  const fh = h * k;
  const g = ctx.createLinearGradient(0, y + h - fh, 0, y + h); g.addColorStop(0, '#d8c4ff'); g.addColorStop(0.3, '#8a4dff'); g.addColorStop(1, '#3a1a6a');
  ctx.fillStyle = g; ctx.fillRect(x, y + h - fh, w, fh);
  if (G.dark > 0) { const p = 0.5 + 0.5 * Math.sin(UI.t * 4); ctx.fillStyle = `rgba(230,210,255,${0.3 + p * 0.4})`; ctx.fillRect(x, y + h - fh, w, 2); }
  for (const tk of [25, 50, 75]) { const ty = y + h - h * tk / 100; ctx.fillStyle = G.dark >= tk ? '#e8dcff' : '#4a3a6a'; ctx.fillRect(x - 3, ty, w + 6, 1); }
  text(ctx, String(Math.round(G.dark)), x + w / 2, y + h + 18, { align: 'center', font: '700 12px ' + FONT, col: G.dark >= 50 ? '#c9a8ff' : C.dim });
  // the vertical label reads in two inks, so it stays whole however full the bar is
  const lab = h < 160 ? 'DARK' : 'DARK QUICKENING';
  for (const part of ['empty', 'full']) {
    ctx.save();
    ctx.beginPath(); if (part === 'empty') ctx.rect(x, y, w, h - fh); else ctx.rect(x, y + h - fh, w, fh); ctx.clip();
    ctx.translate(x + w / 2 + 1, y + h / 2); ctx.rotate(-Math.PI / 2);
    text(ctx, lab, 0, 4, { align: 'center', font: '700 9px ' + FONT, col: part === 'full' ? '#1a0a2a' : 'rgba(200,180,255,0.6)', ls: UI.compact ? 1 : 2 });
    ctx.restore();
  }
  const tier = G.dark >= 75 ? 'Haunted' : G.dark >= 50 ? 'Shadowed' : G.dark >= 25 ? 'Stirring' : 'Clear';
  region(x - 4, y - 4, w + 8, h + 30, { tip: { t: 'Dark Quickening: ' + Math.round(G.dark) + ' (' + tier + ')', d: 'Grows when you take a head two-on-one (anyone else drew blood in the last 12 seconds). Heroes deal +' + Math.round(G.dark * 0.5) + '% damage. At 50 they stop healing on their own. At 75 the dark seizes a hero now and then. At 100 it is over. Darichris can hear a Confession on Holy Ground to lift it.' } });
}

function drawHeroCards(ctx, G, x, y) {
  const hs = K.HERO_ORDER.map((k) => G.heroes[k]).filter((h) => h);
  const w = 112, h = HUD_H - 14;
  hs.forEach((u, i) => {
    const cx = x + i * (w + 6);
    const sel = G.sel.includes(u.id);
    panel(ctx, cx, y, w, h, { fill: sel ? 'rgba(30,48,70,0.95)' : 'rgba(14,20,30,0.95)', edge: u.downed ? '#a03030' : sel ? C.elec : C.edge });
    ctx.imageSmoothingEnabled = false;
    const por = A.portrait(u.look, 0);
    if (u.downed) ctx.globalAlpha = 0.45;
    ctx.drawImage(por, cx + 5, y + 5, 56, 56);
    ctx.globalAlpha = 1;
    text(ctx, String(u.level), cx + 98, y + 20, { align: 'center', font: '700 17px ' + SERIF, col: C.gold });
    text(ctx, 'LV', cx + 98, y + 31, { align: 'center', font: '700 8px ' + FONT, col: C.dim, ls: 1 });
    const name = K.HEROES[u.hero].name.replace('The ', '');
    text(ctx, name, cx + 6, y + 75, { font: '700 12px ' + FONT, col: C.text });
    // hp & xp
    ctx.fillStyle = '#1a2230'; ctx.fillRect(cx + 6, y + 81, w - 12, 6);
    ctx.fillStyle = u.downed ? '#a03030' : '#6fd08a'; ctx.fillRect(cx + 6, y + 81, (w - 12) * (u.hp / u.maxHp), 6);
    ctx.fillStyle = '#1a2230'; ctx.fillRect(cx + 6, y + 90, w - 12, 3);
    ctx.fillStyle = C.gold; ctx.fillRect(cx + 6, y + 90, (w - 12) * (u.level >= K.MAX_LEVEL ? 1 : u.xp / K.xpForLevel(u.level)), 3);
    // ability pips
    K.HEROES[u.hero].abilities.forEach((ab, j) => {
      const px = cx + 70, py = y + 38 + j * 9;
      const ready = u.level >= ab.lvl && !(u.abil[ab.id] > 0);
      ctx.fillStyle = u.level < ab.lvl ? '#2a3240' : ready ? '#7fd3ff' : '#3a5068';
      ctx.fillRect(px, py, 6, 6);
      text(ctx, ab.key, px + 10, py + 6, { font: '700 8px ' + FONT, col: ready ? C.text : '#5a6878' });
    });
    if (u.downed) text(ctx, 'DOWN ' + Math.ceil(u.downT) + 's', cx + 33, y + 38, { align: 'center', font: '700 12px ' + FONT, col: Math.floor(UI.t * 3) % 2 ? '#ff7070' : '#ffb0b0', shadow: true });
    else if (u.seizedT > 0) text(ctx, 'SEIZED', cx + 33, y + 38, { align: 'center', font: '700 12px ' + FONT, col: '#c9a8ff', shadow: true });
    else if (u.quickT > 0) text(ctx, 'QUICKENING', cx + 33, y + 38, { align: 'center', font: '700 9px ' + FONT, col: C.elec, shadow: true });
    region(cx, y, w, h, {
      label: 'hero:' + u.hero,
      onClick: (shift) => {
        const now = performance.now();
        if (UI.lastCard && UI.lastCard.id === u.id && now - UI.lastCard.t < 350) K.centerCam(u.x, u.y);
        UI.lastCard = { id: u.id, t: now };
        if (shift) { if (!G.sel.includes(u.id)) G.sel.push(u.id); } else G.sel = [u.id];
        UI.buildMenu = false; ackSelect(G);
      },
      tip: { t: K.HEROES[u.hero].name + ' · level ' + u.level, d: K.HEROES[u.hero].title + ' Click to select, double-click to find. Tab cycles heroes.' },
    });
  });
  return hs.length * (w + 6);
}

function drawCommandCard(ctx, G, x, y, size) {
  const cmds = UI.commands(G);
  const bw = size ? size.w : 50, bh = size ? size.h : 50, gap = size ? size.gap : 3;
  const ic = Math.min(bw, bh + 4); // icon box
  for (let i = 0; i < 8; i++) {
    const c = cmds[i];
    const col = i % 4, row = Math.floor(i / 4);
    const bx = x + col * (bw + gap), byy = y + row * (bh + gap);
    if (!c) { ctx.fillStyle = 'rgba(14,20,30,0.6)'; ctx.fillRect(bx, byy, bw, bh); ctx.strokeStyle = '#1c2838'; ctx.strokeRect(bx + 0.5, byy + 0.5, bw - 1, bh - 1); continue; }
    const hov = hit(bx, byy, bw, bh) && !UI.touch;
    ctx.fillStyle = c.enabled ? (hov ? 'rgba(50,80,112,0.95)' : 'rgba(22,32,46,0.95)') : 'rgba(16,20,28,0.95)';
    ctx.fillRect(bx, byy, bw, bh);
    ctx.strokeStyle = c.done ? '#5a8a5a' : c.enabled ? (hov ? C.elec : C.edge) : '#2a3442'; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, byy + 0.5, bw - 1, bh - 1);
    const lh = UI.compact ? 15 : 12; // label strip
    ctx.save(); ctx.beginPath(); ctx.rect(bx + 1, byy + 1, bw - 2, bh - lh - 2); ctx.clip(); ctx.globalAlpha = c.enabled || c.done ? 1 : 0.4;
    const isz = UI.compact ? bh - 4 : bh;
    drawCmdIcon(ctx, G, c.icon, bx + (bw - isz) / 2, byy - (UI.compact ? 9 : 5), isz); ctx.restore();
    if (c.cd > 0) {
      const k = c.cd / c.cdMax;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(bx, byy + bh * (1 - k), bw, bh * k);
      text(ctx, Math.ceil(c.cd) + '', bx + bw / 2, byy + bh / 2 + 2, { align: 'center', font: '700 15px ' + FONT, col: '#fff' });
    }
    if (c.locked) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(bx, byy, bw, bh); text(ctx, 'LV ' + c.lockLvl, bx + bw / 2, byy + bh / 2 + 2, { align: 'center', font: '700 12px ' + FONT, col: '#8aa0b8' }); }
    // label strip: every button says what it is; long names shrink to fit rather than lose letters
    ctx.fillStyle = 'rgba(5,8,13,0.85)'; ctx.fillRect(bx + 1, byy + bh - lh - 1, bw - 2, lh);
    const lab = c.short || c.label;
    let fs = UI.compact ? 12 : 10;
    const minFs = UI.compact ? 11 : 7.5;
    ctx.font = '600 ' + fs + 'px ' + FONT;
    while (ctx.measureText(lab).width > bw - 5 && fs > minFs) { fs -= 0.5; ctx.font = '600 ' + fs + 'px ' + FONT; }
    let lb = lab;
    while (ctx.measureText(lb).width > bw - 5 && lb.length > 3) lb = lb.slice(0, -1);
    if (lb !== lab) lb = lb.slice(0, -1) + '.';
    ctx.textAlign = 'center'; ctx.fillStyle = c.enabled || c.done ? '#dfeaf5' : '#6a7888'; ctx.fillText(lb, bx + bw / 2, byy + bh - (UI.compact ? 5 : 4));
    if (!UI.touch) text(ctx, c.keyLabel || c.key, bx + 4, byy + 11, { font: '700 10px ' + FONT, col: C.gold });
    if (c.cost) text(ctx, String(c.cost), bx + bw - 3, byy + (UI.compact ? 13 : 11), { align: 'right', font: '700 10px ' + FONT, col: G.res.qe >= c.cost ? '#7fe6ff' : '#ff8a8a' });
    region(bx, byy, bw, bh, { label: 'cmd:' + (c.short || c.label), onClick: () => { if (c.enabled) c.action(); else { K.audio.sfx('deny'); if (c.why) UI.toastMsg(c.why); } }, tip: { t: c.label + (!UI.touch && (c.keyLabel || c.key) ? '  [' + (c.keyLabel || c.key) + ']' : ''), d: c.desc, cost: c.cost } });
  }
}

function drawCmdIcon(ctx, G, icon, x, y, s) {
  ctx.imageSmoothingEnabled = false;
  if (icon.item) { ctx.save(); ctx.translate(x + s / 2, y + s / 2 + 3); ctx.scale(1.3, 1.3); drawItemIcon(ctx, icon.item, 0, 0); ctx.restore(); return; }
  if (icon.up) {
    ctx.save(); ctx.translate(x + s / 2, y + s / 2 + 3);
    const P = (px, py, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(px, py, w, h); };
    if (icon.up === 'weapons') { ctx.rotate(-Math.PI / 4); P(-2, -15, 4, 20, '#e8eef5'); P(-6, 4, 12, 3, '#c8a040'); P(-2, 7, 4, 6, '#5a3a20'); ctx.rotate(Math.PI / 2); P(-2, -15, 4, 20, '#bfc8d0'); }
    else if (icon.up === 'armour') { P(-11, -13, 22, 24, '#8a6a4a'); P(-8, -10, 16, 18, '#b08a5a'); P(-1, -10, 2, 18, '#6a4a2a'); P(-8, -2, 16, 2, '#6a4a2a'); }
    else { P(-12, -2, 24, 4, '#e05050'); P(-2, -12, 4, 24, '#e05050'); P(-6, -6, 12, 12, '#ff8a8a'); }
    ctx.restore(); return;
  }
  if (icon.u) { const spr = A.sprite(icon.u, 0, 'idle', 0); ctx.drawImage(spr, x + s / 2 - 24 * 0.85, y + 2, 48 * 0.85, 60 * 0.85); return; }
  if (icon.b) { const c = A.building(G.era, icon.b, 0); const sc = Math.min((s - 10) / c.width, (s - 10) / c.height); ctx.drawImage(c, x + (s - c.width * sc) / 2, y + (s - c.height * sc) / 2 + 2, c.width * sc, c.height * sc); return; }
  const cx = x + s / 2, cy = y + s / 2 + 3;
  ctx.save(); ctx.translate(cx, cy);
  const P = (px, py, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(px, py, w, h); };
  const g = icon.g || icon.a;
  switch (g) {
    case 'sword': ctx.rotate(-Math.PI / 4); P(-2, -16, 4, 24, '#dfe6ee'); P(-7, 6, 14, 3, '#c8a040'); P(-2, 9, 4, 7, '#5a3a20'); break;
    case 'stop': P(-10, -10, 20, 20, '#b3242b'); P(-6, -6, 12, 12, '#e8e8e8'); break;
    case 'hold': P(-10, -12, 20, 22, '#4f86b8'); P(-6, -8, 12, 14, '#a8d4ff'); P(-2, -14, 4, 28, '#dfe6ee'); break;
    case 'hammer': ctx.rotate(-Math.PI / 5); P(-2, -6, 4, 22, '#8a5a2a'); P(-10, -14, 20, 9, '#9aa2aa'); break;
    case 'bolt': A.icon(ctx, 'bolt', -12, -16, 4, '#7fe6ff'); break;
    case 'back': ctx.strokeStyle = '#dfeaf5'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(10, -8); ctx.lineTo(-8, -8); ctx.lineTo(-2, -14); ctx.moveTo(-8, -8); ctx.lineTo(-2, -2); ctx.stroke(); break;
    case 'lunge': ctx.strokeStyle = '#bfe8ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-14, 12); ctx.lineTo(-2, 0); ctx.lineTo(-6, -2); ctx.lineTo(12, -14); ctx.stroke(); P(6, -16, 8, 3, '#ffffff'); break;
    case 'burst': for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); P(4, -1, 12, 3, i % 2 ? '#bfe8ff' : '#ffffff'); } P(-4, -4, 8, 8, '#ffffff'); break;
    case 'oath': P(-11, -14, 22, 24, '#c8a040'); P(-8, -11, 16, 18, '#6a4a20'); P(-1, -9, 2, 14, '#ffe080'); P(-5, -5, 10, 2, '#ffe080'); break;
    case 'shades': P(-16, -4, 14, 8, '#0a0a0a'); P(2, -4, 14, 8, '#0a0a0a'); P(-2, -3, 4, 2, '#0a0a0a'); P(-13, -3, 4, 2, '#8fd0ff'); P(5, -3, 4, 2, '#8fd0ff'); break;
    case 'sprint': P(-14, 0, 22, 8, '#151515'); P(-14, 8, 26, 4, '#f4f4f4'); P(-6, 2, 8, 2, '#f4f4f4'); P(12, 6, 3, 6, '#f4f4f4'); break;
    case 'badhand': for (let i = 0; i < 3; i++) { ctx.save(); ctx.rotate((i - 1) * 0.3); P(-7, -14, 14, 20, '#f4f4f4'); P(-5, -12, 4, 4, i === 1 ? '#b3242b' : '#111'); ctx.restore(); } break;
    case 'mead': P(-9, -10, 16, 20, '#a8acb0'); P(-9, -14, 16, 5, '#ffffff'); P(7, -6, 5, 10, '#8a8e92'); P(-5, -4, 8, 10, '#e0c060'); break;
    case 'confess': P(-3, -8, 6, 18, '#f0ecd8'); P(-1, -14, 2, 5, '#ffd060'); P(-4, -16, 8, 4, 'rgba(255,208,96,0.4)'); P(-10, 10, 20, 3, '#6e4b2e'); break;
    case 'sanctuary': ctx.strokeStyle = '#ffe9a0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.stroke(); P(-1, -10, 3, 20, '#ffe9a0'); P(-7, -4, 15, 3, '#ffe9a0'); break;
  }
  ctx.restore();
}

function unitPortrait(ctx, e, x, y, s) {
  ctx.imageSmoothingEnabled = false;
  if (e.hero || (e.npc) || e.boss || e.type === 'loner' || e.type === 'cameo_a' || e.type === 'cameo_b') { ctx.drawImage(A.portrait(e.look, e.owner), x, y, s, s); return; }
  if (e.kind === 'unit') { const spr = A.sprite(e.look, e.owner, 'idle', 0); ctx.drawImage(spr, 4, 0, 16, 16, x, y, s, s); return; }
  if (e.kind === 'building') { const c = A.building(K.game.era, e.type, e.owner); const sc = Math.min(s / c.width, s / c.height); ctx.drawImage(c, x + (s - c.width * sc) / 2, y + (s - c.height * sc) / 2, c.width * sc, c.height * sc); return; }
  if (e.kind === 'stone') { const c = A.stone(K.game.eraDef.stoneStyle); ctx.drawImage(c, x + s / 2 - 16, y + 2, 32, 56 * (s - 4) / 64); }
}

function drawSelection(ctx, G, x, y, w, h) {
  panel(ctx, x, y, w, h, { fill: 'rgba(12,18,28,0.9)' });
  const ents = selectedEnts(G);
  if (!ents.length) {
    text(ctx, G.eraDef.place, x + 14, y + 24, { font: 'italic 500 13px ' + SERIF, col: C.dim });
    const tips = ['Right-click a fallen immortal with a hero to take his head.', 'Nobody can fight on Holy Ground. Use it.', 'Lightning strikes the stones now and then and refills them.', 'A head taken two-on-one feeds the Dark Quickening.', 'Tab cycles your heroes. Space jumps to the last alert.', 'Ctrl + number saves a group. The number recalls it.'];
    wrapText(ctx, tips[Math.floor(G.time / 12) % tips.length], x + 14, y + 50, w - 28, 17, { font: '500 13px ' + FONT, col: '#a8b8c8' });
    return;
  }
  if (ents.length === 1) {
    const e = ents[0];
    ctx.fillStyle = '#0a0e16'; ctx.fillRect(x + 8, y + 8, 68, 68);
    unitPortrait(ctx, e, x + 10, y + 10, 64);
    ctx.strokeStyle = C.edge; ctx.strokeRect(x + 8.5, y + 8.5, 67, 67);
    const nx = x + 88;
    const title = e.hero ? K.HEROES[e.hero].name : e.name || '';
    text(ctx, title, nx, y + 24, { font: '700 16px ' + SERIF, col: e.owner === 1 ? '#ff9a9a' : C.text });
    let sub = '';
    if (e.kind === 'unit') sub = e.hero ? K.HEROES[e.hero].title : e.npc ? 'A suspect. Right-click with a hero to question.' : e.immortal ? (e.owner === 1 ? 'Immortal. Comes back unless beheaded.' : 'Immortal.') : (e.owner === 0 ? 'Mortal.' : 'Mortal.');
    else if (e.kind === 'building') sub = !e.done ? 'Under construction: ' + Math.floor(e.built * 100) + '%' : (e.def.desc || (e.def.special ? 'Must not fall.' : e.owner === 1 ? 'Enemy building.' : ''));
    else if (e.kind === 'stone') sub = 'Lightning-struck. Holds ' + Math.floor(e.amount) + ' Quickening.';
    else if (e.kind === 'ley') sub = e.owner === 0 ? 'Held. +1 Quickening per second.' : e.owner === 1 ? 'Held by the enemy.' : 'Unclaimed. Stand units in the circle.';
    text(ctx, sub, nx, y + 42, { font: '500 12px ' + FONT, col: C.dim });
    if (e.kind === 'unit' && !e.npc) {
      // hp
      ctx.fillStyle = '#1a2230'; ctx.fillRect(nx, y + 52, 180, 8);
      ctx.fillStyle = e.owner === 0 ? '#6fd08a' : '#e05050'; ctx.fillRect(nx, y + 52, 180 * Math.max(0, e.hp / e.maxHp), 8);
      text(ctx, Math.ceil(Math.max(0, e.hp)) + ' / ' + e.maxHp, nx + 186, y + 60, { font: '600 11px ' + FONT, col: C.text });
      const dm = e.hero ? e.dmg * (1 + G.dark * 0.005) : e.dmg;
      const stats = [['sword', Math.round(dm)], ['shield', Math.round(e.armor)], ['boot', (e.speed / TILE).toFixed(1)]];
      if (e.ranged) stats.push(['eye', (e.range / TILE).toFixed(1)]);
      stats.forEach(([ic, v], i) => { A.icon(ctx, ic, nx + i * 58, y + 70, 2, C.dim); text(ctx, String(v), nx + i * 58 + 18, y + 80, { font: '600 12px ' + FONT }); });
      if (e.hero) {
        text(ctx, 'Level ' + e.level + (e.level < K.MAX_LEVEL ? '  ·  ' + Math.floor(e.xp) + ' / ' + K.xpForLevel(e.level) + ' xp' : '  ·  max'), nx, y + 94, { font: '600 11px ' + FONT, col: C.gold });
        // items
        const ix = nx + 240;
        text(ctx, 'GEAR', ix, y + 60, { font: '700 9px ' + FONT, col: C.dim, ls: 2 });
        for (let i = 0; i < 3; i++) {
          const id = e.items[i];
          ctx.fillStyle = '#0e141e'; ctx.fillRect(ix + i * 34, y + 66, 30, 30); ctx.strokeStyle = C.edge; ctx.strokeRect(ix + i * 34 + 0.5, y + 66.5, 29, 29);
          if (id) { drawItemIcon(ctx, id, ix + i * 34 + 15, y + 81); region(ix + i * 34, y + 66, 30, 30, { tip: { t: K.ITEMS[id].name, d: K.ITEMS[id].desc } }); }
        }
      } else if (e.worker && e.owner === 0) {
        const ph = e.order.t === 'gather' ? ({ go: 'Walking to a stone', mine: 'Gathering', back: 'Carrying Quickening home' })[e.order.phase] || 'Gathering' : e.order.t === 'build' ? 'Building' : e.order.t === 'move' ? 'Moving' : 'Idle';
        text(ctx, ph + (e.carry ? ' (' + e.carry + ')' : ''), nx, y + 94, { font: '500 12px ' + FONT, col: C.dim });
      }
      if (e.immortal && e.owner === 1) {
        const n = K.render.duelCount(G, e);
        text(ctx, n >= 2 ? n + '-on-1: taking his head now would be a Dark Quickening.' : n === 1 ? 'One-on-one so far. A clean Quickening.' : '', nx, y + 94, { font: '600 12px ' + FONT, col: n >= 2 ? '#c9a8ff' : C.elec });
      }
    } else if (e.kind === 'building') {
      ctx.fillStyle = '#1a2230'; ctx.fillRect(nx, y + 52, 180, 8);
      ctx.fillStyle = e.owner === 0 ? '#6fd08a' : '#e05050'; ctx.fillRect(nx, y + 52, 180 * e.hp / e.maxHp, 8);
      text(ctx, Math.ceil(e.hp) + ' / ' + e.maxHp, nx + 186, y + 60, { font: '600 11px ' + FONT });
      if (e.owner === 0 && e.queue.length) {
        for (let i = 0; i < 5; i++) {
          const qx = nx + i * 36, qy = y + 64;
          ctx.fillStyle = '#0e141e'; ctx.fillRect(qx, qy, 32, 32); ctx.strokeStyle = i === 0 ? C.elec : C.edge; ctx.strokeRect(qx + 0.5, qy + 0.5, 31, 31);
          const role = e.queue[i];
          if (role) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(A.sprite(K.ROSTER[G.era][role].look, 0, 'idle', 0), 4, 0, 16, 16, qx + 1, qy + 1, 30, 30);
            if (i === 0) { ctx.fillStyle = '#7fd3ff'; ctx.fillRect(qx, qy + 29, 32 * e.prodT / K.roleDef(role).time, 3); }
            region(qx, qy, 34, 34, { onClick: () => K.cancelTrain(e, i), tip: { t: 'Cancel ' + G.eraDef.names[role], d: 'Click to cancel and get the Quickening back.' } });
          }
        }
      } else if (e.owner === 0 && e.def.trains && e.done) text(ctx, 'Right-click the ground to set a rally point.', nx, y + 84, { font: '500 12px ' + FONT, col: C.dim });
    } else if (e.kind === 'stone') {
      ctx.fillStyle = '#1a2230'; ctx.fillRect(nx, y + 52, 180, 8);
      ctx.fillStyle = '#7fe6ff'; ctx.fillRect(nx, y + 52, 180 * e.amount / e.max, 8);
    }
    return;
  }
  // many
  const cols = Math.floor((w - 16) / 40);
  ents.slice(0, cols * 2).forEach((e, i) => {
    const px = x + 8 + (i % cols) * 40, py = y + 8 + Math.floor(i / cols) * 48;
    ctx.fillStyle = '#0a0e16'; ctx.fillRect(px, py, 36, 36);
    unitPortrait(ctx, e, px + 2, py + 2, 32);
    ctx.strokeStyle = e.hero ? C.gold : C.edge; ctx.strokeRect(px + 0.5, py + 0.5, 35, 35);
    ctx.fillStyle = '#1a2230'; ctx.fillRect(px, py + 38, 36, 4); ctx.fillStyle = '#6fd08a'; ctx.fillRect(px, py + 38, 36 * Math.max(0, e.hp / e.maxHp), 4);
    region(px, py, 36, 42, { onClick: (shift) => { if (shift) G.sel = G.sel.filter((id) => id !== e.id); else G.sel = [e.id]; }, tip: { t: e.hero ? K.HEROES[e.hero].name : e.name, d: 'Click: select only this one. Shift-click: remove.' } });
  });
  if (ents.length > cols * 2) text(ctx, '+' + (ents.length - cols * 2), x + w - 12, y + h - 10, { align: 'right', font: '700 12px ' + FONT, col: C.dim });
}

function drawItemIcon(ctx, id, cx, cy) {
  const it = K.ITEMS[id]; if (!it) return;
  ctx.save(); ctx.translate(cx, cy);
  const P = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  switch (it.icon) {
    case 'sword': ctx.rotate(-Math.PI / 4); P(-1.5, -12, 3, 17, '#dfe6ee'); P(-5, 4, 10, 2, '#c8a040'); P(-1.5, 6, 3, 5, '#5a3a20'); break;
    case 'rapier': ctx.rotate(-Math.PI / 4); P(-1, -12, 2, 17, '#e8eef5'); P(-4, 4, 8, 3, '#c8a040'); break;
    case 'coat': P(-8, -10, 16, 20, '#6b4a2a'); P(-2, -10, 4, 12, '#3f6fa8'); break;
    case 'scarf': for (let y = -8; y < 8; y += 2) for (let x = -10; x < 10; x += 2) P(x, y, 2, 2, ((x + y) / 2) % 3 === 0 ? '#1a1a1a' : '#b3242b'); break;
    case 'shoe': P(-10, -2, 18, 7, '#151515'); P(-10, 5, 20, 3, '#f4f4f4'); P(-3, 0, 6, 2, '#f4f4f4'); break;
    case 'stein': P(-6, -8, 11, 15, '#a8acb0'); P(-6, -11, 11, 4, '#fff'); P(5, -5, 4, 8, '#8a8e92'); break;
    case 'book': P(-8, -10, 16, 20, '#3a2a1a'); P(-6, -8, 12, 16, '#e8e0c8'); P(-1, -8, 2, 16, '#8a6a4a'); break;
    case 'card': P(-7, -10, 14, 20, '#f4f4f4'); text(ctx, '10', 0, 4, { align: 'center', font: '700 9px ' + FONT, col: '#b3242b' }); break;
    case 'tulip': P(-6, 2, 12, 8, '#b05a30'); P(-1, -6, 2, 8, '#3a8a2a'); P(-4, -10, 8, 5, '#f0d020'); break;
    case 'shield': P(-9, -10, 18, 18, '#6a4a2a'); P(-7, -8, 14, 14, '#9a7a4a'); P(-2, -3, 4, 4, '#d8c070'); P(-9, 8, 18, 2, '#4a3018'); break;
    case 'tape': P(-10, -6, 20, 13, '#d8d8d0'); P(-8, -4, 16, 6, '#2a2a2e'); P(-6, -3, 3, 3, '#e8e8e8'); P(3, -3, 3, 3, '#e8e8e8'); P(-10, 7, 20, 2, '#b3242b'); break;
  }
  ctx.restore();
}
UI.drawItemIcon = drawItemIcon;

function drawHint(ctx, G, bottom) {
  const h = G.hint;
  const LW = UI.LW, by = UI.compact ? bottom : UI.LH - hb();
  const big = UI.compact; // compact: full width, 40 px buttons
  if (UI.hintCollapsed) {
    const w0 = big ? 200 : 178, h0 = big ? 40 : 24, y0 = by - (big ? 6 : 10) - h0;
    panel(ctx, 8, y0, w0, h0, { fill: 'rgba(10,18,30,0.94)', edge: C.edgeL, accent: C.elec });
    text(ctx, "WATCHER'S NOTE  ▸ show", 18, y0 + h0 / 2 + 4, { font: '700 10px ' + FONT, col: hit(8, y0, w0, h0) ? '#fff' : C.elec, ls: 1 });
    region(8, y0, w0, h0, { onClick: () => { UI.hintCollapsed = false; } });
    if (UI.hintSeen !== h.step) { UI.hintSeen = h.step; UI.hintCollapsed = false; }
    return;
  }
  UI.hintSeen = h.step;
  const w = big ? LW - 12 : 400;
  ctx.font = fnt('500 13px ' + FONT);
  const body = tc(UI.touch && h.touchText ? h.touchText : h.text);
  const key = UI.touch ? (h.touchKey || null) : h.keyHint;
  const lines = K.wrap(ctx, body, w - 28);
  const head = big ? 42 : 32;
  const hh = head + lines.length * 17 + (key ? 22 : 0) + (big ? 4 : 0);
  const x = big ? 6 : 8, y = by - (big ? 6 : 10) - hh;
  panel(ctx, x, y, w, hh, { fill: 'rgba(10,18,30,0.94)', edge: C.edgeL, accent: C.elec });
  text(ctx, "WATCHER'S NOTE", x + 14, y + (big ? 25 : 20), { font: '700 10px ' + FONT, col: C.elec, ls: 2 });
  lines.forEach((l, i) => text(ctx, l, x + 14, y + head + 6 + i * 17, { font: '500 13px ' + FONT }));
  if (key) text(ctx, key, x + 14, y + head + 6 + lines.length * 17 + 6, { font: '700 12px ' + FONT, col: C.gold });
  if (big) {
    button(ctx, x + w - 172, y + 2, 84, 38, 'Hide', () => { UI.hintCollapsed = true; }, { font: '600 12px ' + FONT });
    button(ctx, x + w - 86, y + 2, 84, 38, 'Skip all', () => { if (G.tut) G.tut.skipped = true; G.hint = null; }, { font: '600 12px ' + FONT });
  } else {
    ctx.font = '600 11px ' + FONT;
    const sk = 'Skip tutorial';
    const sw = ctx.measureText(sk).width;
    const hv = hit(x + w - sw - 16, y + 8, sw + 8, 18);
    text(ctx, sk, x + w - 12, y + 20, { align: 'right', font: '600 11px ' + FONT, col: hv ? '#fff' : C.dim });
    region(x + w - sw - 16, y + 8, sw + 8, 18, { onClick: () => { if (G.tut) G.tut.skipped = true; G.hint = null; } });
    const hv2 = hit(x + w - sw - 70, y + 8, 46, 18);
    text(ctx, '▾ hide', x + w - sw - 24, y + 20, { align: 'right', font: '600 11px ' + FONT, col: hv2 ? '#fff' : C.dim });
    region(x + w - sw - 70, y + 8, 46, 18, { onClick: () => { UI.hintCollapsed = true; } });
  }
  // arrow at target
  const t = h.target;
  if (t && t.alive) {
    const p = worldToScreen(t.x, t.kind === 'building' ? t.ty * TILE - 40 : t.y - 92 * (t.scale || 1));
    const inView = p.x > 0 && p.x < LW && p.y > 40 && p.y < by;
    if (inView) {
      const bob = Math.sin(UI.t * 6) * 5;
      ctx.fillStyle = C.gold;
      ctx.beginPath(); ctx.moveTo(p.x - 10, p.y - 14 + bob); ctx.lineTo(p.x + 10, p.y - 14 + bob); ctx.lineTo(p.x, p.y + bob); ctx.closePath(); ctx.fill();
    } else {
      // edge arrow
      const cx = LW / 2, cy = by / 2;
      const a = Math.atan2(p.y - cy, p.x - cx);
      const ex = K.clamp(cx + Math.cos(a) * 1000, 30, LW - 30), ey = K.clamp(cy + Math.sin(a) * 1000, 50, by - 20);
      ctx.save(); ctx.translate(ex, ey); ctx.rotate(a);
      ctx.fillStyle = C.gold; ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-6, -10); ctx.lineTo(-6, 10); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
}

function drawTooltip(ctx) {
  const r = regionAt(UI.mouse.x, UI.mouse.y);
  if (!r || !r.tip || !UI.mouse.inside) return;
  const tp = r.tip;
  ctx.font = '500 12px ' + FONT;
  const w = 280;
  const lines = tp.d ? K.wrap(ctx, tp.d, w - 20) : [];
  const h = 30 + lines.length * 16;
  let x = UI.mouse.x + 14, y = UI.mouse.y - h - 10;
  // over the bottom panel, tips sit above the panel so they never hide the buttons they explain
  if (UI.screen === 'game' && UI.mouse.y > UI.LH - hb()) { y = UI.LH - hb() - h - 6; x = UI.mouse.x - w / 2; }
  if (x < 6) x = 6;
  if (x + w > UI.LW - 6) x = UI.LW - w - 6;
  if (y < 6) y = UI.mouse.y + 22;
  panel(ctx, x, y, w, h, { fill: 'rgba(6,10,16,0.97)', edge: C.edgeL });
  text(ctx, tp.t, x + 10, y + 19, { font: '700 13px ' + FONT, col: '#ffffff' });
  if (tp.cost) { A.icon(ctx, 'bolt', x + w - 50, y + 8, 2, '#7fe6ff'); text(ctx, String(tp.cost), x + w - 10, y + 19, { align: 'right', font: '700 12px ' + FONT, col: '#7fe6ff' }); }
  lines.forEach((l, i) => text(ctx, l, x + 10, y + 38 + i * 16, { font: '500 12px ' + FONT, col: '#b8c8d8' }));
}

// ------------------------------------------------------------------ game screen
UI.drawGame = function (ctx, dt) {
  const G = K.game;
  if (!G) return;
  // camera scrolling
  if (!G.paused && !G.over && !G.cine) {
    const sp = 700 * dt / (UI.zoom || 1);
    let dx = 0, dy = 0;
    if (UI.keys.arrowleft) dx -= sp; if (UI.keys.arrowright) dx += sp; if (UI.keys.arrowup) dy -= sp; if (UI.keys.arrowdown) dy += sp;
    const m = UI.mouse, edge = 10;
    if (m.inside && !UI.drag && !UI.miniDrag) {
      if (m.x < edge) dx -= sp; if (m.x > UI.LW - edge) dx += sp; if (m.y < edge) dy -= sp; if (m.y > UI.LH - edge) dy += sp;
    }
    if (dx || dy) { G.cam.x += dx; G.cam.y += dy; K.clampCam(); }
  }
  // hover entity
  const w = screenToWorld(UI.mouse.x, UI.mouse.y);
  const overHud = regionAt(UI.mouse.x, UI.mouse.y);
  const hov = overHud ? null : entityAt(G, w.x, w.y);
  G.hoverId = hov ? hov.id : 0;
  const zm = UI.zoom || 1;
  ctx.save(); ctx.scale(zm, zm);
  K.render.world(ctx, G, UI.LW / zm, UI.LH / zm, UI.t);
  ctx.restore();
  // hovering a named place (a campus building, Holy Ground) shows what it is
  if (!overHud && !hov && !UI.drag && !UI.mode && !G.cine && K.render.placeAt) {
    const pl = K.render.placeAt(G, w.x, w.y);
    if (pl) {
      ctx.font = '500 12px ' + FONT;
      const ww = Math.max(ctx.measureText(pl.t).width + 24, Math.min(300, ctx.measureText(pl.d).width + 24));
      const lines = K.wrap(ctx, pl.d, ww - 20);
      const hh = 28 + lines.length * 15;
      let x = UI.mouse.x + 16, y = UI.mouse.y + 18;
      if (x + ww > UI.LW - 6) x = UI.LW - ww - 6; if (y + hh > UI.LH - hb() - 4) y = UI.mouse.y - hh - 10;
      panel(ctx, x, y, ww, hh, { fill: 'rgba(6,10,16,0.92)', edge: C.edge });
      text(ctx, pl.t, x + 10, y + 18, { font: '700 12px ' + FONT, col: pl.t.startsWith('Holy') ? '#ffe9a0' : '#ffffff' });
      lines.forEach((l, i) => text(ctx, l, x + 10, y + 34 + i * 15, { font: '500 11px ' + FONT, col: '#b8c8d8' }));
    }
  }
  // placement ghost
  if (UI.mode && UI.mode.t === 'build' && !overHud) {
    const def = K.BUILDINGS[UI.mode.type];
    const tx = Math.floor(w.x / TILE - def.w / 2 + 0.5), ty = Math.floor(w.y / TILE - def.h / 2 + 0.5);
    const ok = K.canPlace(UI.mode.type, tx, ty) && G.res.qe >= def.cost;
    const p = worldToScreen(tx * TILE, ty * TILE);
    ctx.globalAlpha = 0.55; ctx.imageSmoothingEnabled = false;
    const c = A.building(G.era, UI.mode.type, 0);
    ctx.drawImage(c, p.x, p.y - A.ROOF * 2 * zm, c.width * 2 * zm, c.height * 2 * zm);
    ctx.globalAlpha = 1;
    ctx.fillStyle = ok ? 'rgba(80,220,120,0.25)' : 'rgba(230,60,60,0.3)'; ctx.fillRect(p.x, p.y, def.w * TILE * zm, def.h * TILE * zm);
    ctx.strokeStyle = ok ? '#7fe09a' : '#ff6a6a'; ctx.strokeRect(p.x + 0.5, p.y + 0.5, def.w * TILE * zm - 1, def.h * TILE * zm - 1);
  }
  if (UI.mode && UI.mode.t === 'ability') {
    const h = G.byId.get(UI.mode.hero);
    const ab = h && K.HEROES[h.hero].abilities.find((a) => a.id === UI.mode.ab);
    if (h && ab && ab.range) { const p = worldToScreen(h.x, h.y); ctx.strokeStyle = 'rgba(191,232,255,0.5)'; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.ellipse(p.x, p.y, ab.range * TILE * zm, ab.range * TILE * 0.9 * zm, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
    if (ab && ab.target === 'point') { ctx.strokeStyle = 'rgba(255,233,160,0.7)'; ctx.beginPath(); ctx.arc(UI.mouse.x, UI.mouse.y, (ab.id === 'sanctuary' ? 2.5 : 2.2) * TILE * zm, 0, Math.PI * 2); ctx.stroke(); }
  }
  // drag box
  if (UI.drag) {
    const d = UI.drag;
    if (Math.abs(UI.mouse.x - d.x) > 6 || Math.abs(UI.mouse.y - d.y) > 6) {
      ctx.strokeStyle = C.elec; ctx.lineWidth = 1; ctx.fillStyle = 'rgba(127,211,255,0.08)';
      const x = Math.min(d.x, UI.mouse.x), y = Math.min(d.y, UI.mouse.y), bw = Math.abs(UI.mouse.x - d.x), bh = Math.abs(UI.mouse.y - d.y);
      ctx.fillRect(x, y, bw, bh); ctx.strokeRect(x + 0.5, y + 0.5, bw, bh);
    }
  }
  if (G.cine) { drawMoment(ctx, G); UI.cursorKind = 'move'; return; }
  drawEdgeMarkers(ctx, G);
  drawHUD(ctx, G);
  // over / pause overlays
  if (G.over) drawOver(ctx, G);
  else if (UI.paused) drawPause(ctx, G);
  // cursor kind
  let ck = 'move';
  if (!overHud && !UI.paused && !G.over) {
    if (UI.mode) ck = UI.mode.t === 'build' ? 'build' : 'target';
    else if (hov) {
      const us = selectedUnits(G);
      if (us.length && hov.kind === 'unit' && hov.downed && K.hostile(us[0], hov)) ck = 'behead';
      else if (us.length && hov.npc) ck = 'question';
      else if (us.length && K.hostile(us[0], hov) && K.targetable(hov)) ck = K.holyAt(hov.x, hov.y) ? 'holy' : 'attack';
      else if (us.some((u) => u.worker) && hov.kind === 'stone') ck = 'gather';
      else if (us.some((u) => u.worker) && hov.kind === 'building' && hov.owner === 0 && !hov.done) ck = 'build';
    }
  }
  UI.cursorKind = ck;
};

// ------------------------------------------------------------------ the beheading moment
const SKULL_BIG = ['...######...', '..########..', '.##########.', '###..##..###', '###..##..###', '############', '.####..####.', '..###..###..', '..#.#..#.#..', '..########..', '...#.##.#...', '....####....'];
const momentBolts = [];
function drawMoment(ctx, G) {
  const c = G.cine, LW = UI.LW, LH = UI.LH;
  const a = Math.min(1, c.t / 0.3, (c.dur - c.t) / 0.35);
  const h = G.byId.get(c.hid);
  const hp = h && h.alive ? worldToScreen(h.x, h.y - 20) : worldToScreen(c.x, c.y - 20);
  // grade: the dark kind looks wrong
  if (c.dark) {
    ctx.fillStyle = `rgba(18,4,34,${0.42 * a})`; ctx.fillRect(0, 0, LW, LH);
    if (Math.floor(c.t * 16) % 6 === 0) { ctx.save(); ctx.globalCompositeOperation = 'difference'; ctx.fillStyle = `rgba(255,255,255,${0.55 * a})`; ctx.fillRect(0, 0, LW, LH); ctx.restore(); }
  } else { ctx.fillStyle = `rgba(190,225,255,${0.07 * a})`; ctx.fillRect(0, 0, LW, LH); }
  const vg = ctx.createRadialGradient(hp.x, hp.y, 80, hp.x, hp.y, LW * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, c.dark ? `rgba(10,0,20,${0.85 * a})` : `rgba(2,6,14,${0.7 * a})`);
  ctx.fillStyle = vg; ctx.fillRect(0, 0, LW, LH);
  // cel-drawn storm from the sky into the hero
  for (const b of momentBolts) b.age += 1 / 60;
  while (momentBolts.length && momentBolts[0].age > momentBolts[0].life) momentBolts.shift();
  if (c.t < c.dur - 0.3 && Math.random() < 0.5) {
    const fromX = Math.random() < 0.5 ? Math.random() * LW : (Math.random() < 0.5 ? 0 : LW);
    momentBolts.push({ x1: fromX, y1: 0, x2: hp.x + (Math.random() - 0.5) * 30, y2: hp.y, life: 0.16, age: 0, col: c.dark ? '#f2e8ff' : '#f2fbff', glow: c.dark ? '#7a2dff' : '#3fa8ff', w: 5, branches: 4, seed: Math.random() * 1e6, jit: 1.2, rejit: 0.04 });
  }
  for (const b of momentBolts) K.render.drawBolt(ctx, b, UI.t);
  // a hand-drawn ring of light on the ground
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = c.dark ? `rgba(170,110,255,${0.5 * a})` : `rgba(150,215,255,${0.5 * a})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(hp.x, hp.y + 22, 60 + i * 40 + Math.sin(c.t * 8 + i) * 8, 20 + i * 13, 0, c.t * (2 + i), c.t * (2 + i) + Math.PI * 1.4); ctx.stroke();
  }
  ctx.restore();
  // the dark kind: screaming spirit faces circling him
  if (c.dark) {
    for (let i = 0; i < 6; i++) {
      if (Math.floor(c.t * 10 + i * 2) % 4 === 0) continue;
      const ang = c.t * 1.8 + i * Math.PI / 3, rad = 150 + Math.sin(c.t * 3 + i) * 30;
      const fx = hp.x + Math.cos(ang) * rad, fy = hp.y - 40 + Math.sin(ang) * rad * 0.55;
      const s = 6 + (i % 2) * 2;
      ctx.globalAlpha = 0.6 * a;
      for (let r = 0; r < SKULL_BIG.length; r++) for (let q = 0; q < 12; q++) {
        if (SKULL_BIG[r][q] !== '#') continue;
        ctx.fillStyle = (r > 8 && Math.floor(c.t * 20) % 2) ? '#2a0a40' : (i % 2 ? '#efe6ff' : '#b48cff');
        ctx.fillRect(fx - 6 * s + q * s, fy - 6 * s + r * s + (r > 8 ? Math.sin(c.t * 40) * 3 : 0), s, s);
      }
      ctx.globalAlpha = 1;
    }
  }
  // letterbox
  const bar = Math.round(66 * a);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, LW, bar); ctx.fillRect(0, LH - bar, LW, bar);
  // title
  const ta = Math.min(1, Math.max(0, (c.t - 0.25) / 0.4)) * a;
  ctx.globalAlpha = ta;
  const title = c.lose ? 'HIS HEAD IS TAKEN' : c.dark ? 'A DARK QUICKENING' : 'THE QUICKENING';
  ctx.save(); ctx.shadowColor = c.dark ? 'rgba(160,90,255,0.95)' : 'rgba(127,211,255,0.95)'; ctx.shadowBlur = 26;
  // the title is measured and shrunk until it fits the screen with its letter spacing
  let tf = 1;
  for (; tf > 0.3; tf -= 0.04) { ctx.font = '700 ' + Math.round(46 * tf) + 'px ' + SERIF; if (ctx.measureText(title).width + title.length * 10 * tf < LW - 24) break; }
  text(ctx, title, LW / 2 + 5 * tf, bar + 70 * Math.max(tf, 0.7), { align: 'center', font: '700 ' + Math.round(46 * tf) + 'px ' + SERIF, col: c.dark ? '#efe2ff' : '#f2fbff', ls: 10 * tf });
  ctx.restore();
  const sub = c.lose ? 'An enemy immortal took the Quickening of ' + c.name + '.' : c.dark ? (c.helpers ? c.helpers + (c.helpers === 1 ? ' other' : ' others') + ' drew his blood. The rule is broken, and something comes with it.' : 'It was never going to be a fair fight.') : 'One on one. The old way. ' + c.name + ' is gone, and all he was comes with it.';
  wrapText(ctx, sub, LW / 2, bar + 102 * Math.max(tf, 0.75), LW - 30, 20, { align: 'center', font: 'italic 500 ' + (LW < 600 ? 14 : 16) + 'px ' + SERIF, col: '#d8e4f0' });
  // the meter fills
  if (!c.lose) {
    const pw = Math.min(520, LW - 20), px = (LW - pw) / 2, py = LH - bar - 92;
    panel(ctx, px, py, pw, 78, { fill: 'rgba(6,8,14,0.9)', edge: c.dark ? '#6a4aa0' : C.edgeL });
    const k = K.clamp((c.t - 0.5) / 1.6, 0, 1);
    const ease = 1 - Math.pow(1 - k, 3);
    text(ctx, '+' + Math.round(c.qe * ease) + ' Quickening', px + 18, py + 26, { font: '700 16px ' + FONT, col: '#7fe6ff' });
    text(ctx, '+' + Math.round(c.xp * ease) + ' experience' + (c.lvlUp && k >= 1 ? '  ·  LEVEL UP' : ''), px + pw - 18, py + 26, { align: 'right', font: '700 14px ' + FONT, col: C.gold });
    const v = c.darkFrom + (c.darkTo - c.darkFrom) * ease;
    ctx.fillStyle = '#120c1c'; ctx.fillRect(px + 18, py + 42, pw - 36, 14);
    const g = ctx.createLinearGradient(px + 18, 0, px + pw - 18, 0); g.addColorStop(0, '#3a1a6a'); g.addColorStop(1, '#d8c4ff');
    ctx.fillStyle = g; ctx.fillRect(px + 18, py + 42, (pw - 36) * v / 100, 14);
    if (c.dark) { ctx.fillStyle = `rgba(255,255,255,${0.5 + 0.5 * Math.sin(c.t * 20)})`; ctx.fillRect(px + 18 + (pw - 36) * v / 100 - 2, py + 40, 3, 18); }
    for (const tk of [25, 50, 75]) { ctx.fillStyle = '#e8dcff'; ctx.fillRect(px + 18 + (pw - 36) * tk / 100, py + 40, 1, 18); }
    text(ctx, 'DARK QUICKENING  ' + Math.round(v) + (c.dark ? '  (+' + Math.round(c.darkTo - c.darkFrom) + ')' : '  · untouched'), px + 18, py + 72, { font: '700 11px ' + FONT, col: c.dark ? '#c9a8ff' : '#8fe0a0', ls: 1.5 });
  }
  ctx.globalAlpha = 1;
}

function drawEdgeMarkers(ctx, G) {
  const LW = UI.LW, top = (UI.hudTopH || 33) + 13, bot = UI.LH - hb() - 26;
  for (const l of G.ents) {
    if (!l.alive || l.kind !== 'ley') continue;
    const p = worldToScreen(l.x, l.y);
    const lr = l.r * (UI.zoom || 1);
    if (p.x > -lr * 0.5 && p.x < LW + lr * 0.5 && p.y + lr > 60 && p.y - lr < UI.LH - hb()) continue; // ring or label already on screen
    let ex = K.clamp(p.x, 24, LW - 84), ey = K.clamp(p.y, top + 16, bot - 6);
    if (ex < 280 && ey < (UI.objBottom || 300) + 20) ex = 280; // keep clear of the minimap and objectives
    const col = l.contested ? '#ffe080' : l.owner === 0 ? '#7fd3ff' : l.owner === 1 ? '#ff6a6a' : '#e8e0c8';
    const pulse = l.contested ? 0.5 + 0.5 * Math.sin(UI.t * 10) : 1;
    ctx.fillStyle = 'rgba(5,8,14,0.85)'; ctx.beginPath(); ctx.arc(ex, ey, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = K.alpha(col, pulse); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(ex, ey, 11, 0, Math.PI * 2); ctx.stroke();
    const ang = Math.atan2(p.y - ey, p.x - ex);
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(ex + Math.cos(ang) * 20, ey + Math.sin(ang) * 20); ctx.lineTo(ex + Math.cos(ang + 0.5) * 13, ey + Math.sin(ang + 0.5) * 13); ctx.lineTo(ex + Math.cos(ang - 0.5) * 13, ey + Math.sin(ang - 0.5) * 13); ctx.fill();
    const short = l.name.replace(/^the /, '').split(' ').slice(-1)[0];
    ctx.fillStyle = col; ctx.fillRect(ex - 3, ey - 3, 6, 6);
    text(ctx, short, ex, ey + 27, { align: 'center', font: '700 10px ' + FONT, col: K.alpha(col, 1), shadow: true });
    region(ex - 14, ey - 14, 28, 28, { onClick: () => K.centerCam(l.x, l.y), tip: { t: l.name.replace(/^the /, 'The '), d: (l.contested ? 'Contested right now. ' : l.owner === 0 ? 'Held by you. ' : l.owner === 1 ? 'Held by the enemy. ' : 'Unclaimed. ') + 'Click to look.' } });
  }
}

function drawOver(ctx, G) {
  const k = Math.min(1, G.over.t / 1.2);
  ctx.fillStyle = `rgba(4,6,10,${0.6 * k})`; ctx.fillRect(0, 0, UI.LW, UI.LH);
  const cy = UI.LH / 2 - 40;
  ctx.globalAlpha = k;
  text(ctx, G.over.win ? 'VICTORY' : 'DEFEAT', UI.LW / 2, cy, { align: 'center', font: '700 ' + (UI.LW < 500 ? 44 : 64) + 'px ' + SERIF, col: G.over.win ? '#e8f4ff' : '#ff8a8a', ls: UI.LW < 500 ? 6 : 10, shadow: true });
  ctx.font = 'italic 500 17px ' + SERIF;
  const lines = K.wrap(ctx, G.over.reason || '', Math.min(640, UI.LW - 40));
  lines.forEach((l, i) => text(ctx, l, UI.LW / 2, cy + 44 + i * 24, { align: 'center', font: 'italic 500 17px ' + SERIF, col: C.text }));
  if (G.over.t > 1.5) button(ctx, UI.LW / 2 - 90, cy + 60 + lines.length * 24, 180, UI.compact ? 46 : 40, 'Continue', () => UI.finishMission(), { primary: true });
  ctx.globalAlpha = 1;
}

function drawPause(ctx, G) {
  ctx.fillStyle = 'rgba(4,6,10,0.75)'; ctx.fillRect(0, 0, UI.LW, UI.LH);
  if (UI.compact) {
    const w = UI.LW - 24, x = 12, y = Math.max(60, UI.LH / 2 - 230);
    panel(ctx, x, y, w, 420, { fill: 'rgba(8,12,20,0.97)', accent: C.red });
    text(ctx, 'PAUSED', x + 18, y + 40, { font: '700 24px ' + SERIF, col: '#e8f4ff', ls: 5 });
    text(ctx, G.mission.date + ' · ' + G.mission.name, x + 18, y + 62, { font: 'italic 500 13px ' + SERIF, col: C.dim });
    let by = y + 80;
    const bw = w - 36;
    button(ctx, x + 18, by, bw, 46, 'Resume', () => { UI.paused = false; G.paused = false; }, { primary: true }); by += 54;
    button(ctx, x + 18, by, bw, 46, 'Restart battle', () => { UI.paused = false; K.startMission(G.mission); }); by += 54;
    button(ctx, x + 18, by, bw, 46, 'Sound: ' + (K.audio.muted ? 'off' : 'on'), () => toggleMute()); by += 54;
    const sp = K.save.settings.speed || 1;
    button(ctx, x + 18, by, bw, 46, 'Game speed: ' + sp + '×', () => { const opts = [1, 1.5, 2]; K.save.settings.speed = opts[(opts.indexOf(sp) + 1) % opts.length]; K.persist(); }); by += 54;
    button(ctx, x + 18, by, bw, 46, 'How to play', () => { UI.backTo = 'game'; UI.screen = 'howto'; }); by += 54;
    button(ctx, x + 18, by, bw, 46, 'Quit to the timeline', () => { UI.paused = false; K.game = null; K.audio.music('title'); UI.go('timeline'); });
    return;
  }
  const w = 760, h = 470, x = (UI.LW - w) / 2, y = (UI.LH - h) / 2;
  panel(ctx, x, y, w, h, { fill: 'rgba(8,12,20,0.97)', accent: C.red });
  text(ctx, 'PAUSED', x + 28, y + 44, { font: '700 28px ' + SERIF, col: '#e8f4ff', ls: 6 });
  text(ctx, G.mission.date + ' · ' + G.mission.name, x + 30, y + 68, { font: 'italic 500 14px ' + SERIF, col: C.dim });
  const bx = x + 28;
  let by = y + 96;
  button(ctx, bx, by, 220, 38, 'Resume', () => { UI.paused = false; G.paused = false; }, { primary: true }); by += 48;
  button(ctx, bx, by, 220, 38, 'Restart battle', () => { UI.paused = false; K.startMission(G.mission); }); by += 48;
  button(ctx, bx, by, 220, 38, 'Sound: ' + (K.audio.muted ? 'off' : 'on') + '  (M)', () => toggleMute()); by += 48;
  const sp = K.save.settings.speed || 1;
  button(ctx, bx, by, 220, 38, 'Game speed: ' + sp + '×', () => { const opts = [1, 1.5, 2]; K.save.settings.speed = opts[(opts.indexOf(sp) + 1) % opts.length]; K.persist(); }); by += 48;
  button(ctx, bx, by, 220, 38, 'Quit to the timeline', () => { UI.paused = false; K.game = null; K.audio.music('title'); UI.go('timeline'); }); by += 48;
  // right column: objectives + controls
  const cx = x + 290;
  text(ctx, 'OBJECTIVES', cx, y + 108, { font: '700 11px ' + FONT, col: C.dim, ls: 2 });
  let oy = y + 132;
  for (const o of G.objectives.filter((q) => !q.hidden)) { oy += wrapText(ctx, (o.done ? '✓ ' : '· ') + o.text + (o.progress && !o.done ? '  (' + o.progress + ')' : ''), cx, oy, 430, 17, { font: '500 13px ' + FONT, col: o.done ? '#8fe0a0' : C.text }); oy += 4; }
  oy += 14;
  text(ctx, 'CONTROLS', cx, oy, { font: '700 11px ' + FONT, col: C.dim, ls: 2 }); oy += 22;
  const ctl = [
    'Left-drag: select · Right-click: move / attack / gather / take a head',
    'A attack-move · S stop · H hold · B build (with a worker selected)',
    'Q W E: hero abilities or training · Tab: next hero · Space: jump to selection',
    'Ctrl+1–9: save group · 1–9: recall · Arrows / screen edge / wheel: scroll',
  ];
  for (const l of ctl) { oy += wrapText(ctx, l, cx, oy, 440, 17, { font: '500 12px ' + FONT, col: '#a8b8c8' }); oy += 3; }
}

// ------------------------------------------------------------------ title screen
const titleState = { boltT: 1.2, bolt: null, flash: 0 };
UI.titleState = titleState;
function drawStormSky(ctx, LW, LH, t, opts) {
  opts = opts || {};
  const g = ctx.createLinearGradient(0, 0, 0, LH);
  g.addColorStop(0, '#05070c'); g.addColorStop(0.55, '#0c1626'); g.addColorStop(1, '#101c2c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, LW, LH);
  // clouds
  for (let i = 0; i < 14; i++) {
    const x = ((i * 173 + t * (6 + i % 4 * 3)) % (LW + 400)) - 200, y = 40 + (i * 53) % 220;
    const r = 160 + (i * 37) % 120;
    const cg = ctx.createRadialGradient(x, y, 0, x, y, r);
    cg.addColorStop(0, 'rgba(40,56,80,0.35)'); cg.addColorStop(1, 'rgba(40,56,80,0)');
    ctx.fillStyle = cg; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  if (titleState.flash > 0) { ctx.fillStyle = `rgba(200,230,255,${titleState.flash * 0.35})`; ctx.fillRect(0, 0, LW, LH); }
}
function drawTitleScene(ctx, LW, LH, t, dt) {
  drawStormSky(ctx, LW, LH, t);
  const hy = LH * 0.72;
  // hill
  ctx.fillStyle = '#070a10';
  ctx.beginPath(); ctx.moveTo(0, hy + 40);
  for (let x = 0; x <= LW; x += 20) ctx.lineTo(x, hy + 20 - Math.sin(x / LW * Math.PI) * 70 + Math.sin(x / 47) * 4);
  ctx.lineTo(LW, LH); ctx.lineTo(0, LH); ctx.fill();
  // standing stones silhouettes
  const big = LH / LW > 1.25 ? K.clamp(LW / 580, 1, 1.9) : 1; // portrait screens: a bigger hero and stones
  const stones = [[0.26, 60, 16], [0.33, 84, 20], [0.4, 70, 18], [0.6, 78, 20], [0.67, 92, 22], [0.74, 58, 16]].map(([fx, h, w]) => [big > 1 ? 0.5 + (fx - 0.5) * 1.25 : fx, h * big, w * big]);
  for (const [fx, h, w] of stones) {
    const x = LW * fx, base = hy + 20 - Math.sin(fx * Math.PI) * 70;
    ctx.fillStyle = '#0b0f17'; ctx.fillRect(x - w / 2, base - h, w, h + 4);
    ctx.fillStyle = 'rgba(127,230,255,0.18)'; ctx.fillRect(x - 1, base - h * 0.7, 2, h * 0.4);
  }
  // hero silhouette with raised sword
  const kx = LW / 2, kb = hy + 20 - 70;
  ctx.save(); ctx.translate(kx, kb); ctx.scale(5 * big, 5 * big); ctx.imageSmoothingEnabled = false;
  const spr = A.sprite(K.HEROES.kylander.look, 0, 'chan', 0);
  ctx.globalAlpha = 1; ctx.filter = 'brightness(0.18)';
  ctx.drawImage(spr, -A.SPRITE_W / 2, -A.SPRITE_H + 2);
  ctx.filter = 'none';
  ctx.restore();
  // lightning into the sword
  titleState.boltT -= dt; titleState.flash = Math.max(0, titleState.flash - dt * 1.5);
  if (titleState.boltT <= 0) {
    titleState.boltT = 3 + Math.random() * 4;
    titleState.bolt = { x1: kx + (Math.random() - 0.5) * 300, y1: -20, x2: kx + 6, y2: kb - 5 * big * (A.SPRITE_H + 2) + 6 * big, life: 0.5, age: 0, col: '#eef8ff', glow: '#4fb8ff', w: 3, branches: 4, seed: Math.random() * 1e6, jit: 1, rejit: 0.06 };
    titleState.flash = 1; K.audio.sfx('thunder', 0.7);
  }
  if (titleState.bolt) {
    titleState.bolt.age += dt;
    if (titleState.bolt.age < titleState.bolt.life) {
      K.render.drawBolt(ctx, titleState.bolt, t);
      const sx = titleState.bolt.x2, sy = titleState.bolt.y2;
      const gg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 120);
      gg.addColorStop(0, 'rgba(190,232,255,0.5)'); gg.addColorStop(1, 'rgba(190,232,255,0)');
      ctx.fillStyle = gg; ctx.fillRect(sx - 120, sy - 120, 240, 240);
    }
  }
  // rain
  ctx.strokeStyle = 'rgba(170,200,240,0.25)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let i = 0; i < 160; i++) { const x = ((i * 97.3 + t * 90) % (LW + 40)) - 20, y = ((i * 211.7 + t * 620) % (LH + 40)) - 20; ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 14); }
  ctx.stroke();
}
function titleContinue() {
  if (K.save.started) UI.go('timeline'); else K.newCampaign();
}

function drawTitle(ctx, dt) {
  const LW = UI.LW, LH = UI.LH;
  drawTitleScene(ctx, LW, LH, UI.t, dt);
  // title
  const ty = LH * 0.22;
  const fit = Math.min(1, (LW - 24) / 760); // the logo shrinks to the screen, never off it
  ctx.save();
  ctx.shadowColor = 'rgba(127,211,255,0.8)'; ctx.shadowBlur = 24 + titleState.flash * 30;
  text(ctx, 'KYLANDER', LW / 2 + 9 * fit, ty, { align: 'center', font: '700 ' + Math.round(92 * fit) + 'px ' + SERIF, col: '#eef6ff', ls: 18 * fit });
  ctx.restore();
  text(ctx, 'THE LONG GATHERING', LW / 2 + 6 * fit, ty + 42 * Math.max(fit, 0.6), { align: 'center', font: '600 ' + Math.max(13, Math.round(20 * fit)) + 'px ' + SERIF, col: C.elec, ls: Math.max(3, 12 * fit) });
  ctx.fillStyle = C.red; ctx.fillRect(LW / 2 - 40, ty + 58 * Math.max(fit, 0.6), 80, 2);
  wrapText(ctx, 'Five centuries. One reunion. Don’t lose your head.', LW / 2, ty + 86 * Math.max(fit, 0.65), LW - 40, 20, { align: 'center', font: 'italic 500 ' + (UI.compact ? 14 : 16) + 'px ' + SERIF, col: '#a8b8c8' });
  // menu
  const bw = Math.min(260, LW - 60), bx = (LW - bw) / 2;
  const bh = UI.compact ? 46 : 42, bh2 = UI.compact ? 44 : 38;
  const stackH = (K.save.started ? bh + bh2 + 16 : bh + 8) + 2 * (bh2 + 8);
  let by = Math.min(LH * (LH / LW > 1.25 ? 0.72 : 0.68), LH - (LW < 700 ? 66 : 48) - stackH); // the buttons never run into the small print
  if (K.save.started) {
    const next = K.MISSIONS[Math.min(K.save.unlocked, K.MISSIONS.length) - 1];
    button(ctx, bx, by, bw, bh, 'Continue: ' + (next ? next.date : ''), () => UI.go('timeline'), { primary: true }); by += bh + 8;
    button(ctx, bx, by, bw, bh2, 'New campaign', () => { if (UI.confirmNew) { K.newCampaign(); UI.confirmNew = false; } else { UI.confirmNew = true; UI.toastMsg('Click again to wipe your saved campaign.'); } }); by += bh2 + 8;
  } else {
    button(ctx, bx, by, bw, bh, 'Begin the campaign', () => K.newCampaign(), { primary: true }); by += bh + 8;
  }
  const hw2 = (bw - 8) / 2;
  button(ctx, bx, by, hw2, bh2, 'How to play', () => { UI.backTo = 'title'; UI.go('howto'); });
  button(ctx, bx + hw2 + 8, by, hw2, bh2, 'Options', () => { UI.backTo = 'title'; UI.go('options'); }); by += bh2 + 8;
  button(ctx, bx, by, bw, bh2, 'Play Shithead', () => { K.sh.backTo = 'title'; K.sh.start({}); }, { tip: { t: 'Play Shithead', d: 'A whole game of the card game, against the Potzer, Darichris and the Blond Loner, at the Memorial Union. No battle needed.' } }); by += bh2 + 8;
  wrapText(ctx, 'Unofficial fan parody. Not affiliated with any Highlander rights holder. All art and sound made in code for this game.', LW / 2, LH - (LW < 700 ? 34 : 18), LW - 30, 15, { align: 'center', font: '500 11px ' + FONT, col: '#5a6a7c' });
  text(ctx, UI.touch ? 'Tap to play. Best held upright. Pinch to zoom the battlefield.' : 'Mouse first. Enter to continue. M toggles sound.', LW / 2, LH - (LW < 700 ? 54 : 36), { align: 'center', font: '500 11px ' + FONT, col: '#6a7a8c' });
  if (UI.toast && UI.toast.t > 0) text(ctx, UI.toast.s, LW / 2, by + 20, { align: 'center', font: '600 13px ' + FONT, col: C.gold });
}

// ------------------------------------------------------------------ timeline (campaign map)
function beginSelected() {
  const i = UI.sel.node;
  if (i >= K.save.unlocked) return;
  K.startMission(K.MISSIONS[i]);
}
const eraThumbs = {};
function eraThumb(m) {
  if (eraThumbs[m.id]) return eraThumbs[m.id];
  // render the real battlefield once and crop around the starting position
  const fake = { eraDef: K.ERAS[m.era] };
  const map = m.build(fake);
  const full = A.renderTerrain(map);
  const sx = m.thumb ? (m.thumb[0] + 0.5) * 16 : full.width / 2, sy = m.thumb ? (m.thumb[1] + 0.5) * 16 : full.height / 2;
  const w = 200, h = 96;
  const c = A.canvas(w, h), x = c.getContext('2d');
  x.drawImage(full, K.clamp(sx - w / 2, 0, full.width - w), K.clamp(sy - h / 2, 0, full.height - h), w, h, 0, 0, w, h);
  // a lit stone for flavour, and the era's night
  const st = A.stone(K.ERAS[m.era].stoneStyle); x.drawImage(st, w - 30, h - 34, 16, 28);
  x.fillStyle = K.alpha(K.ERAS[m.era].tint, K.ERAS[m.era].dark * 0.6); x.fillRect(0, 0, w, h);
  eraThumbs[m.id] = c;
  return c;
}

function drawTimeline(ctx, dt) {
  const LW = UI.LW, LH = UI.LH;
  if (UI.compact) { drawStormSky(ctx, LW, LH, UI.t); ctx.fillStyle = 'rgba(5,7,11,0.55)'; ctx.fillRect(0, 0, LW, LH); return scrolled(ctx, 'timeline', () => drawTimelineCompact(ctx)); }
  const tall = LH / LW > 1.25; // portrait: briefing and roster stack, the storm fills the rest
  if (tall) { drawTitleScene(ctx, LW, LH, UI.t, dt || 0); ctx.fillStyle = 'rgba(5,7,11,0.3)'; }
  else { drawStormSky(ctx, LW, LH, UI.t); ctx.fillStyle = 'rgba(5,7,11,0.55)'; }
  ctx.fillRect(0, 0, LW, LH);
  text(ctx, 'THE LONG GATHERING', 40, 52, { font: '700 26px ' + SERIF, col: '#e8f4ff', ls: 6 });
  text(ctx, 'Five centuries. Pick up where history left you.', 42, 76, { font: 'italic 500 14px ' + SERIF, col: C.dim });
  button(ctx, LW - 130, 28, 100, 32, 'Title', () => UI.go('title'), { font: '600 13px ' + FONT });
  button(ctx, LW - 240, 28, 100, 32, 'How to play', () => { UI.backTo = 'timeline'; UI.go('howto'); }, { font: '600 13px ' + FONT });
  // timeline line
  const y0 = 112, nodeW = Math.min(210, (LW - 80) / 5 - 12);
  const total = 5 * nodeW + 4 * 14, x0 = (LW - total) / 2;
  ctx.fillStyle = C.edge; ctx.fillRect(x0, y0 + 96, total, 2);
  K.MISSIONS.forEach((m, i) => {
    const x = x0 + i * (nodeW + 14);
    const locked = i >= K.save.unlocked;
    const sel = UI.sel.node === i;
    const done = K.save.done && K.save.done[m.id];
    panel(ctx, x, y0, nodeW, 180, { fill: sel ? 'rgba(26,40,60,0.96)' : 'rgba(10,14,22,0.9)', edge: sel ? C.elec : C.edge, accent: sel ? C.red : null });
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = locked ? 0.25 : 1;
    ctx.drawImage(eraThumb(m), x + 8, y0 + 8, nodeW - 16, (nodeW - 16) * 0.48);
    ctx.globalAlpha = 1;
    const ty0 = y0 + (nodeW - 16) * 0.48;
    text(ctx, m.date, x + 12, ty0 + 36, { font: '700 24px ' + SERIF, col: locked ? '#4a5a6a' : '#eef6ff' });
    text(ctx, K.ERAS[m.era].title, x + 12, ty0 + 54, { font: '600 11px ' + FONT, col: locked ? '#3a4a5a' : C.dim, ls: 1 });
    text(ctx, locked ? 'Locked' : m.name, x + 12, ty0 + 71, { font: 'italic 500 13px ' + SERIF, col: locked ? '#3a4a5a' : C.text });
    if (done) {
      text(ctx, done.dark ? '✓ won · dark' : '✓ won · clean', x + nodeW - 10, y0 + 22, { align: 'right', font: '700 10px ' + FONT, col: done.dark ? '#c9a8ff' : '#8fe0a0' });
    }
    region(x, y0, nodeW, 180, { onClick: () => { if (!locked) UI.sel.node = i; else UI.toastMsg('Finish the earlier eras first.'); } });
  });
  // briefing panel
  const m = K.MISSIONS[UI.sel.node];
  const py = y0 + 200, ph = tall ? 460 : LH - py - 24;
  const bw = tall ? LW - 80 : LW - 80 - 420;
  panel(ctx, 40, py, bw, ph, { fill: 'rgba(8,12,20,0.94)' });
  text(ctx, m.date + '  ·  ' + m.name, 64, py + 38, { font: '700 22px ' + SERIF, col: '#eef6ff' });
  text(ctx, K.ERAS[m.era].place, 64, py + 60, { font: 'italic 500 13px ' + SERIF, col: C.dim });
  let ty = py + 90;
  for (const para of m.briefing) { ty += wrapText(ctx, para, 64, ty, bw - 60, 19, { font: '500 14px ' + FONT, col: '#c8d6e4' }) + 8; }
  ty += 4;
  text(ctx, 'GOALS', 64, ty, { font: '700 10px ' + FONT, col: C.dim, ls: 2 }); ty += 18;
  for (const gl of m.goals) { text(ctx, '·  ' + gl, 64, ty, { font: '600 13px ' + FONT, col: C.text }); ty += 18; }
  const heroes = m.heroes.map((k) => K.HEROES[k].name).join(', ');
  text(ctx, 'With ' + heroes + '.', 64, ty + 8, { font: 'italic 500 13px ' + SERIF, col: C.dim });
  if (K.save.pending && Object.keys(K.save.pending).length) text(ctx, 'From the card table: ' + Object.keys(K.save.pending).map((p) => (K.PERKS.find((x) => x.id === p) || { name: p }).name).join(', '), 64, py + ph - 70, { font: '600 12px ' + FONT, col: C.gold });
  button(ctx, 64, py + ph - 56, 220, 40, 'Begin  (Enter)', () => beginSelected(), { primary: true });
  if (K.sandboxed) text(ctx, 'Practice run: nothing here is saved. Your campaign is waiting on the title screen.', 300, py + ph - 30, { font: 'italic 600 12px ' + SERIF, col: C.gold });
  else text(ctx, 'Want a later era now? Options → Skip to era (a practice run: nothing is saved).', 300, py + ph - 30, { font: 'italic 500 12px ' + SERIF, col: C.dim });
  // roster panel
  if (tall) drawRoster(ctx, 40, py + ph + 14, bw, 400);
  else drawRoster(ctx, LW - 40 - 400, py, 400, ph);
}

// ---- compact (phone) screens: one column, finger-sized buttons, scroll when the content is long
function drawTimelineCompact(ctx) {
  const LW = UI.LW;
  let y = 32;
  text(ctx, 'THE LONG GATHERING', 14, y, { font: '700 19px ' + SERIF, col: '#e8f4ff', ls: 2 });
  y += 20;
  text(ctx, 'Five centuries. Pick up where history left you.', 15, y, { font: 'italic 500 12px ' + SERIF, col: C.dim });
  y += 12;
  button(ctx, 14, y, 130, 42, 'How to play', () => { UI.backTo = 'timeline'; UI.go('howto'); }, { font: '600 13px ' + FONT });
  button(ctx, 150, y, 90, 42, 'Title', () => UI.go('title'), { font: '600 13px ' + FONT });
  y += 52;
  const gap = 6, nodeW = (LW - 28 - 4 * gap) / 5, nodeH = 84;
  K.MISSIONS.forEach((m, i) => {
    const x = 14 + i * (nodeW + gap);
    const locked = i >= K.save.unlocked, sel = UI.sel.node === i, done = K.save.done && K.save.done[m.id];
    panel(ctx, x, y, nodeW, nodeH, { fill: sel ? 'rgba(26,40,60,0.96)' : 'rgba(10,14,22,0.9)', edge: sel ? C.elec : C.edge, accent: sel ? C.red : null });
    ctx.imageSmoothingEnabled = false; ctx.globalAlpha = locked ? 0.25 : 1;
    ctx.drawImage(eraThumb(m), x + 3, y + 4, nodeW - 6, 30);
    ctx.globalAlpha = 1;
    text(ctx, m.date, x + nodeW / 2, y + 56, { align: 'center', font: '700 ' + (nodeW > 80 ? 18 : 15) + 'px ' + SERIF, col: locked ? '#4a5a6a' : '#eef6ff' });
    text(ctx, locked ? 'locked' : done ? (done.dark ? '✓ dark' : '✓ clean') : 'ready', x + nodeW / 2, y + 75, { align: 'center', font: '600 11px ' + FONT, col: locked ? '#4a5a6a' : done ? (done.dark ? '#c9a8ff' : '#8fe0a0') : C.elec });
    region(x, y, nodeW, nodeH, { label: 'era:' + i, onClick: () => { if (!locked) UI.sel.node = i; else UI.toastMsg('Finish the earlier eras first.'); } });
  });
  y += nodeH + 12;
  // briefing
  const m = K.MISSIONS[UI.sel.node], bw = LW - 28, tw = bw - 28;
  ctx.font = fnt('700 18px ' + SERIF);
  const tl = K.wrap(ctx, m.date + '  ·  ' + m.name, tw);
  ctx.font = fnt('500 13px ' + FONT);
  const paras = m.briefing.map((p) => K.wrap(ctx, p, tw));
  const goals = m.goals.map((gl) => K.wrap(ctx, '·  ' + gl, tw));
  const nLines = paras.reduce((n, l) => n + l.length, 0), nGoals = goals.reduce((n, l) => n + l.length, 0);
  const pending = K.save.pending && Object.keys(K.save.pending).length;
  const ph = 20 + tl.length * 22 + 22 + nLines * 18 + paras.length * 6 + 26 + nGoals * 17 + 26 + (pending ? 20 : 0) + 58 + (K.sandboxed ? 20 : 0);
  panel(ctx, 14, y, bw, ph, { fill: 'rgba(8,12,20,0.94)' });
  let ty = y + 26;
  tl.forEach((l) => { text(ctx, l, 28, ty, { font: '700 18px ' + SERIF, col: '#eef6ff' }); ty += 22; });
  text(ctx, K.ERAS[m.era].place, 28, ty, { font: 'italic 500 12px ' + SERIF, col: C.dim }); ty += 22;
  paras.forEach((ls) => { ls.forEach((l) => { text(ctx, l, 28, ty, { font: '500 13px ' + FONT, col: '#c8d6e4' }); ty += 18; }); ty += 6; });
  ty += 6; text(ctx, 'GOALS', 28, ty, { font: '700 11px ' + FONT, col: C.dim, ls: 2 }); ty += 20;
  goals.forEach((ls) => ls.forEach((l) => { text(ctx, l, 28, ty, { font: '600 13px ' + FONT, col: C.text }); ty += 17; }));
  ty += 4; text(ctx, 'With ' + m.heroes.map((k) => K.HEROES[k].name).join(', ') + '.', 28, ty, { font: 'italic 500 12px ' + SERIF, col: C.dim }); ty += 22;
  if (pending) { text(ctx, 'From the card table: ' + Object.keys(K.save.pending).map((p) => (K.PERKS.find((x) => x.id === p) || { name: p }).name).join(', '), 28, ty, { font: '600 12px ' + FONT, col: C.gold }); ty += 20; }
  if (K.sandboxed) { text(ctx, 'Practice run: nothing here is saved.', 28, ty, { font: 'italic 600 12px ' + SERIF, col: C.gold }); ty += 20; }
  button(ctx, 28, y + ph - 56, Math.min(260, bw - 28), 46, 'Begin', () => beginSelected(), { primary: true });
  y += ph + 12;
  drawRoster(ctx, 14, y, bw, 470);
  return y + 470 + 16;
}

function drawRoster(ctx, x, y, w, h) {
  panel(ctx, x, y, w, h, { fill: 'rgba(8,12,20,0.94)' });
  text(ctx, 'THE IMMORTALS', x + 18, y + 26, { font: '700 11px ' + FONT, col: C.dim, ls: 2 });
  const S = K.save;
  let yy = y + 40;
  const cmp = UI.compact, SW = cmp ? 44 : 28, SH = cmp ? 38 : 22, SP = cmp ? 48 : 34;
  for (const key of K.HERO_ORDER) {
    const hs = S.heroes[key];
    const joined = hs && hs.joined;
    const H = K.HEROES[key];
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = joined ? 1 : 0.25;
    ctx.fillStyle = '#0a0e16'; ctx.fillRect(x + 16, yy, 60, 60);
    ctx.drawImage(A.portrait(H.look, 0), x + 18, yy + 2, 56, 56);
    ctx.globalAlpha = 1;
    text(ctx, H.name, x + 88, yy + 16, { font: '700 14px ' + SERIF, col: joined ? C.text : '#4a5a6a' });
    if (joined) {
      text(ctx, 'Level ' + hs.level, x + 88, yy + 33, { font: '600 12px ' + FONT, col: C.gold });
      // gear slots
      for (let i = 0; i < 3; i++) {
        const sx = x + 88 + i * SP, sy = yy + 38;
        const id = hs.items[i];
        const hov = hit(sx, sy, SW, SH);
        ctx.fillStyle = hov ? '#1a2638' : '#0e141e'; ctx.fillRect(sx, sy, SW, SH); ctx.strokeStyle = C.edge; ctx.strokeRect(sx + 0.5, sy + 0.5, SW - 1, SH - 1);
        if (id) { ctx.save(); ctx.translate(sx + SW / 2, sy + SH / 2); ctx.scale(cmp ? 1 : 0.7, cmp ? 1 : 0.7); UI.drawItemIcon(ctx, id, 0, 0); ctx.restore(); }
        region(sx, sy, SW, SH, {
          onClick: () => {
            if (id) { hs.items.splice(i, 1); S.stash.push(id); K.persist(); }
            else if (UI.heldItem) { const it = K.ITEMS[UI.heldItem]; const weapons = hs.items.filter((q) => K.ITEMS[q].slot === 'weapon').length; if (it.slot === 'weapon' && weapons >= 1) { UI.toastMsg('One weapon per hero.'); return; } hs.items.push(UI.heldItem); S.stash.splice(S.stash.indexOf(UI.heldItem), 1); UI.heldItem = null; K.persist(); }
          },
          tip: id ? { t: K.ITEMS[id].name, d: K.ITEMS[id].desc + ' Click to unequip.' } : { t: 'Empty slot', d: 'Pick an item from the stash, then click here. One weapon and up to two charms.' },
        });
      }
      const st = K.heroStats(key, hs.level, hs.items);
      if (cmp) text(ctx, Math.round(st.hp) + ' hp · ' + Math.round(st.dmg) + ' dmg · ' + st.armor + ' arm', x + 88, yy + 92, { font: '500 11px ' + FONT, col: C.dim });
      else text(ctx, Math.round(st.hp) + ' hp · ' + Math.round(st.dmg) + ' dmg · ' + st.armor + ' armour', x + 196, yy + 54, { font: '500 11px ' + FONT, col: C.dim });
    } else text(ctx, 'Not met yet.', x + 88, yy + 33, { font: 'italic 500 12px ' + SERIF, col: '#4a5a6a' });
    yy += cmp ? 102 : 74;
  }
  // dark meter
  text(ctx, 'DARK QUICKENING', x + 18, yy + 10, { font: '700 11px ' + FONT, col: C.dim, ls: 2 });
  ctx.fillStyle = '#120c1c'; ctx.fillRect(x + 18, yy + 18, w - 36, 10);
  const g = ctx.createLinearGradient(x + 18, 0, x + w - 18, 0); g.addColorStop(0, '#3a1a6a'); g.addColorStop(1, '#c9a8ff');
  ctx.fillStyle = g; ctx.fillRect(x + 18, yy + 18, (w - 36) * S.dark / 100, 10);
  text(ctx, Math.round(S.dark) + ' / 100', x + w - 18, yy + 10, { align: 'right', font: '700 11px ' + FONT, col: S.dark >= 50 ? '#c9a8ff' : C.dim });
  yy += 44;
  // stash
  text(ctx, 'STASH', x + 18, yy + 4, { font: '700 11px ' + FONT, col: C.dim, ls: 2 });
  if (!S.stash.length) text(ctx, 'Empty. Win battles, play cards.', x + 80, yy + 4, { font: 'italic 500 12px ' + SERIF, col: '#4a5a6a' });
  S.stash.forEach((id, i) => {
    const per = cmp ? Math.max(1, Math.floor((w - 36) / 50)) : 9;
    const sx = x + 18 + (i % per) * (cmp ? 50 : 40), sy = yy + 12 + Math.floor(i / per) * (cmp ? 48 : 36);
    const held = UI.heldItem === id;
    const bw = cmp ? 44 : 34, bh = cmp ? 42 : 30;
    ctx.fillStyle = held ? '#2a4058' : '#0e141e'; ctx.fillRect(sx, sy, bw, bh); ctx.strokeStyle = held ? C.elec : C.edge; ctx.strokeRect(sx + 0.5, sy + 0.5, bw - 1, bh - 1);
    UI.drawItemIcon(ctx, id, sx + bw / 2, sy + bh / 2);
    region(sx, sy, bw, bh, { onClick: () => { UI.heldItem = held ? null : id; }, tip: { t: K.ITEMS[id].name, d: K.ITEMS[id].desc + ' Click, then click a hero slot to equip.' } });
  });
}

// long compact screens scroll: a finger drags them, a mouse wheel turns them
UI.scroll = {};
function scrolled(ctx, key, draw) {
  const sy = K.clamp(UI.scroll[key] || 0, 0, Math.max(0, (UI.contentH[key] || 0) - UI.LH));
  UI.scroll[key] = sy;
  ctx.save(); ctx.translate(0, -sy); UI.scrollY = sy;
  let h = 0;
  try { h = draw(); } finally { UI.scrollY = 0; ctx.restore(); }
  UI.contentH[key] = h;
  UI.scrollKey = key;
  if (h > UI.LH + 4) { // a thin bar says there is more
    const k = UI.LH / h, bh = Math.max(30, UI.LH * k), byy = (sy / Math.max(1, h - UI.LH)) * (UI.LH - bh);
    ctx.fillStyle = 'rgba(191,232,255,0.25)'; ctx.fillRect(UI.LW - 4, byy, 3, bh);
  }
}
UI.contentH = {};

// ------------------------------------------------------------------ how to play
function drawHowTo(ctx) {
  const LW = UI.LW, LH = UI.LH;
  drawStormSky(ctx, LW, LH, UI.t);
  ctx.fillStyle = 'rgba(5,7,11,0.7)'; ctx.fillRect(0, 0, LW, LH);
  if (UI.compact) return scrolled(ctx, 'howto', () => drawHowToCompact(ctx));
  const w = Math.min(1100, LW - 60), x = (LW - w) / 2, y = 30, h = LH - 60;
  panel(ctx, x, y, w, h, { fill: 'rgba(8,12,20,0.96)', accent: C.red });
  text(ctx, 'HOW TO PLAY', x + 30, y + 44, { font: '700 26px ' + SERIF, col: '#eef6ff', ls: 6 });
  const colW = (w - 90) / 2;
  const { left, right } = howToText();
  const col = (items, cx) => {
    let yy = y + 86;
    for (const [h1, d] of items) {
      text(ctx, h1, cx, yy, { font: '700 15px ' + SERIF, col: C.elec });
      yy += 22 + wrapText(ctx, d, cx, yy + 22, colW, 18, { font: '500 13px ' + FONT, col: '#c8d6e4' }) + 10;
    }
  };
  col(left, x + 30); col(right, x + 60 + colW);
  drawHowToKeys(ctx, x, y, w, h);
  button(ctx, x + w - 170, y + h - 56, 140, 38, 'Back', () => UI.go(UI.backTo || 'title'), { primary: true });
}
function howToText() {
  const left = [
    ['Command', 'Drag a box to select. Right-click to move, attack, gather or build. A then click to attack-move. S stops, H holds. The enemy has a commander too: it raises camps, hits wherever you are thinly guarded, and pulls back when a fight turns. It gets sharper every era.'],
    ['Quickening', 'Your one resource. Workers gather it from lightning-struck stones; lightning refills them now and then. Beheading an immortal pays out a big lump.'],
    ['Build, train, spend', 'Worker selected, press B to build. Every era has its own workers, prices and a unique fighter (a piper, a grenadier...). The training hall researches upgrades (Z X C); the town hall sells gear for your heroes. Lose the town hall and raiders carry off half your Quickening.'],
    ['Heroes', 'Your immortals keep their levels and gear from era to era; gear you win goes straight onto whoever has a free slot (swap it on the timeline). Q, W and E fire their abilities. Tab cycles through them. If a hero loses his head, the battle is lost.'],
  ];
  const right = [
    ['Nobody stays dead', 'Immortals fall, then get back up after a few seconds. Heroes finish foot soldiers on their own, but a legend’s head is your call: right-click the fallen boss. Bosses rage and call their kin when hurt, so bring an army. Enemies will try for your heroes’ heads too, but never while one of your units stands guard beside the fallen.'],
    ['Holy Ground', 'Glowing gilt ground. Nobody can attack on it or into it, and nobody can take a head there. Darichris heals people on it and pours mead for free.'],
    ['Dark Quickening', 'Take a head after anyone else drew blood in the last 12 seconds and the Quickening turns dark. A legend’s weighs far more than a foot soldier’s. Your heroes hit harder, but at 50 they stop healing, at 75 the dark seizes them now and then, and at 100 it is over. Darichris can hear a Confession on Holy Ground to lift it.'],
    ['Between battles', 'Play a hand of Shithead for a perk: beat the card on the pile, 2s reset, 10s burn the pile and let you go again. Or pick up the pile and live with it.'],
  ];
  return { left, right };
}
function drawHowToCompact(ctx) {
  const LW = UI.LW;
  let y = 36;
  text(ctx, 'HOW TO PLAY', 16, y, { font: '700 20px ' + SERIF, col: '#eef6ff', ls: 4 });
  button(ctx, LW - 106, 8, 96, 44, 'Back', () => UI.go(UI.backTo || 'title'), { primary: true });
  y += 30;
  const touchFirst = [['On a touch screen', 'Tap a unit to select it. Tap the ground, a stone, an enemy, a fallen immortal or a suspect to send the selected units there: move, gather, attack, take his head, question him. Long-press and drag a box to select a group. ARMY selects every fighter; CLEAR lets go. Drag with one finger to look around, pinch to zoom. Long-press a button to read what it does.']];
  const { left, right } = howToText();
  for (const [h1, d] of (UI.touch ? touchFirst : []).concat(left, right)) {
    text(ctx, h1, 16, y, { font: '700 15px ' + SERIF, col: C.elec });
    y += 8 + wrapText(ctx, d, 16, y + 20, LW - 32, 18, { font: '500 13px ' + FONT, col: '#c8d6e4' }) + 18;
  }
  return y + 20;
}
function drawHowToKeys(ctx, x, y, w, h) {
  // key reference
  const keys = [['Drag', 'select'], ['Right-click', 'order'], ['A', 'attack-move'], ['S / H', 'stop / hold'], ['B', 'build'], ['Q W E', 'abilities, training'],
    ['Tab', 'next hero'], ['Space', 'jump to selection'], ['Ctrl+1–9', 'save group'], ['Esc / P', 'pause'], ['M', 'sound']];
  const ky = y + h - 118;
  ctx.fillStyle = 'rgba(60,90,120,0.4)'; ctx.fillRect(x + 30, ky - 22, w - 60, 1);
  text(ctx, 'KEYS', x + 30, ky, { font: '700 10px ' + FONT, col: C.dim, ls: 2 });
  keys.forEach(([k, d], i) => {
    const kx = x + 30 + (i % 4) * ((w - 220) / 4), kyy = ky + 22 + Math.floor(i / 4) * 22;
    ctx.font = '700 12px ' + FONT; const kw = ctx.measureText(k).width + 12;
    ctx.fillStyle = 'rgba(30,44,62,0.95)'; ctx.fillRect(kx, kyy - 13, kw, 18); ctx.strokeStyle = C.edge; ctx.strokeRect(kx + 0.5, kyy - 12.5, kw - 1, 17);
    text(ctx, k, kx + 6, kyy, { font: '700 12px ' + FONT, col: C.gold });
    text(ctx, d, kx + kw + 8, kyy, { font: '500 12px ' + FONT, col: '#b8c8d8' });
  });
}

function drawOptions(ctx) {
  const LW = UI.LW, LH = UI.LH;
  drawStormSky(ctx, LW, LH, UI.t);
  ctx.fillStyle = 'rgba(5,7,11,0.7)'; ctx.fillRect(0, 0, LW, LH);
  const cmp = UI.compact;
  const w = cmp ? LW - 16 : 560, h = cmp ? Math.min(LH - 16, 640) : 560, x = (LW - w) / 2, y = Math.max(8, (LH - h) / 2);
  const BH = cmp ? 44 : 38, ST = cmp ? 52 : 48, M = cmp ? 14 : 30;
  panel(ctx, x, y, w, h, { fill: 'rgba(8,12,20,0.96)', accent: C.red });
  text(ctx, 'OPTIONS', x + M + 2, y + (cmp ? 40 : 58), { font: '700 ' + (cmp ? 22 : 26) + 'px ' + SERIF, col: '#eef6ff', ls: 6 });
  const S = K.save.settings;
  let by = y + (cmp ? 58 : 84);
  button(ctx, x + M, by, w - 2 * M, BH, 'Sound: ' + (K.audio.muted ? 'off' : 'on'), () => toggleMute()); by += ST;
  button(ctx, x + M, by, w - 2 * M, BH, 'Music volume: ' + Math.round((S.music === undefined ? 0.5 : S.music) * 100) + '%', () => { const v = S.music === undefined ? 0.5 : S.music; S.music = v >= 0.99 ? 0 : Math.round((v + 0.25) * 100) / 100; K.audio.setMusicVol(S.music); K.persist(); }); by += ST;
  button(ctx, x + M, by, w - 2 * M, BH, 'Tutorial hints in 1592: ' + (S.tutorial === false ? 'off' : 'on'), () => { S.tutorial = S.tutorial === false; K.persist(); }); by += ST;
  button(ctx, x + M, by, w - 2 * M, BH, 'Game speed: ' + (S.speed || 1) + '×', () => { const o = [1, 1.5, 2]; S.speed = o[(o.indexOf(S.speed || 1) + 1) % o.length]; K.persist(); }); by += ST;
  const diffs = ['story', 'normal', 'highlander'];
  button(ctx, x + M, by, w - 2 * M, BH, 'Difficulty: ' + ({ story: cmp ? 'Story (gentler)' : 'Story (gentler; heroes keep their heads)', normal: 'Normal', highlander: cmp ? 'Highlander' : 'Highlander (harder)' })[S.difficulty || 'normal'], () => { S.difficulty = diffs[(diffs.indexOf(S.difficulty || 'normal') + 1) % 3]; K.persist(); }); by += 58;
  text(ctx, 'SKIP TO ERA', x + M + 2, by, { font: '700 10px ' + FONT, col: C.dim, ls: 2 });
  if (cmp) { by += 18; text(ctx, 'A practice run: your campaign is not touched.', x + M + 2, by, { font: 'italic 500 12px ' + SERIF, col: C.dim }); }
  else text(ctx, 'A practice run: your saved campaign is not touched.', x + 140, by, { font: 'italic 500 12px ' + SERIF, col: C.dim });
  by += 12;
  const ew = (w - 2 * M - 4 * (cmp ? 5 : 8)) / 5;
  K.MISSIONS.forEach((m, i) => button(ctx, x + M + i * (ew + (cmp ? 5 : 8)), by, ew, cmp ? 44 : 36, m.date, () => K.skipToEra(i), { font: '700 14px ' + SERIF, tip: { t: m.date + ' · ' + m.name, d: m.blurb } }));
  by += 50;
  button(ctx, x + M, by, w - 2 * M, BH, 'Play a game of Shithead', () => { K.sh.backTo = 'options'; K.sh.start({}); });
  by += ST;
  button(ctx, x + w - (cmp ? 130 : 170), y + h - (cmp ? 56 : 56), cmp ? 116 : 140, BH, 'Back', () => UI.go(UI.backTo || 'title'), { primary: true });
}

// ------------------------------------------------------------------ debrief
UI.finishMission = function () {
  const G = K.game; if (!G || !G.over) return;
  K.recordResult(G);
  UI.debrief = { win: G.over.win, reason: G.over.reason, stats: Object.assign({}, G.stats), time: G.time, mission: G.mission, dark: G.dark, darkStart: G.darkStart, rewards: G.rewardsGiven || [], who: G.rewardsWho || {} };
  K.game = null;
  UI.go('debrief');
  K.audio.music('draft');
};
UI.debriefNext = function () {
  const d = UI.debrief;
  if (!d) return UI.go('timeline');
  if (d.win) { if (d.mission.id === 'm5') UI.go('ending'); else { K.sh.backTo = 'timeline'; K.sh.start({ campaign: true, era: d.mission.era }); } }
  else K.startMission(d.mission);
};
function drawDebriefCompact(ctx) {
  const LW = UI.LW, d = UI.debrief, w = LW - 16, x = 8;
  let y = 14;
  const st = d.stats;
  ctx.font = fnt('italic 500 14px ' + SERIF);
  const reason = K.wrap(ctx, d.reason || '', w - 32);
  const rows = [['Time', K.fmtTime(d.time)], ['Fighters trained', st.trained], ['Enemies cut down', st.killed], ['Heads taken', st.beheaded], ['Clean Quickenings', st.clean], ['Dark Quickenings', st.darkQ], ['Quickening gathered', Math.floor(st.qeGathered)], ['Hero experience', Math.floor(st.xp)]];
  ctx.font = fnt('600 13px ' + FONT);
  const gear = d.win && d.rewards.length ? K.wrap(ctx, 'Gear found: ' + d.rewards.map((id) => K.ITEMS[id].name + (d.who[id] ? ' (' + K.HEROES[d.who[id]].name + ' has it on)' : ' (in the stash)')).join(', ') + '.', w - 32) : [];
  const h = 92 + reason.length * 19 + 12 + rows.length * 24 + 34 + gear.length * 17 + 70 + (d.win ? 0 : 52);
  panel(ctx, x, y, w, h, { fill: 'rgba(8,12,20,0.96)', accent: d.win ? C.elec : C.red });
  text(ctx, d.win ? 'VICTORY' : 'DEFEAT', x + 16, y + 44, { font: '700 30px ' + SERIF, col: d.win ? '#eef6ff' : '#ff9a9a', ls: 6 });
  text(ctx, d.mission.date + ' · ' + d.mission.name, x + 16, y + 68, { font: 'italic 500 13px ' + SERIF, col: C.dim });
  let ty = y + 96;
  reason.forEach((l) => { text(ctx, l, x + 16, ty, { font: 'italic 500 14px ' + SERIF, col: '#c8d6e4' }); ty += 19; });
  ty += 12;
  rows.forEach(([k, v]) => { text(ctx, k, x + 16, ty, { font: '500 13px ' + FONT, col: C.dim }); text(ctx, String(v), x + w - 16, ty, { align: 'right', font: '700 14px ' + FONT, col: C.text }); ty += 24; });
  if (d.win) { text(ctx, 'Dark Quickening: ' + Math.round(d.darkStart) + ' → ' + Math.round(d.dark), x + 16, ty + 6, { font: '600 13px ' + FONT, col: d.dark > d.darkStart ? '#c9a8ff' : '#8fe0a0' }); ty += 30; }
  gear.forEach((l) => { text(ctx, l, x + 16, ty, { font: '600 13px ' + FONT, col: C.gold }); ty += 17; });
  if (d.win) button(ctx, x + 16, y + h - 60, w - 32, 46, d.mission.id === 'm5' ? 'The end?' : 'Deal the cards', () => UI.debriefNext(), { primary: true });
  else {
    button(ctx, x + 16, y + h - 112, w - 32, 46, 'Try again', () => K.startMission(d.mission), { primary: true });
    button(ctx, x + 16, y + h - 60, w - 32, 46, 'Back to the timeline', () => { K.audio.music('title'); UI.go('timeline'); });
  }
  return y + h + 14;
}
function drawDebrief(ctx) {
  const LW = UI.LW, LH = UI.LH, d = UI.debrief;
  drawStormSky(ctx, LW, LH, UI.t);
  ctx.fillStyle = 'rgba(5,7,11,0.6)'; ctx.fillRect(0, 0, LW, LH);
  if (UI.compact) return scrolled(ctx, 'debrief', () => drawDebriefCompact(ctx));
  const w = 760, h = 470, x = (LW - w) / 2, y = (LH - h) / 2;
  panel(ctx, x, y, w, h, { fill: 'rgba(8,12,20,0.96)', accent: d.win ? C.elec : C.red });
  text(ctx, d.win ? 'VICTORY' : 'DEFEAT', x + 36, y + 58, { font: '700 40px ' + SERIF, col: d.win ? '#eef6ff' : '#ff9a9a', ls: 8 });
  text(ctx, d.mission.date + ' · ' + d.mission.name, x + 38, y + 84, { font: 'italic 500 15px ' + SERIF, col: C.dim });
  wrapText(ctx, d.reason || '', x + 38, y + 118, w - 76, 20, { font: 'italic 500 15px ' + SERIF, col: '#c8d6e4' });
  const st = d.stats;
  const rows = [['Time', K.fmtTime(d.time)], ['Fighters trained', st.trained], ['Enemies cut down', st.killed], ['Heads taken', st.beheaded], ['Clean Quickenings', st.clean], ['Dark Quickenings', st.darkQ], ['Quickening gathered', Math.floor(st.qeGathered)], ['Hero experience', Math.floor(st.xp)]];
  rows.forEach(([k, v], i) => {
    const cx = x + 38 + (i % 2) * 340, cy = y + 190 + Math.floor(i / 2) * 30;
    text(ctx, k, cx, cy, { font: '500 14px ' + FONT, col: C.dim });
    text(ctx, String(v), cx + 290, cy, { align: 'right', font: '700 15px ' + FONT, col: C.text });
  });
  if (d.win) {
    text(ctx, 'Dark Quickening: ' + Math.round(d.darkStart) + ' → ' + Math.round(d.dark), x + 38, y + 330, { font: '600 14px ' + FONT, col: d.dark > d.darkStart ? '#c9a8ff' : '#8fe0a0' });
    if (d.rewards.length) wrapText(ctx, 'Gear found: ' + d.rewards.map((id) => K.ITEMS[id].name + (d.who[id] ? ' (' + K.HEROES[d.who[id]].name + ' has it on)' : ' (in the stash: everyone is full)')).join(', ') + '. Swap gear on the timeline.', x + 38, y + 356, w - 76, 18, { font: '600 14px ' + FONT, col: C.gold });
    button(ctx, x + w - 260, y + h - 62, 224, 42, d.mission.id === 'm5' ? 'The end?' : 'Deal the cards', () => UI.debriefNext(), { primary: true });
  } else {
    text(ctx, 'Nothing carries over from a lost battle. Your heroes remember nothing. Lucky them.', x + 38, y + 340, { font: 'italic 500 14px ' + SERIF, col: C.dim });
    button(ctx, x + w - 260, y + h - 62, 224, 42, 'Try again', () => K.startMission(d.mission), { primary: true });
    button(ctx, x + w - 500, y + h - 62, 224, 42, 'Back to the timeline', () => { K.audio.music('title'); UI.go('timeline'); });
  }
}

// ------------------------------------------------------------------ Shithead perk draft
UI.startDraft = function () {
  const rnd = Math.random;
  const ranks = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  const top = 5 + Math.floor(rnd() * 6); // 5..10 → 7..12 effectively
  let pile = Math.min(12, top + 2);
  if (pile === 10) pile = 11; // a ten never sits on the pile: it burns it
  const perks = K.usefulPerks().sort(() => rnd() - 0.5);
  const hand = [];
  let tens = 0, twos = 0;
  for (let i = 0; i < 4; i++) {
    let r = ranks[Math.floor(rnd() * ranks.length)];
    if (i === 0 && rnd() < 0.4) r = 10; // a ten sometimes
    if (i === 1 && rnd() < 0.3) r = 2;
    if (r === 10 && tens++ > 0) r = 9;
    if (r === 2 && twos++ > 0) r = 3;
    hand.push({ rank: r, suit: K.pick(K.CARD_SUITS), perk: perks[i % perks.length], played: false });
  }
  // guarantee at least one playable card
  if (!hand.some((c) => c.rank >= pile || c.rank === 2 || c.rank === 10)) hand[3].rank = Math.min(14, pile + 1);
  UI.draft = { pile, pileSuit: K.pick(K.CARD_SUITS), hand, picks: 0, extra: false, done: false, log: [], pickedUp: false };
  K.audio.sfx('shuffle');
};
function rankLabel(r) { return r <= 10 ? String(r) : ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' })[r]; }
function playable(c, pile) { return c.rank === 2 || c.rank === 10 || c.rank >= pile; }
function takePerk(perk) {
  const S = K.save;
  S.pending = S.pending || {};
  switch (perk.id) {
    case 'energy': S.pending.energy = true; return 'Start next battle with +150 Quickening.';
    case 'xp': for (const k of K.HERO_ORDER) { const h = S.heroes[k]; if (h && h.joined) addXPSave(h, 120); } return 'Everyone gains 120 experience.';
    case 'cleanse': S.dark = Math.max(0, S.dark - 15); return 'Dark Quickening lifted by 15.';
    case 'item': { const owned = new Set([...S.stash, ...K.HERO_ORDER.flatMap((k) => (S.heroes[k] && S.heroes[k].items) || [])]); const pool = Object.keys(K.ITEMS).filter((id) => !owned.has(id) && id !== 'tulips'); if (!pool.length) { S.pending.energy = true; return 'Nothing left to find. +150 Quickening instead.'; } const id = K.pick(pool); const who = K.equipOrStash(S, id); return 'Found: ' + K.ITEMS[id].name + (who ? ', and ' + K.HEROES[who].name + ' puts it on.' : '. It waits in the stash.'); }
    case 'kin': S.pending.kin = true; return 'Two extra fighters next battle.';
    case 'mead': S.pending.mead = true; return 'Mead is on the house next battle.';
  }
  return '';
}
UI.takePerk = (perk) => takePerk(perk);
function addXPSave(h, amt) {
  h.xp += amt;
  while (h.level < K.MAX_LEVEL && h.xp >= K.xpForLevel(h.level)) { h.xp -= K.xpForLevel(h.level); h.level++; }
}
function drawDraft(ctx) {
  const LW = UI.LW, LH = UI.LH, D = UI.draft;
  // table
  const g = ctx.createRadialGradient(LW / 2, LH / 2, 50, LW / 2, LH / 2, LW * 0.7);
  g.addColorStop(0, '#13283a'); g.addColorStop(1, '#05080d');
  ctx.fillStyle = g; ctx.fillRect(0, 0, LW, LH);
  for (let i = 0; i < 60; i++) { ctx.fillStyle = 'rgba(255,255,255,0.015)'; ctx.fillRect((i * 97) % LW, 0, 1, LH); }
  text(ctx, 'A HAND OF SHITHEAD', LW / 2, 70, { align: 'center', font: '700 30px ' + SERIF, col: '#eef6ff', ls: 6 });
  text(ctx, 'Play ONE card that beats the pile and take its perk. A 2 always plays. A 10 burns the pile and lets you play one more.', LW / 2, 100, { align: 'center', font: 'italic 500 15px ' + SERIF, col: '#a8b8c8' });
  text(ctx, 'Nothing beats it, or you would rather not? Pick up the pile: +150 Quickening, and the title.', LW / 2, 122, { align: 'center', font: 'italic 500 13px ' + SERIF, col: '#7a8a9c' });
  // pile
  const px = LW / 2 - 50, py = 150;
  if (!D.burned) drawCard(ctx, px, py, 100, 140, { rank: D.pile, suit: D.pileSuit || '♣' }, true);
  else { ctx.strokeStyle = 'rgba(255,140,60,0.7)'; ctx.setLineDash([6, 6]); ctx.strokeRect(px, py, 100, 140); ctx.setLineDash([]); text(ctx, 'burned', px + 50, py + 76, { align: 'center', font: 'italic 500 15px ' + SERIF, col: '#ff9a50' }); }
  text(ctx, D.burned ? 'Pile: empty, anything goes' : 'On the pile: ' + rankLabel(D.pile), LW / 2, py + 166, { align: 'center', font: '600 13px ' + FONT, col: C.dim });
  // hand
  const cw = 150, ch = 210, gap = 26, total = 4 * cw + 3 * gap, hx = (LW - total) / 2, hy = 350;
  D.hand.forEach((c, i) => {
    const x = hx + i * (cw + gap);
    const can = !D.done && !c.played && (D.burned || playable(c, D.pile));
    const hov = can && hit(x, hy, cw, ch);
    ctx.globalAlpha = c.played ? 0.25 : can ? 1 : 0.45;
    drawCard(ctx, x, hy - (hov ? 10 : 0), cw, ch, c, false, hov);
    ctx.globalAlpha = 1;
    if (!c.played) {
      text(ctx, c.perk.name, x + cw / 2, hy + ch + 24, { align: 'center', font: '700 13px ' + FONT, col: can ? C.gold : '#5a6878' });
      ctx.font = '500 12px ' + FONT;
      K.wrap(ctx, c.perk.desc, cw + 10).forEach((l, j) => text(ctx, l, x + cw / 2, hy + ch + 42 + j * 15, { align: 'center', font: '500 12px ' + FONT, col: can ? '#c8d6e4' : '#4a5868' }));
    }
    if (can) region(x, hy - 10, cw, ch + 10, { onClick: () => {
      c.played = true; K.audio.sfx('card');
      const msg = takePerk(c.perk); D.log.push(c.perk.name + ': ' + msg);
      if (c.rank === 10) { D.burned = true; D.pile = 0; D.log.push('Ten! The pile burns. Play again.'); K.audio.sfx('mead'); }
      else { D.burned = false; D.pile = c.rank === 2 ? 2 : c.rank; D.pileSuit = c.suit; D.done = true; }
      K.persist();
    } });
  });
  // log & buttons
  let ly = 160;
  for (const l of D.log.slice(-4)) { text(ctx, l, LW / 2 + 90, ly, { font: '600 13px ' + FONT, col: C.gold }); ly += 20; }
  if (!D.done) {
    const anyPlayable = D.hand.some((c) => !c.played && (D.burned || playable(c, D.pile)));
    button(ctx, LW / 2 - 330, 196, 220, 40, 'Pick up the pile', () => {
      D.done = true; D.pickedUp = true; K.save.pending = K.save.pending || {}; K.save.pending.energy = true; K.save.shithead = (K.save.shithead || 0) + 1;
      D.log.push('You picked up the pile. You are the Shithead. (+150 Quickening anyway.)'); K.audio.sfx('deny'); K.persist();
    }, { tip: { t: 'Pick up the pile', d: 'Take the loser’s consolation: +150 Quickening next battle, and the title. Always available.' } });
    if (!anyPlayable) text(ctx, 'Nothing beats it. Pick up the pile.', LW / 2 - 220, 252, { align: 'center', font: 'italic 500 13px ' + SERIF, col: C.dim });
  } else {
    button(ctx, LW / 2 - 110, LH - 70, 220, 42, 'On to the next era', () => { K.audio.music('title'); UI.sel.node = Math.min(K.save.unlocked - 1, K.MISSIONS.length - 1); UI.go('timeline'); }, { primary: true });
  }
}
function drawCard(ctx, x, y, w, h, c, small, hov) {
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(x + 5, y + 7, w, h);
  ctx.fillStyle = '#f2efe6'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = hov ? C.elec : '#b8b2a0'; ctx.lineWidth = hov ? 3 : 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  const red = c.suit === '♥' || c.suit === '♦';
  const col = red ? '#b3242b' : '#141414';
  const r = rankLabel(c.rank);
  text(ctx, r, x + 10, y + 26, { font: '700 ' + (small ? 20 : 24) + 'px ' + SERIF, col });
  text(ctx, c.suit, x + 10, y + 48, { font: '500 ' + (small ? 16 : 20) + 'px ' + SERIF, col });
  text(ctx, c.suit, x + w / 2, y + h / 2 + 18, { align: 'center', font: '500 ' + (small ? 48 : 64) + 'px ' + SERIF, col });
  text(ctx, r, x + w - 10, y + h - 12, { align: 'right', font: '700 ' + (small ? 20 : 24) + 'px ' + SERIF, col });
  if (c.rank === 10 && !small) text(ctx, 'burns', x + w / 2, y + h - 18, { align: 'center', font: 'italic 600 12px ' + SERIF, col: '#ff7a30' });
  if (c.rank === 2 && !small) text(ctx, 'resets', x + w / 2, y + h - 18, { align: 'center', font: 'italic 600 12px ' + SERIF, col: '#2a6aa0' });
}

// ------------------------------------------------------------------ ending
function drawEnding(ctx, dt) {
  const LW = UI.LW, LH = UI.LH;
  drawTitleScene(ctx, LW, LH, UI.t, dt);
  ctx.fillStyle = 'rgba(5,7,11,0.55)'; ctx.fillRect(0, 0, LW, LH);
  ctx.save(); ctx.shadowColor = 'rgba(127,211,255,0.8)'; ctx.shadowBlur = 20;
  let ef = 1;
  for (; ef > 0.3; ef -= 0.04) { ctx.font = '700 ' + Math.round(56 * ef) + 'px ' + SERIF; if (ctx.measureText('TO BE CONTINUED?').width + 16 * 8 * ef < LW - 24) break; }
  text(ctx, 'TO BE CONTINUED?', LW / 2, LH * 0.3, { align: 'center', font: '700 ' + Math.round(56 * ef) + 'px ' + SERIF, col: '#eef6ff', ls: 8 * ef });
  ctx.restore();
  const S = K.save;
  const lines = [
    'Five centuries. One reunion. Three heads still attached.',
    'Dark Quickening carried out of Corvallis: ' + Math.round(S.dark) + (S.dark < 25 ? '. Darichris would be proud.' : S.dark < 60 ? '. Something is still growing.' : '. Something is definitely still growing.'),
    (S.shithead ? 'Times you picked up the pile: ' + S.shithead + '. The title stands.' : 'You never once picked up the pile. Suspicious.'),
  ];
  let ey = LH * 0.3 + 50;
  for (const l of lines) ey += wrapText(ctx, l, LW / 2, ey, LW - 30, 22, { align: 'center', font: 'italic 500 ' + (LW < 600 ? 15 : 17) + 'px ' + SERIF, col: '#c8d6e4' }) + 6;
  ey += 14;
  ey += wrapText(ctx, 'Kylander: The Long Gathering · a fan game for Kylander: Founders Legacy', LW / 2, ey, LW - 30, 18, { align: 'center', font: '600 13px ' + FONT, col: C.dim });
  ey += wrapText(ctx, 'Unofficial fan parody. Not affiliated with any Highlander rights holder.', LW / 2, ey, LW - 30, 17, { align: 'center', font: '500 12px ' + FONT, col: '#6a7a8c' });
  button(ctx, LW / 2 - 110, ey + 14, 220, UI.compact ? 46 : 42, 'Back to the title', () => { K.audio.music('title'); UI.go('title'); }, { primary: true });
}

// ------------------------------------------------------------------ frame
UI.go = function (s) {
  if (s === 'title' && K.sandboxed) K.endSandbox(); // leaving a practice jump: back to the real campaign
  UI.screen = s; UI.mode = null; UI.buildMenu = false; UI.drag = null;
  UI.paused = !!(s === 'game' && K.game && K.game.paused); // back from How to play into a paused battle stays paused
};

UI.frame = function (ctx, dt) {
  UI.t += dt;
  UI.touchTick();
  UI.prevRegions = UI.regions; UI.regions = [];
  if (UI.toast) UI.toast.t -= dt;
  ctx.imageSmoothingEnabled = false;
  switch (UI.screen) {
    case 'title': drawTitle(ctx, dt); break;
    case 'timeline': drawTimeline(ctx, dt); break;
    case 'howto': drawHowTo(ctx); break;
    case 'options': drawOptions(ctx); break;
    case 'game': UI.drawGame(ctx, dt); break;
    case 'debrief': drawDebrief(ctx); break;
    case 'draft': drawDraft(ctx); break;
    case 'shithead': {
      // a tall (portrait) screen draws the card table larger: same layout, scaled, with clicks mapped back
      const sc = !UI.compact && UI.LH / UI.LW > 1.25 ? 1.4 : 1;
      if (sc > 1) {
        const LW0 = UI.LW, LH0 = UI.LH, mx = UI.mouse.x, my = UI.mouse.y, r0 = UI.regions.length;
        UI.LW = LW0 / sc; UI.LH = LH0 / sc; UI.mouse.x = mx / sc; UI.mouse.y = my / sc; UI.tableScale = sc;
        ctx.save(); ctx.scale(sc, sc);
        try { K.sh.draw(ctx, dt); } finally {
          ctx.restore(); UI.LW = LW0; UI.LH = LH0; UI.mouse.x = mx; UI.mouse.y = my; UI.tableScale = 1;
          for (let i = r0; i < UI.regions.length; i++) { const r = UI.regions[i]; r.x *= sc; r.y *= sc; r.w *= sc; r.h *= sc; }
        }
      } else K.sh.draw(ctx, dt);
      if (UI.toast && UI.toast.t > 0) text(ctx, UI.toast.s, UI.LW / 2, UI.LH - 340 * sc, { align: 'center', font: '600 13px ' + FONT, col: C.gold, shadow: true });
      break;
    }
    case 'ending': drawEnding(ctx, dt); break;
  }
  if (UI.screen !== 'game') UI.cursorKind = regionAt(UI.mouse.x, UI.mouse.y) ? 'move' : 'move';
  drawTooltip(ctx);
  if (UI.mouse.inside && !UI.touch) A.drawCursor(ctx, UI.cursorKind || 'move', UI.mouse.x, UI.mouse.y, UI.t);
  if (UI.showTouches) {
    if (UI.touchDown && finger.size) for (const f of finger.values()) { ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.beginPath(); ctx.arc(f.x, f.y, 17, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2; ctx.stroke(); }
    for (const m of UI.touchMarks) { m.t += dt; const k = m.t / 0.45; ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - k)})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(m.x, m.y, 14 + 22 * k, 0, Math.PI * 2); ctx.stroke(); }
    UI.touchMarks = UI.touchMarks.filter((m) => m.t < 0.45);
  }
};
})();
