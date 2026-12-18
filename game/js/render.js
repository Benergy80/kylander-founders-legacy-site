// Kylander: The Long Gathering — world renderer
(function () {
'use strict';
const K = window.K;
const TILE = K.TILE;
const R = K.render = {};
const A = K.art;

let lightCanvas = null, fogCanvas = null, fogImg = null;
const rain = [];
for (let i = 0; i < 220; i++) rain.push({ x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 0.6, l: 8 + Math.random() * 10 });
const motes = [];
for (let i = 0; i < 40; i++) motes.push({ x: Math.random(), y: Math.random(), s: Math.random(), r: 60 + Math.random() * 140 });

R.prepare = function (G) {
  G.terrainCanvas = A.renderTerrain(G.map);
  // minimap base
  const mm = A.canvas(G.w, G.h), mx = mm.getContext('2d');
  mx.drawImage(G.terrainCanvas, 0, 0, G.w, G.h);
  G.miniBase = mm;
  // holy ground outline segments
  const segs = [];
  const T = K.T, w = G.w;
  const holy = (x, y) => x >= 0 && y >= 0 && x < G.w && y < G.h && G.map.terrain[y * w + x] === T.HOLY;
  for (const i of G.map.holyCells || []) {
    const x = i % w, y = (i / w) | 0;
    if (!holy(x, y - 1)) segs.push([x, y, x + 1, y]);
    if (!holy(x, y + 1)) segs.push([x, y + 1, x + 1, y + 1]);
    if (!holy(x - 1, y)) segs.push([x, y, x, y + 1]);
    if (!holy(x + 1, y)) segs.push([x + 1, y, x + 1, y + 1]);
  }
  G.holySegs = segs;
  fogCanvas = A.canvas(G.w, G.h);
  fogImg = fogCanvas.getContext('2d').createImageData(G.w, G.h);
  G.marks = [];
};

// ---------------------------------------------------------------- lightning
function boltPoints(b, t) {
  const slot = b.rejit ? Math.floor(t / b.rejit) : 0;
  const rnd = K.rng((b.seed + slot * 7919) | 0);
  const pts = [[b.x1, b.y1], [b.x2, b.y2]];
  const len = Math.hypot(b.x2 - b.x1, b.y2 - b.y1);
  let disp = len * 0.22 * (b.jit || 1);
  let cur = pts;
  for (let it = 0; it < 6; it++) {
    const nxt = [];
    for (let i = 0; i < cur.length - 1; i++) {
      const [ax, ay] = cur[i], [bx, by] = cur[i + 1];
      const mx = (ax + bx) / 2, my = (ay + by) / 2;
      const dx = bx - ax, dy = by - ay, dl = Math.hypot(dx, dy) || 1;
      const off = (rnd() - 0.5) * disp;
      nxt.push(cur[i], [mx - dy / dl * off, my + dx / dl * off]);
    }
    nxt.push(cur[cur.length - 1]);
    cur = nxt; disp *= 0.55;
    if (cur.length > 70) break;
  }
  const branches = [];
  for (let k = 0; k < (b.branches || 0); k++) {
    const i = 2 + Math.floor(rnd() * (cur.length - 4));
    const [sx, sy] = cur[i];
    const a = Math.atan2(b.y2 - b.y1, b.x2 - b.x1) + (rnd() - 0.5) * 2.2;
    const bl = len * (0.15 + rnd() * 0.25);
    const bp = [[sx, sy]];
    let x = sx, y = sy;
    for (let s = 0; s < 5; s++) { x += Math.cos(a + (rnd() - 0.5) * 1.2) * bl / 5; y += Math.sin(a + (rnd() - 0.5) * 1.2) * bl / 5; bp.push([x, y]); }
    branches.push(bp);
  }
  return { main: cur, branches };
}
function strokePath(ctx, pts) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke(); }
R.drawBolt = function (ctx, b, t) {
  const p = boltPoints(b, t);
  const fade = b.life ? 1 - b.age / b.life : 1;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = b.glow; ctx.globalAlpha = 0.18 * fade; ctx.lineWidth = b.w * 6; strokePath(ctx, p.main);
  ctx.globalAlpha = 0.55 * fade; ctx.lineWidth = b.w * 2.4; strokePath(ctx, p.main);
  for (const br of p.branches) { ctx.lineWidth = b.w * 1.2; strokePath(ctx, br); }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = Math.min(1, fade * 1.4); ctx.strokeStyle = b.col; ctx.lineWidth = b.w; strokePath(ctx, p.main);
  ctx.lineWidth = Math.max(1, b.w * 0.5); for (const br of p.branches) strokePath(ctx, br);
  ctx.restore();
};

// ---------------------------------------------------------------- main world draw
R.world = function (ctx, G, LW, LH, now) {
  const cam = G.cam;
  cam.w = LW; cam.h = LH;
  const shake = G.fx.shake;
  const sx = shake ? (Math.random() - 0.5) * shake : 0, sy = shake ? (Math.random() - 0.5) * shake : 0;
  const ox = Math.round(-cam.x + sx), oy = Math.round(-cam.y + sy);
  const t = now;

  ctx.fillStyle = '#07090d'; ctx.fillRect(0, 0, LW, LH);
  ctx.save();
  ctx.translate(ox, oy);
  ctx.imageSmoothingEnabled = false;
  // terrain (native 16px tiles drawn at 2x)
  const tc = G.terrainCanvas;
  const vx0 = Math.max(0, Math.floor(cam.x / 2) - 2), vy0 = Math.max(0, Math.floor(cam.y / 2) - 2);
  const vw = Math.min(tc.width - vx0, Math.ceil(LW / 2) + 4), vh = Math.min(tc.height - vy0, Math.ceil(LH / 2) + 4);
  if (vw > 0 && vh > 0) ctx.drawImage(tc, vx0, vy0, vw, vh, vx0 * 2, vy0 * 2, vw * 2, vh * 2);

  const tx0 = Math.max(0, Math.floor(cam.x / TILE) - 1), ty0 = Math.max(0, Math.floor(cam.y / TILE) - 1);
  const tx1 = Math.min(G.w - 1, Math.ceil((cam.x + LW) / TILE) + 1), ty1 = Math.min(G.h - 1, Math.ceil((cam.y + LH) / TILE) + 1);
  // water shimmer
  const map = G.map;
  ctx.fillStyle = G.era === 'hotel' ? 'rgba(200,255,255,0.35)' : 'rgba(170,210,255,0.22)';
  for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) {
    if (map.terrain[y * G.w + x] !== K.T.WATER) continue;
    const h = K.hash2(x, y, 9);
    const ph = (t * (12 + h * 10) + h * 64) % 40;
    if (ph < 30) ctx.fillRect(x * TILE + ((h * 97) % 22) + ph * 0.3, y * TILE + ((h * 53) % 26) + 2, 6, 2);
  }
  // holy ground: soft pulse and a gilt edge
  if (G.holySegs.length) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 2);
    ctx.fillStyle = `rgba(255,226,150,${0.05 + pulse * 0.05})`;
    for (const i of map.holyCells) { const x = i % G.w, y = (i / G.w) | 0; if (x >= tx0 && x <= tx1 && y >= ty0 && y <= ty1) ctx.fillRect(x * TILE, y * TILE, TILE, TILE); }
    ctx.strokeStyle = `rgba(255,233,160,${0.35 + pulse * 0.3})`; ctx.lineWidth = 2; ctx.setLineDash([6, 4]); ctx.lineDashOffset = -t * 10;
    ctx.beginPath();
    for (const s of G.holySegs) { ctx.moveTo(s[0] * TILE, s[1] * TILE); ctx.lineTo(s[2] * TILE, s[3] * TILE); }
    ctx.stroke(); ctx.setLineDash([]);
  }
  for (const s of G.sanctuaries) {
    const a = Math.min(1, s.t / 1.5);
    ctx.fillStyle = `rgba(255,226,150,${0.12 * a})`; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(255,233,160,${0.7 * a})`; ctx.lineWidth = 2; ctx.setLineDash([5, 5]); ctx.lineDashOffset = t * 20; ctx.stroke(); ctx.setLineDash([]);
  }
  // ley stones (ground decals)
  for (const e of G.ents) if (e.alive && e.kind === 'ley') drawLey(ctx, e, t);
  // order marks
  for (const m of G.marks) {
    m.t += 1 / 60;
    const k = 1 - m.t / 0.6; if (k <= 0) continue;
    ctx.strokeStyle = K.alpha(m.col, k); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(m.x, m.y, 14 * (1.4 - k * 0.6), 7 * (1.4 - k * 0.6), 0, 0, Math.PI * 2); ctx.stroke();
  }
  G.marks = G.marks.filter((m) => m.t < 0.6);
  // rally point of the selected building
  const selB = G.sel.length === 1 ? G.byId.get(G.sel[0]) : null;
  if (selB && selB.kind === 'building' && selB.rally && selB.owner === 0) {
    ctx.strokeStyle = 'rgba(168,212,255,0.5)'; ctx.setLineDash([4, 6]); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(selB.x, selB.y); ctx.lineTo(selB.rally.x, selB.rally.y); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#4f86b8'; ctx.fillRect(selB.rally.x, selB.rally.y - 18, 10, 7); ctx.fillStyle = '#ddd'; ctx.fillRect(selB.rally.x - 1, selB.rally.y - 18, 2, 18);
  }
  // corpses
  if (G.corpses) for (const c of G.corpses) {
    if (!K.exploredAt(c.x, c.y)) continue;
    const spr = A.sprite(c.look, c.owner, 'idle', 0);
    ctx.save(); ctx.globalAlpha = Math.max(0, 0.75 - c.t / 14);
    ctx.translate(c.x, c.y - 4); ctx.rotate(c.face > 0 ? -Math.PI / 2 : Math.PI / 2); ctx.scale(2 * c.scale, 2 * c.scale);
    ctx.drawImage(spr, -A.SPRITE_W / 2, -A.SPRITE_H + 4);
    ctx.restore();
  }

  // ---- entities, sorted by their feet
  const list = [];
  for (const e of G.ents) {
    if (!e.alive || e.kind === 'ley') continue;
    if (e.x < cam.x - 140 || e.x > cam.x + LW + 140 || e.y < cam.y - 160 || e.y > cam.y + LH + 200) continue;
    if (e.kind === 'unit' && e.owner !== 0 && !e.npc && !K.visibleAt(e.x, e.y)) continue;
    if ((e.kind === 'building' || e.kind === 'stone' || e.npc) && !K.exploredAt(e.x, e.y)) continue;
    list.push(e);
  }
  list.sort((a, b) => sortY(a) - sortY(b));
  // team ellipses first
  for (const e of list) if (e.kind === 'unit' && !e.downed) {
    const sel = G.sel.includes(e.id);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(e.x, e.y + 2, 11 * e.scale, 5 * e.scale, 0, 0, Math.PI * 2); ctx.fill();
    // every unit stands on a ring in its side's colour, so a melee reads as blue against red
    const col = e.npc ? '#ffe080' : (K.TEAM[e.owner] || K.TEAM[2]).light;
    const fighting = G.time - (e.lastDmgT === undefined ? -99 : e.lastDmgT) < 2 || e.atkAnim > 0;
    ctx.strokeStyle = K.alpha(col, sel ? 0.95 : (e.hero || e.boss) ? 0.55 : fighting ? 0.6 : 0.3); ctx.lineWidth = sel ? 2 : 1.5;
    ctx.beginPath(); ctx.ellipse(e.x, e.y + 2, 14 * e.scale, 6.5 * e.scale, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // who your selection is hitting: a faint line to each target and a mark under it
  const marked = new Set();
  for (const id of G.sel) {
    const u = G.byId.get(id);
    if (!u || !u.alive || u.kind !== 'unit' || u.owner !== 0 || u.downed) continue;
    const tid = u.sub || (u.order && u.order.t === 'attack' ? u.order.id : null);
    const tg = tid && G.byId.get(tid);
    if (!tg || !tg.alive || tg.downed || tg.kind !== 'unit' || !K.visibleAt(tg.x, tg.y)) continue;
    ctx.strokeStyle = 'rgba(255,120,110,0.35)'; ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
    ctx.beginPath(); ctx.moveTo(u.x, u.y - 2); ctx.lineTo(tg.x, tg.y - 2); ctx.stroke(); ctx.setLineDash([]);
    if (!marked.has(tg.id)) {
      marked.add(tg.id);
      const r = 16 * tg.scale, rot = t * 2;
      ctx.strokeStyle = 'rgba(255,110,100,0.9)'; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) { const a = rot + i * Math.PI / 2; ctx.beginPath(); ctx.ellipse(tg.x, tg.y + 2, r, r * 0.46, 0, a, a + 0.8); ctx.stroke(); }
    }
  }
  for (const e of list) {
    if (e.kind === 'unit') drawUnit(ctx, G, e, t);
    else if (e.kind === 'building') drawBuildingEnt(ctx, G, e, t);
    else if (e.kind === 'stone') drawStoneEnt(ctx, G, e, t);
  }
  // projectiles
  for (const p of G.projectiles) drawProjectile(ctx, p, t);
  if (G.cardStorms) for (const c of G.cardStorms) {
    const k = c.t / 0.35;
    if (k > 1) continue;
    for (let i = 0; i < 10; i++) {
      const kk = Math.min(1, k + i * 0.02);
      const x = K.lerp(c.sx, c.x, kk) + Math.sin(i * 2.3 + t * 20) * 12, y = K.lerp(c.sy, c.y, kk) - Math.sin(kk * Math.PI) * 60 + Math.cos(i) * 8;
      ctx.fillStyle = i % 3 ? '#f4f4f4' : '#b3242b'; ctx.fillRect(x - 3, y - 4, 6, 8); ctx.fillStyle = '#222'; ctx.fillRect(x - 1, y - 2, 2, 2);
    }
  }
  // normal particles
  for (const p of G.fx.parts) if (!p.glow) { ctx.globalAlpha = Math.max(0, 1 - p.age / p.life); ctx.fillStyle = p.col; ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size); }
  ctx.globalAlpha = 1;
  ctx.restore();

  // ---- lighting
  drawLighting(ctx, G, LW, LH, ox, oy, t);

  // ---- fog
  ctx.save(); ctx.translate(ox, oy);
  updateFogCanvas(G);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(fogCanvas, 0, 0, G.w * TILE, G.h * TILE);
  ctx.imageSmoothingEnabled = false;
  // map edge darkness
  ctx.fillStyle = '#07090d';
  ctx.fillRect(-2000, -2000, G.w * TILE + 4000, 2000); ctx.fillRect(-2000, G.h * TILE, G.w * TILE + 4000, 2000);
  ctx.fillRect(-2000, 0, 2000, G.h * TILE); ctx.fillRect(G.w * TILE, 0, 2000, G.h * TILE);

  // ---- glow & lightning (bright, over the dark)
  ctx.globalCompositeOperation = 'lighter';
  for (const p of G.fx.parts) if (p.glow) { const a = Math.max(0, 1 - p.age / p.life); ctx.fillStyle = K.alpha(p.col, a); ctx.fillRect(p.x - p.size, p.y - p.size, p.size * 2, p.size * 2); }
  ctx.globalCompositeOperation = 'source-over';
  for (const q of G.fx.quicks) drawQuickening(ctx, G, q, t);
  for (const b of G.fx.bolts) R.drawBolt(ctx, b, t);
  ctx.restore();

  // ---- weather
  drawWeather(ctx, G, LW, LH, t);

  // ---- world UI
  ctx.save(); ctx.translate(ox, oy);
  // labels are layered: places first, then units' bars and names, then floating numbers, and a fallen
  // boss's prompt last, so nothing ever covers "take his head"
  drawMapLabels(ctx, G);
  for (const e of G.ents) if (e.alive && e.kind === 'ley') drawLeyLabel(ctx, e);
  G.prompts = []; G.promptBoxes = [];
  for (const e of list) drawOverlay(ctx, G, e, t);
  for (const p of G.pings) { const k = p.t / 3; ctx.strokeStyle = `rgba(255,90,90,${1 - k})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, 20 + (p.t % 1) * 50, 0, Math.PI * 2); ctx.stroke(); }
  for (const tx of G.fx.texts) {
    const a = Math.min(1, (1 - tx.age / tx.life) * 2);
    if (tx.dmg) {
      if (G.promptBoxes && G.promptBoxes.some((b) => tx.x > b.x && tx.x < b.x + b.w && tx.y > b.y && tx.y < b.y + b.h + 16)) continue;
      const sc = 1 + Math.max(0, tx.pop || 0) * 3;
      ctx.font = '800 ' + Math.round(tx.size * sc) + 'px ui-sans-serif, system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 3.5; ctx.strokeStyle = `rgba(5,8,14,${a * 0.9})`; ctx.strokeText(tx.str, tx.x, tx.y);
      ctx.fillStyle = K.alpha(tx.col, a); ctx.fillText(tx.str, tx.x, tx.y);
      continue;
    }
    ctx.font = tx.big ? '700 17px Georgia, serif' : '600 12px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = `rgba(5,8,14,${a * 0.85})`; ctx.strokeText(tx.str, tx.x, tx.y);
    ctx.fillStyle = K.alpha(tx.col, a); ctx.fillText(tx.str, tx.x, tx.y);
  }
  for (const pr of G.prompts) pr();
  ctx.restore();

  // flash
  if (G.fx.flash > 0) { ctx.fillStyle = K.alpha(G.fx.flashCol || '#ffffff', Math.min(0.7, G.fx.flash)); ctx.fillRect(0, 0, LW, LH); }
};

function sortY(e) {
  if (e.kind === 'building') return (e.ty + e.th) * TILE - 4;
  if (e.kind === 'stone') return (e.ty + 1) * TILE - 6;
  if (e.downed) return e.y - 10;
  return e.y;
}

function drawUnit(ctx, G, u, t) {
  let pose = 'idle', f = Math.floor(u.anim * 1.6) % 2;
  if (u.channel) { pose = 'chan'; f = 0; }
  else if (u.atkAnim > 0) { pose = 'atk'; f = u.atkAnim > 0.14 ? 0 : 1; }
  else if (u.moving) { pose = 'walk'; f = Math.floor(u.anim * 7) % 2; }
  if (u.quickT > 0) { pose = 'chan'; f = 0; }
  const spr = A.sprite(u.look, u.owner, pose, f);
  const s = 2 * u.scale;
  ctx.save();
  if (u.downed) {
    const k = u.downT / (u.downMax || 15);
    ctx.globalAlpha = 0.85;
    ctx.translate(u.x, u.y - 4); ctx.rotate(u.face > 0 ? -Math.PI / 2 : Math.PI / 2); ctx.scale(s, s);
    ctx.drawImage(spr, -A.SPRITE_W / 2, -A.SPRITE_H + 4);
    ctx.restore();
    // spirit shimmer while down
    ctx.strokeStyle = u.owner === 0 ? 'rgba(168,212,255,0.7)' : 'rgba(255,140,140,0.7)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(u.x, u.y - 6, 18 * u.scale, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke();
    return;
  }
  const bob = u.quickT > 0 ? -6 - Math.sin(t * 20) * 2 : 0;
  // lean into the blow while swinging
  let lx = 0, ly = 0;
  if (u.swing) { const k = Math.sin(Math.min(1, u.swing.t / u.swing.dur) * Math.PI); lx = Math.cos(u.swing.a) * 5 * k; ly = Math.sin(u.swing.a) * 3 * k; }
  const shake = u.hitT > 0 ? (Math.random() - 0.5) * 3 : 0;
  ctx.translate(Math.round(u.x + lx + shake), Math.round(u.y + bob + ly));
  if (u.face < 0) ctx.scale(-1, 1);
  if (u.seizedT > 0) { ctx.shadowColor = '#a070ff'; ctx.shadowBlur = 14; }
  else if (u.quickT > 0) { ctx.shadowColor = '#bfe8ff'; ctx.shadowBlur = 16; }
  else if (u.boss) { ctx.shadowColor = u.owner === 1 ? 'rgba(255,60,60,0.6)' : 'rgba(120,180,255,0.6)'; ctx.shadowBlur = 8; }
  else if (u.hero && G.dark >= 25) { ctx.shadowColor = `rgba(150,90,255,${Math.min(0.9, G.dark / 100)})`; ctx.shadowBlur = 4 + G.dark / 10; }
  ctx.drawImage(spr, -A.SPRITE_W * s / 2, -(A.SPRITE_H - 2) * s, A.SPRITE_W * s, A.SPRITE_H * s);
  ctx.shadowBlur = 0;
  if (u.hitT > 0) {
    // struck: the whole figure flashes white for a beat
    ctx.globalAlpha = Math.min(1, u.hitT / 0.18) * 0.85;
    ctx.drawImage(whiteOf(spr), -A.SPRITE_W * s / 2, -(A.SPRITE_H - 2) * s, A.SPRITE_W * s, A.SPRITE_H * s);
  }
  ctx.restore();
  if (u.swing && !u.ranged) drawSwing(ctx, u);
  // dark eyes glow on heroes when the meter is high
  if (u.hero && G.dark >= 50 && Math.sin(t * 3) > 0) { ctx.fillStyle = 'rgba(190,140,255,0.9)'; ctx.fillRect(u.x + (u.face > 0 ? 6 : -10) * u.scale, u.y - 44 * u.scale + 3, 4, 2); }
  if (u.carry > 0) { ctx.fillStyle = '#7fe6ff'; ctx.fillRect(u.x - 3, u.y - 52, 6, 6); ctx.fillStyle = '#ffffff'; ctx.fillRect(u.x - 1, u.y - 51, 2, 2); }
  if (u.buffs.mead > 0 && Math.random() < 0.04) K.fx.parts(u.x, u.y - 40, 1, { col: '#ffd060', speed: 10, life: 0.8, grav: -20 });
  if (u.buffs.shades > 0) { ctx.strokeStyle = 'rgba(230,230,230,0.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(u.x, u.y - 20, 22, 0, Math.PI * 2); ctx.stroke(); }
  if (u.invulnT > 0) { ctx.strokeStyle = `rgba(191,232,255,${0.4 + 0.4 * Math.sin(t * 14)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(u.x, u.y - 18, 20, 28, 0, 0, Math.PI * 2); ctx.stroke(); }
  if (u.buffs.oath > 0) { ctx.strokeStyle = 'rgba(255,224,128,0.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(u.x, u.y - 20, 22 + Math.sin(t * 8) * 2, 0, Math.PI * 2); ctx.stroke(); }
}

function drawBuildingEnt(ctx, G, b, t) {
  const c = A.building(G.era, b.type, b.owner);
  const x = b.tx * TILE, y = b.ty * TILE - A.ROOF * 2, w = c.width * 2, h = c.height * 2;
  if (!b.done) {
    // footprint + rising structure + scaffolding
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(b.tx * TILE, b.ty * TILE, b.tw * TILE, b.th * TILE);
    const vis = Math.max(0.08, b.built);
    const sh = Math.round(h * vis);
    ctx.globalAlpha = 0.95;
    ctx.drawImage(c, 0, c.height - sh / 2, c.width, sh / 2, x, y + h - sh, w, sh);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#a07a48'; ctx.lineWidth = 3;
    for (let i = 0; i <= b.tw; i++) { ctx.beginPath(); ctx.moveTo(x + i * TILE - (i === b.tw ? 2 : 0), y + h); ctx.lineTo(x + i * TILE - (i === b.tw ? 2 : 0), y + h - Math.max(30, sh + 10)); ctx.stroke(); }
    ctx.lineWidth = 2;
    for (let yy = y + h - 16; yy > y + h - sh - 6; yy -= 22) { ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke(); }
    return;
  }
  ctx.drawImage(c, x, y, w, h);
  if (b.hitT > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35; ctx.drawImage(c, x, y, w, h); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  // chimney smoke and damage fire
  if (b.type === 'hq' && Math.random() < 0.08) K.fx.parts(x + w - 16, y + 4, 1, { col: ['#8a8a8a', '#6a6a6a'], speed: 8, life: 2.4, grav: -14, size: 5 });
  if (b.hp < b.maxHp * 0.5 && Math.random() < 0.15) K.fx.parts(x + Math.random() * w, y + h * 0.4 + Math.random() * h * 0.3, 1, { col: ['#ff8a30', '#ffd060', '#e04020'], speed: 10, life: 0.8, grav: -60, size: 3, glow: true });
  if (b.queue && b.queue.length && b.owner === 0) {
    const def = K.ROLES[b.queue[0]];
    const k = b.prodT / def.time;
    ctx.fillStyle = 'rgba(5,8,14,0.7)'; ctx.fillRect(b.x - 24, y + h + 2, 48, 5);
    ctx.fillStyle = '#7fd3ff'; ctx.fillRect(b.x - 23, y + h + 3, 46 * k, 3);
  }
}

function drawStoneEnt(ctx, G, s, t) {
  const c = A.stone(G.eraDef.stoneStyle);
  const x = s.tx * TILE, y = (s.ty + 1) * TILE - 56;
  const full = s.amount / s.max;
  const pulse = 0.5 + 0.5 * Math.sin(s.glowT * 2.2);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(s.x, s.y - 18, 2, s.x, s.y - 18, 40 + pulse * 8 + (s.struckT > 0 ? 40 : 0));
  g.addColorStop(0, `rgba(127,230,255,${(0.25 + pulse * 0.15) * (0.3 + full * 0.7) + (s.struckT > 0 ? 0.4 : 0)})`);
  g.addColorStop(1, 'rgba(127,230,255,0)');
  ctx.fillStyle = g; ctx.fillRect(s.x - 90, s.y - 110, 180, 180);
  ctx.restore();
  ctx.drawImage(c, x, y, 32, 56);
  if (full < 0.999 || G.hoverId === s.id) {
    ctx.fillStyle = 'rgba(5,8,14,0.6)'; ctx.fillRect(s.x - 13, s.y + 14, 26, 4);
    ctx.fillStyle = '#7fe6ff'; ctx.fillRect(s.x - 12, s.y + 15, 24 * full, 2);
  }
}

function drawLey(ctx, l, t) {
  const col = l.owner === 0 ? '#7fd3ff' : l.owner === 1 ? '#ff6a6a' : '#d8d0b0';
  ctx.save();
  ctx.fillStyle = K.alpha(col, 0.07); ctx.beginPath(); ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = K.alpha(col, 0.5); ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.lineDashOffset = t * 8; ctx.stroke(); ctx.setLineDash([]);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + 0.3;
    const x = l.x + Math.cos(a) * 34, y = l.y + Math.sin(a) * 22;
    ctx.fillStyle = '#5a5a56'; ctx.fillRect(x - 5, y - 12, 10, 14); ctx.fillStyle = '#8a8a84'; ctx.fillRect(x - 5, y - 12, 10, 3);
    ctx.fillStyle = K.alpha(col, 0.8); ctx.fillRect(x - 1, y - 8, 2, 6);
  }
  const p = 0.6 + 0.4 * Math.sin(t * 3);
  ctx.fillStyle = K.alpha(col, 0.5 + 0.3 * p); ctx.fillRect(l.x - 4, l.y - 10, 8, 14); ctx.fillStyle = '#fff'; ctx.fillRect(l.x - 1, l.y - 8, 2, 8);
  // capture arc
  if (Math.abs(l.prog) > 0.01 && Math.abs(l.prog) < 0.999) {
    ctx.strokeStyle = l.prog > 0 ? '#7fd3ff' : '#ff6a6a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(l.x, l.y, l.r - 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.abs(l.prog), l.prog < 0); ctx.stroke();
  }
  ctx.restore();
}
// names of real places: building roofs, Holy Ground, landmarks
function drawMapLabels(ctx, G) {
  const map = G.map;
  ctx.save();
  ctx.textAlign = 'center';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '1.5px';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,8,14,0.85)';
  for (const st of map.structures || []) {
    if (!st.label) continue;
    const x = (st.x + st.w / 2) * TILE, y = (st.y + Math.max(0.9, st.h * 0.38)) * TILE;
    if (!K.exploredAt(x, y)) continue;
    ctx.font = '700 10px ui-sans-serif, system-ui, sans-serif';
    const t = st.label.toUpperCase();
    ctx.strokeText(t, x, y); ctx.fillStyle = 'rgba(240,232,210,0.88)'; ctx.fillText(t, x, y);
  }
  for (const l of map.labels || []) {
    const x = l.x * TILE, y = l.y * TILE;
    ctx.font = '700 11px ui-sans-serif, system-ui, sans-serif';
    ctx.strokeText(l.text, x, y); ctx.fillStyle = 'rgba(191,232,255,0.8)'; ctx.fillText(l.text, x, y);
  }
  if (map.holyName && map.holyCells && map.holyCells.length) {
    if (!G.holyCenter) {
      let sx = 0, sy = 0, maxY = 0;
      for (const i of map.holyCells) { sx += i % G.w; const yy = (i / G.w) | 0; sy += yy; if (yy > maxY) maxY = yy; }
      G.holyCenter = { x: (sx / map.holyCells.length + 0.5) * TILE, y: (maxY + 1) * TILE - 6 };
    }
    const c = G.holyCenter;
    if (K.exploredAt(c.x, c.y - 10)) {
      ctx.font = '700 11px ui-sans-serif, system-ui, sans-serif';
      const t = 'HOLY GROUND · ' + map.holyName.toUpperCase();
      let crowd = false;
      for (const e of G.ents) if (e.alive && e.kind === 'unit' && Math.abs(e.x - c.x) < 120 && Math.abs(e.y - (c.y + 14)) < 40) { crowd = true; break; }
      ctx.globalAlpha = crowd ? 0.35 : 1;
      ctx.strokeText(t, c.x, c.y + 16); ctx.fillStyle = 'rgba(255,233,160,0.92)'; ctx.fillText(t, c.x, c.y + 16);
      ctx.globalAlpha = 1;
    }
  }
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.restore();
}
R.placeAt = function (G, wx, wy) {
  const tx = Math.floor(wx / TILE), ty = Math.floor(wy / TILE);
  if (tx < 0 || ty < 0 || tx >= G.w || ty >= G.h || !K.exploredAt(wx, wy)) return null;
  if (G.map.terrain[ty * G.w + tx] === K.T.HOLY) return { t: 'Holy Ground: ' + (G.map.holyName || 'sacred ground'), d: 'Nobody can fight here, and nobody can take a head here. Units heal on it; Darichris pours for free.' };
  for (const st of G.map.structures || []) if (st.label && tx >= st.x && tx < st.x + st.w && ty >= st.y && ty < st.y + st.h) return { t: st.label, d: G.eraDef.year + ', Oregon State, Corvallis.' };
  return null;
};
function drawLeyLabel(ctx, l) {
  ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif'; ctx.textAlign = 'center';
  const st = l.contested ? 'CONTESTED' : l.owner === 0 ? 'HELD' : l.owner === 1 ? 'ENEMY' : 'UNCLAIMED';
  const ly = l.y + l.r - 26;
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,8,14,0.85)';
  ctx.strokeText(l.name.replace(/^the /, 'The '), l.x, ly); ctx.fillStyle = '#e8e0c8'; ctx.fillText(l.name.replace(/^the /, 'The '), l.x, ly);
  ctx.font = '700 10px ui-sans-serif, system-ui, sans-serif';
  ctx.strokeText(st, l.x, ly + 13); ctx.fillStyle = l.contested ? '#ffe080' : l.owner === 0 ? '#a8d4ff' : l.owner === 1 ? '#ff9a9a' : '#c8c0a8'; ctx.fillText(st, l.x, ly + 13);
}

function drawProjectile(ctx, p, t) {
  const a = p.ang || 0;
  ctx.save(); ctx.translate(p.x, p.y);
  switch (p.kind) {
    case 'arrow': case 'knife': ctx.rotate(a); ctx.fillStyle = p.kind === 'knife' ? '#e0e6ee' : '#6a4a2a'; ctx.fillRect(-8, -1, 14, 2); ctx.fillStyle = '#d8d8d8'; ctx.fillRect(5, -2, 3, 4); break;
    case 'ball': ctx.fillStyle = '#2a2a2a'; ctx.fillRect(-2, -2, 4, 4); break;
    case 'paint': ctx.fillStyle = p.owner === 0 ? '#50d0ff' : '#ff5050'; ctx.fillRect(-3, -3, 6, 6); break;
    case 'flash': ctx.rotate(a); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(-10, -1, 20, 2); break;
    case 'zap': ctx.rotate(a); ctx.fillStyle = '#7fe6ff'; ctx.fillRect(-8, -1, 16, 2); ctx.fillStyle = '#fff'; ctx.fillRect(-3, -1, 6, 2); break;
    case 'balloon': ctx.fillStyle = '#80c8ff'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill(); break;
    case 'bottle': ctx.rotate(t * 12); ctx.fillStyle = '#4a8a4a'; ctx.fillRect(-2, -5, 4, 10); break;
    case 'bolt': ctx.rotate(a); ctx.fillStyle = '#ffe9a0'; ctx.fillRect(-9, -1, 14, 3); ctx.fillStyle = '#fff'; ctx.fillRect(2, -1, 4, 3); break;
    case 'grenade': { const lift = Math.sin(Math.min(1, p.age * 1.6) * Math.PI) * 26; ctx.fillStyle = '#1a1a1a'; ctx.beginPath(); ctx.arc(0, -lift, 4, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = (Math.floor(t * 20) % 2) ? '#ffd060' : '#ff6a20'; ctx.fillRect(1, -lift - 6, 2, 2); break; }
    case 'frisbee': ctx.rotate(t * 18); ctx.fillStyle = '#f4f4f4'; ctx.beginPath(); ctx.ellipse(0, 0, 6, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#4f86b8'; ctx.fillRect(-2, -1, 4, 2); break;
  }
  ctx.restore();
}

// health bars, brackets, labels
function drawOverlay(ctx, G, e, t) {
  if (e.kind === 'stone') return;
  const sel = G.sel.includes(e.id);
  const hov = G.hoverId === e.id;
  if (e.kind === 'building') {
    if (sel || hov || e.hp < e.maxHp) {
      const y = e.ty * TILE - A.ROOF * 2 - 6, w = e.tw * TILE * 0.8;
      bar(ctx, e.x - w / 2, y, w, 5, e.hp / e.maxHp, e.owner === 0 ? '#6fd08a' : '#e05050', e.hpLag !== undefined ? e.hpLag / e.maxHp : undefined, e.hitT);
    }
    if (sel) bracket(ctx, e.tx * TILE - 2, e.ty * TILE - A.ROOF * 2 + 4, e.tw * TILE + 4, e.th * TILE + A.ROOF * 2 - 2, e.owner === 0 ? '#a8d4ff' : '#ff9a9a');
    if (e.def.special && e.owner === 0) { ctx.font = '600 11px ui-sans-serif, system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffe9a0'; ctx.fillText('★ ' + e.name, e.x, e.ty * TILE - A.ROOF * 2 - 12); }
    return;
  }
  if (e.kind !== 'unit') return;
  const top = e.y - 52 * e.scale;
  if (e.npc) {
    const asked = G.asked && G.asked.has(e.type);
    ctx.font = '700 16px Georgia, serif'; ctx.textAlign = 'center';
    if (!asked) { ctx.fillStyle = '#ffe080'; ctx.fillText('?', e.x, top - 4 + Math.sin(t * 4) * 2); }
    if (hov || sel) { ctx.font = '600 11px ui-sans-serif, system-ui'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,8,14,0.8)'; ctx.strokeText(e.name, e.x, top - 18); ctx.fillStyle = '#ffe9c0'; ctx.fillText(e.name, e.x, top - 18); }
    return;
  }
  if (e.downed) {
    ctx.font = '700 11px ui-sans-serif, system-ui'; ctx.textAlign = 'center';
    const label = Math.ceil(e.downT) + 's';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,8,14,0.85)'; ctx.strokeText(label, e.x, e.y - 30);
    ctx.fillStyle = e.owner === 0 ? '#a8d4ff' : '#ffb0b0'; ctx.fillText(label, e.x, e.y - 30);
    if (e.owner !== 0 && e.immortal) {
      const n = duelCount(G, e);
      const s = n >= 2 ? n + '-ON-1: IT WILL BE DARK' : n === 1 ? 'FAIR FIGHT: IT WILL BE CLEAN' : '';
      const ex = e.x, ey = e.y, boss = e.boss;
      if (boss) G.promptBoxes.push({ x: ex - 140, y: ey - 84, w: 280, h: 48 });
      G.prompts.push(() => {
        if (boss) {
          const p = 0.6 + 0.4 * Math.sin(t * 6);
          const label = K.ui && K.ui.touch ? 'TAP HIM: TAKE HIS HEAD' : 'RIGHT-CLICK: TAKE HIS HEAD';
          ctx.font = '700 15px Georgia, serif';
          const bw = Math.max(244, ctx.measureText(label).width + 28);
          ctx.fillStyle = 'rgba(5,8,14,0.85)'; ctx.fillRect(ex - bw / 2, ey - 80, bw, 40);
          ctx.strokeStyle = `rgba(255,233,160,${0.4 + 0.4 * p})`; ctx.lineWidth = 1; ctx.strokeRect(ex - bw / 2 + 0.5, ey - 79.5, bw - 1, 39);
          ctx.textAlign = 'center';
          ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(5,8,14,0.9)'; ctx.strokeText(label, ex, ey - 62);
          ctx.fillStyle = `rgba(255,233,160,${p})`; ctx.fillText(label, ex, ey - 62);
        }
        ctx.font = '700 11px Georgia, serif'; ctx.textAlign = 'center';
        if (s) { ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,8,14,0.85)'; ctx.strokeText(s, ex, ey - 46); ctx.fillStyle = n >= 2 ? '#c9a8ff' : '#bfe8ff'; ctx.fillText(s, ex, ey - 46); }
      });
    }
    return;
  }
  const show = sel || hov || e.hp < e.maxHp || e.hero || e.boss || e.hpLag !== undefined;
  if (show && !e.npc) {
    const w = e.boss ? 56 : e.hero ? 40 : 30;
    bar(ctx, e.x - w / 2, top, w, e.hero || e.boss ? 5 : 4, e.hp / e.maxHp, e.owner === 0 ? '#6fd08a' : '#e05050', e.hpLag !== undefined ? e.hpLag / e.maxHp : undefined, e.hitT);
    if (e.hero) {
      ctx.font = '700 10px ui-sans-serif, system-ui'; ctx.textAlign = 'right'; ctx.fillStyle = '#ffe080'; ctx.fillText(e.level, e.x - w / 2 - 3, top + 6);
    }
    if (e.immortal && e.owner === 1) {
      const n = duelCount(G, e);
      if (n > 0) {
        ctx.font = '700 10px ui-sans-serif, system-ui'; ctx.textAlign = 'left';
        ctx.fillStyle = n >= 2 ? '#c9a8ff' : '#bfe8ff'; ctx.fillText(n >= 2 ? n + 'v1' : '1v1', e.x + w / 2 + 4, top + 6);
      }
      if (e.buffs.rage > 0) { ctx.font = '700 10px ui-sans-serif, system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,8,14,0.85)'; ctx.strokeText('RAGE', e.x, top - 4); ctx.fillStyle = '#ff8a8a'; ctx.fillText('RAGE', e.x, top - 4); ctx.strokeStyle = 'rgba(255,110,110,0.9)'; ctx.lineWidth = 1; ctx.strokeRect(e.x - w / 2 - 1.5, top - 1.5, w + 3, (e.hero || e.boss ? 5 : 4) + 3); }
    }
  }
  if (e.channel && (e.channel.t === 'behead' || e.channel.t === 'confess' || e.channel.t === 'question')) {
    const k = e.channel.time / e.channel.need;
    bar(ctx, e.x - 20, top - 10, 40, 4, k, e.channel.t === 'behead' ? (e.owner === 0 ? '#bfe8ff' : '#ff5050') : '#ffe080');
  }
  if (sel) {
    const h = 46 * e.scale, w = 30 * e.scale;
    bracket(ctx, e.x - w / 2, e.y - h + 4, w, h, e.owner === 0 ? '#a8d4ff' : '#ff9a9a');
  }
  if (hov && !e.npc) {
    // names only for whatever is under the mouse
    const nm = e.hero ? K.HEROES[e.hero].name : e.name;
    ctx.font = '600 11px Georgia, serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,8,14,0.85)'; ctx.strokeText(nm, e.x, top - 8);
    ctx.fillStyle = e.owner === 1 ? '#ffb0b0' : '#e8f4ff'; ctx.fillText(nm, e.x, top - 8);
  }
  if (e.seizedT > 0) { ctx.font = '700 11px Georgia, serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#c9a8ff'; ctx.fillText('SEIZED', e.x, top - 18); }
}
function duelCount(G, e) {
  let n = 0;
  for (const [, tm] of e.damagers) if (G.time - tm <= 12) n++;
  return n;
}
R.duelCount = duelCount;
function bar(ctx, x, y, w, h, k, col, lag, flash) {
  ctx.fillStyle = 'rgba(5,8,14,0.75)'; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  if (lag !== undefined && lag > k) { ctx.fillStyle = '#fff1c8'; ctx.fillRect(x, y, Math.max(0, w * K.clamp(lag, 0, 1)), h); }
  ctx.fillStyle = col; ctx.fillRect(x, y, Math.max(0, w * K.clamp(k, 0, 1)), h);
  if (flash > 0) { ctx.strokeStyle = `rgba(255,255,255,${Math.min(1, flash / 0.18)})`; ctx.lineWidth = 1; ctx.strokeRect(x - 1.5, y - 1.5, w + 3, h + 3); }
}
const whiteCache = new WeakMap();
function whiteOf(spr) {
  let c = whiteCache.get(spr);
  if (!c) {
    c = A.canvas(spr.width, spr.height);
    const x = c.getContext('2d');
    x.drawImage(spr, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
    whiteCache.set(spr, c);
  }
  return c;
}
// a blade's arc: a bright crescent sweeping toward the target, in the attacker's colours
function drawSwing(ctx, u) {
  const sw = u.swing, k = sw.t / sw.dur;
  if (k >= 1) return;
  const cx = u.x + Math.cos(sw.a) * 4, cy = u.y - 16 * u.scale + Math.sin(sw.a) * 3, r = 24 * u.scale;
  const a0 = sw.a - 1.3, a1 = sw.a + 1.3;
  const head = a0 + (a1 - a0) * Math.min(1, k * 1.8), tail = a0 + (a1 - a0) * Math.max(0, k * 1.8 - 0.8);
  const fade = 1 - Math.max(0, (k - 0.55) / 0.45);
  const glow = u.owner === 0 ? '127,211,255' : '255,110,90';
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(${glow},${0.6 * fade})`; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.arc(cx, cy, r, tail, head); ctx.stroke();
  ctx.strokeStyle = `rgba(255,255,255,${0.95 * fade})`; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r, tail, head); ctx.stroke();
  ctx.restore();
}
function bracket(ctx, x, y, w, h, col) {
  const l = Math.min(10, w / 3);
  ctx.strokeStyle = col; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y + l); ctx.lineTo(x, y); ctx.lineTo(x + l, y);
  ctx.moveTo(x + w - l, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + l);
  ctx.moveTo(x, y + h - l); ctx.lineTo(x, y + h); ctx.lineTo(x + l, y + h);
  ctx.moveTo(x + w - l, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - l);
  ctx.stroke();
}

// the Quickening: swirling ground light, bolts, and for the dark kind, faces in the storm
const SKULL = ['..####..', '.######.', '##.##.##', '########', '.##..##.', '..#..#..', '.######.', '..####..'];
function drawQuickening(ctx, G, q, t) {
  const k = q.age / q.life;
  const fade = k < 0.85 ? 1 : (1 - k) / 0.15;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const col = q.dark ? [170, 120, 255] : [140, 210, 255];
  const R0 = (q.big ? 140 : 90) * (0.6 + 0.4 * Math.sin(k * Math.PI));
  const g = ctx.createRadialGradient(q.x, q.y, 4, q.x, q.y, R0);
  g.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${0.45 * fade})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(q.x, q.y, R0, R0 * 0.55, 0, 0, Math.PI * 2); ctx.fill();
  // swirl
  ctx.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${0.7 * fade})`; ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 1.6; a += 0.15) {
      const r = R0 * (0.3 + a / 5) , aa = a + t * (3 + i) + i * 2;
      const x = q.x + Math.cos(aa) * r, y = q.y + Math.sin(aa) * r * 0.5;
      if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
  if (q.dark) {
    // rotoscope-style spirit faces flickering in the storm
    const n = q.big ? 5 : 3;
    for (let i = 0; i < n; i++) {
      if (Math.floor(t * 12 + i * 3) % 3 === 0) continue;
      const a = t * 1.5 + i * (Math.PI * 2 / n);
      const x = q.x + Math.cos(a) * (R0 * 0.8), y = q.y - 40 + Math.sin(a) * 30 - k * 30;
      const s = q.big ? 5 : 4;
      ctx.globalAlpha = 0.55 * fade;
      ctx.fillStyle = i % 2 ? '#efe6ff' : '#b48cff';
      for (let r = 0; r < SKULL.length; r++) for (let c = 0; c < 8; c++) if (SKULL[r][c] === '#') ctx.fillRect(x - 16 + c * s, y - 16 + r * s + (r > 5 ? Math.sin(t * 30) * 2 : 0), s, s);
      ctx.globalAlpha = 1;
    }
  }
}

function updateFogCanvas(G) {
  const d = fogImg.data, V = G.vis;
  for (let i = 0; i < V.length; i++) {
    const v = V[i], o = i * 4;
    d[o] = 6; d[o + 1] = 9; d[o + 2] = 16;
    d[o + 3] = v === 2 ? 0 : v === 1 ? 135 : 250;
  }
  fogCanvas.getContext('2d').putImageData(fogImg, 0, 0);
}

function drawLighting(ctx, G, LW, LH, ox, oy, t) {
  const era = G.eraDef;
  let dark = era.dark;
  if (G.lightningT > 0) dark *= 1 - G.lightningT * 1.2;
  if (G.fx.flash > 0) dark *= 1 - Math.min(1, G.fx.flash * 1.5);
  if (dark <= 0.02) return;
  const scale = 0.5;
  const lw = Math.ceil(LW * scale), lh = Math.ceil(LH * scale);
  if (!lightCanvas || lightCanvas.width !== lw || lightCanvas.height !== lh) lightCanvas = A.canvas(lw, lh);
  const lc = lightCanvas.getContext('2d');
  lc.globalCompositeOperation = 'source-over';
  lc.clearRect(0, 0, lw, lh);
  const [r, g, b] = K.hex(era.tint);
  lc.fillStyle = `rgba(${r},${g},${b},${dark})`; lc.fillRect(0, 0, lw, lh);
  lc.globalCompositeOperation = 'destination-out';
  const hole = (x, y, rad, a) => {
    const sx = (x + ox) * scale, sy = (y + oy) * scale, sr = rad * scale;
    if (sx < -sr || sy < -sr || sx > lw + sr || sy > lh + sr) return;
    const gr = lc.createRadialGradient(sx, sy, 0, sx, sy, sr);
    gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    lc.fillStyle = gr; lc.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
  };
  for (const L of G.map.lights) { const f = L.flick ? 1 - L.flick * 0.3 * (0.5 + 0.5 * Math.sin(t * 9 + L.x)) * Math.random() : 1; hole(L.x, L.y, L.r * f, 0.9); }
  for (const e of G.ents) {
    if (!e.alive) continue;
    if (e.kind === 'unit' && !e.npc) { if (e.owner === 0) hole(e.x, e.y - 14, e.hero ? 120 : 70, e.hero ? 0.75 : 0.5); else if (K.visibleAt(e.x, e.y)) hole(e.x, e.y - 14, 46, 0.35); }
    else if (e.kind === 'unit' && e.npc) hole(e.x, e.y - 14, 60, 0.5);
    else if (e.kind === 'building' && e.done && K.exploredAt(e.x, e.y)) hole(e.x, e.y, 110, 0.55);
    else if (e.kind === 'stone' && K.exploredAt(e.x, e.y)) hole(e.x, e.y - 18, 70, 0.7);
  }
  for (const q of G.fx.quicks) hole(q.x, q.y, q.big ? 400 : 260, 1);
  for (const s of G.sanctuaries) hole(s.x, s.y, s.r * 1.2, 0.7);
  for (const p of G.projectiles) if (p.kind === 'flash' || p.kind === 'zap' || p.kind === 'bolt') hole(p.x, p.y, 40, 0.6);
  ctx.save(); ctx.imageSmoothingEnabled = true;
  ctx.drawImage(lightCanvas, 0, 0, LW, LH);
  // coloured light (neon, fire, stones)
  ctx.globalCompositeOperation = 'lighter';
  for (const L of G.map.lights) {
    const sx = L.x + ox, sy = L.y + oy;
    if (sx < -L.r || sy < -L.r || sx > LW + L.r || sy > LH + L.r) continue;
    const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, L.r * 0.8);
    gr.addColorStop(0, K.alpha(L.col, 0.16 * dark * 2)); gr.addColorStop(1, K.alpha(L.col, 0));
    ctx.fillStyle = gr; ctx.fillRect(sx - L.r, sy - L.r, L.r * 2, L.r * 2);
  }
  ctx.restore();
}

function drawWeather(ctx, G, LW, LH, t) {
  const w = G.eraDef.weather;
  ctx.save();
  if (w === 'rain') {
    ctx.strokeStyle = 'rgba(170,200,240,0.32)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (const d of rain) {
      const y = ((d.y + t * 0.9 * d.s) % 1) * (LH + 40) - 20;
      const x = ((d.x + t * 0.12 * d.s) % 1) * (LW + 40) - 20;
      ctx.moveTo(x, y); ctx.lineTo(x - 3, y + d.l);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(190,215,255,0.35)';
    for (let i = 0; i < 14; i++) { const x = K.hash2(i, Math.floor(t * 6), 4) * LW, y = K.hash2(i, Math.floor(t * 6), 7) * LH; ctx.fillRect(x - 2, y, 4, 1); }
  } else if (w === 'mist') {
    for (const m of motes) {
      const x = ((m.x + t * 0.008 * (0.5 + m.s)) % 1.2) * LW * 1.1 - 100, y = m.y * LH;
      const g = ctx.createRadialGradient(x, y, 0, x, y, m.r);
      g.addColorStop(0, 'rgba(200,210,225,0.07)'); g.addColorStop(1, 'rgba(200,210,225,0)');
      ctx.fillStyle = g; ctx.fillRect(x - m.r, y - m.r, m.r * 2, m.r * 2);
    }
  } else if (w === 'embers') {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 40; i++) {
      const s = motes[i % motes.length];
      const x = ((s.x * 1.7 + i * 0.13 + Math.sin(t * 0.7 + i) * 0.02) % 1) * LW;
      const y = LH - ((s.y + t * 0.05 * (0.5 + s.s)) % 1) * LH;
      ctx.fillStyle = `rgba(255,${140 + (i % 3) * 30},60,${0.4 + 0.3 * Math.sin(t * 5 + i)})`; ctx.fillRect(x, y, 2, 2);
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------- minimap
R.minimap = function (ctx, G, x, y, w, h) {
  const sc = Math.min(w / G.w, h / G.h);
  const mw = G.w * sc, mh = G.h * sc, mx = x + (w - mw) / 2, my = y + (h - mh) / 2;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(G.miniBase, mx, my, mw, mh);
  // holy ground
  ctx.fillStyle = 'rgba(255,226,150,0.7)';
  for (const i of G.map.holyCells) ctx.fillRect(mx + (i % G.w) * sc, my + ((i / G.w) | 0) * sc, sc, sc);
  for (const e of G.ents) {
    if (!e.alive) continue;
    const ex = mx + e.x / TILE * sc, ey = my + e.y / TILE * sc;
    if (e.kind === 'stone') { if (!K.exploredAt(e.x, e.y)) continue; ctx.fillStyle = '#7fe6ff'; ctx.fillRect(ex - 1.5, ey - 1.5, 3, 3); continue; }
    if (e.kind === 'ley') {
      const pulse = e.contested ? 2 * Math.sin(G.time * 8) : 0;
      ctx.fillStyle = 'rgba(5,8,14,0.7)'; ctx.beginPath(); ctx.arc(ex, ey, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = e.contested ? '#ffe080' : e.owner === 0 ? '#7fd3ff' : e.owner === 1 ? '#ff6a6a' : '#e8e0c8'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(ex, ey, 6 + pulse, 0, Math.PI * 2); ctx.stroke();
      continue;
    }
    if (e.kind === 'building') {
      if (e.owner !== 0 && !K.exploredAt(e.x, e.y)) continue;
      ctx.fillStyle = e.owner === 0 ? '#6fb0ff' : '#ff4a4a';
      ctx.fillRect(mx + e.tx * sc, my + e.ty * sc, Math.max(3, e.tw * sc), Math.max(3, e.th * sc));
      continue;
    }
    if (e.kind === 'unit') {
      if (e.owner !== 0 && !e.npc && !K.visibleAt(e.x, e.y)) continue;
      if (e.npc) { if (!K.exploredAt(e.x, e.y) && !(G.asked && G.asked.size < 4)) continue; ctx.fillStyle = (G.asked && G.asked.has(e.type)) ? '#8a8a7a' : '#ffe080'; ctx.fillRect(ex - 2, ey - 2, 4, 4); continue; }
      ctx.fillStyle = e.hero ? '#ffffff' : e.owner === 0 ? '#a8d4ff' : '#ff7070';
      const s = e.hero || e.boss ? 4 : 2.5;
      ctx.fillRect(ex - s / 2, ey - s / 2, s, s);
      if (e.downed && e.owner === 0 && Math.floor(G.time * 4) % 2) { ctx.strokeStyle = '#ff5050'; ctx.strokeRect(ex - 4, ey - 4, 8, 8); }
    }
  }
  // fog
  ctx.globalAlpha = 1;
  ctx.drawImage(fogCanvas, mx, my, mw, mh);
  for (const p of G.pings) { ctx.strokeStyle = `rgba(255,90,90,${1 - p.t / 3})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(mx + p.x / TILE * sc, my + p.y / TILE * sc, 3 + (p.t % 1) * 10, 0, Math.PI * 2); ctx.stroke(); }
  // camera rect
  ctx.strokeStyle = 'rgba(232,244,255,0.9)'; ctx.lineWidth = 1;
  ctx.strokeRect(mx + G.cam.x / TILE * sc, my + G.cam.y / TILE * sc, G.cam.w / TILE * sc, (G.cam.h - (G.hudH || 140)) / TILE * sc);
  ctx.restore();
  return { mx, my, mw, mh, sc };
};
})();
