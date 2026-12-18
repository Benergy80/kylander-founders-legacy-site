// Kylander: The Long Gathering — the enemy commander: an opponent that builds, picks where you are weak, and falls back
(function () {
'use strict';
const K = window.K;
const TILE = K.TILE;
const AI = K.commander = {};

// rough fighting worth of a unit: toughness times damage rate
function worth(u, full) {
  if (!u || !u.alive || u.kind !== 'unit' || u.npc || u.noAttack) return 0;
  const hp = full ? u.maxHp : Math.max(0, u.hp);
  const dps = Math.max(1, (u.dmg || 0) / (u.cd || 1));
  return Math.sqrt(Math.max(1, hp) * dps) * (u.hero ? 1.6 : 1) * (u.boss ? 1.4 : 1);
}
AI.worth = worth;
function playerStrength(G, x, y, r) {
  let p = 0;
  K.unitsNear(x, y, r, (e) => { if (e.owner === 0 && !e.downed && !e.worker) p += worth(e); });
  for (const b of G.ents) if (b.alive && b.kind === 'building' && b.owner === 0 && b.done && b.atk && Math.hypot(b.x - x, b.y - y) < r + 2 * TILE) p += 40;
  return p;
}
AI.playerStrength = playerStrength;

// the level climbs with the campaign: 1592 is a probe, 2027 is a siege
AI.init = function (G) {
  const cfg = G.mission.commander;
  G.cmd = null;
  if (!cfg) return;
  const idx = K.MISSIONS.indexOf(G.mission);
  const diff = (G.save && G.save.settings && G.save.settings.difficulty) || 'normal';
  const L = K.clamp(idx + ({ story: -1, normal: 0, highlander: 1 }[diff] || 0), 0, 5);
  G.cmd = {
    cfg, L,
    bank: cfg.startBank === undefined ? 1 : cfg.startBank,
    rate: (cfg.rate || 1) * (1.4 + 0.6 * L) / 60, // fighters per second
    cap: (cfg.cap || 0) + 4 + 2 * L,
    gap: Math.max(45, 110 - 12 * L), // seconds between attacks
    nextAttack: cfg.firstAttack === undefined ? 90 : cfg.firstAttack,
    buildAt: cfg.buildSites && L >= 1 ? (cfg.firstBuild || 90) : 1e9,
    maxBuilt: Math.min(2, Math.ceil(L / 2)), built: 0,
    reserve: [], waves: [], thinkT: 1, attacks: 0, retreats: 0, log: [],
    rally: { x: (cfg.rally[0] + 0.5) * TILE, y: (cfg.rally[1] + 0.5) * TILE },
  };
};

function live(G, id) { const e = G.byId.get(id); return e && e.alive ? e : null; }
function sites(G) {
  const C = G.cmd;
  return G.ents.filter((e) => e.alive && e.kind === 'building' && e.owner === 1 && e.done && (C.cfg.sites.includes(e.type) || e.type === 'outpost'));
}
function jitter(p, r) { return { x: p.x + (Math.random() - 0.5) * r, y: p.y + (Math.random() - 0.5) * r }; }
function sendHome(G, u) {
  const C = G.cmd, p = jitter(C.rally, 70);
  K.setOrder(u, { t: 'move', x: p.x, y: p.y });
  u.cmdHome = true;
}

// --------------------------------------------------------------- producing
function produce(G, C) {
  const army = C.reserve.length + C.waves.reduce((n, w) => n + w.ids.length, 0);
  if (C.bank < 1 || army >= C.cap) return;
  const ss = sites(G);
  if (!ss.length) return;
  const b = ss[Math.floor(Math.random() * ss.length)];
  const pool = C.cfg.units;
  const type = pool[Math.floor(Math.random() * pool.length)];
  const tx = K.tileOf(b.x), ty = b.ty + b.th;
  const p = K.nearestFree(tx, ty, 4);
  if (!p) return;
  const u = K.spawnUnit(type, 1, (p[0] + 0.5) * TILE, (p[1] + 0.5) * TILE);
  u.cmd = true;
  sendHome(G, u);
  C.reserve.push(u.id);
  C.bank -= 1;
}

// --------------------------------------------------------------- building
function build(G, C) {
  if (G.time < C.buildAt || C.built >= C.maxBuilt) return;
  C.buildAt = G.time + 60;
  for (const [tx, ty] of C.cfg.buildSites.slice().sort(() => Math.random() - 0.5)) {
    let ok = true;
    for (let y = ty; y < ty + 2 && ok; y++) for (let x = tx; x < tx + 2 && ok; x++) if (K.blockedAt(x, y) || K.holyAt((x + 0.5) * TILE, (y + 0.5) * TILE)) ok = false;
    if (!ok) continue;
    if (playerStrength(G, (tx + 1) * TILE, (ty + 1) * TILE, 6 * TILE) > 0) continue;
    const b = K.spawnBuilding('outpost', 1, tx, ty, false);
    b.name = C.cfg.outpost || 'Outpost';
    C.built++;
    C.log.push([Math.round(G.time), 'build', b.name, tx, ty]);
    C.buildAt = G.time + Math.max(70, 150 - 15 * C.L);
    if (K.exploredAt(b.x, b.y)) K.alert('The enemy is raising a ' + b.name + '. Burn it before it starts sending fighters.', b.x, b.y, 0);
    return;
  }
}

// --------------------------------------------------------------- choosing where to hit
function targets(G, C) {
  const out = [];
  const names = G.eraDef.names;
  for (const b of G.ents) {
    if (!b.alive || b.kind !== 'building' || b.owner !== 0) continue;
    const v = b.def.special ? 6 : b.type === 'hq' ? 5 : b.type === 'barracks' ? 3 : b.type === 'tower' ? 1.5 : 2;
    out.push({ x: b.x, y: b.y, value: v + (b.done ? 0 : 1), label: b.def.special ? 'the ' + b.name : 'your ' + (b.done ? b.name : b.name + ' (still going up)') });
  }
  // workers out at the stones are easy pickings
  const camps = new Map();
  for (const u of G.ents) if (u.alive && u.owner === 0 && u.worker && u.order.t === 'gather') { const s = live(G, u.order.id); if (s) camps.set(s.id, (camps.get(s.id) || 0) + 1); }
  for (const [id, n] of camps) { const s = G.byId.get(id); out.push({ x: s.x, y: s.y, value: 1.2 * n, label: 'your ' + names.worker + 's at the ' + names.stone }); }
  if (C.cfg.extraTargets) for (const t of C.cfg.extraTargets(G)) out.push(t);
  return out;
}
function choose(G, C, power) {
  let best = null, bs = -1e9;
  const from = C.rally;
  for (const t of targets(G, C)) {
    const def = playerStrength(G, t.x, t.y, 8 * TILE);
    const d = Math.hypot(t.x - from.x, t.y - from.y) / TILE;
    // value, discounted by what guards it and how far the march is
    const s = t.value * (power / (power + def * 1.2)) - d * 0.02;
    if (s > bs) { bs = s; best = Object.assign({ def }, t); }
  }
  return best;
}

function attack(G, C) {
  if (G.time < C.nextAttack) return;
  const units = C.reserve.map((id) => live(G, id)).filter((u) => u && !u.downed);
  if (!units.length) return;
  const power = units.reduce((s, u) => s + worth(u), 0);
  const full = C.reserve.length >= C.cap * 0.6 || C.reserve.length >= C.cap - 1;
  const late = G.time > C.nextAttack + 50;
  if (units.length < 2 || (!full && !late)) return;
  const t = choose(G, C, power);
  if (!t) return;
  // never walk into a fortress with a half army: wait and grow instead
  if (t.def > power * 1.6 && !(C.reserve.length >= C.cap)) { C.nextAttack = G.time + 15; return; }
  const wave = { ids: units.map((u) => u.id), start: power, target: t, t0: G.time, fought: 0, hold: !!t.hold };
  for (const u of units) {
    u.guard = null; u.cmdHome = false;
    const p = jitter(t, 60);
    K.setOrder(u, { t: 'amove', x: p.x, y: p.y });
    u.order.seek = !t.hold;
  }
  C.reserve = C.reserve.filter((id) => !wave.ids.includes(id));
  C.waves.push(wave);
  C.attacks++;
  C.log.push([Math.round(G.time), 'attack', t.label, units.length, Math.round(power), Math.round(t.def)]);
  C.nextAttack = G.time + C.gap;
  const thin = t.def < power * 0.5;
  K.alert(C.cfg.name + ' are moving on ' + t.label + (thin ? '. It is barely defended.' : '.'), t.x, t.y, 0);
  if (C.cfg.onAttack) C.cfg.onAttack(G, t);
}

// --------------------------------------------------------------- knowing when it is lost
function manage(G, C, w, dt) {
  const units = w.ids.map((id) => live(G, id)).filter(Boolean);
  w.ids = units.map((u) => u.id);
  if (!units.length) { w.over = true; return; }
  const up = units.filter((u) => !u.downed);
  if (w.retreat) {
    // stragglers that got back up head home too; arrivals (or anyone still out after 30 s) rejoin the reserve
    const late = G.time - w.retreatT > 30;
    for (const u of up) {
      if (u.order.t !== 'move' && !late) sendHome(G, u);
      if (late || Math.hypot(u.x - C.rally.x, u.y - C.rally.y) < 3 * TILE) { u.order = { t: 'idle' }; u.guard = { x: u.x, y: u.y, leash: 6 * TILE }; C.reserve.push(u.id); w.ids = w.ids.filter((id) => id !== u.id); }
    }
    if (!w.ids.length) w.over = true;
    return;
  }
  if (!up.length) return;
  const cur = up.reduce((s, u) => s + worth(u), 0);
  const cx = up.reduce((s, u) => s + u.x, 0) / up.length, cy = up.reduce((s, u) => s + u.y, 0) / up.length;
  const local = playerStrength(G, cx, cy, 7 * TILE);
  if (up.some((u) => u.sub)) w.fought += dt;
  // a higher-level commander commits harder before it calls the retreat
  const broken = cur < w.start * (0.4 - 0.04 * C.L);
  const outmatched = w.fought > 3 + C.L && local > cur * (1.6 + 0.25 * C.L);
  if (broken || outmatched) {
    w.retreat = true; w.retreatT = G.time;
    C.retreats++;
    C.log.push([Math.round(G.time), 'retreat', broken ? 'broken' : 'outmatched', up.length]);
    for (const u of up) { u.sub = null; sendHome(G, u); }
    if (K.visibleAt(cx, cy)) {
      K.fx.text(cx, cy - 60, 'They fall back!', '#ffd9a0', { big: true, life: 2 });
      K.say(null, C.cfg.name, broken ? 'Broken: they run for home to lick their wounds. They will be back.' : 'Outmatched: they pull back rather than die here.', 4);
    }
    return;
  }
  // nothing left to fight where they stand: go home and wait for the next push
  if (!w.hold && G.time - w.t0 > 20 && up.every((u) => u.order.t === 'idle' && !u.sub)) { w.retreat = true; w.retreatT = G.time; for (const u of up) sendHome(G, u); }
}

// --------------------------------------------------------------- the loop
AI.update = function (G, dt) {
  const C = G.cmd;
  if (!C || G.over) return;
  if (C.cfg.until && C.cfg.until(G)) return;
  C.bank += C.rate * dt;
  // the wounded mend at home
  C.healT = (C.healT || 0) - dt;
  if (C.healT <= 0) {
    C.healT = 1;
    for (const id of C.reserve) { const u = live(G, id); if (u && !u.downed && Math.hypot(u.x - C.rally.x, u.y - C.rally.y) < 5 * TILE) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.04); }
  }
  C.thinkT -= dt;
  if (C.thinkT > 0) return;
  const step = 1.2;
  C.thinkT = step;
  C.reserve = C.reserve.filter((id) => live(G, id));
  for (const id of C.reserve) { const u = live(G, id); if (u && u.cmdHome && u.order.t === 'idle') { u.cmdHome = false; u.guard = { x: u.x, y: u.y, leash: 6 * TILE }; } }
  produce(G, C);
  build(G, C);
  for (const w of C.waves) manage(G, C, w, step);
  C.waves = C.waves.filter((w) => !w.over);
  attack(G, C);
};

// a scripted story wave can be handed over so it, too, knows when to run
AI.adopt = function (G, units, target) {
  const C = G.cmd;
  if (!C) return;
  const us = units.filter((u) => u && u.alive && !u.boss);
  if (!us.length) return;
  C.waves.push({ ids: us.map((u) => u.id), start: us.reduce((s, u) => s + worth(u), 0), target, t0: G.time, fought: 0, hold: false });
};
// which of several ways in is the least guarded?
AI.weakest = function (G, points, r) {
  let best = 0, bv = 1e9;
  points.forEach((p, i) => { const v = playerStrength(G, p.x, p.y, (r || 8) * TILE) + Math.random() * 5; if (v < bv) { bv = v; best = i; } });
  return best;
};
})();
