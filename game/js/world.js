// Kylander: The Long Gathering — simulation: entities, orders, combat, immortals, Quickenings, fog
(function () {
'use strict';
const K = window.K;
const TILE = K.TILE;
let G = null;

// ===================================================== effects API =====
const FX = K.fx = {
  text(x, y, str, col, opts) { if (!G) return; G.fx.texts.push({ x, y, str, col: col || '#fff', life: (opts && opts.life) || 1.4, age: 0, big: opts && opts.big, vy: (opts && opts.vy) || -22 }); },
  bolt(x1, y1, x2, y2, opts) {
    if (!G) return;
    opts = opts || {};
    G.fx.bolts.push({ x1, y1, x2, y2, life: opts.life || 0.25, age: 0, col: opts.col || '#dff4ff', glow: opts.glow || '#4fb8ff', w: opts.w || 2, branches: opts.branches === undefined ? 2 : opts.branches, seed: Math.random() * 1e6, jit: opts.jit || 1, rejit: opts.rejit === undefined ? 0.05 : opts.rejit });
  },
  parts(x, y, n, opts) {
    if (!G) return;
    opts = opts || {};
    for (let i = 0; i < n; i++) {
      const a = (opts.dir !== undefined ? opts.dir + (Math.random() - 0.5) * (opts.spread || 1) : Math.random() * Math.PI * 2);
      const sp = (opts.speed || 60) * (0.4 + Math.random() * 0.8);
      G.fx.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opts.up || 0), life: (opts.life || 0.6) * (0.6 + Math.random() * 0.6), age: 0, col: Array.isArray(opts.col) ? K.pick(opts.col) : (opts.col || '#fff'), size: opts.size || 2, grav: opts.grav === undefined ? 120 : opts.grav, glow: !!opts.glow });
    }
  },
  // a damage number that pops off the target; hits landing on the same target within a moment add up
  dmg(t, amount, src) {
    if (!G || amount < 0.5 || !t) return;
    const ours = t.owner === 0;
    const heroHit = src && src.hero && src.owner === 0;
    const col = ours ? '#ff8a7a' : heroHit ? '#ffe27a' : '#ffffff';
    const tx = t.dmgText;
    if (tx && G.fx.texts.includes(tx) && tx.age < 0.35) { tx.amt += amount; tx.str = String(Math.round(tx.amt)); tx.age = Math.min(tx.age, 0.1); tx.pop = 0.12; return; }
    const top = t.kind === 'building' ? t.ty * TILE - 20 : t.y - 62 * (t.scale || 1);
    const n = { x: t.x + (Math.random() - 0.5) * 14, y: top, str: String(Math.round(amount)), amt: amount, col, life: 0.9, age: 0, vy: -38, dmg: true, pop: 0.12, size: heroHit || t.boss ? 15 : 12 };
    G.fx.texts.push(n); t.dmgText = n;
  },
  ring(x, y, opts) { if (!G) return; opts = opts || {}; G.fx.rings.push({ x, y, r0: opts.r0 || 4, r1: opts.r1 || 60, life: opts.life || 0.5, age: 0, col: opts.col || '#bfe8ff', w: opts.w || 3 }); },
  flash(a, col) { if (!G) return; G.fx.flash = Math.max(G.fx.flash, a); G.fx.flashCol = col || '#dff4ff'; },
  shake(a) { if (!G) return; G.fx.shake = Math.max(G.fx.shake, a); },
  quickening(x, y, beheaderId, dark, big) {
    if (!G) return;
    G.fx.quicks.push({ x, y, bid: beheaderId, dark, big: !!big, life: big ? 4.2 : 2.6, age: 0, nextBolt: 0 });
    K.audio.sfx(dark ? 'dark' : 'quickening', K.audio.at(x, y));
    FX.flash(dark ? 0.55 : 0.45, dark ? '#c9b0ff' : '#dff4ff');
    FX.shake(big ? 14 : 8);
  },
};

function updateFx(dt) {
  const f = G.fx;
  for (const p of f.parts) { p.age += dt; p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  f.parts = f.parts.filter((p) => p.age < p.life);
  if (f.parts.length > 900) f.parts.splice(0, f.parts.length - 900);
  for (const b of f.bolts) b.age += dt;
  f.bolts = f.bolts.filter((b) => b.age < b.life);
  for (const t of f.texts) { t.age += dt; t.y += t.vy * dt; if (t.dmg) { t.vy *= 1 - Math.min(1, dt * 3); if (t.pop > 0) t.pop -= dt; } }
  f.texts = f.texts.filter((t) => t.age < t.life);
  for (const r of f.rings) r.age += dt;
  f.rings = f.rings.filter((r) => r.age < r.life);
  f.flash = Math.max(0, f.flash - dt * 1.6);
  f.shake = Math.max(0, f.shake - dt * 18);
  for (const q of f.quicks) {
    q.age += dt; q.nextBolt -= dt;
    const b = G.byId.get(q.bid);
    if (q.nextBolt <= 0 && q.age < q.life - 0.3) {
      q.nextBolt = q.big ? 0.04 : 0.07;
      const col = q.dark ? '#efe6ff' : '#e8f8ff', glow = q.dark ? '#8a4dff' : '#4fb8ff';
      const a = Math.random() * Math.PI * 2, r = 40 + Math.random() * (q.big ? 160 : 90);
      FX.bolt(q.x, q.y - 10, q.x + Math.cos(a) * r, q.y + Math.sin(a) * r * 0.6 - 10, { col, glow, life: 0.12, branches: 1 });
      if (b && b.alive) FX.bolt(q.x, q.y - 10, b.x, b.y - 14, { col, glow, life: 0.12, w: 3, branches: 2 });
      if (Math.random() < 0.35) FX.bolt(q.x + (Math.random() - 0.5) * 60, G.cam.y - 40, q.x, q.y - 8, { col, glow, life: 0.16, w: 3, branches: 3 });
      if (Math.random() < 0.3) FX.parts(q.x, q.y - 8, 6, { col: q.dark ? ['#b48cff', '#fff'] : ['#bfe8ff', '#fff'], speed: 160, life: 0.5, glow: true, grav: 0 });
      // the storm hits whatever is nearby (lamps, stones) a little
      if (Math.random() < 0.08) FX.flash(0.25, q.dark ? '#c9b0ff' : '#dff4ff');
    }
  }
  f.quicks = f.quicks.filter((q) => q.age < q.life);
}

// ===================================================== creation =====
K.newGame = function (mission, save) {
  G = K.game = {
    mission, era: mission.era, eraDef: K.ERAS[mission.era],
    ents: [], byId: new Map(), nextId: 1,
    res: { qe: 0 }, pop: 0, popCap: 0,
    dark: save.dark || 0, darkStart: save.dark || 0,
    time: 0, fogT: 0, aiT: 0, strikeT: 25, surgeT: 40,
    fx: { parts: [], bolts: [], texts: [], rings: [], quicks: [], flash: 0, flashCol: '#fff', shake: 0 },
    projectiles: [], sanctuaries: [],
    sel: [], groups: {},
    objectives: [], over: null, msgs: [], alerts: [], pings: [], hint: null,
    stats: { trained: 0, lost: 0, killed: 0, clean: 0, darkQ: 0, beheaded: 0, xp: 0, qeGathered: 0 },
    heroes: {}, cam: { x: 0, y: 0, w: 1280, h: 720 },
    music: { intensity: 0 }, save, perks: save.pending || {},
    lastAlert: -99, revealT: 0, flags: {},
  };
  const map = mission.build(G);
  G.map = map;
  G.w = map.w; G.h = map.h;
  G.block = new Uint8Array(map.w * map.h);
  G.occ = new Int32Array(map.w * map.h);
  for (let i = 0; i < map.w * map.h; i++) G.block[i] = K.BLOCKS[map.terrain[i]];
  G.vis = new Uint8Array(map.w * map.h);
  G.cells = new Map();
  if (mission.populate) mission.populate(G);
  // perks carried over from the card table
  if (G.perks.energy) G.res.qe += 150;
  if (G.perks.hungover) { G.res.qe = Math.max(0, G.res.qe - 100); G.hungover = true; }
  if (G.perks.kin && G.startPos) {
    for (let i = 0; i < 2; i++) spawnUnit('melee', 0, G.startPos.x + 40 + i * 24, G.startPos.y + 60);
  }
  if (mission.start) mission.start(G);
  if (K.commander) K.commander.init(G);
  if (G.hungover) say('kylander', 'The Kylander', 'Rough night at the card table. The Shithead pays: 100 Quickening went on the tab.', 6);
  recountPop();
  updateFog(true);
  if (G.startPos) K.centerCam(G.startPos.x, G.startPos.y);
  return G;
};

K.centerCam = function (x, y) {
  if (!G) return;
  // the view size can be stale before the first frame is drawn: take it from the screen
  if (K.ui && K.ui.LW) { const z = K.ui.zoom || 1; G.cam.w = K.ui.LW / z; G.cam.h = K.ui.LH / z; G.hudH = (K.ui.hudBottom || 116) / z; G.hudTop = (K.ui.hudTopH || 33) / z; }
  G.cam.x = x - G.cam.w / 2; G.cam.y = y - (G.cam.h - (G.hudH || 140)) / 2;
  clampCam();
};
function clampCam() {
  const c = G.cam, mw = G.w * TILE, mh = G.h * TILE;
  const hud = G.hudH || 140;
  // a view wider or taller than the whole map keeps the map centred instead of pinned to one edge
  if (c.w > mw + 80) c.x = (mw - c.w) / 2;
  else c.x = K.clamp(c.x, -40, mw - c.w + 40);
  const top = (G.hudTop || 33) + 6;
  if (c.h - hud - top > mh + 80) c.y = (mh - (c.h - hud - top)) / 2 - top;
  else c.y = K.clamp(c.y, -60, Math.max(-60, mh - c.h + hud + 20));
}
K.clampCam = clampCam;

const tileOf = (v) => Math.floor(v / TILE);
K.tileOf = tileOf;
function inMap(tx, ty) { return tx >= 0 && ty >= 0 && tx < G.w && ty < G.h; }
function blockedAt(tx, ty) { return !inMap(tx, ty) || G.block[ty * G.w + tx] !== 0; }
K.blockedAt = (tx, ty) => blockedAt(tx, ty);
function isHolyTile(tx, ty) { return inMap(tx, ty) && G.map.terrain[ty * G.w + tx] === K.T.HOLY; }
function holyAt(x, y) {
  if (isHolyTile(tileOf(x), tileOf(y))) return true;
  for (const s of G.sanctuaries) if (Math.hypot(x - s.x, y - s.y) < s.r) return true;
  return false;
}
K.holyAt = (x, y) => holyAt(x, y);

function addEnt(e) { e.id = G.nextId++; e.alive = true; G.ents.push(e); G.byId.set(e.id, e); return e; }

function heroStats(key, level, items) {
  const h = K.HEROES[key], lv = level - 1;
  const s = { hp: h.hp * (1 + 0.1 * lv), dmg: h.dmg * (1 + 0.08 * lv), armor: h.armor + Math.floor(lv / 3), cd: h.cd, speed: h.speed, sight: h.sight, regen: h.regen + 0.1 * lv, xpMul: 1, cdr: 0, combatRegen: 0 };
  for (const id of items || []) {
    const it = K.ITEMS[id]; if (!it) continue;
    if (it.hp) s.hp *= 1 + it.hp; if (it.dmg) s.dmg *= 1 + it.dmg; if (it.armor) s.armor += it.armor;
    if (it.cdMul) s.cd *= 1 + it.cdMul; if (it.speed) s.speed *= 1 + it.speed; if (it.sight) s.sight += it.sight;
    if (it.regen) s.regen += it.regen; if (it.xp) s.xpMul += it.xp; if (it.cdr) s.cdr += it.cdr;
    if (it.combatRegen) s.combatRegen += it.regen;
  }
  return s;
}
K.heroStats = heroStats;

function applyHeroStats(u) {
  const s = heroStats(u.hero, u.level, u.items);
  const ratio = u.maxHp ? u.hp / u.maxHp : 1;
  u.maxHp = Math.round(s.hp); u.hp = Math.max(1, u.maxHp * ratio);
  u.dmg = s.dmg; u.armor = s.armor; u.cd = s.cd; u.speed = s.speed * TILE; u.sight = s.sight; u.regen = s.regen; u.xpMul = s.xpMul; u.cdr = s.cdr; u.combatRegen = s.combatRegen;
}
K.applyHeroStats = applyHeroStats;
K.roleDef = (role) => Object.assign({}, K.ROLES[role], K.ROSTER[G.era][role]);
K.costOf = function (type) { const c = K.ERA_COSTS[G.era]; return (c && c[type] !== undefined) ? c[type] : K.BUILDINGS[type].cost; };

function spawnUnit(type, owner, x, y, opts) {
  opts = opts || {};
  let def, look, name, role = null, extra = {};
  if (K.HEROES[type]) {
    def = K.HEROES[type]; look = def.look; name = def.name;
  } else if (K.ROLES[type]) {
    role = type;
    const r = K.ROSTER[G.era][type];
    def = Object.assign({}, K.ROLES[type], r);
    look = r.look; name = r.name || G.eraDef.names[type];
  } else {
    def = K.UNITS[type]; look = def.look; name = def.name;
  }
  const u = addEnt({
    kind: 'unit', type, role, def, owner, x, y, look, name,
    hp: def.hp, maxHp: def.hp, armor: def.armor || 0, dmg: def.dmg, range: (def.range || 0.8) * TILE, cd: def.cd || 1, cdT: Math.random() * 0.5,
    speed: (def.speed || 2.4) * TILE, sight: def.sight || 6, radius: def.scale ? 12 : 9, scale: def.scale || 1,
    order: { t: 'idle' }, path: null, face: owner === 1 ? -1 : 1, anim: Math.random() * 10, atkAnim: 0, carry: 0,
    immortal: !!def.immortal, downed: false, downT: 0, boss: !!def.boss, legend: !!def.legend,
    ranged: !!def.ranged, proj: def.proj, stun: def.stun || 0, npc: !!def.npc, ally: !!def.ally,
    canBehead: !!def.canBehead, worker: !!def.worker, damagers: new Map(), buffs: {}, stunT: 0, quickT: 0, seizedT: 0,
    regen: 0, abil: {}, scanT: Math.random() * 0.3, repathT: 0, stuckT: 0, lastPos: { x, y }, home: { x, y },
  });
  if (K.HEROES[type]) {
    const hs = (G.save.heroes && G.save.heroes[type]) || { level: 1, xp: 0, items: [] };
    u.hero = type; u.immortal = true; u.canBehead = true; u.level = hs.level; u.xp = hs.xp; u.items = (hs.items || []).slice();
    u.radius = 10;
    applyHeroStats(u); u.hp = u.maxHp;
    G.heroes[type] = u;
  }
  if (u.immortal) u.canBehead = true;
  if (opts.guard) u.guard = { x, y, leash: (opts.leash || 9) * TILE };
  if (opts.ttl) u.ttl = opts.ttl;
  if (opts.order) u.order = opts.order;
  if (owner === 1 && G.diffMul) { u.maxHp = Math.round(u.maxHp * G.diffMul.hp); u.hp = u.maxHp; u.dmg *= G.diffMul.dmg; }
  if (def.aura || def.heal) u.noAttack = true;
  if (role && role !== 'worker' && owner === 0) for (const k in (G.upg || {})) if (G.upg[k] === true) applyUpgrade(u, k);
  return u;
}
K.spawnUnit = spawnUnit;
function applyUpgrade(u, k) {
  if (k === 'weapons' && u.dmg > 0) u.dmg += u.ranged ? 2 : 3;
  if (k === 'armour') u.armor += 2;
  if (k === 'drill') { u.maxHp = Math.round(u.maxHp * 1.2); u.hp = Math.min(u.maxHp, u.hp * 1.2); }
}
K.researchUpgrade = function (b, k) {
  G.upg = G.upg || {};
  const up = K.UPGRADES[k];
  if (G.upg[k]) return 'Already done.';
  if (b.research) return 'Already researching.';
  if (G.res.qe < up.cost) return 'Not enough Quickening.';
  G.res.qe -= up.cost; G.upg[k] = 'busy';
  b.research = { k, t: 0, need: 18 };
  K.audio.sfx('build');
  return null;
};
K.ownedItems = function () {
  const S = K.save, own = new Set(S.stash || []);
  for (const k of K.HERO_ORDER) for (const id of (S.heroes[k] && S.heroes[k].items) || []) own.add(id);
  for (const k in G.heroes) for (const id of G.heroes[k].items || []) own.add(id);
  for (const id of G.bought || []) own.add(id);
  return own;
};
K.buyGear = function (id, cost, prefer) {
  if (K.ownedItems().has(id)) return 'Already yours.';
  if (G.res.qe < cost) return 'Not enough Quickening.';
  const it = K.ITEMS[id];
  const heroes = (prefer ? [prefer] : []).concat(K.HERO_ORDER.map((k) => G.heroes[k])).filter((h) => h && h.alive);
  const fits = (h) => it.slot === 'weapon' ? !h.items.some((x) => K.ITEMS[x].slot === 'weapon') : h.items.filter((x) => K.ITEMS[x].slot === 'charm').length < 2;
  const h = heroes.find(fits);
  G.res.qe -= cost;
  G.bought = G.bought || [];
  if (h) {
    h.items.push(id); applyHeroStats(h);
    FX.text(h.x, h.y - 60, it.name + '!', '#ffe080', { big: true, life: 2.2 }); FX.ring(h.x, h.y, { r1: 40, col: '#ffe080' });
    say(h.hero, K.HEROES[h.hero].name, 'Bought: ' + it.name + '. ' + it.desc, 4);
  } else { G.bought.push(id); say(null, 'Outfitter', it.name + ' bought. Every hero is full, so it goes to the stash for later.', 4); }
  K.audio.sfx('levelup');
  return null;
};

function spawnBuilding(type, owner, tx, ty, done) {
  const def = K.BUILDINGS[type];
  const b = addEnt({
    kind: 'building', type, def, owner, tx, ty, tw: def.w, th: def.h,
    x: (tx + def.w / 2) * TILE, y: (ty + def.h / 2) * TILE,
    hp: done ? def.hp : def.hp * 0.1, maxHp: def.hp, armor: def.armor || 0, built: done ? 1 : 0, done: !!done,
    queue: [], prodT: 0, rally: null, cdT: 0, sight: def.sight || 6, damagers: new Map(),
    name: def.name || (G.eraDef.names[type] || type), radius: Math.max(def.w, def.h) * TILE / 2,
  });
  if (def.atk) b.atk = def.atk;
  if (type === 'hq' && owner === 0) b.name = G.eraDef.names.hq;
  for (let y = ty; y < ty + def.h; y++) for (let x = tx; x < tx + def.w; x++) if (inMap(x, y)) { G.block[y * G.w + x] = 1; G.occ[y * G.w + x] = b.id; }
  pushUnitsOut(b);
  return b;
}
K.spawnBuilding = spawnBuilding;

function spawnStone(tx, ty, amount) {
  const s = addEnt({ kind: 'stone', owner: 2, tx, ty, tw: 1, th: 1, x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE, amount, max: amount, hp: 1, maxHp: 1, glowT: Math.random() * 6, radius: 12, name: G.eraDef.names.stone });
  G.block[ty * G.w + tx] = 1; G.occ[ty * G.w + tx] = s.id;
  return s;
}
K.spawnStone = spawnStone;

function spawnLey(tx, ty, name) {
  return addEnt({ kind: 'ley', owner: 2, x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE, r: 2.6 * TILE, prog: 0, name, hp: 1, maxHp: 1, radius: 20 });
}
K.spawnLey = spawnLey;

function pushUnitsOut(b) {
  for (const u of G.ents) {
    if (u.kind !== 'unit' || !u.alive) continue;
    const tx = tileOf(u.x), ty = tileOf(u.y);
    if (tx >= b.tx && tx < b.tx + b.tw && ty >= b.ty && ty < b.ty + b.th) {
      const p = nearestFree(tx, ty);
      if (p) { u.x = (p[0] + 0.5) * TILE; u.y = (p[1] + 0.5) * TILE; }
    }
  }
}

function nearestFree(tx, ty, maxR) {
  if (!blockedAt(tx, ty)) return [tx, ty];
  for (let r = 1; r < (maxR || 12); r++) {
    let best = null, bd = 1e9;
    for (let y = ty - r; y <= ty + r; y++) for (let x = tx - r; x <= tx + r; x++) {
      if (Math.max(Math.abs(x - tx), Math.abs(y - ty)) !== r) continue;
      if (!blockedAt(x, y)) { const d = (x - tx) ** 2 + (y - ty) ** 2; if (d < bd) { bd = d; best = [x, y]; } }
    }
    if (best) return best;
  }
  return null;
}
K.nearestFree = nearestFree;

function removeEnt(e) {
  e.alive = false;
  if (e.kind === 'building' || e.kind === 'stone') {
    for (let y = e.ty; y < e.ty + e.th; y++) for (let x = e.tx; x < e.tx + e.tw; x++) if (inMap(x, y) && G.occ[y * G.w + x] === e.id) {
      G.occ[y * G.w + x] = 0; G.block[y * G.w + x] = K.BLOCKS[G.map.terrain[y * G.w + x]];
    }
  }
}

// ===================================================== helpers =====
K.hostile = function (a, b) {
  if (!a || !b || a === b) return false;
  if (a.npc || b.npc || a.owner === 2 || b.owner === 2) return false;
  if (a.seizedT > 0 || b.seizedT > 0) return a.owner !== b.owner || a.seizedT > 0;
  return a.owner !== b.owner;
};
const hostile = K.hostile;

function edgeDist(u, t) {
  if (t.kind === 'building' || t.kind === 'stone') {
    const x0 = t.tx * TILE, y0 = t.ty * TILE, x1 = (t.tx + t.tw) * TILE, y1 = (t.ty + t.th) * TILE;
    const dx = Math.max(x0 - u.x, 0, u.x - x1), dy = Math.max(y0 - u.y, 0, u.y - y1);
    return Math.hypot(dx, dy) - u.radius;
  }
  return Math.hypot(t.x - u.x, t.y - u.y) - u.radius - t.radius;
}
K.edgeDist = edgeDist;

function targetable(t) {
  if (!t || !t.alive) return false;
  if (t.kind === 'unit') return !t.downed && t.quickT <= 0 && !t.npc;
  if (t.kind === 'building') return true;
  return false;
}
K.targetable = targetable;

function rebuildGrid() {
  G.cells.clear();
  for (const e of G.ents) {
    if (!e.alive || e.kind !== 'unit') continue;
    const k = ((e.x >> 6) & 0xffff) | (((e.y >> 6) & 0xffff) << 16);
    let a = G.cells.get(k); if (!a) { a = []; G.cells.set(k, a); }
    a.push(e);
  }
}
function unitsNear(x, y, r, fn) {
  const c0 = (x - r) >> 6, c1 = (x + r) >> 6, r0 = (y - r) >> 6, r1 = (y + r) >> 6;
  for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) {
    const a = G.cells.get((cx & 0xffff) | ((cy & 0xffff) << 16)); if (!a) continue;
    for (const e of a) if (Math.hypot(e.x - x, e.y - y) <= r) fn(e);
  }
}
K.unitsNear = unitsNear;

function acquire(u, range) {
  let best = null, bd = 1e9;
  const seized = u.seizedT > 0;
  unitsNear(u.x, u.y, range, (e) => {
    if (!e.alive || e === u || !targetable(e)) return;
    if (seized ? (e.npc) : !hostile(u, e)) return;
    if (holyAt(e.x, e.y)) return;
    if (u.def && u.def.duelist && !e.hero && !(u.damagers.has(e.id) && G.time - u.damagers.get(e.id) < 5)) return;
    let d = Math.hypot(e.x - u.x, e.y - u.y);
    if (e.order && e.order.t === 'attack' && e.order.id === u.id) d -= 40; // fight whoever is hitting you
    if (e.worker) d += 30;
    if (e.order && e.order.t === 'behead') d -= 160; // save the fallen hero first
    if (e.hero && u.owner === 1) d -= 30; // they came for an immortal's head
    if (d < bd) { bd = d; best = e; }
  });
  if (!best && !seized && !(u.def && u.def.duelist)) {
    for (const e of G.ents) {
      if (e.kind !== 'building' || !e.alive || !hostile(u, e)) continue;
      const d = edgeDist(u, e);
      if (d < range - 10 && d < bd) { bd = d; best = e; }
    }
  }
  return best;
}

// ===================================================== pathing =====
function pathTo(u, gx, gy, ent) {
  const sx = K.clamp(tileOf(u.x), 0, G.w - 1), sy = K.clamp(tileOf(u.y), 0, G.h - 1);
  let isGoal, hx, hy, exact = null;
  if (ent && (ent.kind === 'building' || ent.kind === 'stone')) {
    const x0 = ent.tx, y0 = ent.ty, x1 = ent.tx + ent.tw - 1, y1 = ent.ty + ent.th - 1;
    isGoal = (x, y) => x >= x0 - 1 && x <= x1 + 1 && y >= y0 - 1 && y <= y1 + 1 && !(x >= x0 && x <= x1 && y >= y0 && y <= y1)
      && !((x === x0 - 1 || x === x1 + 1) && (y === y0 - 1 || y === y1 + 1)) && !blockedAt(x, y);
    hx = (x0 + x1) / 2; hy = (y0 + y1) / 2;
  } else {
    let tx = K.clamp(tileOf(gx), 0, G.w - 1), ty = K.clamp(tileOf(gy), 0, G.h - 1);
    if (blockedAt(tx, ty)) { const p = nearestFree(tx, ty, 10); if (p) { tx = p[0]; ty = p[1]; } }
    else exact = { x: gx, y: gy };
    isGoal = (x, y) => x === tx && y === ty;
    hx = tx; hy = ty;
  }
  const res = K.findPath(G.block, G.w, G.h, sx, sy, isGoal, hx, hy, 7000);
  const tiles = res.path.map((i) => [i % G.w, (i / G.w) | 0]);
  // string-pull smoothing
  const pts = [];
  let cur = [sx, sy], i = 0;
  while (i < tiles.length) {
    let j = tiles.length - 1;
    while (j > i && !K.losClear(G.block, G.w, cur[0], cur[1], tiles[j][0], tiles[j][1])) j--;
    pts.push(tiles[j]); cur = tiles[j]; i = j + 1;
  }
  u.path = pts.map((p) => ({ x: (p[0] + 0.5) * TILE, y: (p[1] + 0.5) * TILE }));
  if (exact && res.found && u.path.length) u.path[u.path.length - 1] = exact;
  if (exact && !tiles.length) u.path = [exact];
  u.pathFound = res.found;
  u.stuckT = 0;
}
K.pathTo = pathTo;

function moveAlong(u, dt) {
  if (!u.path || !u.path.length) return true;
  const p = u.path[0];
  const dx = p.x - u.x, dy = p.y - u.y, d = Math.hypot(dx, dy);
  let sp = u.speed * speedMul(u);
  const step = sp * dt;
  if (d <= Math.max(3, step)) {
    u.x = p.x; u.y = p.y; u.path.shift();
    return !u.path.length;
  }
  const nx = u.x + dx / d * step, ny = u.y + dy / d * step;
  if (!blockedAt(tileOf(nx), tileOf(ny))) { u.x = nx; u.y = ny; }
  else if (!blockedAt(tileOf(nx), tileOf(u.y))) u.x = nx;
  else if (!blockedAt(tileOf(u.x), tileOf(ny))) u.y = ny;
  if (Math.abs(dx) > 1) u.face = dx > 0 ? 1 : -1;
  u.moving = true;
  return false;
}

function speedMul(u) {
  let m = 1;
  if (u.buffs.sprint > 0) m *= 1.8;
  if (u.buffs.slow > 0) m *= 0.5;
  if (u.buffs.mead > 0) m *= 1.15;
  if (u.buffs.piped > 0) m *= 1.1;
  if (u.seizedT > 0) m *= 1.25;
  return m;
}

// ===================================================== orders =====
K.order = function (units, ord, queue) {
  const list = units.filter((u) => u && u.alive && u.kind === 'unit' && !u.npc && !(u.seizedT > 0));
  if (!list.length) return;
  if (ord.t === 'move' || ord.t === 'amove') {
    // orders aimed near a ley stone go into its ring
    for (const l of G.ents) if (l.alive && l.kind === 'ley' && Math.hypot(ord.x - l.x, ord.y - l.y) < l.r + 70) { ord = Object.assign({}, ord, { x: l.x, y: l.y }); break; }
    // spread into a loose formation around the point
    const n = list.length;
    const offs = formation(n);
    const cx = list.reduce((s, u) => s + u.x, 0) / n, cy = list.reduce((s, u) => s + u.y, 0) / n;
    // assign the closest offset slots: sort units by angle from the target
    const sorted = list.slice().sort((a, b) => Math.atan2(a.y - ord.y, a.x - ord.x) - Math.atan2(b.y - ord.y, b.x - ord.x));
    sorted.forEach((u, i) => {
      const o = offs[i];
      let gx = ord.x + o[0], gy = ord.y + o[1];
      if (blockedAt(tileOf(gx), tileOf(gy))) { gx = ord.x; gy = ord.y; }
      setOrder(u, { t: ord.t, x: gx, y: gy });
    });
    void cx; void cy;
    return;
  }
  for (const u of list) setOrder(u, Object.assign({}, ord));
};
function formation(n) {
  const out = [[0, 0]];
  let ring = 1;
  while (out.length < n) {
    const cnt = ring * 6;
    for (let i = 0; i < cnt && out.length < n; i++) {
      const a = (i / cnt) * Math.PI * 2 + ring * 0.4;
      out.push([Math.cos(a) * ring * 26, Math.sin(a) * ring * 23]);
    }
    ring++;
  }
  return out;
}
function setOrder(u, ord) {
  if (u.channel && ord.t !== 'behead') u.channel = null;
  u.order = ord; u.path = null; u.repathT = 0; u.sub = null;
  if (ord.t === 'idle' || ord.t === 'hold') u.home = { x: u.x, y: u.y };
  if (ord.t === 'move' || ord.t === 'amove') pathTo(u, ord.x, ord.y);
  if (ord.t === 'gather') ord.phase = u.carry >= carryCap(u) ? 'back' : 'go';
}
K.setOrder = setOrder;
const carryCap = (u) => (u.def && u.def.carry) || 7;

// ===================================================== damage & death =====
function dealDamage(src, t, amount, opts) {
  opts = opts || {};
  if (!t || !t.alive) return 0;
  if (t.kind === 'unit' && (t.downed || t.quickT > 0 || t.npc)) return 0;
  if (!opts.ignoreHoly && (holyAt(t.x, t.y) || (src && src.kind === 'unit' && holyAt(src.x, src.y)))) return 0;
  if (t.invulnT > 0) return 0; // just got back up
  let d = Math.max(1, amount - (t.armor || 0) * (opts.pierce ? 0.3 : 1));
  if (t.kind === 'unit') {
    if (t.buffs.shades > 0) d *= 0.5;
    if (t.buffs.oath > 0) d *= 0.55;
    if (t.buffs.rage > 0) d *= 0.4;
    if (t.hero && t.owner === 0 && src) {
      // even an immortal can be swarmed: every extra attacker makes it worse
      if (src.id !== undefined) t.damagers.set(src.id, G.time);
      let n = 0; for (const [, tm] of t.damagers) if (G.time - tm < 2) n++;
      if (n > 1) d *= Math.min(1.5, 1 + 0.12 * (n - 1));
    }
    if (t.legend && src) {
      // the Long Coat cannot be beaten by one person alone
      t.damagers.set(src.id, G.time);
      let n = 0; for (const [, tm] of t.damagers) if (G.time - tm < 3) n++;
      if (n < 2) { d *= 0.22; if (Math.random() < 0.12) FX.text(t.x, t.y - 40, 'Not alone, you won’t.', '#ffd9a0'); }
    }
  }
  // health bars keep a pale "chip" of what was just lost, so a hit reads even on a full bar
  if (t.hpLag === undefined || t.hpLag < t.hp) t.hpLag = t.hp;
  t.lagHold = 0.4;
  t.hp -= d;
  if (src) { t.damagers.set(src.id, G.time); t.lastHitBy = src.id; }
  t.hitT = 0.18; t.lastDmgT = G.time;
  if (!opts.quiet) FX.dmg(t, d, src);
  if (t.kind === 'unit' && src && src.x !== undefined && !t.boss && !opts.noKnock) {
    // a small shove away from the blow
    const a = Math.atan2(t.y - src.y, t.x - src.x), nx = t.x + Math.cos(a) * 3, ny = t.y + Math.sin(a) * 2;
    if (!blockedAt(tileOf(nx), tileOf(ny))) { t.x = nx; t.y = ny; }
  }
  if (t.boss && t.owner === 1 && t.kind === 'unit' && t.hp > 0) bossPhase(t);
  if (t.channel && t.owner === 1 && d > 2) t.channel.time = 0; // interrupt an enemy taking a head
  if (t.kind === 'building' && t.owner === 0) alert(t.def.special ? 'The ' + t.name + ' is under attack!' : 'Your ' + t.name + ' is under attack.', t.x, t.y);
  else if (t.kind === 'unit' && t.owner === 0 && t.hero) alert(K.HEROES[t.hero].name + ' is under attack.', t.x, t.y, 8);
  if (t.hp <= 0) kill(t, src);
  return d;
}
K.dealDamage = dealDamage;

// bosses fight in phases: at 60% and 30% they call their blood and dig in
const ADDS = { highlands: 'raider', paris: 'blade', campus: 'pledge', hotel: 'fanboy', reunion: 'muscle' };
function bossPhase(t) {
  const marks = [0.6, 0.3];
  t.phase = t.phase || 0;
  if (t.phase >= marks.length || t.hp / t.maxHp > marks[t.phase]) return;
  t.phase++;
  t.buffs.rage = 6;
  const n = t.phase === 1 ? 2 : 3;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const p = nearestFree(tileOf(t.x + Math.cos(a) * 70), tileOf(t.y + Math.sin(a) * 70), 5);
    if (!p) continue;
    const add = spawnUnit(ADDS[G.era] || 'raider', 1, (p[0] + 0.5) * TILE, (p[1] + 0.5) * TILE);
    const h = K.HERO_ORDER.map((k) => G.heroes[k]).find((x) => x && x.alive && !x.downed && Math.hypot(x.x - t.x, x.y - t.y) < 9 * TILE);
    add.order = h ? { t: 'attack', id: h.id } : { t: 'idle' };
    FX.parts(add.x, add.y - 10, 10, { col: ['#ff8a8a', '#fff'], speed: 60, life: 0.5 });
  }
  FX.ring(t.x, t.y, { r1: 90, col: '#ff6a6a', w: 4, life: 0.7 }); FX.shake(5);
  FX.text(t.x, t.y - 70, t.phase === 1 ? 'He calls his blood!' : 'Last stand!', '#ff9a9a', { big: true, life: 2.4 });
  K.audio.sfx('alert');
  say(null, t.name, t.phase === 1 ? 'Rage: he shrugs off most damage for 6 seconds, and his kin come running at your hero. Your army has to hold them off.' : 'Last stand: more kin, and he digs in again. Keep them off your hero.', 5);
}

function kill(t, src) {
  if (t.kind === 'building') {
    removeEnt(t);
    if (t.owner === 0 && t.type === 'hq') {
      // losing the town hall costs something real
      const loot = Math.floor(G.res.qe * 0.5);
      G.res.qe -= loot;
      for (const u of G.ents) if (u.alive && u.worker && u.owner === 0) u.carry = 0;
      G.hqLost = (G.hqLost || 0) + 1;
      const any = G.ents.some((e) => e.alive && e.kind === 'building' && e.owner === 0 && e.type === 'hq');
      say(null, 'The ' + t.name + ' burned', 'Raiders carried off ' + loot + ' Quickening.' + (any ? '' : ' Workers have nowhere to bring stones, and you cannot train more, until you raise a new one (worker: B, then R).'), 8);
      K.audio.sfx('lose');
    }
    FX.parts(t.x, t.y, 40, { col: ['#6a5a48', '#3a3028', '#e0a040', '#888'], speed: 140, life: 1.2, up: 60 });
    FX.shake(6); K.audio.sfx('ball', K.audio.at(t.x, t.y));
    if (t.owner === 0) G.stats.lost++; else G.stats.killed++;
    emit('destroyed', { ent: t, src });
    recountPop();
    return;
  }
  if (t.immortal) {
    t.downed = true; t.hp = 0; t.downT = t.hero ? 14 : (t.boss ? 18 : 14); t.downMax = t.downT;
    t.order = { t: 'idle' }; t.path = null; t.channel = null; t.buffs = {};
    K.audio.sfx('down', K.audio.at(t.x, t.y));
    FX.parts(t.x, t.y - 8, 14, { col: ['#bfe8ff', '#ffffff'], speed: 90, life: 0.6, glow: true });
    if (t.owner === 0 && t.hero) { alert(K.HEROES[t.hero].name + ' is down! Get someone beside him: nobody takes a guarded head.', t.x, t.y, 0, true); K.audio.sfx('alert'); }
    emit('down', { ent: t, src });
    return;
  }
  removeEnt(t);
  K.audio.sfx('die', K.audio.at(t.x, t.y) * 0.8);
  FX.parts(t.x, t.y - 6, 10, { col: ['#5a1a1a', '#8a2a2a', '#3a3a3a'], speed: 70, life: 0.5 });
  FX.ring(t.x, t.y - 4, { r0: 4, r1: 26, life: 0.35, col: t.owner === 0 ? '#a8d4ff' : '#ff8a7a', w: 2 });
  G.corpses = G.corpses || [];
  G.corpses.push({ x: t.x, y: t.y, look: t.look, owner: t.owner, face: t.face, t: 0, scale: t.scale });
  if (t.owner === 0) G.stats.lost++; else if (t.owner === 1) G.stats.killed++;
  if (src) awardKill(src, t);
  emit('killed', { ent: t, src });
  recountPop();
}

function awardKill(src, t) {
  const xp = (t.def && t.def.xp) || 10;
  if (src.hero && src.owner === 0) grantXP(src, xp);
  for (const k of K.HERO_ORDER) {
    const h = G.heroes[k];
    if (!h || !h.alive || h.downed || h === src) continue;
    if (Math.hypot(h.x - t.x, h.y - t.y) < 9 * TILE) grantXP(h, xp * 0.4);
  }
}

function grantXP(h, amt) {
  if (!h.hero || h.level >= K.MAX_LEVEL) return;
  amt *= h.xpMul || 1;
  h.xp += amt; G.stats.xp += amt;
  while (h.level < K.MAX_LEVEL && h.xp >= K.xpForLevel(h.level)) {
    h.xp -= K.xpForLevel(h.level); h.level++;
    applyHeroStats(h); h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.3);
    FX.text(h.x, h.y - 44, 'LEVEL ' + h.level, '#ffe080', { big: true, life: 2 });
    FX.ring(h.x, h.y, { r1: 50, col: '#ffe080', life: 0.6 });
    K.audio.sfx('levelup');
    const unlocked = K.HEROES[h.hero].abilities.find((a) => a.lvl === h.level);
    if (unlocked) say(h.hero, K.HEROES[h.hero].name, 'New ability: ' + unlocked.name + ' [' + unlocked.key + '].', 4);
  }
}
K.grantXP = grantXP;

// ===================================================== the Quickening =====
function behead(u, t) {
  if (!t.alive || !t.downed) return;
  removeEnt(t);
  G.stats.beheaded += (u.owner === 0) ? 1 : 0;
  K.audio.sfx('behead', K.audio.at(t.x, t.y));
  if (u.owner === 0) {
    // two-on-one? anyone else who drew blood in the last 12 seconds breaks the rule
    const helpers = new Set();
    for (const [id, tm] of t.damagers) {
      if (id === u.id || G.time - tm > 12) continue;
      helpers.add(id); // only our side ever hurts an enemy immortal
    }
    const dark = helpers.size > 0 || !!t.forceDark;
    const big = !!t.legend;
    const qe = Math.round(((t.def && t.def.qe) || 50) * (dark ? 1.5 : 1));
    G.res.qe += qe; G.stats.qeGathered += qe;
    const xpGain = ((t.def && t.def.xpBehead) || 50) * (dark ? 1.25 : 1);
    const lvlBefore = u.level;
    if (u.hero) grantXP(u, xpGain);
    u.quickT = big ? 4.2 : 2.6; u.order = { t: 'idle' }; u.path = null;
    u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.4);
    const darkFrom = G.dark;
    const add = !dark ? 0 : t.forceDark ? 30 : t.boss ? Math.min(25, 10 + 5 * helpers.size) : Math.min(5, 2 + helpers.size);
    if (t.boss) {
      // the moment the whole universe is about: slow everything, hold on the hero, let the storm play out
      const dur = big ? 4.2 : 3.4;
      G.cine = { t: 0, dur, x: t.x, y: t.y, hid: u.id, dark, darkFrom, darkTo: Math.min(100, darkFrom + add), qe, xp: Math.round(xpGain), name: t.name, hero: u.hero, helpers: helpers.size, lvlUp: u.level > lvlBefore };
      G.fx.quicks = G.fx.quicks.filter((q) => q.bid !== u.id);
      FX.quickening(t.x, t.y, u.id, dark, true);
      G.fx.quicks[G.fx.quicks.length - 1].life = dur;
      u.quickT = 99; // held in the storm until the moment ends
    } else FX.quickening(t.x, t.y, u.id, dark, big);
    if (dark) {
      // a legend's dark Quickening weighs far more than a foot soldier's
      addDark(add);
      G.stats.darkQ++;
      if (!t.boss) FX.text(t.x, t.y - 50, 'DARK QUICKENING  +' + add, '#c9a8ff', { big: true, life: 3 });
    } else {
      G.stats.clean++;
      if (!t.boss) FX.text(t.x, t.y - 50, 'CLEAN QUICKENING', '#bfe8ff', { big: true, life: 3 });
    }
    if (!t.boss) FX.text(t.x, t.y - 30, '+' + qe + ' Quickening', '#7fe6ff', { life: 2.5 });
    emit('beheaded', { ent: t, by: u, dark });
  } else {
    // an enemy took one of ours
    FX.quickening(t.x, t.y, u.id, true, true);
    u.quickT = 2.6;
    emit('beheaded', { ent: t, by: u, dark: true });
    if (t.hero) {
      G.cine = { t: 0, dur: 3.2, x: t.x, y: t.y, hid: u.id, dark: true, lose: true, name: K.HEROES[t.hero].name, darkFrom: G.dark, darkTo: G.dark };
      G.fx.quicks[G.fx.quicks.length - 1].life = 3.2;
      G.pendingLose = K.HEROES[t.hero].name + ' lost his head. There can be only... oh.';
    }
  }
}

function addDark(n) {
  const before = G.dark;
  G.dark = K.clamp(G.dark + n, 0, 100);
  const tiers = [25, 50, 75];
  for (const tr of tiers) if (before < tr && G.dark >= tr) {
    const txt = tr === 25 ? 'The Dark Quickening stirs. Your heroes hit harder.' :
      tr === 50 ? 'Shadowed: your heroes no longer heal on their own.' :
        'Haunted: the darkness will seize a hero now and then. Find Holy Ground.';
    say(null, 'The Dark Quickening', txt, 6);
  }
  if (G.dark >= 100) { if (G.cine) G.pendingLose = 'The darkness took them. Nobody stays dead, but nobody stays themselves either.'; else loseMission('The darkness took them. Nobody stays dead, but nobody stays themselves either.'); }
}
K.addDark = addDark;
K.winAfterMoment = function (reason) { G.pendingWin = reason; };
// the beheading moment runs in real time while the world crawls
K.cineUpdate = function (dt) {
  const c = G && G.cine; if (!c) return;
  c.t += dt;
  updateFx(dt);
  const h = G.byId.get(c.hid);
  const fx = h && h.alive ? h.x : c.x, fy = h && h.alive ? h.y : c.y;
  const tx = fx - G.cam.w / 2, ty = fy - (G.cam.h - (G.hudH || 120)) / 2 - 10;
  const k = Math.min(1, dt * 5);
  G.cam.x += (tx - G.cam.x) * k; G.cam.y += (ty - G.cam.y) * k; clampCam();
  if (c.t > 0.1 && c.t < c.dur - 0.4 && Math.random() < dt * 9) {
    const col = c.dark ? '#efe6ff' : '#e8f8ff', glow = c.dark ? '#8a4dff' : '#4fb8ff';
    FX.bolt(fx + (Math.random() - 0.5) * 500, G.cam.y - 30, fx + (Math.random() - 0.5) * 30, fy - 20, { col, glow, w: 4, life: 0.18, branches: 4 });
    if (Math.random() < 0.4) FX.flash(c.dark ? 0.35 : 0.3, c.dark ? '#b08aff' : '#e8f6ff');
    if (Math.random() < 0.3) K.audio.sfx('thunder', 0.6);
  }
  if (c.t >= c.dur) {
    if (h && h.quickT > 50) h.quickT = 0.3;
    G.cine = null;
    if (G.pendingWin && G.pendingLose) { G.pendingLose = null; G.pendingWin += ' (The darkness came with it. All of it.)'; }
    if (G.pendingLose) { const r = G.pendingLose; G.pendingLose = null; loseMission(r); }
  }
};

// ===================================================== abilities =====
K.cast = function (u, abId, tx, ty, targetEnt) {
  const hero = K.HEROES[u.hero]; if (!hero) return 'no';
  const ab = hero.abilities.find((a) => a.id === abId);
  if (!ab) return 'no';
  if (u.level < ab.lvl) return 'Reach level ' + ab.lvl + ' first.';
  if (u.downed || u.quickT > 0 || u.stunT > 0) return 'Not now.';
  if ((u.abil[abId] || 0) > 0) return 'Not ready yet.';
  let cost = ab.cost || 0;
  if (abId === 'mead' && (holyAt(u.x, u.y) || G.perks.mead)) cost = 0;
  if (cost > G.res.qe) return 'Not enough Quickening.';
  const cd = ab.cd * (1 - (u.cdr || 0));
  switch (abId) {
    case 'lunge': {
      const t = targetEnt;
      if (!t || !targetable(t) || !hostile(u, t) || t.kind !== 'unit') return 'Pick an enemy.';
      if (Math.hypot(t.x - u.x, t.y - u.y) > ab.range * TILE) return 'Too far.';
      if (holyAt(t.x, t.y) || holyAt(u.x, u.y)) return 'Holy Ground.';
      const a = Math.atan2(t.y - u.y, t.x - u.x);
      const nx = t.x - Math.cos(a) * (t.radius + u.radius + 2), ny = t.y - Math.sin(a) * (t.radius + u.radius + 2);
      FX.bolt(u.x, u.y - 12, nx, ny - 12, { w: 4, life: 0.3, branches: 3 });
      if (!blockedAt(tileOf(nx), tileOf(ny))) { u.x = nx; u.y = ny; }
      u.face = t.x > u.x ? 1 : -1;
      dealDamage(u, t, u.dmg * 2.2 * heroDmgMul(u) * (t.boss ? 0.45 : 1), { pierce: true });
      if (t.alive && !t.downed && !t.boss) t.stunT = Math.max(t.stunT, 0.6);
      u.atkAnim = 0.3; u.cdT = u.cd;
      K.audio.sfx('ability'); K.audio.sfx('clash');
      setOrder(u, { t: 'attack', id: t.id });
      break;
    }
    case 'burst': {
      FX.ring(u.x, u.y, { r1: 2.8 * TILE, col: '#bfe8ff', w: 5, life: 0.45 });
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; FX.bolt(u.x, u.y - 10, u.x + Math.cos(a) * 80, u.y + Math.sin(a) * 60, { life: 0.25 }); }
      FX.flash(0.25); FX.shake(5); K.audio.sfx('ability');
      unitsNear(u.x, u.y, 2.8 * TILE, (e) => {
        if (!hostile(u, e) || !targetable(e)) return;
        dealDamage(u, e, (35 + 10 * u.level) * heroDmgMul(u) * (e.boss ? 0.45 : 1), { pierce: true });
        if (e.alive && !e.downed) {
          e.stunT = Math.max(e.stunT, 0.7);
          const a = Math.atan2(e.y - u.y, e.x - u.x), kx = e.x + Math.cos(a) * 26, ky = e.y + Math.sin(a) * 26;
          if (!blockedAt(tileOf(kx), tileOf(ky))) { e.x = kx; e.y = ky; }
        }
      });
      break;
    }
    case 'oath': u.buffs.oath = 8; FX.ring(u.x, u.y, { r1: 40, col: '#ffe080' }); K.audio.sfx('ability'); FX.text(u.x, u.y - 46, 'Oath sworn', '#ffe080'); break;
    case 'shades': {
      u.buffs.shades = 6; K.audio.sfx('ability');
      FX.ring(u.x, u.y, { r1: 3.5 * TILE, col: '#e0e0e0', w: 2 });
      FX.text(u.x, u.y - 46, 'Shades on.', '#e8e8e8');
      unitsNear(u.x, u.y, 3.5 * TILE, (e) => { if (hostile(u, e) && targetable(e) && !e.boss) { e.taunt = { id: u.id, t: 3 }; } });
      break;
    }
    case 'sprint': u.buffs.sprint = 4; u.buffs.stunHit = 1; K.audio.sfx('ability'); FX.parts(u.x, u.y, 10, { col: '#ffffff', speed: 60, life: 0.4 }); break;
    case 'badhand': {
      if (tx === undefined) return 'Pick a spot.';
      if (Math.hypot(tx - u.x, ty - u.y) > ab.range * TILE) return 'Too far.';
      K.audio.sfx('shuffle');
      for (let i = 0; i < 18; i++) FX.parts(u.x, u.y - 14, 1, { col: ['#ffffff', '#f0f0f0', '#b3242b'], speed: 0, life: 0.5, grav: 0 });
      G.cardStorms = G.cardStorms || [];
      // the deck lands 0.35 s later on the game clock (it used a wall-clock timer, so it hit during a pause)
      G.cardStorms.push({ x: tx, y: ty, sx: u.x, sy: u.y - 14, t: 0, src: u.id, land: (tx2, ty2) => {
        FX.ring(tx2, ty2, { r1: 2.2 * TILE, col: '#ffffff', w: 3 });
        unitsNear(tx2, ty2, 2.2 * TILE, (e) => { if (hostile(u, e) && targetable(e)) { dealDamage(u, e, (60 + 10 * u.level) * heroDmgMul(u) * (e.boss ? 0.45 : 1), { pierce: true }); e.buffs.slow = 3; } });
        K.audio.sfx('card');
      } });
      break;
    }
    case 'mead': {
      K.audio.sfx('mead');
      FX.ring(u.x, u.y, { r1: 3 * TILE, col: '#ffd060', w: 3 });
      unitsNear(u.x, u.y, 3 * TILE, (e) => {
        if (e.owner !== u.owner || !e.alive || e.downed || e.npc) return;
        e.hp = Math.min(e.maxHp, e.hp + 50 + 8 * u.level); e.buffs.mead = 10;
        FX.parts(e.x, e.y - 20, 4, { col: '#ffd060', speed: 30, life: 0.6, grav: -20 });
      });
      FX.text(u.x, u.y - 46, cost ? 'Round of Mead' : 'On the house!', '#ffd060');
      break;
    }
    case 'confess': {
      if (!holyAt(u.x, u.y)) return 'Confession needs Holy Ground.';
      const other = K.HERO_ORDER.map((k) => G.heroes[k]).find((h) => h && h !== u && h.alive && !h.downed && Math.hypot(h.x - u.x, h.y - u.y) < 3.2 * TILE);
      if (!other) return 'Bring another hero beside him first.';
      if (G.dark <= 0) return 'Nothing to confess. Suspicious.';
      u.channel = { t: 'confess', time: 0, need: 5, other: other.id };
      other.order = { t: 'idle' }; other.path = null;
      K.audio.sfx('holy');
      say('darichris', 'Darichris', K.pick(['Go on. I have heard worse.', 'Take your time. The mead is not going anywhere.', 'Two-on-one, was it? Mm.']), 4);
      break;
    }
    case 'sanctuary': {
      if (tx === undefined) return 'Pick a spot.';
      if (Math.hypot(tx - u.x, ty - u.y) > ab.range * TILE) return 'Too far.';
      G.sanctuaries.push({ x: tx, y: ty, r: 2.5 * TILE, t: 7, max: 7 });
      FX.ring(tx, ty, { r1: 2.5 * TILE, col: '#ffe9a0', w: 4, life: 0.8 });
      K.audio.sfx('holy');
      break;
    }
  }
  G.res.qe -= cost;
  u.abil[abId] = cd;
  return null;
};
function heroDmgMul(u) {
  let m = 1;
  if (u.hero && u.owner === 0) m *= 1 + G.dark * 0.005;
  if (u.buffs.oath > 0) m *= 1.2;
  return m;
}

// ===================================================== attack =====
function canHit(u, t) { return !holyAt(t.x, t.y) && !holyAt(u.x, u.y); }

function performAttack(u, t) {
  let cd = u.cd;
  if (u.buffs.mead > 0) cd *= 0.8;
  if (u.buffs.rage > 0) cd *= 0.75;
  u.cdT = cd * (0.95 + Math.random() * 0.1);
  u.atkAnim = 0.28;
  u.face = t.x >= u.x ? 1 : -1;
  let dmg = u.dmg * heroDmgMul(u);
  if (u.buffs.piped > 0) dmg *= 1.2;
  if (u.ranged) {
    G.projectiles.push({ x: u.x + u.face * 10, y: u.y - 14, sx: u.x, sy: u.y - 14, tid: t.id, src: u.id, owner: u.owner, dmg, kind: u.proj || 'arrow', speed: u.proj === 'ball' ? 520 : u.proj === 'flash' ? 900 : u.proj === 'grenade' ? 260 : 360, stun: u.stun || 0, age: 0, splash: u.def && u.def.splash, ricochet: u.def && u.def.ricochet });
    const snd = { arrow: 'arrow', ball: 'ball', paint: 'paint', flash: 'flash', zap: 'zap', balloon: 'balloon', bottle: 'balloon', knife: 'arrow' }[u.proj] || 'arrow';
    K.audio.sfx(snd, K.audio.at(u.x, u.y) * 0.8);
    if (u.proj === 'ball') FX.parts(u.x + u.face * 18, u.y - 14, 8, { col: ['#e8e8e8', '#ffd080', '#888'], speed: 40, life: 0.6, grav: -10 });
    return;
  }
  if (u.buffs.stunHit) { dmg *= 1.5; t.stunT = Math.max(t.stunT || 0, 1.5); u.buffs.stunHit = 0; FX.text(t.x, t.y - 34, 'Stunned', '#fff'); }
  // a visible swing: an arc from the attacker toward whoever it is hitting
  u.swing = { a: Math.atan2((t.kind === 'building' ? t.y : t.y - 14) - (u.y - 14), t.x - u.x), t: 0, dur: 0.24, tid: t.id };
  dealDamage(u, t, dmg);
  if (t.kind === 'unit') {
    const a = u.swing.a;
    FX.parts(t.x - Math.cos(a) * 6, t.y - 16 - Math.sin(a) * 4, 5, { dir: a, spread: 1.4, col: u.owner === 0 ? ['#ffffff', '#ffe9a0', '#bfe8ff'] : ['#ffffff', '#ff9a8a', '#ff5a4a'], speed: 110, life: 0.22, glow: true, grav: 0 });
  }
  if (u.def && u.def.cleave) {
    unitsNear(t.x, t.y, 1.4 * TILE, (e) => { if (e !== t && hostile(u, e) && targetable(e)) dealDamage(u, e, dmg * 0.5); });
  }
  const metal = !(t.kind === 'building');
  K.audio.sfx(metal && (u.immortal || t.immortal) ? 'clash' : 'hit', K.audio.at(u.x, u.y));
  if (metal && (u.immortal || t.immortal)) FX.parts((u.x + t.x) / 2, (u.y + t.y) / 2 - 16, 4, { col: ['#fff', '#ffe9a0', '#bfe8ff'], speed: 90, life: 0.25, glow: true });
}

function updateProjectiles(dt) {
  for (const p of G.projectiles) {
    p.age += dt;
    const t = G.byId.get(p.tid);
    if (!t || !t.alive || (t.kind === 'unit' && t.downed)) { p.dead = true; continue; }
    const tx = t.x, ty = t.kind === 'building' ? t.y : t.y - 12;
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    const step = p.speed * dt;
    if (d <= step + 4) {
      p.dead = true;
      const src = G.byId.get(p.src) || { id: p.src, owner: p.owner, kind: 'proj', x: p.x, y: p.y };
      const dealt = dealDamage(src.alive ? src : { id: p.src, owner: p.owner, kind: 'proj', x: p.x, y: p.y }, t, p.dmg);
      if (dealt && p.stun && Math.random() < p.stun && t.kind === 'unit' && t.alive && !t.boss) { t.stunT = Math.max(t.stunT, 0.8); FX.text(t.x, t.y - 34, 'Flash!', '#ffffff'); }
      const srcU = { id: p.src, owner: p.owner, kind: 'proj' };
      if (p.splash) {
        unitsNear(t.x, t.y, p.splash * TILE, (e) => { if (e !== t && hostile(srcU, e) && targetable(e)) dealDamage(srcU, e, p.dmg * 0.6); });
        FX.ring(t.x, t.y - 6, { r1: p.splash * TILE, col: '#ffb060', w: 3, life: 0.35 });
        FX.parts(t.x, t.y - 8, 16, { col: ['#888', '#aaa', '#ffb060'], speed: 70, life: 0.9, grav: -15, size: 4 });
        K.audio.sfx('ball', K.audio.at(t.x, t.y) * 0.7);
      }
      if (p.ricochet && !p.bounced) {
        let nx = null, nd = 2.6 * TILE;
        unitsNear(t.x, t.y, 2.6 * TILE, (e) => { if (e !== t && hostile(srcU, e) && targetable(e)) { const dd = Math.hypot(e.x - t.x, e.y - t.y); if (dd < nd) { nd = dd; nx = e; } } });
        if (nx) G.projectiles.push({ x: t.x, y: t.y - 12, tid: nx.id, src: p.src, owner: p.owner, dmg: p.dmg * p.ricochet, kind: p.kind, speed: p.speed, age: 0, bounced: true });
      }
      const col = { paint: p.owner === 0 ? '#50d0ff' : '#ff5050', balloon: '#80c8ff', bottle: '#a0e0a0', flash: '#ffffff', zap: '#7fe6ff', bolt: '#ffe9a0', frisbee: '#ffffff' }[p.kind] || '#d8c8a8';
      FX.parts(p.x, p.y, 5, { col, speed: 50, life: 0.3 });
    } else {
      p.x += dx / d * step; p.y += dy / d * step; p.ang = Math.atan2(dy, dx);
    }
    if (p.age > 4) p.dead = true;
  }
  G.projectiles = G.projectiles.filter((p) => !p.dead);
}

// ===================================================== unit AI =====
function validTarget(u, t) { return t && t.alive && targetable(t) && hostile(u, t); }

function holyBark(x, y) { if (!G.holyBarkT || G.holyBarkT < G.time) { G.holyBarkT = G.time + 5; FX.text(x, y - 40, 'Holy Ground', '#ffe9a0'); } }
// a unit standing on Holy Ground that wants a fight outside it steps off first
function stepOffHoly(u, t, dt) {
  if (!u.offHolyT || u.offHolyT < G.time || !u.path || !u.path.length) {
    u.offHolyT = G.time + 1.5;
    const tx0 = tileOf(u.x), ty0 = tileOf(u.y);
    let best = null, bd = 1e9;
    for (let r = 1; r <= 6 && !best; r++) for (let y = ty0 - r; y <= ty0 + r; y++) for (let x = tx0 - r; x <= tx0 + r; x++) {
      if (blockedAt(x, y) || isHolyTile(x, y)) continue;
      const wx = (x + 0.5) * TILE, wy = (y + 0.5) * TILE;
      if (holyAt(wx, wy)) continue;
      const d = Math.hypot(wx - u.x, wy - u.y) + (t ? Math.hypot(wx - t.x, wy - t.y) * 0.7 : 0);
      if (d < bd) { bd = d; best = [wx, wy]; }
    }
    if (best) pathTo(u, best[0], best[1]);
  }
  moveAlong(u, dt);
}
K.stepOffHoly = stepOffHoly;
function fight(u, t, dt) {
  if (u.noAttack) { // pipers and medics keep close but never swing
    if (Math.hypot(t.x - u.x, t.y - u.y) > 2.6 * TILE) {
      u.repathT -= dt;
      if (!u.path || !u.path.length || u.repathT <= 0) { pathTo(u, t.x, t.y); u.repathT = 0.6; }
      moveAlong(u, dt);
    } else u.path = null;
    return 'support';
  }
  const d = edgeDist(u, t);
  if (d <= u.range + 2) {
    u.path = null; u.face = t.x >= u.x ? 1 : -1;
    if (!canHit(u, t)) {
      holyBark(u.x, u.y);
      if (holyAt(u.x, u.y) && !holyAt(t.x, t.y)) { stepOffHoly(u, t, dt); return 'chase'; }
      return 'holy';
    }
    if (u.cdT <= 0) performAttack(u, t);
    return 'hit';
  }
  if (u.order.t === 'hold') return 'out';
  u.repathT -= dt;
  if (!u.path || !u.path.length || u.repathT <= 0) {
    pathTo(u, t.x, t.y, t.kind === 'building' ? t : null);
    u.repathT = 0.45 + Math.random() * 0.3;
  }
  moveAlong(u, dt);
  return 'chase';
}

// would taking this head now be a Dark Quickening (anyone else drew blood in the last 12 s)?
function wouldBeDark(u, t) {
  if (t.forceDark) return true;
  for (const [id, tm] of t.damagers) if (id !== u.id && G.time - tm <= 12) return true;
  return false;
}
K.wouldBeDark = wouldBeDark;
function nearestDownedEnemy(u, r) {
  let best = null, bd = r;
  for (const e of G.ents) {
    if (e.kind !== 'unit' || !e.alive || !e.downed || !hostile(u, e)) continue;
    if (e.boss) continue; // a legend's head is taken on purpose, by the player
    // a head that would come dark is always the player's call: say so once, never take it for them
    if (u.owner === 0 && wouldBeDark(u, e)) {
      if (!e.darkPrompted) { e.darkPrompted = true; alert('A fallen ' + e.name + ': taking his head now would be a Dark Quickening. Your call (right-click him with a hero).', e.x, e.y, 0); }
      continue;
    }
    if (holyAt(e.x, e.y)) continue;
    const d = Math.hypot(e.x - u.x, e.y - u.y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function updateUnit(u, dt) {
  u.moving = false;
  if (u.ttl !== undefined) {
    u.ttl -= dt;
    if (u.ttl <= 0) { FX.parts(u.x, u.y - 12, 16, { col: ['#fff', '#bfe8ff'], speed: 80, life: 0.5, glow: true }); FX.text(u.x, u.y - 40, 'Exit, stage left.', '#ddd'); removeEnt(u); recountPop(); return; }
  }
  if (u.invulnT > 0) u.invulnT -= dt;
  if (u.downed) {
    // a fallen boss's clock stops while one of your heroes is also down, so the head is still there when he is up
    const heroDown = u.boss && u.owner === 1 && K.HERO_ORDER.some((k) => G.heroes[k] && G.heroes[k].alive && G.heroes[k].downed);
    if (!heroDown) u.downT -= dt;
    if (u.downT <= 0) {
      u.downed = false; u.hp = u.maxHp * (u.hero ? 0.4 : 0.5); u.stunT = 0.6; u.damagers.clear();
      if (u.hero && u.owner === 0) {
        u.invulnT = 2; u.stunT = 0;
        unitsNear(u.x, u.y, 2 * TILE, (e) => {
          if (!hostile(u, e) || !targetable(e) || e.boss) return;
          const a = Math.atan2(e.y - u.y, e.x - u.x), kx = e.x + Math.cos(a) * 34, ky = e.y + Math.sin(a) * 34;
          if (!blockedAt(tileOf(kx), tileOf(ky))) { e.x = kx; e.y = ky; }
          e.stunT = Math.max(e.stunT, 0.6);
        });
      }
      K.audio.sfx('revive', K.audio.at(u.x, u.y));
      FX.ring(u.x, u.y, { r1: 40, col: '#bfe8ff' }); FX.text(u.x, u.y - 40, u.owner === 0 ? 'Back up.' : 'He gets up again!', u.owner === 0 ? '#bfe8ff' : '#ff9a9a');
      emit('revived', { ent: u });
    }
    return;
  }
  if (u.quickT > 0) { u.quickT -= dt; return; }
  u.cdT -= dt; u.atkAnim -= dt; u.anim += dt; if (u.hitT) u.hitT -= dt;
  if (u.swing) { u.swing.t += dt; if (u.swing.t > u.swing.dur) u.swing = null; }
  for (const k in u.abil) if (u.abil[k] > 0) u.abil[k] -= dt;
  for (const k in u.buffs) if (k !== 'stunHit' && u.buffs[k] > 0) u.buffs[k] -= dt;
  if (u.taunt) { u.taunt.t -= dt; if (u.taunt.t <= 0) u.taunt = null; }
  if (u.calmT > 0) u.calmT -= dt;
  // regeneration: heroes only recover out of a fight (unless a charm says otherwise)
  let regen = u.regen || 0;
  if (u.hero) {
    const inFight = G.time - (u.lastDmgT === undefined ? -99 : u.lastDmgT) < 5;
    if (G.dark >= 50) regen = u.combatRegen || 0;
    else if (inFight) regen = regen * 0.35 + (u.combatRegen || 0) * 0.65;
  }
  if (u.boss && u.owner === 1 && G.time - (u.lastDmgT === undefined ? -99 : u.lastDmgT) > 4) regen += u.maxHp * 0.015; // back off and he heals
  if (holyAt(u.x, u.y)) regen += 2.5;
  if (u.owner === 0) {
    const dc = G.heroes.darichris;
    if (dc && dc.alive && !dc.downed && dc !== u && holyAt(dc.x, dc.y) && Math.hypot(dc.x - u.x, dc.y - u.y) < 3 * TILE) regen += 6;
  }
  if (regen > 0 && u.hp < u.maxHp && !u.npc) u.hp = Math.min(u.maxHp, u.hp + regen * dt);
  if (u.stunT > 0) { u.stunT -= dt; return; }
  if (u.npc) { u.anim += 0; return; }
  if (u.channel) { updateChannel(u, dt); return; }
  // era specialists
  const D = u.def || {};
  if (D.aura && u.owner === 0) {
    u.auraT = (u.auraT || 0) - dt;
    if (u.auraT <= 0) {
      u.auraT = 0.5;
      unitsNear(u.x, u.y, 3 * TILE, (e) => { if (e.owner === u.owner && e !== u && !e.npc && !e.downed) e.buffs.piped = 0.8; });
      if (Math.random() < 0.35) FX.text(u.x + (Math.random() - 0.5) * 20, u.y - 46, '♪', '#ffe9a0', { life: 0.9, vy: -30 });
    }
  }
  if (D.heal) {
    u.healT = (u.healT || 0) - dt;
    if (u.healT <= 0) {
      u.healT = 1.1;
      let best = null, bk = 0.98;
      unitsNear(u.x, u.y, 3.5 * TILE, (e) => { if (e.owner === u.owner && !e.npc && !e.downed && e.alive) { const k = e.hp / e.maxHp; if (k < bk) { bk = k; best = e; } } });
      if (best) { best.hp = Math.min(best.maxHp, best.hp + D.heal); FX.text(best.x, best.y - 44, '+' + D.heal, '#8fe0a0', { life: 0.9 }); FX.parts(best.x, best.y - 20, 4, { col: '#ffffff', speed: 20, life: 0.5, grav: -20 }); u.face = best.x >= u.x ? 1 : -1; u.atkAnim = 0.25; }
    }
  }
  if (D.shout) {
    u.shoutT = (u.shoutT === undefined ? 2 : u.shoutT) - dt;
    if (u.shoutT <= 0) {
      let any = false;
      unitsNear(u.x, u.y, 2.2 * TILE, (e) => { if (hostile(u, e) && targetable(e) && !holyAt(e.x, e.y)) { any = true; e.stunT = Math.max(e.stunT, e.boss ? 0.5 : 1.2); } });
      if (any) { u.shoutT = D.shout; FX.text(u.x, u.y - 50, 'Next question!', '#ffe080', { big: true }); FX.ring(u.x, u.y, { r1: 2.2 * TILE, col: '#ffe080', w: 3 }); K.audio.sfx('alert', K.audio.at(u.x, u.y) * 0.5); }
      else u.shoutT = 0.5;
    }
  }
  // the ground will not have them: enemies idling on Holy Ground are walked off it
  if (u.owner === 1 && (u.order.t === 'idle' || u.order.t === 'attack') && isHolyTile(tileOf(u.x), tileOf(u.y))) {
    u.holyT = (u.holyT || 0) + dt;
    if (u.holyT > 1.2) { stepOffHoly(u, null, dt); if (!isHolyTile(tileOf(u.x), tileOf(u.y))) u.holyT = 0; return; }
  } else u.holyT = 0;
  if (u.seizedT > 0) {
    u.seizedT -= dt;
    if (u.seizedT <= 0) { FX.text(u.x, u.y - 40, 'Back in control.', '#bfe8ff'); u.order = { t: 'idle' }; return; }
    u.scanT -= dt;
    if (!u.sub || !validTarget(u, G.byId.get(u.sub)) || u.scanT <= 0) { u.scanT = 0.5; const t = acquire(u, 7 * TILE); u.sub = t ? t.id : null; }
    const t = G.byId.get(u.sub);
    if (t) fight(u, t, dt);
    return;
  }
  if (u.taunt) {
    const t = G.byId.get(u.taunt.id);
    if (validTarget(u, t)) { fight(u, t, dt); return; }
  }
  const o = u.order;
  u.scanT -= dt;
  switch (o.t) {
    case 'idle': case 'hold': {
      if (u.canBehead && u.owner === 0 && u.scanT <= 0) {
        const dn = nearestDownedEnemy(u, (u.hero ? 4 : 3) * TILE);
        if (dn) { setOrder(u, { t: 'behead', id: dn.id, auto: true }); break; }
      }
      if (u.owner === 1 && u.canBehead && u.scanT <= 0) {
        const h = downedHeroNear(u, 12 * TILE);
        if (h) { setOrder(u, { t: 'behead', id: h.id }); break; }
      }
      if (u.sub) {
        const t = G.byId.get(u.sub);
        if (!validTarget(u, t)) u.sub = null;
        else {
          const leash = u.guard ? u.guard.leash : (u.owner === 0 ? 8 * TILE : 10 * TILE);
          const home = u.guard || u.home;
          if (o.t !== 'hold' && home && Math.hypot(u.x - home.x, u.y - home.y) > leash) {
            u.sub = null; u.returning = 2.5; pathTo(u, home.x, home.y);
          } else { const r = fight(u, t, dt); if (r === 'out' || r === 'holy') u.sub = null; break; }
        }
      }
      if (u.returning > 0) { u.returning -= dt; if (moveAlong(u, dt)) u.returning = 0; break; }
      if (u.scanT <= 0 && !u.worker) {
        u.scanT = 0.25 + Math.random() * 0.15;
        const range = (o.t === 'hold' || u.calmT > 0) ? u.range + u.radius + 14 : u.sight * TILE * 0.75;
        const t = acquire(u, range);
        if (t) u.sub = t.id;
      }
      if (u.worker && u.scanT <= 0 && u.owner === 0) {
        u.scanT = 0.5;
        // workers defend themselves only when hit
        if (u.lastHitBy) { const t = G.byId.get(u.lastHitBy); if (validTarget(u, t) && Math.hypot(t.x - u.x, t.y - u.y) < 3 * TILE) u.sub = t.id; u.lastHitBy = null; }
      }
      if (!u.sub && u.path && u.path.length) moveAlong(u, dt);
      break;
    }
    case 'move': {
      if (moveAlong(u, dt)) { u.order = { t: 'idle' }; u.home = { x: u.x, y: u.y }; if (u.owner === 0) u.calmT = 3; }
      checkStuck(u, dt);
      break;
    }
    case 'amove': {
      if (u.sub) {
        const t = G.byId.get(u.sub);
        if (validTarget(u, t)) { fight(u, t, dt); break; }
        u.sub = null; pathTo(u, o.x, o.y);
      }
      if (u.canBehead && u.scanT <= 0 && u.owner === 0) {
        const dn = nearestDownedEnemy(u, 4 * TILE);
        if (dn) { u.resume = { t: 'amove', x: o.x, y: o.y }; setOrder(u, { t: 'behead', id: dn.id, auto: true }); break; }
      }
      if (u.owner === 1 && u.canBehead && u.scanT <= 0) {
        const h = downedHeroNear(u, 12 * TILE);
        if (h) { setOrder(u, { t: 'behead', id: h.id }); break; }
      }
      if (u.scanT <= 0) {
        u.scanT = 0.25 + Math.random() * 0.15;
        const t = acquire(u, u.sight * TILE * 0.85);
        if (t) { u.sub = t.id; break; }
      }
      if (moveAlong(u, dt)) {
        if (u.owner === 1 && o.seek) { // keep pushing towards the player
          const tgt = seekPlayer(u);
          if (tgt) { o.x = tgt.x; o.y = tgt.y; pathTo(u, o.x, o.y); } else u.order = { t: 'idle' };
        } else { u.order = { t: 'idle' }; u.home = { x: u.x, y: u.y }; }
      }
      checkStuck(u, dt);
      break;
    }
    case 'attack': {
      const t = G.byId.get(o.id);
      if (!validTarget(u, t)) {
        if (t && t.alive && t.downed && u.canBehead && u.owner === 0 && hostile(u, t) && !t.boss && !wouldBeDark(u, t)) { setOrder(u, { t: 'behead', id: t.id, auto: true }); break; }
        u.order = u.resume || { t: 'idle' }; u.resume = null; if (u.order.t === 'amove') pathTo(u, u.order.x, u.order.y); else u.home = { x: u.x, y: u.y };
        break;
      }
      fight(u, t, dt);
      break;
    }
    case 'behead': {
      const t = G.byId.get(o.id);
      if (!t || !t.alive || !t.downed) { u.order = u.resume || { t: 'idle' }; u.resume = null; if (u.order.t === 'amove') pathTo(u, u.order.x, u.order.y); break; }
      const d = Math.hypot(t.x - u.x, t.y - u.y);
      if (d < 26) {
        u.path = null;
        if (holyAt(t.x, t.y) || holyAt(u.x, u.y)) { if (!u.holyBarkT || u.holyBarkT < G.time) { u.holyBarkT = G.time + 4; FX.text(u.x, u.y - 40, 'Not on Holy Ground.', '#ffe9a0'); } if (u.owner === 1) u.order = { t: 'idle' }; break; }
        u.face = t.x >= u.x ? 1 : -1;
        u.channel = { t: 'behead', id: t.id, time: 0, need: u.owner === 0 ? 1.0 : (u.boss ? 3.5 : 5) };
        if (u.owner === 1) FX.text(t.x, t.y - 30, 'Someone is taking his head!', '#ff6a6a');
      } else {
        u.repathT -= dt;
        if (!u.path || !u.path.length || u.repathT <= 0) { pathTo(u, t.x, t.y); u.repathT = 0.6; }
        moveAlong(u, dt);
      }
      break;
    }
    case 'gather': updateGather(u, dt); break;
    case 'build': {
      const b = G.byId.get(o.id);
      if (!b || !b.alive || b.done) { u.order = { t: 'idle' }; break; }
      if (edgeDist(u, b) <= 14) {
        u.path = null; u.face = b.x > u.x ? 1 : -1;
        u.building = b.id;
        if (u.cdT <= 0) { u.cdT = 0.5; u.atkAnim = 0.25; if (Math.random() < 0.4) K.audio.sfx('build', K.audio.at(u.x, u.y) * 0.4); }
      } else {
        u.building = null;
        if (!u.path || !u.path.length) pathTo(u, b.x, b.y, b);
        if (moveAlong(u, dt) && edgeDist(u, b) > 14) pathTo(u, b.x, b.y, b);
        checkStuck(u, dt);
      }
      break;
    }
    case 'question': {
      const t = G.byId.get(o.id);
      if (!t || !t.alive) { u.order = { t: 'idle' }; break; }
      if (Math.hypot(t.x - u.x, t.y - u.y) < 40) {
        u.path = null; u.face = t.x >= u.x ? 1 : -1;
        u.channel = { t: 'question', id: t.id, time: 0, need: 2.5 };
        K.audio.sfx('question');
      } else {
        if (!u.path || !u.path.length) pathTo(u, t.x, t.y);
        moveAlong(u, dt);
        checkStuck(u, dt);
      }
      break;
    }
  }
}

function downedHeroNear(u, r) {
  if (G.storyMode) return null;
  for (const k of K.HERO_ORDER) {
    const h = G.heroes[k];
    if (h && h.alive && h.downed && (h.downMax - h.downT) > 5 && !holyAt(h.x, h.y) && Math.hypot(h.x - u.x, h.y - u.y) < r) {
      // one would-be headsman at a time, and never while someone stands guard over him
      const taken = G.ents.some((e) => e !== u && e.alive && e.owner === u.owner && e.order && e.order.t === 'behead' && e.order.id === h.id);
      let guarded = false;
      unitsNear(h.x, h.y, 3.5 * TILE, (e) => { if (e !== h && e.alive && e.owner === h.owner && !e.downed && !e.npc) guarded = true; });
      if (!taken && !guarded) return h;
    }
  }
  return null;
}

function seekPlayer(u) {
  let best = null, bd = 1e9;
  for (const e of G.ents) {
    if (!e.alive || e.owner !== 0 || e.npc) continue;
    if (e.kind !== 'building' && e.kind !== 'unit') continue;
    if (e.kind === 'unit' && e.downed) continue;
    const d = Math.hypot(e.x - u.x, e.y - u.y) + (e.kind === 'unit' ? 200 : 0);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function checkStuck(u, dt) {
  if (!u.path || !u.path.length) return;
  u.stuckT += dt;
  if (u.stuckT > 1.2) {
    const moved = Math.hypot(u.x - u.lastPos.x, u.y - u.lastPos.y);
    if (moved < 8) {
      const last = u.path[u.path.length - 1];
      if (u.order.t === 'move' && Math.hypot(last.x - u.x, last.y - u.y) < 40) { u.order = { t: 'idle' }; u.path = null; }
      else if (last) pathTo(u, last.x, last.y);
    }
    u.stuckT = 0; u.lastPos = { x: u.x, y: u.y };
  }
}

function updateChannel(u, dt) {
  const c = u.channel;
  if (c.t === 'behead') {
    const t = G.byId.get(c.id);
    if (u.owner === 1 && t && t.hero) {
      let guarded = false;
      unitsNear(t.x, t.y, 3.5 * TILE, (e) => { if (e !== t && e.alive && e.owner === t.owner && !e.downed && !e.npc) guarded = true; });
      if (guarded) { u.channel = null; u.order = { t: 'idle' }; FX.text(t.x, t.y - 40, 'Guarded!', '#bfe8ff'); return; }
    }
    if (!t || !t.alive || !t.downed || Math.hypot(t.x - u.x, t.y - u.y) > 34 || holyAt(t.x, t.y)) { u.channel = null; u.order = { t: 'idle' }; return; }
    c.time += dt;
    if (c.time >= c.need && u.owner === 1 && t.hero && G.mission.mercy && !G.mercyUsed && !G.cine) {
      // the first battle forgives one mistake: the blow misses, he is back up, and the game says why
      G.mercyUsed = true; u.channel = null; u.order = { t: 'idle' }; u.stunT = 2;
      t.downT = 0.05; t.damagers.clear();
      FX.ring(t.x, t.y, { r1: 70, col: '#ffe9a0', w: 4, life: 0.8 }); FX.text(t.x, t.y - 50, 'The axe misses!', '#ffe9a0', { big: true, life: 2.5 });
      K.audio.sfx('clash');
      say(null, 'Watcher’s note', 'That was nearly the end: lose a hero’s head and the battle is lost. Nobody gets that lucky twice. Keep a fighter beside a fallen hero, and do not take him into a camp alone.', 9);
      return;
    }
    if (c.time >= c.need) { u.channel = null; behead(u, t); if (u.resume && u.owner === 0) { const r = u.resume; u.resume = null; if (u.quickT <= 0) setOrder(u, r); } }
  } else if (c.t === 'confess') {
    const other = G.byId.get(c.other);
    if (!holyAt(u.x, u.y) || !other || !other.alive || other.downed || Math.hypot(other.x - u.x, other.y - u.y) > 4 * TILE) { u.channel = null; FX.text(u.x, u.y - 40, 'Confession interrupted.', '#ffd060'); return; }
    c.time += dt;
    if (Math.random() < dt * 6) FX.parts(u.x + (Math.random() - 0.5) * 60, u.y - 10, 1, { col: '#ffe9a0', speed: 10, life: 1, grav: -30, glow: true });
    if (c.time >= c.need) {
      u.channel = null;
      const before = G.dark; G.dark = Math.max(0, G.dark - 20);
      FX.ring(u.x, u.y, { r1: 70, col: '#ffe9a0', life: 0.9, w: 4 }); K.audio.sfx('holy');
      FX.text(u.x, u.y - 50, '-' + Math.round(before - G.dark) + ' Dark Quickening', '#ffe9a0', { big: true, life: 2.5 });
      emit('confessed', {});
    }
  } else if (c.t === 'question') {
    const t = G.byId.get(c.id);
    if (!t || !t.alive || Math.hypot(t.x - u.x, t.y - u.y) > 48) { u.channel = null; u.order = { t: 'idle' }; return; }
    c.time += dt;
    if (c.time >= c.need) { u.channel = null; u.order = { t: 'idle' }; emit('questioned', { npc: t, by: u }); }
  }
}

function updateGather(u, dt) {
  const o = u.order;
  let s = G.byId.get(o.id);
  if (o.phase !== 'back' && (!s || !s.alive || s.amount <= 0)) {
    s = nearestStone(u, 12 * TILE);
    if (!s) { if (u.carry > 0) o.phase = 'back'; else { u.order = { t: 'idle' }; return; } }
    else { o.id = s.id; u.path = null; }
  }
  if (o.phase === 'go') {
    if (edgeDist(u, s) <= 15) { o.phase = 'mine'; o.timer = (u.def && u.def.gather) || 1.9; u.path = null; u.face = s.x > u.x ? 1 : -1; return; }
    if (!u.path || !u.path.length) pathTo(u, s.x, s.y, s);
    if (moveAlong(u, dt) && edgeDist(u, s) > 15) pathTo(u, s.x, s.y, s);
    checkStuck(u, dt);
  } else if (o.phase === 'mine') {
    o.timer -= dt;
    if (u.cdT <= 0) { u.cdT = 0.55; u.atkAnim = 0.25; if (Math.random() < 0.5) FX.parts(s.x, s.y - 18, 2, { col: ['#7fe6ff', '#ffffff'], speed: 40, life: 0.4, glow: true }); }
    if (o.timer <= 0) {
      const take = Math.min(carryCap(u), s.amount);
      s.amount -= take; u.carry = take;
      if (s.amount <= 0) { removeEnt(s); FX.parts(s.x, s.y - 12, 18, { col: ['#888', '#7fe6ff'], speed: 70, life: 0.7 }); }
      o.phase = 'back'; u.path = null;
    }
  } else if (o.phase === 'back') {
    const hq = nearestDrop(u);
    if (!hq) { u.order = { t: 'idle' }; return; }
    if (edgeDist(u, hq) <= 15) {
      G.res.qe += u.carry; G.stats.qeGathered += u.carry;
      if (u.carry > 0 && K.audio.at(u.x, u.y) > 0.3) K.audio.sfx('coin', 0.5);
      if (u.carry > 0) FX.text(hq.x, hq.y - 40, '+' + u.carry, '#7fe6ff', { life: 1 });
      emit('deposit', { amount: u.carry });
      u.carry = 0; o.phase = 'go'; u.path = null;
      return;
    }
    if (!u.path || !u.path.length) pathTo(u, hq.x, hq.y, hq);
    if (moveAlong(u, dt) && edgeDist(u, hq) > 15) pathTo(u, hq.x, hq.y, hq);
    checkStuck(u, dt);
  }
}
function nearestStone(u, r) {
  let best = null, bd = r || 1e9;
  for (const e of G.ents) if (e.kind === 'stone' && e.alive && e.amount > 0) { const d = Math.hypot(e.x - u.x, e.y - u.y); if (d < bd) { bd = d; best = e; } }
  return best;
}
function nearestDrop(u) {
  let best = null, bd = 1e9;
  for (const e of G.ents) if (e.kind === 'building' && e.alive && e.owner === u.owner && e.done && e.def.dropoff) { const d = Math.hypot(e.x - u.x, e.y - u.y); if (d < bd) { bd = d; best = e; } }
  return best;
}

// ===================================================== buildings =====
K.canPlace = function (type, tx, ty) {
  const def = K.BUILDINGS[type];
  for (let y = ty; y < ty + def.h; y++) for (let x = tx; x < tx + def.w; x++) {
    if (!inMap(x, y) || blockedAt(x, y) || G.vis[y * G.w + x] === 0) return false;
    if (G.map.terrain[y * G.w + x] === K.T.HOLY) return false;
  }
  // no enemy units on the spot
  let clear = true;
  unitsNear((tx + def.w / 2) * TILE, (ty + def.h / 2) * TILE, Math.max(def.w, def.h) * TILE * 0.7, (e) => { if (e.owner === 1 && e.alive) clear = false; });
  return clear;
};
K.placeBuilding = function (type, tx, ty, workers) {
  const cost = K.costOf(type);
  if (G.res.qe < cost) return 'Not enough Quickening: need ' + cost + ', you have ' + Math.floor(G.res.qe) + '.';
  if (!K.canPlace(type, tx, ty)) return "Can't build there.";
  G.res.qe -= cost;
  const b = spawnBuilding(type, 0, tx, ty, false);
  for (const w of workers) setOrder(w, { t: 'build', id: b.id });
  K.audio.sfx('build');
  emit('placed', { ent: b });
  return null;
};
K.train = function (b, role) {
  const def = K.roleDef(role);
  if (!b.done) return 'Still being built.';
  if (b.queue.length >= 5) return 'Queue is full.';
  if (G.res.qe < def.cost) return 'Not enough Quickening: need ' + def.cost + ', you have ' + Math.floor(G.res.qe) + '.';
  G.res.qe -= def.cost;
  b.queue.push(role);
  return null;
};
K.cancelTrain = function (b, idx) {
  const role = b.queue[idx]; if (!role) return;
  G.res.qe += K.roleDef(role).cost;
  b.queue.splice(idx, 1);
  if (idx === 0) b.prodT = 0;
};

function updateBuilding(b, dt) {
  if (b.hitT) b.hitT -= dt;
  if (!b.done) {
    let n = 0;
    for (const e of G.ents) if (e.kind === 'unit' && e.alive && e.building === b.id && e.order.t === 'build' && e.order.id === b.id) n++;
    if (b.owner === 1) n = Math.max(n, 1); // the enemy's own crews raise its camps
    if (n > 0) {
      const rate = Math.pow(n, 0.75) / b.def.time;
      b.built = Math.min(1, b.built + rate * dt);
      b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.9 * rate * dt);
      if (b.built >= 1) {
        b.done = true; K.audio.sfx('built'); FX.parts(b.x, b.y, 20, { col: ['#e0c080', '#fff'], speed: 80, life: 0.6 });
        for (const e of G.ents) if (e.kind === 'unit' && e.order.t === 'build' && e.order.id === b.id) { e.order = { t: 'idle' }; e.building = null; autoGather(e); }
        recountPop();
        emit('built', { ent: b });
        if (b.owner === 0) say(null, 'Built', 'The ' + b.name + ' is ready.', 2.5);
      }
    }
    return;
  }
  if (b.research) {
    const r = b.research;
    r.t += dt;
    if (r.t >= r.need) {
      b.research = null; G.upg[r.k] = true;
      for (const u of G.ents) if (u.alive && u.kind === 'unit' && u.owner === 0 && u.role && u.role !== 'worker') applyUpgrade(u, r.k);
      K.audio.sfx('objective'); FX.ring(b.x, b.y, { r1: 70, col: '#ffe080', w: 3 });
      say(null, K.UPGRADE_NAMES[G.era][r.k], 'Done. ' + K.UPGRADES[r.k].desc, 3.5);
    }
  }
  if (b.queue.length) {
    const role = b.queue[0];
    const def = K.roleDef(role);
    if (G.pop + def.pop > Math.min(G.popCap, K.POP_MAX)) {
      if (!b.popWarnT || b.popWarnT < G.time) { b.popWarnT = G.time + 8; say(null, 'Kin', 'Not enough room. Build a ' + G.eraDef.names.house + '.', 3); K.audio.sfx('deny'); }
    } else {
      b.prodT += dt;
      if (b.prodT >= def.time) {
        b.prodT = 0; b.queue.shift();
        const out = exitPoint(b);
        const u = spawnUnit(role, b.owner, out.x, out.y);
        if (role !== 'worker') G.stats.trained++; // "Fighters trained" in the debrief
        G.stats.roles = G.stats.roles || {}; G.stats.roles[role] = (G.stats.roles[role] || 0) + 1;
        K.audio.sfx('trained', K.audio.at(b.x, b.y));
        if (b.rally) {
          const rs = b.rally.id ? G.byId.get(b.rally.id) : null;
          if (rs && rs.kind === 'stone' && u.worker) setOrder(u, { t: 'gather', id: rs.id });
          else { b.rallyN = ((b.rallyN || 0) + 1) % 7; const a = b.rallyN * 2.4, rr = b.rallyN ? 22 + (b.rallyN % 2) * 10 : 0; setOrder(u, { t: 'move', x: b.rally.x + Math.cos(a) * rr, y: b.rally.y + Math.sin(a) * rr * 0.8 }); }
        } else if (u.worker) autoGather(u);
        recountPop();
        emit('trained', { ent: u, building: b });
      }
    }
  }
  if (b.atk) {
    b.cdT -= dt;
    if (b.cdT <= 0) {
      let best = null, bd = b.atk.range * TILE;
      unitsNear(b.x, b.y, b.atk.range * TILE, (e) => { if (hostile(b, e) && targetable(e) && !holyAt(e.x, e.y)) { const d = Math.hypot(e.x - b.x, e.y - b.y); if (d < bd) { bd = d; best = e; } } });
      if (best) {
        b.cdT = b.atk.cd;
        G.projectiles.push({ x: b.x, y: b.y - 30, tid: best.id, src: b.id, owner: b.owner, dmg: b.atk.dmg, kind: 'bolt', speed: 420, age: 0 });
        K.audio.sfx('bolt', K.audio.at(b.x, b.y) * 0.7);
      }
    }
  }
  if (b.spawner && b.owner === 1) {
    const sp = b.spawner;
    sp.t = (sp.t || 0) + dt;
    if (sp.t >= sp.every) {
      sp.t = 0;
      sp.alive = (sp.alive || []).filter((id) => { const e = G.byId.get(id); return e && e.alive; });
      if (sp.alive.length < sp.cap) {
        const out = exitPoint(b);
        const type = Array.isArray(sp.type) ? K.pick(sp.type) : sp.type;
        const u = spawnUnit(type, 1, out.x, out.y, { guard: true, leash: sp.leash || 7 });
        sp.alive.push(u.id);
      }
    }
  }
}
function exitPoint(b) {
  const cands = [];
  for (let x = b.tx - 1; x <= b.tx + b.tw; x++) { cands.push([x, b.ty + b.th]); cands.push([x, b.ty - 1]); }
  for (let y = b.ty; y < b.ty + b.th; y++) { cands.push([b.tx - 1, y]); cands.push([b.tx + b.tw, y]); }
  const free = cands.filter(([x, y]) => !blockedAt(x, y));
  const p = free.length ? free[Math.floor(Math.random() * Math.min(free.length, 4))] : [b.tx, b.ty + b.th];
  return { x: (p[0] + 0.5) * TILE, y: (p[1] + 0.5) * TILE };
}
function autoGather(u) {
  if (!u.worker) return;
  const s = nearestStone(u, 10 * TILE);
  if (s) setOrder(u, { t: 'gather', id: s.id });
}
K.autoGather = autoGather;

function recountPop() {
  let pop = 0, cap = 0;
  for (const e of G.ents) {
    if (!e.alive || e.owner !== 0) continue;
    if (e.kind === 'unit' && !e.hero && !e.npc && !e.ally) pop += (e.def && e.def.pop) || 0;
    if (e.kind === 'building' && e.done && e.def.pop) cap += e.def.pop;
  }
  for (const e of G.ents) if (e.alive && e.kind === 'building' && e.owner === 0) for (const r of e.queue) void r;
  G.pop = pop; G.popCap = Math.min(K.POP_MAX, cap);
}
K.recountPop = recountPop;

// ===================================================== ley stones =====
function updateLey(l, dt) {
  let p = 0, e = 0;
  unitsNear(l.x, l.y, l.r, (u) => { if (u.alive && !u.downed && !u.npc) { if (u.owner === 0) p++; else if (u.owner === 1) e++; } });
  const rate = 0.25;
  if (p && !e) l.prog = Math.min(1, l.prog + rate * dt * Math.min(3, p) / 1.5);
  else if (e && !p) l.prog = Math.max(-1, l.prog - rate * dt * Math.min(3, e) / 1.5);
  l.contested = p && e;
  const prev = l.owner;
  l.owner = l.prog >= 0.999 ? 0 : l.prog <= -0.999 ? 1 : (Math.abs(l.prog) < 0.05 ? 2 : l.owner === 0 && l.prog > 0 ? 0 : l.owner === 1 && l.prog < 0 ? 1 : 2);
  if (prev !== l.owner) { emit('ley', { ent: l, owner: l.owner }); if (l.owner === 0) { K.audio.sfx('objective'); FX.ring(l.x, l.y, { r1: l.r, col: '#7fd3ff', w: 4 }); } }
  if (l.owner === 0) { l.incomeT = (l.incomeT || 0) + dt; if (l.incomeT >= 1) { l.incomeT = 0; G.res.qe += 1; } }
}

// ===================================================== fog =====
function updateFog(force) {
  const V = G.vis, w = G.w, h = G.h;
  for (let i = 0; i < V.length; i++) if (V[i] === 2) V[i] = 1;
  if (G.revealT > 0) { V.fill(2); return; }
  for (const e of G.ents) {
    if (!e.alive || e.owner !== 0) continue;
    if (e.kind !== 'unit' && e.kind !== 'building') continue;
    if (e.kind === 'building' && !e.done && e.built < 0.05) continue;
    const r = (e.downed ? 2 : e.sight) + (e.kind === 'building' ? Math.max(e.tw, e.th) / 2 : 0);
    const cx = e.x / TILE, cy = e.y / TILE;
    const r2 = r * r;
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, Math.ceil(cy + r)); y++) {
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, Math.ceil(cx + r)); x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r2) V[y * w + x] = 2;
      }
    }
  }
  void force;
}
K.updateFog = updateFog;
K.visibleAt = function (x, y) { const tx = tileOf(x), ty = tileOf(y); return inMap(tx, ty) && G.vis[ty * G.w + tx] === 2; };
K.exploredAt = function (x, y) { const tx = tileOf(x), ty = tileOf(y); return inMap(tx, ty) && G.vis[ty * G.w + tx] >= 1; };

// ===================================================== messages, alerts, events =====
function say(key, name, text, dur) {
  if (!G) return;
  if (G.msgs.some((m) => m.text === text)) return;
  // a queue: only the first one or two lines show (and age) at once, so nothing piles up over the field
  G.msgs.push({ key, name, text, life: dur || 5, age: 0 });
  if (G.msgs.length > 6) G.msgs.shift();
}
K.say = say;
function alert(text, x, y, minGap, force) {
  if (!G) return;
  const gap = minGap === undefined ? 12 : minGap;
  const key = text;
  G.alertTimes = G.alertTimes || {};
  if (!force && G.alertTimes[key] && G.time - G.alertTimes[key] < gap) return;
  G.alertTimes[key] = G.time;
  G.pings.push({ x, y, t: 0 });
  G.lastAlertPos = { x, y };
  if (!force && G.time - G.lastAlert < 4) return;
  G.lastAlert = G.time;
  say(null, 'Alert', text, 3.5);
  if (!force) K.audio.sfx('alert');
}
K.alert = alert;
function emit(ev, data) {
  const m = G.mission;
  if (m.on && m.on[ev]) m.on[ev](G, data);
}
K.emit = emit;

function loseMission(reason) {
  if (G.over) return;
  G.over = { win: false, reason, t: 0 };
  K.audio.sfx('lose');
}
K.loseMission = loseMission;
K.winMission = function (reason) {
  if (G.over) return;
  G.over = { win: true, reason, t: 0 };
  K.audio.sfx('win');
};

// ===================================================== lightning on the stones =====
function strikeStone() {
  const stones = G.ents.filter((e) => e.kind === 'stone' && e.alive);
  if (!stones.length) return;
  const s = K.pick(stones);
  s.amount = Math.min(s.max, s.amount + 90);
  s.struckT = 1.2;
  FX.bolt(s.x + (Math.random() - 0.5) * 80, s.y - 520, s.x, s.y - 20, { w: 4, life: 0.35, branches: 4 });
  FX.bolt(s.x + (Math.random() - 0.5) * 60, s.y - 480, s.x, s.y - 20, { w: 2, life: 0.25, branches: 2 });
  FX.parts(s.x, s.y - 16, 20, { col: ['#ffffff', '#7fe6ff'], speed: 120, life: 0.6, glow: true });
  const loud = K.audio.at(s.x, s.y);
  K.audio.sfx('thunder', Math.max(0.25, loud));
  if (loud > 0.3) FX.flash(0.35 * loud);
  G.lightningT = 0.5;
  if (K.visibleAt(s.x, s.y)) FX.text(s.x, s.y - 50, 'Struck! +90', '#7fe6ff');
}
K.strikeStone = strikeStone;

// ===================================================== main update =====
K.step = function (dt) {
  if (!G || G.paused) return;
  if (G.over) { G.over.t += dt; updateFx(dt); return; }
  G.time += dt;
  rebuildGrid();
  const ents = G.ents;
  for (let i = 0; i < ents.length; i++) {
    const e = ents[i];
    if (!e.alive) continue;
    if (e.hpLag !== undefined) { if (e.lagHold > 0) e.lagHold -= dt; else { e.hpLag -= e.maxHp * 0.7 * dt; if (e.hpLag <= e.hp) e.hpLag = undefined; } }
    if (e.kind === 'unit') updateUnit(e, dt);
    else if (e.kind === 'building') updateBuilding(e, dt);
    else if (e.kind === 'stone') { e.glowT += dt; if (e.struckT > 0) e.struckT -= dt; }
    else if (e.kind === 'ley') updateLey(e, dt);
  }
  // separation
  for (const u of ents) {
    if (!u.alive || u.kind !== 'unit' || u.downed || u.npc) continue;
    const mining = u.order.t === 'gather' && u.order.phase === 'mine';
    unitsNear(u.x, u.y, 30, (o) => {
      if (o === u || o.downed || !o.alive) return;
      let dx = u.x - o.x, dy = u.y - o.y, d = Math.hypot(dx, dy);
      // two units on the very same pixel used to stay there forever: part them along a direction of their own
      if (d < 0.5) { const a = (u.id * 2.399) % (Math.PI * 2); dx = Math.cos(a); dy = Math.sin(a); d = 1; }
      const idle = u.order.t === 'idle' || u.order.t === 'hold';
      const min = (u.radius + o.radius) * (idle && !mining ? 1.15 : 1);
      if (d < min) {
        const push = (min - d) * (mining ? 0.15 : 0.5) * (o.npc ? 2 : 1);
        const nx = u.x + dx / d * push, ny = u.y + dy / d * push;
        if (!blockedAt(tileOf(nx), tileOf(ny))) { u.x = nx; u.y = ny; }
      }
    });
    if (blockedAt(tileOf(u.x), tileOf(u.y))) {
      const p = nearestFree(tileOf(u.x), tileOf(u.y), 4);
      if (p) { u.x += ((p[0] + 0.5) * TILE - u.x) * 0.3; u.y += ((p[1] + 0.5) * TILE - u.y) * 0.3; }
    }
  }
  updateProjectiles(dt);
  // sanctuaries
  for (const s of G.sanctuaries) s.t -= dt;
  G.sanctuaries = G.sanctuaries.filter((s) => s.t > 0);
  if (G.cardStorms) { for (const c of G.cardStorms) { c.t += dt; if (c.land && c.t >= 0.35) { const f = c.land; c.land = null; f(c.x, c.y); } } G.cardStorms = G.cardStorms.filter((c) => c.t < 0.5 || c.land); }
  if (G.corpses) { for (const c of G.corpses) c.t += dt; G.corpses = G.corpses.filter((c) => c.t < 12); if (G.corpses.length > 60) G.corpses.shift(); }
  // lightning on the stones
  G.strikeT -= dt;
  if (G.strikeT <= 0) { G.strikeT = 26 + Math.random() * 18; strikeStone(); }
  if (G.lightningT > 0) G.lightningT -= dt;
  // the dark seizes heroes
  if (G.dark >= 75) {
    G.surgeT -= dt;
    if (G.surgeT <= 0) {
      G.surgeT = 38 + Math.random() * 14;
      const hs = K.HERO_ORDER.map((k) => G.heroes[k]).filter((h) => h && h.alive && !h.downed && !holyAt(h.x, h.y));
      if (hs.length) {
        const h = K.pick(hs);
        h.seizedT = 6; h.channel = null;
        FX.ring(h.x, h.y, { r1: 60, col: '#a070ff', w: 4 }); K.audio.sfx('dark', 0.6);
        say(h.hero, K.HEROES[h.hero].name, 'The darkness has him for a moment. Keep your people clear.', 4);
      }
    }
  }
  if (G.revealT > 0) G.revealT -= dt;
  // fog
  G.fogT -= dt;
  if (G.fogT <= 0) { G.fogT = 0.2; updateFog(); }
  // messages
  { const shown = K.ui && K.ui.compact ? 1 : 2; G.msgs.forEach((m, i) => { if (i < shown) m.age += dt * (G.msgs.length > shown + 1 ? 1.6 : 1); }); }
  G.msgs = G.msgs.filter((m) => m.age < m.life);
  for (const p of G.pings) p.t += dt;
  G.pings = G.pings.filter((p) => p.t < 3);
  // music intensity: are there enemies near our stuff?
  G.aiT -= dt;
  if (G.aiT <= 0) {
    G.aiT = 1;
    let near = 0;
    for (const e of G.ents) if (e.alive && e.kind === 'unit' && e.owner === 1 && !e.downed && K.visibleAt(e.x, e.y)) near++;
    G.music.intensity = K.clamp(near / 8, 0, 1);
  }
  // mission script
  if (G.mission.update) G.mission.update(G, dt);
  if (G.cmd && K.commander) K.commander.update(G, dt);
  if (G.pendingWin && !G.cine && !G.over) { const r = G.pendingWin; G.pendingWin = null; K.winMission(r); }
  // generic defeat checks
  let anyPlayer = false;
  for (const e of G.ents) if (e.alive && e.owner === 0 && (e.kind === 'building' || (e.kind === 'unit' && !e.npc))) { anyPlayer = true; break; }
  if (!anyPlayer) loseMission('Everyone is gone. Even the immortals.');
  // cleanup
  if (G.ents.length > 50 && G.ents.some((e) => !e.alive)) {
    G.ents = G.ents.filter((e) => e.alive);
    for (const [id, e] of G.byId) if (!e.alive) G.byId.delete(id);
  }
  G.sel = G.sel.filter((id) => { const e = G.byId.get(id); return e && e.alive; });
  if (!G.cine) updateFx(dt);
};
K.updateFx = updateFx;
})();
