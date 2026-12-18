// Kylander: The Long Gathering — the campaign: five eras, five battles
(function () {
'use strict';
const K = window.K;
const T = K.T, TILE = K.TILE;

// ------------------------------------------------ map builder ----------
function MB(era, w, h, seed) {
  const m = {
    era, w, h, seed, terrain: new Uint8Array(w * h), under: new Uint8Array(w * h),
    structures: [], structMask: new Uint8Array(w * h), decor: [], lights: [],
  };
  const inb = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  m.set = (x, y, t) => {
    x = Math.round(x); y = Math.round(y);
    if (!inb(x, y)) return;
    const i = y * w + x;
    if (t !== T.TREE && t !== T.WALL) m.under[i] = t;
    m.terrain[i] = t;
  };
  m.get = (x, y) => inb(x, y) ? m.terrain[y * w + x] : T.VOID;
  m.rect = (x0, y0, x1, y1, t) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m.set(x, y, t); };
  m.ellipse = (cx, cy, rx, ry, t, jit) => {
    for (let y = Math.floor(cy - ry - 2); y <= cy + ry + 2; y++) for (let x = Math.floor(cx - rx - 2); x <= cx + rx + 2; x++) {
      const n = jit ? (K.fbm(x / 4, y / 4, seed + 31) - 0.5) * jit : 0;
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 + n) m.set(x, y, t);
    }
  };
  m.line = (pts, wd, t) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2);
      for (let k = 0; k <= n; k++) {
        const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n;
        for (let dy = -Math.floor(wd / 2); dy < wd - Math.floor(wd / 2); dy++) for (let dx = -Math.floor(wd / 2); dx < wd - Math.floor(wd / 2); dx++) m.set(Math.round(x + dx), Math.round(y + dy), t);
      }
    }
  };
  m.scatter = (t, thresh, scale, sd, keep) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (keep && !keep(x, y)) continue;
      if (K.fbm(x / scale, y / scale, seed + sd) > thresh) m.set(x, y, t);
    }
  };
  m.struct = (x, y, sw, sh, opts) => {
    opts = opts || {};
    for (let yy = y; yy < y + sh; yy++) for (let xx = x; xx < x + sw; xx++) { m.set(xx, yy, T.WALL); if (inb(xx, yy)) m.structMask[yy * w + xx] = 1; }
    m.structures.push(Object.assign({ x, y, w: sw, h: sh }, opts));
  };
  m.decor_ = [];
  m.decor = function (t, x, y, extra) { m.decor_.push(Object.assign({ t, x, y }, extra || {})); };
  m.light = (x, y, r, col, flick) => m.lights.push({ x: x * TILE, y: y * TILE, r: r * TILE, col: col || '#ffd080', flick: flick || 0 });
  m.border = (t, thick) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = K.fbm(x / 3, y / 3, seed + 5) * 1.8;
      const d = Math.min(x, y, w - 1 - x, h - 1 - y);
      if (d < (thick || 1) + (d === 0 ? 1 : n)) m.set(x, y, t);
    }
  };
  m.clear = (x0, y0, x1, y1, t) => m.rect(x0, y0, x1, y1, t === undefined ? T.GROUND : t);
  return m;
}
function finalize(m) { m.decor = m.decor_; m.holyCells = []; for (let i = 0; i < m.w * m.h; i++) if (m.terrain[i] === T.HOLY) m.holyCells.push(i); return m; }

const W = (tx) => (tx + 0.5) * TILE;

// ------------------------------------------------ helpers for scripts ----------
function obj(G, id, text, opts) { G.objectives.push(Object.assign({ id, text, done: false, failed: false }, opts || {})); }
function getObj(G, id) { return G.objectives.find((o) => o.id === id); }
function complete(G, id) {
  const o = getObj(G, id); if (!o || o.done) return;
  o.done = true; K.audio.sfx('objective');
  K.say(null, 'Objective complete', o.text, 3);
}
function wave(G, list, from, to, opts) {
  opts = opts || {};
  const out = [];
  list.forEach((type, i) => {
    const a = (i / list.length) * Math.PI * 2;
    const x = from.x + Math.cos(a) * (14 + (i % 3) * 10), y = from.y + Math.sin(a) * (14 + (i % 3) * 10);
    const p = K.nearestFree(K.tileOf(x), K.tileOf(y), 6) || [K.tileOf(from.x), K.tileOf(from.y)];
    const u = K.spawnUnit(type, 1, W(p[0]), W(p[1]));
    u.order = { t: 'amove', x: to.x + (Math.random() - 0.5) * 40, y: to.y + (Math.random() - 0.5) * 40, seek: true };
    K.pathTo(u, u.order.x, u.order.y);
    out.push(u);
  });
  if (!opts.silent) K.alert(opts.msg || 'Enemies are coming.', from.x, from.y, 0);
  return out;
}
function guards(G, list, cx, cy, leash) {
  return list.map((type, i) => {
    const a = (i / list.length) * Math.PI * 2;
    const x = W(cx) + Math.cos(a) * 40, y = W(cy) + Math.sin(a) * 34;
    const p = K.nearestFree(K.tileOf(x), K.tileOf(y), 6) || [cx, cy];
    return K.spawnUnit(type, 1, W(p[0]), W(p[1]), { guard: true, leash: leash || 7 });
  });
}
function playerHQ(G) { return G.ents.find((e) => e.alive && e.kind === 'building' && e.owner === 0 && e.type === 'hq'); }
function heroOn(G, key) { const h = G.heroes[key]; return h && h.alive ? h : null; }
function countUnits(G, owner, pred) { let n = 0; for (const e of G.ents) if (e.alive && e.kind === 'unit' && e.owner === owner && (!pred || pred(e))) n++; return n; }

// ==================================================================== M1 ====
const M1 = {
  thumb: [20, 19], id: 'm1', era: 'highlands', name: 'First Death', date: '1592', mercy: true,
  heroes: ['kylander'],
  blurb: 'A glen of standing stones. A man who should have stayed dead. A raider who wants his head.',
  briefing: [
    'Scotland, 1592. A crofter took a raider’s axe last spring and got back up. He has been getting back up ever since.',
    'The Raider Chieftain is one of the old ones. He hunts new immortals for their Quickening, and he has heard about you.',
    'Gather Quickening from the lightning-struck stones, raise a Training Yard, and go take his head before he takes yours.',
  ],
  goals: ['Gather Quickening and raise a Training Yard', 'Take the Raider Chieftain’s head'],
  reward: { items: ['claymore'], text: "Chieftain's Claymore" },
  // the enemy commander: raids when it has the numbers, where you are thinnest, and runs when beaten
  commander: {
    name: 'Raiders', units: ['raider', 'raider', 'raider_archer'], sites: ['raider_tent'], rally: [38, 11],
    firstAttack: 210, outpost: 'Raider Camp', buildSites: [[34, 10], [43, 10], [30, 14]],
    onAttack(G) { G.raidT = -1; }, until: (G) => !(G.chief && G.chief.alive),
  },
  build(G) {
    const m = MB('highlands', 46, 34, 1592);
    m.rect(0, 0, 45, 33, T.GROUND);
    m.scatter(T.ALT, 0.6, 7, 2);
    m.border(T.ROCK, 1);
    m.scatter(T.TREE, 0.66, 5, 9, (x, y) => (x < 10 && y < 12) || (x > 38 && y > 18) || (y > 28 && x > 18 && x < 30) || (x > 24 && x < 32 && y < 6));
    m.ellipse(21, 13, 6, 3.6, T.WATER, 0.5);
    m.line([[26, 13], [31, 12], [36, 9], [45, 7]], 1, T.WATER);
    m.line([[9, 5], [15, 8], [17, 10]], 2, T.ROCK);
    m.line([[30, 21], [35, 24], [38, 26]], 2, T.ROCK);
    // the old track
    m.line([[7, 27], [12, 24], [18, 21], [26, 18], [31, 13], [35, 10], [38, 8]], 2, T.ROAD);
    m.line([[12, 24], [6, 19], [4, 14]], 1, T.ROAD);
    // ruined kirk on holy ground
    m.rect(14, 17, 18, 19, T.HOLY);
    m.struct(14, 16, 5, 1, { kind: 'ruin' });
    m.decor('candles', 16.5, 18.6); m.decor('grave', 13.5, 19.8); m.decor('grave', 19.4, 18.2);
    m.light(16.5, 18.5, 2.4, '#ffd080', 0.3);
    // base clearing and camp clearing
    m.clear(3, 23, 14, 32, T.GROUND); m.rect(6, 27, 10, 28, T.ROAD);
    m.clear(34, 2, 44, 12, T.GROUND);
    m.rect(36, 7, 42, 9, T.ALT);
    m.decor('bonfire', 39.5, 9.3); m.light(39.5, 9.2, 3.5, '#ff9a40', 0.5);
    for (const [x, y] of [[24, 30], [8, 9], [27, 22], [42, 20], [3, 18], [30, 3]]) m.decor('rocks', x, y);
    G.startPos = { x: W(8), y: W(27) };
    G.campPos = { x: W(39), y: W(8) };
    return finalize(m);
  },
  populate(G) {
    K.spawnBuilding('hq', 0, 6, 24, true);
    for (const [x, y, a] of [[11, 23, 450], [12, 28, 450], [5, 21, 400], [3, 29, 400], [20, 23, 500], [25, 26, 500], [34, 4, 400], [41, 14, 450], [26, 9, 400]]) K.spawnStone(x, y, a);
    const k = K.spawnUnit('kylander', 0, W(9), W(28));
    k.face = 1;
    for (let i = 0; i < 3; i++) K.spawnUnit('worker', 0, W(10 + (i % 2)), W(26 + i));
    K.spawnBuilding('raider_tent', 1, 36, 4, true).spawner = { type: 'raider', every: 45, cap: 2, leash: 7 };
    K.spawnBuilding('raider_tent', 1, 41, 5, true).spawner = { type: ['raider', 'raider_archer'], every: 50, cap: 2, leash: 7 };
    G.chief = K.spawnUnit('chieftain', 1, W(39), W(7), { guard: true, leash: 6 });
    guards(G, ['raider', 'raider', 'raider_archer'], 38, 10, 7);
    G.res.qe = 150;
  },
  start(G) {
    obj(G, 'gather', 'Gather 150 Quickening', { progress: '' });
    obj(G, 'yard', 'Raise a Training Yard');
    obj(G, 'army', 'Train 3 Clansmen', { progress: '0/3' });
    obj(G, 'head', 'Take the Raider Chieftain’s head');
    obj(G, 'clean', 'Optional: beat him one-on-one (a clean Quickening)', { optional: true });
    G.tut = { step: 0, t: 0, gathered: 0, skipped: !G.save.settings || G.save.settings.tutorial === false };
    G.raidT = 150;
    K.say('kylander', 'The Kylander', 'Four hundred years of this. Might as well get good at it.', 5);
  },
  update(G, dt) {
    const tut = G.tut; tut.t += dt;
    const hq = playerHQ(G);
    const gatherers = countUnits(G, 0, (u) => u.worker && u.order.t === 'gather');
    const melee = countUnits(G, 0, (u) => u.role === 'melee');
    const ranged = countUnits(G, 0, (u) => u.role === 'ranged');
    const yard = G.ents.some((e) => e.alive && e.kind === 'building' && e.owner === 0 && e.type === 'barracks');
    const yardDone = G.ents.some((e) => e.alive && e.kind === 'building' && e.owner === 0 && e.type === 'barracks' && e.done);
    const g = getObj(G, 'gather');
    if (!g.done) { g.progress = Math.min(150, Math.floor(G.stats.qeGathered)) + '/150'; if (G.stats.qeGathered >= 150) complete(G, 'gather'); }
    if (yardDone) complete(G, 'yard');
    const trainedMelee = (G.stats.roles && G.stats.roles.melee) || 0;
    const a = getObj(G, 'army'); a.progress = Math.min(3, trainedMelee) + '/3'; if (trainedMelee >= 3) complete(G, 'army');
    // tutorial hints
    if (!tut.skipped && !G.cine && !G.pendingWin && !G.over && G.chief && G.chief.alive) {
      const stone = G.ents.find((e) => e.kind === 'stone' && e.alive && e.tx === 11 && e.ty === 23) || G.ents.find((e) => e.kind === 'stone' && e.alive);
      // every step has words for a mouse and words for a finger
      const hint = (text, target, keyHint, touchText, touchKey) => { G.hint = { text, target, keyHint, step: tut.step, touchText, touchKey }; };
      switch (tut.step) {
        case 0: hint('Drag a box around your three Crofters, then right-click a glowing Standing Stone to gather Quickening.', stone, 'Drag to select · Right-click to order',
          'Long-press and drag a box around your three Crofters (or tap one), then tap a glowing Standing Stone to gather Quickening.', 'Long-press, drag · then tap the stone');
          if (gatherers >= 2) { tut.step = 1; K.audio.sfx('objective'); } break;
        case 1: hint('Quickening pays for everything. Click your Bothy and train another Crofter.', hq, 'Q = Train Crofter',
          'Quickening pays for everything. Tap your Bothy, then the Crofter button at the bottom right.', 'Tap the Bothy, then Crofter');
          if (hq && (hq.queue.length || countUnits(G, 0, (u) => u.worker) >= 4)) { tut.step = 2; K.audio.sfx('objective'); } break;
        case 2: {
          const cost = K.costOf('barracks');
          const short = G.res.qe < cost ? 'A Training Yard costs ' + cost + ' Quickening and you have ' + Math.floor(G.res.qe) + '. Your Crofters are bringing more in: give them a few seconds. ' : '';
          hint(short ? short + 'Then select a Crofter, press B, then W.' : 'Select a Crofter, press B to build, then W for a Training Yard. Click open ground near the Bothy.', null, 'B, then W, then click',
            short ? short + 'Then tap a Crofter, Build, Training Yard.' : 'Tap a Crofter, then Build, then Training Yard, then tap open ground near the Bothy.', 'Crofter · Build · Training Yard · tap the ground');
          if (yard) { tut.step = 3; K.audio.sfx('objective'); }
          break;
        }
        case 3: {
          const full = G.pop >= G.popCap;
          hint(yardDone ? (full ? 'Out of room! Select a Crofter, press B then Q to raise a Croft: six more kin.' : 'Click the Training Yard and train three Clansmen (Q). Bowmen (W) shoot from range.') : 'Your Crofter is building the Training Yard. More hands build faster: right-click it with others.', G.ents.find((e) => e.alive && e.type === 'barracks' && e.owner === 0), yardDone ? (full ? 'B, then Q = Croft' : 'Q = Clansman · W = Bowman') : 'Right-click the site to help',
            yardDone ? (full ? 'Out of room! Tap a Crofter, then Build, then Croft: six more kin.' : 'Tap the Training Yard and train three Clansmen (bottom right). Bowmen shoot from range.') : 'Your Crofter is building the Training Yard. More hands build faster: select another Crofter and tap the site.', yardDone ? (full ? 'Crofter · Build · Croft' : 'Training Yard · Clansman ×3') : 'Tap the site with Crofters selected');
          if (melee + ranged >= 3) { tut.step = 4; tut.t = 0; K.audio.sfx('objective'); } break;
        }
        case 4: hint('Immortals do not stay down. When one falls, only a hero can take his head. Raiders will test you first: hold your ground near the Bothy.', null, 'A + click = attack-move · F2 = select your army',
          'Immortals do not stay down. When one falls, only a hero can take his head. Raiders will test you first: hold your ground near the Bothy.', 'ARMY selects every fighter');
          if (tut.t > 14 || G.raidT < 0) { tut.step = 5; K.audio.sfx('objective'); } break;
        case 5: {
          const c = G.chief && G.chief.alive ? G.chief : null;
          const body = 'The Chieftain waits in his camp to the north-east. He only wants The Kylander, but when he is hurt his kin come running: bring your Clansmen to hold them off. Let The Kylander do the Chieftain himself for a clean Quickening; if anyone else draws his blood, it turns dark.';
          hint(body, c, 'Q = Lightning Lunge · A + click = attack-move', body, 'ARMY, then tap near the camp · Lunge button');
          if (c && c.downed) tut.step = 6;
          break;
        }
        case 6: {
          const c = G.chief && G.chief.alive ? G.chief : null;
          hint('He is down, but he will get up in seconds. Select The Kylander and right-click the fallen Chieftain: taking a head is always your call.', c, 'Right-click the fallen Chieftain',
            'He is down, but he will get up in seconds. Tap The Kylander, then tap the fallen Chieftain: taking a head is always your call.', 'Tap the Kylander, then the fallen Chieftain');
          if (c && !c.downed) tut.step = 5;
          break;
        }
        default: G.hint = null;
      }
    } else G.hint = null;
    // the first raid comes at 1:30 whatever you are doing, announced fifteen seconds before (the tutorial
    // promises it); after that the enemy commander picks its own moments
    if (G.chief && G.chief.alive && !G.over) {
      if (!G.firstRaid && G.time >= 75) {
        G.firstRaid = 'warned';
        K.alert('Raiders are gathering on the old track. They will hit the Bothy in fifteen seconds: pull your people in close.', W(33), W(13), 0, true);
        K.say('kylander', 'The Kylander', 'Here they come. Stay near the Bothy.', 4);
      } else if (G.firstRaid === 'warned' && G.time >= 90) {
        G.firstRaid = 'sent'; G.raidT = -1;
        const us = wave(G, ['raider', 'raider', 'raider'], { x: W(33), y: W(13) }, hq ? { x: hq.x, y: hq.y } : G.startPos, { msg: 'The first raid: three raiders down the old track, straight at the Bothy!' });
        if (K.commander) K.commander.adopt(G, us, hq ? { x: hq.x, y: hq.y } : G.startPos);
      }
    }
  },
  on: {
    beheaded(G, d) {
      if (d.ent === G.chief && d.by.owner === 0) {
        complete(G, 'head');
        if (!d.dark) complete(G, 'clean');
        else { const o = getObj(G, 'clean'); o.failed = true; }
        K.winAfterMoment('The glen is quiet. The stones hum. You are not the youngest immortal anymore.');
        K.say('kylander', 'The Kylander', d.dark ? 'That was not a fair fight. It felt... good. That is the problem.' : 'Fair and square. Nobody tell him I was nervous.', 5);
      }
    },
    down(G, d) { if (d.ent === G.chief) K.say(null, 'The Chieftain falls', 'He is down. Take his head before he gets up!', 4); },
    revived(G, d) { if (d.ent === G.chief) K.say(null, 'The Chieftain', 'He is back on his feet. Immortals, eh?', 3); },
  },

};

// ==================================================================== M2 ====
const M2 = {
  thumb: [30, 23], id: 'm2', era: 'paris', name: 'Heads Will Roll', date: '1789',
  heroes: ['kylander', 'darichris'],
  blurb: 'A city about to lose its head. A monk who lives on Holy Ground. A Marquis with a collection.',
  briefing: [
    'Paris, July 1789. The city is busy losing its head. The Marquis would like to add yours to his collection.',
    'Darichris keeps an abbey on Holy Ground and a cellar full of mead. Nobody can fight on his ground, so the Marquis plans to burn the Bell Tower beside it instead.',
    'Keep the Bell Tower standing until dawn. If the Marquis shows his face, take it off.',
  ],
  goals: ['Keep the Bell Tower standing until dawn', 'Optional: take the Marquis’s head'],
  reward: { items: ['scarf'], text: 'Tartan Scarf', bonus: { marquis: 'rapier' } },
  // the story waves keep their timing; the commander chooses which bridge (the one you guard worse),
  // pulls broken waves back across the river, and between waves sends small parties after your porters
  commander: {
    name: 'Hired blades', units: ['blade', 'blade', 'fusilier'], sites: ['recruit_post'], rally: [30, 13],
    rate: 0.5, cap: -2, firstAttack: 140, outpost: 'Recruiting Post', buildSites: [[23, 12], [36, 12], [50, 12]],
  },
  build(G) {
    const m = MB('paris', 60, 42, 1789);
    m.rect(0, 0, 59, 41, T.GROUND);
    // the Seine with quays and two bridges
    m.rect(0, 18, 59, 22, T.WATER);
    m.rect(0, 17, 59, 17, T.ROCK); m.rect(0, 23, 59, 23, T.ROCK);
    m.rect(12, 17, 14, 23, T.BRIDGE); m.rect(44, 17, 46, 23, T.BRIDGE);
    // boulevards
    m.rect(0, 14, 59, 15, T.ROAD); m.rect(0, 25, 59, 26, T.ROAD);
    m.rect(12, 0, 14, 16, T.ROAD); m.rect(44, 0, 46, 16, T.ROAD);
    m.rect(12, 24, 14, 41, T.ROAD); m.rect(44, 24, 46, 41, T.ROAD);
    m.rect(24, 24, 25, 41, T.ROAD); m.rect(36, 27, 37, 41, T.ROAD);
    // city blocks (north bank)
    const blocks = [[2, 2, 8, 4], [2, 8, 8, 4], [17, 2, 8, 3], [17, 7, 6, 4], [27, 3, 7, 4], [27, 9, 6, 3], [36, 2, 6, 3], [49, 13, 6, 0]];
    for (const [x, y, w, h] of blocks) if (h > 0) m.struct(x, y, w, h, {});
    // the Marquis's hôtel
    m.struct(48, 2, 9, 4, { roof: '#3a3f55', wall: '#e8dcc0' });
    // south bank blocks
    for (const [x, y, w, h] of [[16, 34, 6, 4], [27, 36, 7, 3], [39, 30, 4, 4], [48, 28, 8, 4], [49, 35, 7, 4], [2, 38, 7, 3]]) m.struct(x, y, w, h, {});
    // the abbey and its cloister
    m.rect(27, 27, 33, 31, T.HOLY);
    m.struct(27, 24, 7, 3, { cross: true, wall: '#c8bea6', roof: '#5c6878', door: false });
    m.decor('candles', 30, 29); m.decor('flowers', 28, 30.5); m.decor('flowers', 32.5, 28);
    m.light(30, 29, 3.2, '#ffd080', 0.3);
    // gardens and trees
    m.rect(3, 28, 10, 33, T.ALT); m.rect(50, 8, 56, 11, T.ALT);
    for (const [x, y] of [[4, 29], [9, 29], [4, 33], [21, 28], [21, 31], [39, 27], [51, 9], [55, 9], [17, 12], [22, 12], [35, 12], [38, 37]]) m.set(x, y, T.TREE);
    // lanterns & fires
    for (const [x, y] of [[11, 16], [15, 16], [11, 24], [15, 24], [43, 16], [47, 16], [43, 24], [47, 24], [23, 26.8], [38, 26.8], [6, 26.8], [52, 26.8], [20, 13.8], [33, 13.8]]) { m.decor('lantern', x, y); m.light(x, y, 2.6, '#ffc060', 0.4); }
    for (const [x, y] of [[30, 13.5], [8, 13.6], [52, 12.5]]) { m.decor('bonfire', x, y); m.light(x, y, 3.4, '#ff8a30', 0.6); }
    for (const [x, y] of [[18, 26.6], [41, 34], [9, 36], [33, 33.8]]) m.decor('barrel', x, y);
    m.decor('cart', 22, 33);
    G.startPos = { x: W(10), y: W(32) };
    G.bridges = [{ x: W(13), y: W(16) }, { x: W(45), y: W(16) }];
    return finalize(m);
  },
  populate(G) {
    K.spawnBuilding('hq', 0, 7, 33, true);
    K.spawnBuilding('barracks', 0, 15, 28, true);
    K.spawnBuilding('house', 0, 4, 37, true);
    G.bell = K.spawnBuilding('bell', 0, 34, 28, true);
    G.bell.name = 'Bell Tower';
    for (const [x, y, a] of [[5, 26, 450], [17, 31, 500], [20, 37, 450], [10, 40, 400], [41, 37, 450], [22, 28, 400], [9, 10, 450], [52, 11, 400], [31, 37, 300]]) K.spawnStone(x, y, a);
    K.spawnUnit('kylander', 0, W(12), W(31));
    K.spawnUnit('darichris', 0, W(30), W(29));
    for (let i = 0; i < 4; i++) K.spawnUnit('worker', 0, W(9 + i), W(31));
    K.spawnUnit('melee', 0, W(31), W(32)); K.spawnUnit('melee', 0, W(33), W(32));
    K.spawnUnit('ranged', 0, W(35), W(31));
    const p1 = K.spawnBuilding('recruit_post', 1, 40, 8, true); p1.spawner = { type: ['blade', 'fusilier'], every: 40, cap: 3, leash: 6 };
    const p2 = K.spawnBuilding('recruit_post', 1, 19, 11, true); p2.spawner = { type: 'blade', every: 40, cap: 3, leash: 6 };
    guards(G, ['blade', 'blade', 'fusilier'], 50, 8, 6);
    G.res.qe = 320;
    for (const w of G.ents.filter((e) => e.worker)) K.autoGather(w);
  },
  start(G) {
    obj(G, 'dawn', 'Keep the Bell Tower standing until dawn', { progress: '7:00' });
    obj(G, 'marquis', 'Optional: take the Marquis’s head', { optional: true });
    obj(G, 'confess', 'Optional: Darichris hears a Confession (W on Holy Ground, with The Kylander beside him)', { optional: true });
    G.dawnT = 420; G.waveI = 0;
    G.waves = [
      { t: 45, list: ['blade', 'blade', 'blade'], b: 0 },
      { t: 105, list: ['blade', 'blade', 'blade', 'fusilier', 'fusilier'], b: 1 },
      { t: 170, list: ['blade', 'blade', 'blade', 'blade', 'fusilier', 'fusilier'], b: 0 },
      { t: 235, list: ['marquis', 'blade', 'blade', 'blade', 'fusilier', 'fusilier'], b: 1, marquis: true },
      { t: 300, list: ['blade', 'blade', 'blade', 'fusilier', 'fusilier'], b: 0 },
      { t: 300, list: ['blade', 'blade', 'fusilier', 'fusilier'], b: 1 },
      { t: 365, list: ['blade', 'blade', 'blade', 'blade', 'fusilier', 'fusilier', 'fusilier'], b: 2 },
    ];
    K.say('darichris', 'Darichris', 'You are bleeding on my flagstones. Mead? Then we defend the tower.', 6);
  },
  update(G, dt) {
    G.dawnT -= dt;
    const o = getObj(G, 'dawn'); o.progress = K.fmtTime(G.dawnT);
    while (G.waveI < G.waves.length && G.time >= G.waves[G.waveI].t) {
      const w = G.waves[G.waveI++];
      let list = w.list.slice();
      if (G.marquisDead) list = list.slice(0, Math.max(2, list.length - 2));
      if (w.marquis && G.marquisDead) list = list.filter((x) => x !== 'marquis');
      // which bridge: whichever south end you are guarding worse
      let b = w.b, thin = false;
      if (b !== 2 && K.commander) {
        const ends = G.bridges.map((p) => ({ x: p.x, y: p.y + 9 * TILE }));
        b = K.commander.weakest(G, ends, 8);
        thin = K.commander.playerStrength(G, ends[b].x, ends[b].y, 8 * TILE) < K.commander.playerStrength(G, ends[1 - b].x, ends[1 - b].y, 8 * TILE);
      }
      const from = b === 2 ? null : { x: G.bridges[b].x, y: G.bridges[b].y - 6 * TILE };
      const target = G.bell && G.bell.alive ? { x: G.bell.x, y: G.bell.y } : G.startPos;
      const side = b ? 'east' : 'west';
      if (from) {
        const us = wave(G, list, from, target, { msg: (w.marquis ? 'The Marquis rides out across the ' + side + ' bridge' : 'Hired blades are crossing the ' + side + ' bridge') + (thin ? ', where your line is thinnest.' : '.') });
        const mq = us.find((u) => u.type === 'marquis'); if (mq) { G.marquis = mq; K.say(null, 'The Marquis', 'Burn the tower. Bring me the monk’s friends. Heads first.', 5); }
        if (K.commander) K.commander.adopt(G, us, target);
      } else {
        wave(G, list.slice(0, 4), { x: G.bridges[0].x, y: G.bridges[0].y - 6 * TILE }, target, { msg: 'The last push. Both bridges!' });
        wave(G, list.slice(4), { x: G.bridges[1].x, y: G.bridges[1].y - 6 * TILE }, target, { silent: true });
      }
    }
    if (!G.bell || !G.bell.alive) K.loseMission('The Bell Tower fell. Paris will not hear the bells at dawn. (It will be busy anyway.)');
    else if (G.dawnT <= 0) { complete(G, 'dawn'); K.winMission('Dawn. The bells ring over Paris. Darichris pours a celebratory mead at seven in the morning.'); }
    G.hint = null;
  },
  on: {
    beheaded(G, d) {
      if (d.ent.type === 'marquis' && d.by.owner === 0) {
        G.marquisDead = true; complete(G, 'marquis');
        K.say('darichris', 'Darichris', 'His collection is short one head. His own. Mead all round.', 5);
      }
    },
    confessed(G) { complete(G, 'confess'); },
  },
};

// ==================================================================== M3 ====
const M3 = {
  thumb: [30, 19], id: 'm3', era: 'campus', name: 'Freshman Orientation (Again)', date: '1998',
  heroes: ['kylander', 'potzer', 'darichris'],
  blurb: 'A rainy college town. A roommate in sunglasses. A fraternity of very young immortals.',
  briefing: [
    'Oregon State, Corvallis, 1998. It rains. You enrol under a new name, again, and draw a room in Cauthorn Hall. Your new roommate wears sunglasses indoors and keeps a katana under the bunk. So do you.',
    'Three ley stones on campus hum with old power: the Kerr Library steps, the Library Quad and the gates of Parker Stadium. A fraternity of young immortals from Greek Row wants them, and their Rush Chair wants your heads for his trophy wall.',
    'Hold at least two of the three for two minutes in total. Darichris keeps Holy Ground on the Memorial Union lawn. Then go to class. Or don’t.',
  ],
  goals: ['Hold two of the three ley stones for 2:00 in total', 'Optional: take the Rush Chair’s head'],
  reward: { items: ['sneakers'], text: 'Black-and-White Sneakers', bonus: { rush: 'ledger' } },
  // the frat goes for whichever ley stone you hold most weakly (or an unclaimed one), sits on it, and
  // rushes Cauthorn when it is left open
  commander: {
    name: 'Frat brothers', units: ['pledge', 'pledge', 'slinger', 'varsity'], sites: ['frathouse'], rally: [31, 8],
    firstAttack: 55, outpost: 'Rush Table', buildSites: [[24, 7], [36, 7], [12, 6], [50, 6]],
    extraTargets: (G) => G.leys.filter((l) => l.owner !== 1).map((l) => ({ x: l.x, y: l.y, value: l.owner === 0 ? 5 : 2.5, label: l.name, hold: true })),
  },
  build(G) {
    const m = MB('campus', 62, 44, 1994);
    m.rect(0, 0, 61, 43, T.GROUND);
    m.scatter(T.ALT, 0.66, 6, 4);
    // the river on the east
    m.ellipse(60, 22, 4, 30, T.WATER, 0.6);
    // walkways
    m.rect(0, 20, 55, 21, T.ROAD); m.rect(30, 0, 31, 43, T.ROAD); m.rect(8, 10, 54, 10, T.ROAD); m.rect(8, 32, 54, 32, T.ROAD);
    m.rect(8, 10, 8, 36, T.ROAD); m.rect(50, 10, 50, 36, T.ROAD);
    m.line([[30, 20], [40, 26], [52, 22]], 1, T.ROAD); m.line([[30, 20], [20, 16], [10, 16]], 1, T.ROAD);
    // campus buildings (brick)
    // Oregon State buildings, as they were named in 1998 (the library is mid-renovation; Parker Stadium is not Reser yet)
    for (const [x, y, w, h, label] of [[12, 12, 7, 3, 'Kerr Library (under scaffolding)'], [21, 12, 6, 3, 'Kidder Hall'], [34, 12, 7, 3, 'Kerr Administration'], [43, 12, 6, 3, 'Gill Coliseum'], [12, 24, 6, 4, 'Fairbanks Hall'], [34, 24, 5, 4, 'Benton Hall'], [41, 28, 6, 3, 'Milam Hall'], [17, 36, 7, 4, 'Poling Hall'], [38, 37, 8, 3, 'Sackett Hall'], [2, 2, 5, 5, 'Dixon Rec Center']]) m.struct(x, y, w, h, { label });
    m.labels = [{ x: 56, y: 27.5, text: 'PARKER STADIUM →' }, { x: 31, y: 2.5, text: 'GREEK ROW' }, { x: 59.5, y: 40, text: 'WILLAMETTE RIVER' }];
    // frat row (north)
    m.rect(14, 1, 48, 8, T.GROUND);
    // the chapel on holy ground
    m.rect(11, 30, 15, 33, T.HOLY);
    m.struct(11, 28, 5, 2, { door: false, wall: '#b0a898', label: 'Memorial Union' });
    m.holyName = 'the Memorial Union lawn';
    m.decor('candles', 13, 31.5); m.light(13, 31.5, 3, '#ffd080', 0.3);
    // oaks
    for (let x = 4; x < 56; x += 5) { if (Math.abs(x - 30) > 2) { m.set(x, 19, T.TREE); m.set(x + 2, 22, T.TREE); } }
    for (const [x, y] of [[26, 16], [36, 17], [24, 27], [37, 34], [22, 33], [45, 18], [16, 18], [53, 30], [6, 30], [55, 14]]) m.set(x, y, T.TREE);
    // lamps
    for (const [x, y] of [[29, 9.7], [32, 9.7], [29, 19.7], [32, 22.3], [29, 31.7], [32, 31.7], [7.8, 20], [50.6, 20], [20, 31.6], [42, 31.6]]) { m.decor('lamp', x, y); m.light(x, y - 0.4, 2.8, '#ffe0a0', 0.05); }
    for (const [x, y] of [[33, 36], [27, 41], [20, 22], [44, 23]]) m.decor('bike', x, y);
    for (const [x, y] of [[23.5, 11.8], [36.5, 11.8], [14, 23.8]]) m.decor('poster', x, y);
    m.decor('bench', 27, 18.6); m.decor('bench', 34, 22.6);
    G.startPos = { x: W(30), y: W(38) };
    return finalize(m);
  },
  populate(G) {
    K.spawnBuilding('hq', 0, 27, 37, true);
    K.spawnBuilding('house', 0, 24, 40, true);
    for (const [x, y, a] of [[25, 35, 450], [35, 36, 450], [27, 42, 400], [34, 41, 400], [19, 26, 450], [45, 25, 450], [28, 28, 400], [8, 5, 400], [55, 7, 400]]) K.spawnStone(x, y, a);
    K.spawnUnit('kylander', 0, W(29), W(35));
    K.spawnUnit('potzer', 0, W(32), W(35));
    K.spawnUnit('darichris', 0, W(13), W(31.5));
    for (let i = 0; i < 4; i++) K.spawnUnit('worker', 0, W(26 + i), W(34));
    K.spawnUnit('melee', 0, W(31), W(33)); K.spawnUnit('melee', 0, W(33), W(33));
    G.leys = [K.spawnLey(10, 15, 'the Kerr Library steps'), K.spawnLey(31, 18, 'the Library Quad'), K.spawnLey(52, 22, 'the Parker Stadium gates')];
    const f1 = K.spawnBuilding('frathouse', 1, 19, 3, true); f1.spawner = { type: ['pledge', 'pledge', 'slinger'], every: 35, cap: 4, leash: 7 };
    const f2 = K.spawnBuilding('frathouse', 1, 40, 3, true); f2.spawner = { type: ['pledge', 'slinger', 'varsity'], every: 40, cap: 4, leash: 7 };
    G.rush = K.spawnUnit('rushchair', 1, W(31), W(5), { guard: true, leash: 7 });
    guards(G, ['varsity', 'pledge', 'pledge'], 31, 13, 6);
    guards(G, ['pledge', 'slinger'], 50, 21, 5);
    guards(G, ['pledge', 'slinger'], 10, 14, 5);
    G.res.qe = 220;
    for (const w of G.ents.filter((e) => e.worker)) K.autoGather(w);
  },
  start(G) {
    obj(G, 'hold', 'Hold two ley stones (Kerr Library, Library Quad, Parker Stadium) for 2:00', { progress: '0:00 / 2:00' });
    obj(G, 'rush', 'Optional: take the Rush Chair’s head', { optional: true });
    G.holdT = 0; G.retakeT = 50; G.raidT = 100;
    K.say('potzer', 'The Potzer', 'I’m not here for your head. I’m here for the top bunk in Cauthorn.', 5);
    K.say('darichris', 'Darichris', 'The Memorial Union lawn is Holy Ground this term. I checked with housing.', 5);
    K.say('kylander', 'The Kylander', 'Half the library is scaffolding. Renovation, they say. Done by next year. I have heard that before.', 6);
  },
  update(G, dt) {
    const held = G.leys.filter((l) => l.owner === 0).length;
    if (held >= 2) G.holdT += dt;
    const o = getObj(G, 'hold'); o.progress = K.fmtTime(G.holdT) + ' / 2:00' + (held >= 2 ? ' · holding' : '');
    if (G.holdT >= 120) { complete(G, 'hold'); K.winMission('The ley stones settle. Freshman year: passed. Roommate: acquired. Sunglasses: still on.'); }
    // retakes and raids on Cauthorn are the enemy commander's call now (ai.js)
    G.hint = null;
  },
  on: {
    beheaded(G, d) {
      if (d.ent === G.rush && d.by.owner === 0) { complete(G, 'rush'); G.rushDead = true; K.say('potzer', 'The Potzer', 'Rush week is cancelled.', 4); }
    },
    ley(G, d) { if (d.owner === 0) K.say(null, 'Ley stone', 'You hold ' + d.ent.name + '.', 3); else if (d.owner === 1) K.alert('The frat took ' + d.ent.name + '.', d.ent.x, d.ent.y, 0); },
  },
};

// ==================================================================== M4 ====
const M4 = {
  thumb: [31, 21], id: 'm4', era: 'hotel', name: 'The Gathering', date: '2017',
  heroes: ['kylander', 'potzer', 'darichris'],
  blurb: 'A convention hotel by the airport. A horde of younger immortals. A legend in a long coat.',
  briefing: [
    'Los Angeles, October 2017. A fan convention in a hotel by the airport, which is the most likely place on Earth to find an immortal.',
    'A horde of younger immortals has taken over three panel rooms. Their leader is a legend in a long coat, and he is waiting by the pool.',
    'Shut down the panel rooms. Then take his head. You will not be able to do it alone. History says you didn’t.',
  ],
  goals: ['Shut down the three Panel Rooms', 'Take the Long Coat’s head'],
  reward: { items: ['duster'], text: 'Long Brown Duster' },
  commander: {
    name: 'Fans', units: ['fanboy', 'fanboy', 'younger', 'propgunner'], sites: ['panelroom'], rally: [31, 12],
    firstAttack: 80, outpost: 'Bootleg Merch Booth', buildSites: [[23, 12], [38, 12], [20, 26]],
    until: (G) => !G.panels.some((p) => p.alive),
  },
  build(G) {
    const m = MB('hotel', 62, 44, 2017);
    m.rect(0, 0, 61, 43, T.GROUND);
    // parking lot (south)
    m.rect(0, 31, 61, 43, T.ROAD);
    for (let x = 6; x < 58; x += 6) for (const y of [34, 40]) if (!(x > 2 && x < 16 && y === 34)) { if (K.hash2(x, y, 3) < 0.55) m.struct(x, y, 2, 1, { kind: 'car', color: K.pick(['#6a7a9a', '#9a2a2a', '#d8d8d8', '#2a2a2a', '#3a6a5a'], K.rng(x * 31 + y)) }); }
    // landscaping
    m.rect(0, 28, 61, 30, T.ALT); m.rect(22, 12, 40, 14, T.ALT);
    for (let x = 2; x < 60; x += 4) if (x < 26 || x > 36) m.set(x, 29, T.TREE);
    // the hotel tower (north)
    m.struct(20, 1, 22, 7, { wall: '#d4c4a6', roof: '#8a8782' });
    // west ballroom: carpet with walls and doors
    m.rect(2, 8, 17, 24, T.FLOOR);
    m.rect(2, 8, 17, 8, T.WALL); m.rect(2, 24, 17, 24, T.WALL); m.rect(2, 8, 2, 24, T.WALL); m.rect(17, 8, 17, 24, T.WALL);
    m.set(17, 15, T.FLOOR); m.set(17, 16, T.FLOOR); m.set(17, 17, T.FLOOR); m.set(9, 24, T.FLOOR); m.set(10, 24, T.FLOOR); m.set(11, 24, T.FLOOR);
    m.rect(9, 16, 9, 22, T.WALL); m.set(9, 19, T.FLOOR);
    m.struct(4, 10, 4, 2, { kind: 'stage' });
    // east wing with the prayer room
    m.rect(44, 8, 59, 24, T.FLOOR);
    m.rect(44, 8, 59, 8, T.WALL); m.rect(44, 24, 59, 24, T.WALL); m.rect(44, 8, 44, 24, T.WALL); m.rect(59, 8, 59, 24, T.WALL);
    m.set(44, 15, T.FLOOR); m.set(44, 16, T.FLOOR); m.set(44, 17, T.FLOOR); m.set(51, 24, T.FLOOR); m.set(52, 24, T.FLOOR); m.set(53, 24, T.FLOOR);
    m.rect(45, 13, 49, 13, T.WALL); m.rect(49, 9, 49, 12, T.WALL); m.set(47, 13, T.FLOOR);
    m.rect(45, 9, 48, 12, T.HOLY);
    m.decor('candles', 46.5, 10.6); m.light(46.5, 10.5, 2.5, '#ffd080', 0.3);
    // pool courtyard
    m.rect(23, 15, 39, 27, T.GROUND);
    m.rect(27, 18, 35, 23, T.WATER);
    for (const [x, y] of [[24, 17], [38, 17], [24, 26], [38, 26]]) m.set(x, y, T.TREE);
    for (const [x, y] of [[26, 25.2], [28, 25.2], [34, 25.2], [36, 25.2]]) m.decor('lounger', x, y);
    for (const [x, y, c] of [[25.5, 20.5, '#b3242b'], [37, 21, '#2a6aa0']]) m.decor('umbrella', x, y, { c });
    m.light(31, 20.5, 6, '#30d0ff', 0.08);
    // lobby forecourt & signage
    m.rect(26, 8, 35, 11, T.ROAD);
    m.decor('sign', 24, 11, { c: '#1a1a20' }); m.decor('sign', 39, 11, { c: '#1a1a20' });
    for (const [x, y] of [[20, 30.6], [41, 30.6], [8, 30.6], [52, 30.6], [26, 14.6], [36, 14.6], [21, 9], [41, 9]]) { m.decor('lamp', x, y); m.light(x, y - 0.4, 3, '#ffe9c0', 0.03); }
    for (const [x, y, c] of [[22, 7.5, '#ff4fa3'], [40, 7.5, '#3fe0ff'], [31, 7.5, '#ffd36b']]) m.light(x, y, 3.2, c, 0.1);
    G.startPos = { x: W(10), y: W(37) };
    return finalize(m);
  },
  populate(G) {
    K.spawnBuilding('hq', 0, 7, 35, true);
    K.spawnBuilding('barracks', 0, 13, 36, true);
    K.spawnBuilding('house', 0, 4, 40, true); K.spawnBuilding('house', 0, 18, 40, true);
    for (const [x, y, a] of [[11, 33, 450], [3, 33, 450], [16, 33, 400], [12, 42, 450], [22, 37, 400], [24, 21, 450], [40, 37, 450], [38, 14, 400], [56, 30, 400]]) K.spawnStone(x, y, a);
    K.spawnUnit('kylander', 0, W(10), W(39));
    K.spawnUnit('potzer', 0, W(12), W(39));
    K.spawnUnit('darichris', 0, W(14), W(39));
    for (let i = 0; i < 5; i++) K.spawnUnit('worker', 0, W(6 + i), W(39));
    for (let i = 0; i < 4; i++) K.spawnUnit('melee', 0, W(9 + i), W(41));
    K.spawnUnit('ranged', 0, W(13), W(41)); K.spawnUnit('ranged', 0, W(14), W(41));
    G.panels = [K.spawnBuilding('panelroom', 1, 11, 18, true), K.spawnBuilding('panelroom', 1, 29, 9, true), K.spawnBuilding('panelroom', 1, 52, 18, true)];
    G.panels[0].spawner = { type: ['fanboy', 'younger', 'propgunner'], every: 40, cap: 3, leash: 6 };
    G.panels[1].spawner = { type: ['fanboy', 'younger', 'fanboy'], every: 40, cap: 3, leash: 6 };
    G.panels[2].spawner = { type: ['propgunner', 'younger', 'fanboy'], every: 40, cap: 3, leash: 6 };
    guards(G, ['younger', 'fanboy', 'propgunner'], 12, 21, 6);
    guards(G, ['younger', 'fanboy', 'fanboy'], 31, 13, 6);
    guards(G, ['younger', 'fanboy', 'propgunner'], 52, 21, 6);
    G.res.qe = 250;
    for (const w of G.ents.filter((e) => e.worker)) K.autoGather(w);
  },
  start(G) {
    obj(G, 'panels', 'Shut down the three Panel Rooms', { progress: '0/3' });
    obj(G, 'coat', 'Take the Long Coat’s head', { hidden: true });
    G.raidT = 100;
    K.say('kylander', 'The Kylander', 'Remember: we are just here for the panels.', 4);
    K.say('potzer', 'The Potzer', 'I am here for the hotel bar.', 4);
  },
  update(G, dt) {
    const left = G.panels.filter((p) => p.alive).length;
    const o = getObj(G, 'panels'); o.progress = (3 - left) + '/3';
    if (left === 0 && !G.coat) {
      complete(G, 'panels');
      getObj(G, 'coat').hidden = false;
      G.coat = K.spawnUnit('longcoat', 1, W(31), W(16), { guard: true, leash: 9 });
      K.fx.bolt(G.coat.x, G.coat.y - 600, G.coat.x, G.coat.y - 20, { w: 5, life: 0.5, branches: 4 });
      K.fx.flash(0.5); K.audio.sfx('thunder', 1);
      guards(G, ['younger', 'younger', 'younger'], 31, 25, 6);
      K.say(null, 'The Long Coat', 'There can be only one. You two are welcome to try anyway.', 6);
      K.say(null, 'Watcher’s note', 'He cannot be beaten by a single fighter. It will take two of you. Everyone knows how that ends.', 7);
      K.alert('The Long Coat waits by the pool.', G.coat.x, G.coat.y, 0);
      const k = heroOn(G, 'kylander') || heroOn(G, 'potzer');
      if (k) {
        K.spawnUnit('cameo_a', 0, k.x - 30, k.y + 20, { ttl: 50 }); K.spawnUnit('cameo_b', 0, k.x + 30, k.y + 20, { ttl: 50 });
        K.say(null, 'Uncredited', 'Two strangers in leather step out of the elevator. They do not give their names.', 5);
      }
    }
    // raids while the panels run are the enemy commander's call now (ai.js)
    G.hint = null;

  },
  on: {
    beheaded(G, d) {
      if (d.ent === G.coat && d.by.owner === 0) {
        complete(G, 'coat'); K.winAfterMoment('History will call it a fair fight. It was not. Something dark came home with both of you that night.');
        K.say('potzer', 'The Potzer', '...That felt wrong.', 4);
        K.say('kylander', 'The Kylander', 'It was two-on-one. It was always going to feel wrong.', 5);
      }
    },
    down(G, d) { if (d.ent === G.coat) { d.ent.forceDark = true; K.say(null, 'The Long Coat', 'Down. Take it. Both of you. That is how the story goes.', 4); } },
  },
};

// ==================================================================== M5 ====
const M5 = {
  thumb: [31, 28], id: 'm5', era: 'reunion', name: 'The Reunion', date: '2027',
  heroes: ['kylander', 'potzer', 'darichris'],
  blurb: 'Back in Corvallis, in the rain. Everyone came. Everyone is a suspect. Nobody stays dead.',
  briefing: [
    'Corvallis, 2027. A reunion, they called it. Everyone knows what it is really for. Nobody says it.',
    'Someone has been taking heads in town, and every guest has a reason to be here. Question the four suspects. Watch your back.',
    'And whatever came home with you in 2017 is still growing. Darichris has made the MU Quad Holy Ground for the night, in front of the Memorial Union, if you want to talk about it.',
  ],
  goals: ['Question the four suspects', 'Unmask the killer and take his head'],
  reward: { items: [], text: '' },
  commander: {
    name: 'Hooded figures', units: ['muscle', 'hooded', 'lookout', 'muscle'], sites: ['van'], rally: [28, 9],
    firstAttack: 80, outpost: 'Hooded Camp', buildSites: [[24, 4], [40, 9], [12, 9]],
    until: (G) => G.elder && !G.elder.alive,
  },
  build(G) {
    const m = MB('reunion', 64, 46, 2027);
    m.rect(0, 0, 63, 45, T.GROUND);
    // river on the east and a footbridge
    m.rect(58, 0, 63, 45, T.WATER); m.rect(57, 0, 57, 45, T.ROCK); m.rect(57, 20, 63, 21, T.BRIDGE);
    // sidewalks around blocks
    for (const y of [8, 18, 28]) m.rect(0, y, 56, y, T.ROAD);
    for (const x of [14, 28, 42]) m.rect(x, 0, x, 45, T.ROAD);
    // town blocks with neon
    const neon = ['#ff4fa3', '#3fe0ff', '#ffd36b', '#9a6bff'];
    // Oregon State and Corvallis, as named in 2027
    for (const [x, y, w, h, i, label] of [[2, 2, 9, 4, 0, 'Bars on Monroe Ave'], [17, 2, 8, 4, 1, 'Weatherford Hall'], [31, 2, 8, 4, 2, 'Reser Stadium'], [45, 3, 8, 3, 3, 'Gill Coliseum'], [2, 11, 8, 5, 1, 'Kidder Hall'], [17, 11, 8, 5, 3, 'The Valley Library'], [31, 12, 8, 4, 0, 'Kerr Administration'], [46, 11, 7, 5, 2, 'Dixon Rec Center'], [2, 21, 8, 4, 2, 'Cauthorn Hall'], [17, 21, 8, 4, 0, 'Fairbanks Hall'], [45, 21, 8, 4, 1, 'Snell Hall'], [2, 37, 7, 5, 3, 'Benton Hall'], [46, 37, 8, 5, 0, 'Milam Hall'], [17, 39, 7, 4, 2, 'The Women’s Building']]) {
      m.struct(x, y, w, h, { neon: neon[i], label });
      m.light(x + 3, y + h - 0.2, 3.2, neon[i], 0.15);
    }
    m.holyName = 'the MU Quad';
    m.labels = [{ x: 60, y: 30, text: 'WILLAMETTE RIVER' }, { x: 50, y: 7.2, text: 'FARMERS’ MARKET' }];
    // memorial garden (holy ground)
    m.rect(27, 30, 36, 35, T.HOLY);
    for (const [x, y] of [[28, 31], [35, 31], [28, 34.5], [35, 34.5], [31.5, 32.8]]) { m.decor('candles', x, y); m.light(x, y, 1.8, '#ffc870', 0.35); }
    m.decor('flowers', 30, 33.6, { c: '#f0f0f0' }); m.decor('flowers', 33, 33.8, { c: '#f0d020' }); m.decor('flowers', 31.5, 31, { c: '#e04060' });
    // parks
    m.rect(45, 29, 54, 35, T.ALT); m.rect(2, 29, 10, 34, T.ALT);
    for (const [x, y] of [[46, 30], [52, 33], [4, 30], [9, 33], [20, 31], [38, 31], [25, 25], [39, 24], [12, 14], [44, 14]]) m.set(x, y, T.TREE);
    // farmer's market stall & bar signs
    m.decor('umbrella', 50, 8.6, { c: '#3a8a3a' }); m.decor('flowers', 48, 9.8, { c: '#f0d020' }); m.decor('flowers', 51, 10, { c: '#e04060' });
    for (const [x, y] of [[14.4, 7.5], [28.4, 7.5], [42.4, 7.5], [14.4, 17.5], [28.4, 17.5], [42.4, 17.5], [14.4, 27.5], [42.4, 27.5], [28.4, 37], [6, 27.6], [52, 27.6]]) { m.decor('lamp', x, y); m.light(x, y - 0.4, 2.8, '#ffe9c0', 0.04); }
    for (const [x, y] of [[20, 30], [40, 36], [8, 19], [36, 9], [24, 43], [50, 19]]) m.decor('puddle', x, y);
    G.startPos = { x: W(31), y: W(39) };
    return finalize(m);
  },
  populate(G) {
    K.spawnBuilding('hq', 0, 30, 37, true);
    K.spawnBuilding('house', 0, 26, 40, true);
    K.spawnBuilding('barracks', 0, 35, 40, true);
    for (const [x, y, a] of [[25, 37, 450], [39, 37, 450], [23, 43, 400], [40, 43, 400], [16, 31, 400], [47, 31, 400], [8, 4, 400], [55, 6, 350], [31, 25, 300]]) K.spawnStone(x, y, a);
    K.spawnUnit('kylander', 0, W(29), W(36));
    K.spawnUnit('potzer', 0, W(33), W(36));
    K.spawnUnit('darichris', 0, W(31.5), W(33));
    for (let i = 0; i < 6; i++) K.spawnUnit('worker', 0, W(27 + i), W(41));
    for (const x of [28, 30, 34]) K.spawnUnit('melee', 0, W(x), W(42));
    K.spawnUnit('ranged', 0, W(36), W(43)); K.spawnUnit('ranged', 0, W(37), W(43)); K.spawnUnit('special', 0, W(33), W(43));
    G.suspects = [
      K.spawnUnit('s_action', 2, W(11), W(9.4)),
      K.spawnUnit('s_tulip', 2, W(49), W(9.6)),
      K.spawnUnit('s_polo', 2, W(6), W(26.4)),
      K.spawnUnit('s_loner', 2, W(55), W(26)),
    ];
    for (const s of G.suspects) s.face = -1;
    const v1 = K.spawnBuilding('van', 1, 20, 6, true); v1.spawner = { type: ['muscle', 'hooded', 'lookout'], every: 45, cap: 2, leash: 6 };
    const v2 = K.spawnBuilding('van', 1, 36, 6, true); v2.spawner = { type: ['muscle', 'lookout', 'hooded'], every: 45, cap: 2, leash: 6 };
    guards(G, ['hooded', 'muscle'], 22, 9, 6);
    guards(G, ['hooded', 'lookout'], 38, 9, 6);
    guards(G, ['muscle', 'lookout'], 10, 19, 6);
    guards(G, ['muscle', 'muscle'], 50, 19, 6);
    G.res.qe = 380;
    for (const w of G.ents.filter((e) => e.worker)) K.autoGather(w);
  },
  start(G) {
    obj(G, 'q', 'Question the four suspects (select a hero, then right-click a suspect)', { progress: '0/4' });
    obj(G, 'elder', 'Unmask the killer and take his head', { hidden: true });
    obj(G, 'cleanse', 'Optional: bring the Dark Quickening below 40 before the end', { optional: true });
    G.asked = new Set(); G.raidT = 90;
    K.say('darichris', 'Darichris', 'Nice turnout. Shame about the reason. The MU Quad is Holy Ground tonight.', 6);
    K.say(null, 'Watcher’s note', 'Suspects: a bar on Monroe Ave, the farmers’ market by Gill Coliseum, outside Cauthorn Hall, and down by the Willamette.', 7);
    if (G.dark >= 40) K.say('darichris', 'Darichris', 'You two look... heavy. Come and talk to me on the MU Quad before this gets worse.', 6);
  },
  update(G, dt) {
    const o = getObj(G, 'q'); o.progress = G.asked.size + '/4';
    const c = getObj(G, 'cleanse'); if (!c.done && G.dark < 40 && G.elder && G.elder.alive) complete(G, 'cleanse');
    if (G.asked.size >= 4 && !G.elder) {
      complete(G, 'q');
      getObj(G, 'elder').hidden = false;
      G.elder = K.spawnUnit('elder', 1, W(31.5), W(20.5), { guard: true, leash: 5 });
      G.elder.dmg *= 1 + G.dark / 160;
      K.fx.bolt(G.elder.x, G.elder.y - 700, G.elder.x, G.elder.y - 20, { w: 6, life: 0.6, branches: 5, col: '#efe6ff', glow: '#8a4dff' });
      K.fx.flash(0.6, '#c9b0ff'); K.audio.sfx('thunder', 1);
      guards(G, ['hooded', 'muscle', 'lookout'], 31, 19, 5);
      K.say(null, 'The Clan Elder', 'You took my kinsman’s head two-on-one. I have come to collect. With interest.', 7);
      if (G.dark > 0) K.say(null, 'Watcher’s note', 'He grows stronger on the darkness you carry. Dark Quickening: ' + Math.round(G.dark) + '. Darichris can lift it on Holy Ground.', 7);
      K.alert('The killer shows himself in front of Kerr Administration, just north of the MU Quad. He waits for you. Get ready first.', G.elder.x, G.elder.y, 0);
    }
    // raids are the enemy commander's call now (ai.js)
    G.hint = null;

  },
  on: {
    questioned(G, d) {
      const s = d.npc; if (G.asked.has(s.type)) { K.say(null, s.name, 'We have been over this.', 3); return; }
      G.asked.add(s.type);
      const by = d.by;
      switch (s.type) {
        case 's_action':
          K.say(null, s.name, 'Alibi: doing his own stunts all night at a bar on Monroe Ave, with witnesses. He brought friends, in case.', 6);
          K.spawnUnit('cameo_a', 0, s.x + 20, s.y + 30, { ttl: 60 }); K.spawnUnit('cameo_b', 0, s.x - 20, s.y + 30, { ttl: 60 });
          break;
        case 's_tulip':
          K.say(null, s.name, 'He bought tulips at the farmers’ market for the memorial on the MU Quad. Suspicious? No. Thoughtful. He insists you take a pot.', 6);
          G.lootItems = G.lootItems || []; G.lootItems.push('tulips');
          if (by.hero && by.items.filter((x) => K.ITEMS[x].slot === 'charm').length < 2) { by.items.push('tulips'); applyItems(by); }
          break;
        case 's_polo':
          K.say(null, s.name, 'Grey hair, black polo, standing outside Cauthorn Hall with a very specific memory of 1998. He knows where everyone parked. The whole town lights up for a moment.', 6);
          G.revealT = 25;
          break;
        case 's_loner': {
          K.say(null, s.name, 'Down by the Willamette, he sensed a presence tonight. It was not him. He picks up his sword and follows you.', 6);
          if (by.hero === 'potzer') K.say('potzer', 'The Potzer', '...Roommate.', 3);
          s.alive = false;
          const l = K.spawnUnit('loner', 0, s.x, s.y);
          l.face = -1;
          const amb = wave(G, ['hooded', 'hooded', 'muscle'], { x: s.x - 120, y: s.y - 120 }, { x: s.x, y: s.y }, { msg: 'Ambush by the river!' });
          void amb;
          break;
        }
      }
    },
    beheaded(G, d) {
      if (d.ent === G.elder && d.by.owner === 0) {
        complete(G, 'elder'); K.winAfterMoment('The rain stops. The candles stay lit. Somewhere, a lonely blond immortal raises a glass to an old roommate. TO BE CONTINUED?');
        K.say('kylander', 'The Kylander', 'There can be maybe some. Tonight, there are three.', 6);
      }
    },
  },
};
function applyItems(u) {
  const ratio = u.hp / u.maxHp;
  const s = K.heroStats(u.hero, u.level, u.items);
  u.maxHp = Math.round(s.hp); u.hp = u.maxHp * ratio; u.dmg = s.dmg; u.armor = s.armor; u.cd = s.cd; u.speed = s.speed * TILE; u.sight = s.sight; u.regen = s.regen; u.xpMul = s.xpMul; u.cdr = s.cdr;
}

// make every mission run its "after" hook
for (const M of [M1, M2, M3, M4, M5]) {
  const up = M.update;
  M.update = function (G, dt) { up.call(M, G, dt); if (M.after) M.after(G, dt); };
}

K.MISSIONS = [M1, M2, M3, M4, M5];
K.missionObj = { complete, getObj };
})();
