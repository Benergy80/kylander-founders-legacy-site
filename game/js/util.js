// Kylander: The Long Gathering — shared helpers (math, noise, pathfinding)
(function () {
'use strict';
const K = window.K = window.K || {};
K.TILE = 32;

K.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
K.lerp = (a, b, t) => a + (b - a) * t;
K.dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
K.rand = Math.random;
K.pick = (arr, r) => arr[Math.floor((r ? r() : Math.random()) * arr.length)];

K.rng = function (seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
};

K.hash2 = function (x, y, s) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul((s | 0) + 1, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
};
K.vnoise = function (x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const a = K.hash2(xi, yi, s), b = K.hash2(xi + 1, yi, s), c = K.hash2(xi, yi + 1, s), d = K.hash2(xi + 1, yi + 1, s);
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
K.fbm = (x, y, s) => K.vnoise(x, y, s) * 0.6 + K.vnoise(x * 2.1, y * 2.1, s + 7) * 0.3 + K.vnoise(x * 4.3, y * 4.3, s + 13) * 0.1;

// colour helpers
K.hex = function (c) {
  if (c[0] === '#') {
    const n = parseInt(c.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  return [0, 0, 0];
};
K.rgb = (r, g, b, a) => a === undefined ? `rgb(${r | 0},${g | 0},${b | 0})` : `rgba(${r | 0},${g | 0},${b | 0},${a})`;
K.shade = function (c, amt) { // amt -1..1
  const [r, g, b] = K.hex(c);
  const f = amt < 0 ? (v) => v * (1 + amt) : (v) => v + (255 - v) * amt;
  const h = (v) => ('0' + Math.round(K.clamp(f(v), 0, 255)).toString(16)).slice(-2);
  return '#' + h(r) + h(g) + h(b);
};
K.mix = function (c1, c2, t) {
  const a = K.hex(c1), b = K.hex(c2);
  const h = (v) => ('0' + Math.round(v).toString(16)).slice(-2);
  return '#' + h(K.lerp(a[0], b[0], t)) + h(K.lerp(a[1], b[1], t)) + h(K.lerp(a[2], b[2], t));
};
K.alpha = function (c, a) { const [r, g, b] = K.hex(c); return `rgba(${r},${g},${b},${a})`; };

K.fmtTime = function (t) {
  t = Math.max(0, Math.floor(t));
  const m = Math.floor(t / 60), s = t % 60;
  return m + ':' + (s < 10 ? '0' : '') + s;
};

// word-wrap text into lines for a given width
K.wrap = function (ctx, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    const words = para.split(' ');
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { out.push(line); line = w; }
      else line = test;
    }
    out.push(line);
  }
  return out;
};

// ---------- binary heap ----------
class Heap {
  constructor() { this.n = []; this.p = []; }
  get size() { return this.n.length; }
  push(node, pri) {
    const n = this.n, p = this.p;
    n.push(node); p.push(pri);
    let i = n.length - 1;
    while (i > 0) {
      const j = (i - 1) >> 1;
      if (p[j] <= p[i]) break;
      [n[i], n[j]] = [n[j], n[i]]; [p[i], p[j]] = [p[j], p[i]];
      i = j;
    }
  }
  pop() {
    const n = this.n, p = this.p;
    const top = n[0];
    const ln = n.pop(), lp = p.pop();
    if (n.length) {
      n[0] = ln; p[0] = lp;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < n.length && p[l] < p[m]) m = l;
        if (r < n.length && p[r] < p[m]) m = r;
        if (m === i) break;
        [n[i], n[m]] = [n[m], n[i]]; [p[i], p[m]] = [p[m], p[i]];
        i = m;
      }
    }
    return top;
  }
}
K.Heap = Heap;

// ---------- A* on a tile grid ----------
// grid: Uint8Array (0 = free). isGoal(tx,ty) -> bool. (hx,hy) heuristic target tile.
let _g = null, _came = null, _stamp = null, _closed = null, _gen = 1, _cap = 0;
K.findPath = function (grid, w, h, sx, sy, isGoal, hx, hy, maxNodes) {
  const N = w * h;
  if (_cap !== N) {
    _cap = N; _g = new Float32Array(N); _came = new Int32Array(N);
    _stamp = new Uint32Array(N); _closed = new Uint32Array(N); _gen = 1;
  }
  _gen++;
  const gen = _gen;
  maxNodes = maxNodes || 5000;
  sx = K.clamp(sx, 0, w - 1); sy = K.clamp(sy, 0, h - 1);
  const start = sy * w + sx;
  const heur = (x, y) => { const dx = Math.abs(x - hx), dy = Math.abs(y - hy); return (dx + dy) + (1.4142 - 2) * Math.min(dx, dy); };
  const open = new Heap();
  _g[start] = 0; _stamp[start] = gen; _came[start] = -1;
  open.push(start, heur(sx, sy));
  let best = start, bestH = heur(sx, sy), expanded = 0, found = -1;
  const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];
  while (open.size) {
    const cur = open.pop();
    if (_closed[cur] === gen) continue;
    _closed[cur] = gen;
    const cx = cur % w, cy = (cur / w) | 0;
    if (isGoal(cx, cy)) { found = cur; break; }
    const hh = heur(cx, cy);
    if (hh < bestH) { bestH = hh; best = cur; }
    if (++expanded > maxNodes) break;
    for (let d = 0; d < 8; d++) {
      const nx = cx + DX[d], ny = cy + DY[d];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (grid[ni] && !isGoal(nx, ny)) continue;
      if (d >= 4) { // no corner cutting
        if (grid[cy * w + nx] || grid[ny * w + cx]) continue;
      }
      const ng = _g[cur] + (d >= 4 ? 1.4142 : 1);
      if (_stamp[ni] !== gen || ng < _g[ni]) {
        _stamp[ni] = gen; _g[ni] = ng; _came[ni] = cur;
        open.push(ni, ng + heur(nx, ny) * 1.05);
      }
    }
  }
  const end = found >= 0 ? found : best;
  const path = [];
  let c = end;
  while (c !== start && c >= 0) { path.push(c); c = _came[c]; if (path.length > 4000) break; }
  path.reverse();
  return { path, found: found >= 0 };
};

// line of sight across free tiles (for path smoothing)
K.losClear = function (grid, w, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 3) + 1;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const fx = x0 + dx * t, fy = y0 + dy * t;
    // check a little box around the sample so units do not clip corners
    for (const ox of [-0.3, 0.3]) for (const oy of [-0.3, 0.3]) {
      const tx = Math.floor(fx + 0.5 + ox), ty = Math.floor(fy + 0.5 + oy);
      if (grid[ty * w + tx]) return false;
    }
  }
  return true;
};
})();
