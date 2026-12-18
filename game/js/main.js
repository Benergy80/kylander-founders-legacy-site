// Kylander: The Long Gathering — boot, loop, saves
(function () {
'use strict';
const K = window.K;
const UI = K.ui;
const KEY = 'kylander.longGathering.v1';
const params = new URLSearchParams(location.search);

function defaultSave(settings) {
  return {
    version: 1, started: false, unlocked: 1, done: {},
    heroes: {
      kylander: { level: 1, xp: 0, items: [], joined: true },
      potzer: { level: 3, xp: 0, items: [], joined: false },
      darichris: { level: 2, xp: 0, items: [], joined: false },
    },
    stash: [], dark: 0, pending: {}, shithead: 0,
    settings: settings || { mute: false, music: 0.5, tutorial: true, speed: 1, difficulty: 'normal' },
  };
}
K.load = function () {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { s = null; }
  if (!s || s.version !== 1) s = defaultSave();
  s.settings = Object.assign({ mute: false, music: 0.5, tutorial: true, speed: 1, difficulty: 'normal' }, s.settings || {});
  K.save = s;
  return s;
};
K.persist = function () { try { localStorage.setItem(KEY, JSON.stringify(K.sandboxed ? K.realSave : K.save)); } catch (e) { /* private mode: play on without saving */ } };
// a jump to a later era (?mission=N, or Options → Skip to era) plays on a scratch copy of the save,
// so a quick look at 2027 never overwrites a campaign in progress
K.sandbox = function () {
  if (K.sandboxed) return;
  K.realSave = K.save;
  const copy = JSON.parse(JSON.stringify(K.save));
  copy.settings = K.save.settings; // sound, speed and difficulty changes still stick
  K.save = copy;
  K.sandboxed = true;
};
K.endSandbox = function () {
  if (!K.sandboxed) return;
  K.save = K.realSave; K.realSave = null; K.sandboxed = false;
};

K.newCampaign = function () {
  K.endSandbox();
  K.save = defaultSave(K.save && K.save.settings);
  K.save.started = true;
  K.persist();
  UI.sel.node = 0;
  UI.go('timeline');
};

const DIFF = { story: { hp: 0.8, dmg: 0.72 }, normal: null, highlander: { hp: 1.2, dmg: 1.25 } };
K.startMission = function (m) {
  const S = K.save;
  for (const k of m.heroes) S.heroes[k].joined = true;
  // build a save view holding only the heroes in this mission
  const view = Object.assign({}, S, { heroes: {} });
  for (const k of m.heroes) view.heroes[k] = S.heroes[k];
  K.game = null;
  const pre = { diffMul: DIFF[S.settings.difficulty || 'normal'] };
  // newGame reads G.diffMul while populating; set it through a hook
  const origPopulate = m.populate;
  m.populate = function (G) { G.diffMul = pre.diffMul; G.storyMode = S.settings.difficulty === 'story'; origPopulate.call(m, G); };
  const G = K.newGame(m, view);
  m.populate = origPopulate;
  G.missionIndex = K.MISSIONS.indexOf(m);
  K.render.prepare(G);
  UI.go('game');
  UI.paused = false;
  K.audio.music(m.era);
  return G;
};

// won gear goes straight onto a hero with a free slot of the right kind (heroes from this battle first);
// only when everyone is full does it wait in the stash. New players rarely found the equip screen.
K.equipOrStash = function (S, id, prefer) {
  const it = K.ITEMS[id];
  const order = (prefer || []).concat(K.HERO_ORDER).filter((k, i, a) => a.indexOf(k) === i);
  for (const k of order) {
    const h = S.heroes[k];
    if (!h || !h.joined) continue;
    const items = h.items || (h.items = []);
    const fits = it.slot === 'weapon' ? !items.some((x) => K.ITEMS[x].slot === 'weapon') : items.filter((x) => K.ITEMS[x].slot === 'charm').length < 2;
    if (fits) { items.push(id); return k; }
  }
  S.stash.push(id);
  return null;
};
// perks that would do nothing are never offered (no "lift the Dark" at Dark 0, no free mead without Darichris)
K.usefulPerks = function () {
  const S = K.save, P = S.pending || {};
  const next = K.MISSIONS[Math.min(S.unlocked, K.MISSIONS.length) - 1];
  const owned = new Set([...(S.stash || []), ...K.HERO_ORDER.flatMap((k) => (S.heroes[k] && S.heroes[k].items) || [])]);
  return K.PERKS.filter((p) => {
    if (p.id === 'cleanse') return S.dark > 0;
    if (p.id === 'mead') return !!(next && next.heroes.includes('darichris')) && !P.mead;
    if (p.id === 'item') return Object.keys(K.ITEMS).some((id) => !owned.has(id) && id !== 'tulips');
    if (p.id === 'xp') return K.HERO_ORDER.some((k) => S.heroes[k] && S.heroes[k].joined && S.heroes[k].level < K.MAX_LEVEL);
    if (p.id === 'energy') return !P.energy;
    if (p.id === 'kin') return !P.kin;
    return true;
  });
};
K.recordResult = function (G) {
  const S = K.save;
  if (!G.over.win) { K.persist(); return; }
  const m = G.mission;
  for (const k of m.heroes) {
    const h = G.heroes[k];
    if (!h) continue;
    S.heroes[k].level = h.level; S.heroes[k].xp = Math.floor(h.xp); S.heroes[k].items = h.items.slice();
  }
  S.dark = Math.round(G.dark);
  const idx = K.MISSIONS.indexOf(m);
  S.unlocked = Math.min(K.MISSIONS.length, Math.max(S.unlocked, idx + 2));
  S.done[m.id] = { dark: G.stats.darkQ > 0, time: Math.round(G.time) };
  const owned = () => new Set([...S.stash, ...K.HERO_ORDER.flatMap((k) => S.heroes[k].items || [])]);
  const give = [], who = {};
  const grant = (id) => { who[id] = K.equipOrStash(S, id, m.heroes); give.push(id); };
  for (const id of (m.reward && m.reward.items) || []) if (!owned().has(id)) grant(id);
  const bonus = (m.reward && m.reward.bonus) || {};
  if (bonus.marquis && G.marquisDead && !owned().has(bonus.marquis)) grant(bonus.marquis);
  if (bonus.rush && G.rushDead && !owned().has(bonus.rush)) grant(bonus.rush);
  G.rewardsGiven = give; G.rewardsWho = who;
  S.pending = {};
  K.persist();
};

// ------------------------------------------------------------ canvas & loop
const canvas = document.getElementById('screen');
const ctx = canvas.getContext('2d', { alpha: false });
// touch screens: no desktop cursor, touch wording, tap-to-command (see touch.js)
const coarse = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || (navigator.maxTouchPoints || 0) > 0;
UI.touchDevice = coarse;
UI.touch = coarse || params.get('touch') === '1';
function resize() {
  const w = Math.max(320, window.innerWidth), h = Math.max(240, window.innerHeight);
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  // narrow screens (phones, tablets held upright, small windows) get the compact layout: the logical
  // canvas is at most 760 wide and never drawn smaller than 1.08x, so 11 px type is ~12 CSS px or more
  const compact = w < 900 || (coarse && w < 1100 && h > w) || params.get('compact') === '1';
  let scale;
  if (compact) scale = Math.max(1.08, w / 760);
  else { scale = w < 1100 ? w / 1100 : w > 1280 ? w / 1280 : 1; if (h / scale < 620) scale = h / 620; }
  UI.compact = compact;
  UI.LW = w / scale; UI.LH = h / scale;
  UI.hudBottom = compact ? 164 : 116; UI.hudTopH = compact ? 44 : 33;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  UI.pxScale = scale * dpr;
  // a tall (portrait) screen shows the battlefield closer, so units are not specks; ?zoom= overrides
  const qz = parseFloat(params.get('zoom'));
  if (!UI.zoomed) UI.zoom = qz > 0 ? K.clamp(qz, 0.8, 2.4) : compact ? (UI.LW < 520 ? 1.15 : 1.25) : (UI.LH / UI.LW > 1.25 ? K.clamp((UI.LH - 150) / 1120, 1, 2) : 1);
  if (K.game) { K.game.cam.w = UI.LW / UI.zoom; K.game.cam.h = UI.LH / UI.zoom; K.clampCam(); }
}
window.addEventListener('resize', resize);
resize();

K.load();
K.audio.muted = !!K.save.settings.mute || params.get('mute') === '1';
K.audio.musicVol = K.save.settings.music === undefined ? 0.5 : K.save.settings.music;
UI.attach(canvas);
K.audio.music('title');

let last = performance.now(), acc = 0, errors = 0;
const STEP = 1 / 30;
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  try {
    const G = K.game;
    if (UI.screen === 'game' && G && !G.paused) {
      let speed = K.debugSpeed || K.save.settings.speed || 1;
      if (G.cine) { K.cineUpdate(dt); speed = 0.12; }
      acc += dt * speed;
      let n = 0;
      while (acc >= STEP && n < 12) { K.step(STEP); acc -= STEP; n++; }
      if (n >= 12) acc = 0;
    }
    ctx.setTransform(UI.pxScale, 0, 0, UI.pxScale, 0, 0);
    UI.frame(ctx, dt);
  } catch (e) {
    errors++;
    if (errors < 20) console.error(e);
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ------------------------------------------------------------ test hooks (harmless in play)
// jump straight to an era with the levels and gear a player would plausibly have by then
K.skipToEra = function (i) {
  K.sandbox();
  const S = K.save;
  S.started = true;
  const prog = [
    { lv: [1, 3, 2], items: [[], [], []], dark: 0 },
    { lv: [3, 3, 2], items: [['claymore'], [], []], dark: 10 },
    { lv: [4, 3, 3], items: [['claymore'], [], ['scarf']], dark: 20 },
    { lv: [5, 4, 4], items: [['claymore'], ['scarf'], ['rapier']], dark: 25 },
    { lv: [6, 5, 5], items: [['claymore', 'duster'], ['scarf', 'sneakers'], ['rapier']], dark: 50 },
  ][i];
  K.HERO_ORDER.forEach((k, j) => {
    const h = S.heroes[k];
    if (h.level < prog.lv[j]) { h.level = prog.lv[j]; h.xp = 0; }
    for (const id of prog.items[j]) if (!h.items.includes(id) && !(S.stash || []).includes(id)) h.items.push(id);
  });
  for (let j = 0; j <= i; j++) for (const k of K.MISSIONS[j].heroes) S.heroes[k].joined = true;
  S.unlocked = Math.max(S.unlocked, i + 1);
  if (S.dark < prog.dark) S.dark = prog.dark;
  K.persist();
  UI.sel.node = i;
  return K.startMission(K.MISSIONS[i]);
};

window.KG = {
  K,
  start(i) { K.save.started = true; for (let j = 0; j <= i; j++) for (const k of K.MISSIONS[j].heroes) K.save.heroes[k].joined = true; K.save.unlocked = Math.max(K.save.unlocked, i + 1); return !!K.startMission(K.MISSIONS[i]); },
  state() {
    const G = K.game; if (!G) return { screen: UI.screen };
    return {
      screen: UI.screen, time: G.time, qe: G.res.qe, pop: G.pop, cap: G.popCap, dark: G.dark, over: G.over,
      objectives: G.objectives.map((o) => ({ id: o.id, done: o.done, progress: o.progress, hidden: o.hidden })),
      heroes: Object.fromEntries(Object.entries(G.heroes).map(([k, h]) => [k, { id: h.id, x: h.x, y: h.y, hp: h.hp, max: h.maxHp, lvl: h.level, downed: h.downed, alive: h.alive }])),
      units: G.ents.filter((e) => e.alive && e.kind === 'unit').length,
    };
  },
  ents(filter) { const G = K.game; return G ? G.ents.filter((e) => e.alive && (!filter || filter(e))) : []; },
  screen(e) { const G = K.game; const s = window.innerWidth / UI.LW * (UI.zoom || 1); return { x: (e.x - G.cam.x) * s, y: (e.y - G.cam.y) * s }; },
  toScreen(x, y) { const G = K.game; const s = window.innerWidth / UI.LW * (UI.zoom || 1); return { x: (x - G.cam.x) * s, y: (y - G.cam.y) * s }; },
  center(x, y) { K.centerCam(x, y); },
  speed(s) { K.debugSpeed = s; },
  ui: UI,
};
if (params.get('speed')) K.debugSpeed = parseFloat(params.get('speed'));
if (params.get('mission')) { const i = parseInt(params.get('mission'), 10) - 1; if (K.MISSIONS[i]) K.skipToEra(i); }
})();
