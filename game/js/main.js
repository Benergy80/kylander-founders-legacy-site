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
K.persist = function () { try { localStorage.setItem(KEY, JSON.stringify(K.save)); } catch (e) { /* private mode: play on without saving */ } };

K.newCampaign = function () {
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
  const give = [];
  for (const id of (m.reward && m.reward.items) || []) if (!owned().has(id)) { S.stash.push(id); give.push(id); }
  const bonus = (m.reward && m.reward.bonus) || {};
  if (bonus.marquis && G.marquisDead && !owned().has(bonus.marquis)) { S.stash.push(bonus.marquis); give.push(bonus.marquis); }
  if (bonus.rush && G.rushDead && !owned().has(bonus.rush)) { S.stash.push(bonus.rush); give.push(bonus.rush); }
  G.rewardsGiven = give;
  S.pending = {};
  K.persist();
};

// ------------------------------------------------------------ canvas & loop
const canvas = document.getElementById('screen');
const ctx = canvas.getContext('2d', { alpha: false });
function resize() {
  const w = Math.max(320, window.innerWidth), h = Math.max(240, window.innerHeight);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let scale = w < 1100 ? w / 1100 : w > 1280 ? w / 1280 : 1;
  if (h / scale < 620) scale = h / 620;
  UI.LW = w / scale; UI.LH = h / scale;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  UI.pxScale = scale * dpr;
  if (K.game) K.clampCam();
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
  screen(e) { const G = K.game; const s = UI.pxScale / (window.devicePixelRatio > 1 ? Math.min(2, window.devicePixelRatio) : 1); return { x: (e.x - G.cam.x) * s, y: (e.y - G.cam.y) * s }; },
  toScreen(x, y) { const G = K.game; const s = UI.pxScale / Math.min(2, window.devicePixelRatio || 1); return { x: (x - G.cam.x) * s, y: (y - G.cam.y) * s }; },
  center(x, y) { K.centerCam(x, y); },
  speed(s) { K.debugSpeed = s; },
  ui: UI,
};
if (params.get('speed')) K.debugSpeed = parseFloat(params.get('speed'));
if (params.get('mission')) { const i = parseInt(params.get('mission'), 10) - 1; if (K.MISSIONS[i]) K.skipToEra(i); }
})();
