// Kylander: The Long Gathering — Shithead, the whole game, against the people at your table
(function () {
'use strict';
const K = window.K;
const UI = K.ui;
const A = K.art;
const SH = K.sh = {};
const SUITS = ['♠', '♥', '♦', '♣'];
const RN = (r) => r <= 10 ? String(r) : ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' })[r];
const RNAME = (r, n) => {
  const w = { 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', 11: 'jack', 12: 'queen', 13: 'king', 14: 'ace' }[r];
  if (n === 1) return (r === 8 || r === 14 ? 'an ' : 'a ') + w;
  return ({ 2: 'two', 3: 'three', 4: 'four' })[n] + ' ' + (r === 6 ? 'sixes' : w + 's');
};
const AI_DELAY = 0.8;

// who sits at the table, era by era
function seatsFor(era) {
  const L = (role) => K.ROSTER[era || 'highlands'][role].look;
  const hero = (k) => ({ key: k, name: K.HEROES[k].name, look: K.HEROES[k].look, portrait: true });
  switch (era) {
    case 'highlands': return { venue: 'A bothy by the standing stones, 1592', opp: [{ name: 'A Crofter', look: L('worker') }, { name: 'The Piper', look: L('special') }] };
    case 'paris': return { venue: 'The abbey cellar, Paris, 1789', opp: [hero('darichris'), { name: 'A Porter', look: L('worker') }, { name: 'A Fencing Master', look: L('melee') }] };
    case 'campus': return { venue: 'Cauthorn Hall, third-floor lounge, 1998', opp: [hero('potzer'), hero('darichris'), { name: 'Your RA', look: L('worker') }] };
    case 'hotel': return { venue: 'The hotel bar, The Gathering, 2017', opp: [hero('potzer'), hero('darichris'), { name: 'Josh Jackson, Man of Action', look: K.UNITS.s_action.look, portrait: true }] };
    default: return { venue: 'The Memorial Union, after the memorial', opp: [hero('potzer'), hero('darichris'), { name: 'The Blond Loner', look: K.UNITS.s_loner.look, portrait: true }] };
  }
}

const BARKS = {
  pickup: ['Mood.', 'Fine. FINE.', 'I wanted these.', 'This is a strategy.', 'Nobody saw that.'],
  burn: ['Burn it.', 'Gone.', 'Ashes.', 'And again.'],
  out: ['I’m out. Good luck.', 'Done. Mead?', 'Later, losers.'],
  blindBad: ['Of course.', 'Never trust a blind card.', 'Ugh.'],
};

SH.start = function (opts) {
  opts = opts || {};
  const era = opts.era || null;
  const table = seatsFor(era);
  const deck = [];
  for (let r = 2; r <= 14; r++) for (const s of SUITS) deck.push({ r, s, id: r + s });
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const players = [{ name: 'You', you: true, look: K.HEROES.kylander.look, portrait: true }].concat(table.opp.map((o) => Object.assign({}, o)));
  for (const p of players) {
    p.down = deck.splice(0, 3); p.up = deck.splice(0, 3); p.hand = deck.splice(0, 3);
    p.out = false; p.place = 0; p.bark = null;
  }
  const S = SH.s = {
    campaign: !!opts.campaign, era, venue: table.venue, players, deck, pile: [], burned: 0,
    phase: 'swap', turn: 0, sel: [], log: [], aiT: 0, finished: 0, swapPick: null,
    showRules: !(K.save && K.save.rulesSeen), result: null, perkDone: false, msg: '', t: 0, lastPlay: null, flash: 0,
  };
  for (const p of players) if (!p.you) aiSwap(p);
  S.log.push('Dealt. Swap your hand and face-up cards if you like, then start.');
  K.audio.sfx('shuffle');
  UI.go('shithead');
  return S;
};

// ---------------- rules ----------------
function topRank(pile) { return pile.length ? pile[pile.length - 1].r : null; }
function canPlay(r) {
  const S = SH.s;
  if (r === 2 || r === 10) return true;
  const t = topRank(S.pile);
  if (t === null || t === 2) return true;
  return r >= t;
}
function source(p) {
  if (p.hand.length) return 'hand';
  if (p.up.length) return 'up';
  if (p.down.length) return 'down';
  return null;
}
function cardsLeft(p) { return p.hand.length + p.up.length + p.down.length; }
function legalRanks(p) {
  const src = source(p);
  if (!src || src === 'down') return [];
  const ranks = [...new Set(p[src].map((c) => c.r))];
  return ranks.filter(canPlay);
}
SH.legalRanks = () => legalRanks(SH.s.players[SH.s.turn]);

function say(p, text) { p.bark = { text, t: 2.2 }; }
function logMsg(s) { const S = SH.s; S.log.push(s); if (S.log.length > 6) S.log.shift(); }

function play(pi, cards, src) {
  const S = SH.s, p = S.players[pi];
  for (const c of cards) p[src].splice(p[src].indexOf(c), 1);
  S.pile.push(...cards);
  S.lastPlay = { pi, cards, t: 0 };
  K.audio.sfx('card');
  const who = p.you ? 'You play ' : p.name + ' plays ';
  logMsg(who + RNAME(cards[0].r, cards.length) + (src === 'up' ? ' (face-up)' : src === 'down' ? ' (blind)' : '') + '.');
  if (src === 'hand') while (p.hand.length < 3 && S.deck.length) p.hand.push(S.deck.pop());
  // burns: a ten, or four of a kind on top
  let burn = cards[0].r === 10;
  if (!burn && S.pile.length >= 4) { const r = S.pile[S.pile.length - 1].r; burn = S.pile.slice(-4).every((c) => c.r === r); if (burn) logMsg('Four ' + RNAME(r, 4).split(' ')[1] + ' in a row!'); }
  if (burn) {
    S.burned += S.pile.length; S.pile = []; S.flash = 1;
    logMsg('The pile burns. ' + (p.you ? 'You go' : p.name + ' goes') + ' again.');
    if (!p.you) say(p, K.pick(BARKS.burn));
    K.audio.sfx('mead');
  }
  if (checkOut(pi)) return;
  if (burn) { S.turn = pi; S.sel = []; S.aiT = AI_DELAY; return; }
  next();
}
function pickUp(pi, extra) {
  const S = SH.s, p = S.players[pi];
  const n = S.pile.length + (extra ? extra.length : 0);
  p.hand.push(...S.pile, ...(extra || []));
  p.hand.sort((a, b) => a.r - b.r);
  S.pile = [];
  logMsg((p.you ? 'You pick up' : p.name + ' picks up') + ' the pile (' + n + ' card' + (n === 1 ? '' : 's') + ').');
  if (!p.you) say(p, K.pick(BARKS.pickup));
  K.audio.sfx('shuffle');
  next();
}
function blind(pi, idx) {
  const S = SH.s, p = S.players[pi];
  const c = p.down[idx];
  if (!c) return;
  if (canPlay(c.r)) { play(pi, [c], 'down'); return; }
  p.down.splice(idx, 1);
  logMsg((p.you ? 'Your blind card is ' : p.name + '’s blind card is ') + RNAME(c.r, 1) + '. No good.');
  if (!p.you) say(p, K.pick(BARKS.blindBad));
  S.reveal = { c, t: 1.4, pi };
  pickUp(pi, [c]);
}
function checkOut(pi) {
  const S = SH.s, p = S.players[pi];
  if (cardsLeft(p) > 0) return false;
  p.out = true; p.place = ++S.finished;
  logMsg((p.you ? 'You are' : p.name + ' is') + ' out, ' + ordinal(p.place) + '.');
  if (!p.you) say(p, K.pick(BARKS.out));
  K.audio.sfx(p.you ? 'levelup' : 'click');
  const left = S.players.filter((q) => !q.out);
  if (left.length <= 1) { if (left[0]) { left[0].place = S.players.length; left[0].shithead = true; } finish(); return true; }
  next(pi);
  return true;
}
function next(from) {
  const S = SH.s;
  let i = from === undefined ? S.turn : from;
  for (let k = 0; k < S.players.length; k++) { i = (i + 1) % S.players.length; if (!S.players[i].out) break; }
  S.turn = i; S.sel = []; S.aiT = AI_DELAY;
}
function ordinal(n) { return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'); }
function finish() {
  const S = SH.s;
  S.phase = 'over';
  const you = S.players.find((p) => p.you);
  const sh = S.players.find((p) => p.shithead);
  logMsg(sh.you ? 'You are the Shithead.' : sh.name + ' is the Shithead.');
  K.audio.sfx(you.shithead ? 'lose' : 'win');
  S.result = { place: you.place, of: S.players.length, shithead: !!you.shithead };
  if (S.campaign) {
    if (you.shithead) { K.save.pending = K.save.pending || {}; K.save.pending.hungover = true; K.save.shithead = (K.save.shithead || 0) + 1; K.persist(); }
    if (you.place === 1) { K.save.pending = K.save.pending || {}; K.save.pending.energy = true; K.persist(); }
    const pool = K.usefulPerks().sort(() => Math.random() - 0.5);
    S.offer = you.shithead ? [] : you.place === 1 ? pool.slice(0, 3) : you.place === 2 ? pool.slice(0, 2) : pool.slice(0, 1);
  }
}

// ---------------- the other players ----------------
function value(c) { return c.r === 10 ? 16 : c.r === 2 ? 15 : c.r; }
function aiSwap(p) {
  const all = p.hand.concat(p.up).sort((a, b) => value(b) - value(a));
  p.up = all.slice(0, 3); p.hand = all.slice(3);
}
function aiTurn(pi) {
  const S = SH.s, p = S.players[pi];
  const src = source(p);
  if (src === 'down') { blind(pi, Math.floor(Math.random() * p.down.length)); return; }
  const cards = p[src];
  const legal = legalRanks(p);
  if (!legal.length) { pickUp(pi); return; }
  const normal = legal.filter((r) => r !== 2 && r !== 10).sort((a, b) => a - b);
  let r;
  if (normal.length) r = normal[0];
  else if (legal.includes(10) && S.pile.length >= 3) r = 10;
  else if (legal.includes(2)) r = 2;
  else r = legal[0];
  // keep a single 2 or 10 back if a normal card does the job; play every copy of the chosen rank
  const group = cards.filter((c) => c.r === r);
  play(pi, r === 2 || r === 10 ? [group[0]] : group, src);
}

// ---------------- your moves ----------------
function you() { return SH.s.players[0]; }
function yourTurn() { const S = SH.s; return S.phase === 'play' && S.turn === 0 && !you().out; }
function clickCard(src, idx) {
  const S = SH.s, p = you();
  if (S.phase === 'swap') {
    if (src === 'hand' || src === 'up') {
      if (S.swapPick && S.swapPick.src !== src) {
        const a = S.swapPick, h = src === 'hand' ? idx : a.idx, u = src === 'up' ? idx : a.idx;
        [p.hand[h], p.up[u]] = [p.up[u], p.hand[h]];
        S.swapPick = null; K.audio.sfx('card');
      } else S.swapPick = S.swapPick && S.swapPick.src === src && S.swapPick.idx === idx ? null : { src, idx };
    }
    return;
  }
  if (!yourTurn()) return;
  const cur = source(p);
  if (src !== cur) { UI.toastMsg(cur === 'hand' ? 'Play from your hand first.' : cur === 'up' ? 'Your face-up cards come next.' : 'Pick one of your face-down cards.'); K.audio.sfx('deny'); return; }
  if (src === 'down') { blind(0, idx); return; }
  const c = p[src][idx];
  if (!canPlay(c.r)) { K.audio.sfx('deny'); UI.toastMsg('A ' + RN(c.r) + ' does not beat a ' + RN(topRank(S.pile)) + '.'); return; }
  if (S.sel.includes(c)) { playSel(); return; }
  if (S.sel.length && S.sel[0].r !== c.r) S.sel = [];
  S.sel.push(c);
  K.audio.sfx('click');
}
function playSel() {
  const S = SH.s;
  if (!yourTurn() || !S.sel.length) return;
  const src = source(you());
  play(0, S.sel.slice(), src);
}
function playAllOf(r) {
  const S = SH.s, p = you(), src = source(p);
  if (!yourTurn() || src === 'down') return;
  S.sel = p[src].filter((c) => c.r === r);
  playSel();
}
function youPickUp() {
  const S = SH.s;
  if (!yourTurn() || source(you()) === 'down') return;
  if (legalRanks(you()).length) { UI.toastMsg('You can play, so play. (Shithead rules.)'); K.audio.sfx('deny'); return; }
  pickUp(0);
}
function startPlay() {
  const S = SH.s;
  if (S.phase !== 'swap') return;
  S.phase = 'play'; S.swapPick = null;
  // whoever holds the lowest card in hand starts (ties: closest to you)
  let best = 0, br = 99;
  S.players.forEach((p, i) => { const m = Math.min(...p.hand.map((c) => c.r === 2 || c.r === 10 ? 99 : c.r)); if (m < br) { br = m; best = i; } });
  S.turn = best; S.aiT = AI_DELAY;
  logMsg(best === 0 ? 'You hold the lowest card, so you start.' : S.players[best].name + ' holds the lowest card and starts.');
}

// ---------------- update & draw ----------------
SH.update = function (dt) {
  const S = SH.s; if (!S) return;
  S.t += dt;
  if (S.flash > 0) S.flash -= dt * 2;
  for (const p of S.players) if (p.bark) { p.bark.t -= dt; if (p.bark.t <= 0) p.bark = null; }
  if (S.reveal) { S.reveal.t -= dt; if (S.reveal.t <= 0) S.reveal = null; }
  if (S.phase !== 'play') return;
  const p = S.players[S.turn];
  if (p.out) { next(); return; }
  if (!p.you) { S.aiT -= dt * (SH.fast ? 3 : 1); if (S.aiT <= 0) aiTurn(S.turn); }
};

function cardFace(ctx, x, y, w, h, c, o) {
  o = o || {};
  const { text } = UI.h;
  ctx.save();
  if (o.dim) ctx.globalAlpha = 0.45;
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x + 3, y + 5, w, h);
  ctx.fillStyle = '#f2efe6'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = o.sel ? '#ffe080' : o.legal ? '#7fd3ff' : '#b8b2a0'; ctx.lineWidth = o.sel ? 3 : o.legal ? 2 : 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  const red = c.s === '♥' || c.s === '♦', col = red ? '#b3242b' : '#141414';
  const big = w >= 60;
  text(ctx, RN(c.r), x + 6, y + (big ? 20 : 15), { font: '700 ' + (big ? 18 : 13) + 'px Georgia, serif', col });
  text(ctx, c.s, x + 6, y + (big ? 37 : 27), { font: '500 ' + (big ? 15 : 11) + 'px Georgia, serif', col });
  text(ctx, c.s, x + w / 2, y + h / 2 + (big ? 14 : 9), { align: 'center', font: '500 ' + (big ? 36 : 22) + 'px Georgia, serif', col });
  if (big && (c.r === 2 || c.r === 10)) text(ctx, c.r === 2 ? 'reset' : 'burn', x + w / 2, y + h - 8, { align: 'center', font: 'italic 600 11px Georgia, serif', col: c.r === 2 ? '#2a6aa0' : '#d8601a' });
  ctx.restore();
}
function cardBack(ctx, x, y, w, h, o) {
  o = o || {};
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(x + 3, y + 5, w, h);
  ctx.fillStyle = '#1c3048'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = o.legal ? '#7fd3ff' : '#e8e0d0'; ctx.lineWidth = o.legal ? 2 : 1; ctx.strokeRect(x + 2.5, y + 2.5, w - 5, h - 5);
  ctx.beginPath(); ctx.rect(x + 4, y + 4, w - 8, h - 8); ctx.clip();
  ctx.strokeStyle = 'rgba(179,36,43,0.55)'; ctx.lineWidth = 2;
  for (let i = -h; i < w + h; i += 9) { ctx.beginPath(); ctx.moveTo(x + i, y); ctx.lineTo(x + i + h, y + h); ctx.stroke(); }
  ctx.fillStyle = '#bfe8ff';
  const cx = x + w / 2, cy = y + h / 2, s = Math.min(w, h) / 40;
  ctx.beginPath(); ctx.moveTo(cx + 3 * s, cy - 10 * s); ctx.lineTo(cx - 5 * s, cy + 1 * s); ctx.lineTo(cx, cy + 1 * s); ctx.lineTo(cx - 3 * s, cy + 10 * s); ctx.lineTo(cx + 5 * s, cy - 2 * s); ctx.lineTo(cx, cy - 2 * s); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function seatPos(i, n, LW, LH) {
  if (i === 0) return { x: LW / 2, y: LH - 150 };
  if (n === 3) return i === 1 ? { x: 190, y: 230 } : { x: LW - 190, y: 230 };
  return i === 1 ? { x: 170, y: 300 } : i === 2 ? { x: LW / 2, y: 110 } : { x: LW - 170, y: 300 };
}

// ---------------- the table on a phone: opponents in a row along the top, your cards along the bottom
function drawCompact(ctx) {
  const S = SH.s;
  const { text, button, panel, region } = UI.h;
  const FONT = UI.h.FONT, SERIF = UI.h.SERIF, C = UI.C, LW = UI.LW, LH = UI.LH;
  const g = ctx.createRadialGradient(LW / 2, LH / 2, 40, LW / 2, LH / 2, LH * 0.6);
  g.addColorStop(0, '#173246'); g.addColorStop(1, '#050a10');
  ctx.fillStyle = g; ctx.fillRect(0, 0, LW, LH);
  if (S.flash > 0) { ctx.fillStyle = `rgba(255,150,60,${S.flash * 0.25})`; ctx.fillRect(0, 0, LW, LH); }
  text(ctx, 'SHITHEAD', 12, 30, { font: '700 20px ' + SERIF, col: '#eef6ff', ls: 4 });
  ctx.font = UI.fnt('italic 500 12px ' + SERIF);
  let venue = S.venue; while (ctx.measureText(venue).width > LW - (S.campaign ? 110 : 200) && venue.length > 6) venue = venue.slice(0, -2);
  text(ctx, venue === S.venue ? venue : venue + '…', 12, 48, { font: 'italic 500 12px ' + SERIF, col: C.dim });
  button(ctx, LW - 86, 6, 80, 44, 'Rules', () => { S.showRules = true; }, { font: '600 13px ' + FONT });
  if (!S.campaign && S.phase !== 'over') button(ctx, LW - 172, 6, 80, 44, 'Leave', () => { K.audio.music('title'); UI.go(SH.backTo || 'title'); }, { font: '600 13px ' + FONT });
  // opponents
  const opp = S.players.slice(1), gap = 6;
  const pw = (LW - 12 - (opp.length - 1) * gap) / opp.length, ph = 108, py = 60;
  opp.forEach((p, k) => {
    const i = k + 1, x = 6 + k * (pw + gap);
    const active = S.phase === 'play' && S.turn === i && !p.out;
    panel(ctx, x, py, pw, ph, { fill: active ? 'rgba(30,48,70,0.92)' : 'rgba(10,14,22,0.85)', edge: active ? C.elec : C.edge });
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0a0e16'; ctx.fillRect(x + 4, py + 4, 32, 32);
    if (p.portrait) ctx.drawImage(A.portrait(p.look, 0), x + 5, py + 5, 30, 30);
    else ctx.drawImage(A.sprite(p.look, 0, 'idle', 0), 4, 0, 16, 16, x + 5, py + 5, 30, 30);
    ctx.font = UI.fnt('700 11px ' + FONT);
    let nm = p.name.replace(/^The /, ''); while (ctx.measureText(nm).width > pw - 44 && nm.length > 3) nm = nm.slice(0, -1);
    text(ctx, nm, x + 40, py + 17, { font: '700 11px ' + FONT, col: C.text });
    text(ctx, p.out ? (p.shithead ? 'SHITHEAD' : 'Out ' + ordinal(p.place)) : 'Hand ' + p.hand.length + (active ? ' …' : ''), x + 40, py + 32, { font: '600 11px ' + FONT, col: p.out ? C.gold : active ? C.elec : C.dim });
    const cw = Math.min(30, (pw - 16) / 3 - 3), chh = cw * 1.4;
    for (let c = 0; c < 3; c++) {
      const cx = x + 6 + c * (cw + 4);
      if (p.down[c]) cardBack(ctx, cx, py + 46, cw, chh);
      if (p.up[c]) cardFace(ctx, cx + 2, py + 42, cw, chh, p.up[c]);
    }
    if (p.bark) { panel(ctx, x, py + ph + 2, pw, 24, { fill: 'rgba(240,236,224,0.95)', edge: '#888' }); ctx.font = UI.fnt('italic 600 11px ' + SERIF); let b = p.bark.text; while (ctx.measureText(b).width > pw - 8 && b.length > 4) b = b.slice(0, -1); text(ctx, b, x + pw / 2, py + ph + 18, { align: 'center', font: 'italic 600 11px ' + SERIF, col: '#1a1a1a' }); }
  });
  // log
  let ly = py + ph + 46;
  ctx.font = UI.fnt('500 12px ' + FONT);
  const logLines = S.log.slice(-3).flatMap((l) => K.wrap(ctx, l, LW - 24)).slice(-3);
  for (const l of logLines) { text(ctx, l, 12, ly, { font: '500 12px ' + FONT, col: '#c8d6e4' }); ly += 17; }
  // centre: draw pile, discard pile, ash
  const cy = ly + 18, cw = 56, chh = 80, cx = LW / 2;
  if (S.deck.length) { for (let i = 0; i < Math.min(3, S.deck.length); i++) cardBack(ctx, cx - 120 + i * 2, cy - i * 2, cw, chh); }
  else { ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.setLineDash([5, 5]); ctx.strokeRect(cx - 120, cy, cw, chh); ctx.setLineDash([]); }
  const showN = Math.min(4, S.pile.length);
  if (!showN) { ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.setLineDash([5, 5]); ctx.strokeRect(cx - 28, cy, cw, chh); ctx.setLineDash([]); text(ctx, 'empty', cx, cy + 44, { align: 'center', font: 'italic 500 12px ' + SERIF, col: '#6a7a8c' }); }
  for (let i = 0; i < showN; i++) { const c = S.pile[S.pile.length - showN + i]; cardFace(ctx, cx - 28 - (showN - 1 - i) * 12, cy, cw, chh, c); }
  if (S.burned) { ctx.fillStyle = 'rgba(255,120,40,0.18)'; ctx.fillRect(cx + 64, cy, cw, chh); text(ctx, 'ash', cx + 92, cy + 44, { align: 'center', font: 'italic 500 12px ' + SERIF, col: '#ff9a50' }); }
  const tr = topRank(S.pile);
  text(ctx, 'Draw ' + S.deck.length, cx - 92, cy + chh + 16, { align: 'center', font: '600 11px ' + FONT, col: C.dim });
  text(ctx, tr === null ? 'Pile: anything goes' : tr === 2 ? 'Pile: reset' : 'Pile: beat ' + RN(tr), cx, cy + chh + 16, { align: 'center', font: '600 12px ' + FONT, col: C.text });
  text(ctx, 'Burned ' + S.burned, cx + 92, cy + chh + 16, { align: 'center', font: '600 11px ' + FONT, col: '#ff9a50' });
  if (yourTurn() && S.pile.length && source(you()) !== 'down') region(cx - 60, cy, 110, chh, { onClick: () => youPickUp(), tip: { t: 'The pile', d: 'Tap to pick it up when you cannot play.' } });
  if (S.reveal) { cardFace(ctx, cx + 40, cy - 20, cw, chh, S.reveal.c, { sel: true }); text(ctx, 'blind!', cx + 68, cy - 24, { align: 'center', font: 'italic 700 12px ' + SERIF, col: '#ff9a9a' }); }
  // instruction and the one button that matters right now
  const me = you(), myTurn = yourTurn(), src = source(me), legal = myTurn ? legalRanks(me) : [];
  let instr = '';
  if (S.phase === 'swap') instr = 'Swap: tap a hand card, then a face-up card, to trade them. Or just start.';
  else if (S.phase === 'over') instr = '';
  else if (me.out) instr = 'You are out. Watching the others…';
  else if (!myTurn) instr = S.players[S.turn].name + '’s turn.';
  else if (src === 'down') instr = 'Your turn: tap a face-down card and pray.';
  else if (!legal.length) instr = 'Nothing beats ' + RN(tr) + '. Pick up the pile.';
  else instr = 'Your turn: ' + (tr === null || tr === 2 ? 'play anything' : 'beat ' + RN(tr) + ', or a 2 or 10') + '. Tap a glowing card, tap again to play.';
  let iy = cy + chh + 40;
  ctx.font = UI.fnt('600 13px ' + FONT);
  for (const l of K.wrap(ctx, instr, LW - 24).slice(0, 2)) { text(ctx, l, LW / 2, iy, { align: 'center', font: '600 13px ' + FONT, col: myTurn || S.phase === 'swap' ? C.gold : C.dim, shadow: true }); iy += 17; }
  const bw = Math.min(220, LW - 40), bxx = (LW - bw) / 2, byy = iy;
  if (S.phase === 'swap') button(ctx, bxx, byy, bw, 46, 'Start', () => startPlay(), { primary: true });
  else if (myTurn && src !== 'down') {
    if (S.sel.length) button(ctx, bxx, byy, bw, 46, 'Play ' + S.sel.length + ' × ' + RN(S.sel[0].r), () => playSel(), { primary: true });
    else if (!legal.length) button(ctx, bxx, byy, bw, 46, 'Pick up the pile', () => youPickUp(), { primary: true });
  }
  // your table cards, then your hand along the bottom
  const tw = 56, th = 78, tx0 = LW / 2 - (3 * (tw + 10) - 10) / 2, ty0 = LH - 112 - th - 26;
  for (let k = 0; k < 3; k++) {
    const x = tx0 + k * (tw + 10);
    const dCard = me.down[k];
    if (dCard) {
      const can = myTurn && src === 'down';
      cardBack(ctx, x, ty0 + 10, tw, th, { legal: can });
      if (can) region(x, ty0 + 10, tw, th, { label: 'down:' + k, onClick: () => clickCard('down', k), tip: { t: 'Face-down card', d: 'Play it blind. If it cannot beat the pile, you pick up the pile and this card.' } });
    }
    const uCard = me.up[k];
    if (uCard) {
      const isLegal = myTurn && src === 'up' && legal.includes(uCard.r);
      const sel = S.sel.includes(uCard) || (S.swapPick && S.swapPick.src === 'up' && S.swapPick.idx === k);
      cardFace(ctx, x + 4, ty0 - (sel ? 10 : 0), tw, th, uCard, { legal: isLegal || S.phase === 'swap', sel, dim: myTurn && src === 'up' && !isLegal });
      region(x + 4, ty0, tw, th, { label: 'up:' + k, onClick: () => clickCard('up', k) });
    }
  }
  const hw = 62, hh = 88, hn = me.hand.length;
  const span = Math.min(LW - 16, hn * (hw + 6));
  const step = hn > 1 ? Math.min(hw + 6, (span - hw) / (hn - 1)) : 0;
  const hx0 = LW / 2 - (step * (hn - 1) + hw) / 2, hy = LH - hh - 10;
  me.hand.forEach((c, k) => {
    const isLegal = myTurn && src === 'hand' && legal.includes(c.r);
    const sel = S.sel.includes(c) || (S.swapPick && S.swapPick.src === 'hand' && S.swapPick.idx === k);
    const x = hx0 + k * step, y = hy - (sel ? 16 : isLegal ? 6 : 0);
    cardFace(ctx, x, y, hw, hh, c, { legal: isLegal || (S.phase === 'swap'), sel, dim: myTurn && src === 'hand' && !isLegal });
    region(x, y, k === hn - 1 ? hw : step, hh, { label: 'hand:' + k, onClick: () => clickCard('hand', k) });
  });
  if (me.bark) { panel(ctx, LW / 2 - 90, ty0 - 40, 180, 24, { fill: 'rgba(240,236,224,0.95)', edge: '#888' }); text(ctx, me.bark.text, LW / 2, ty0 - 23, { align: 'center', font: 'italic 600 12px ' + SERIF, col: '#1a1a1a' }); }
  if (S.showRules) drawRules(ctx);
  if (S.phase === 'over') drawResult(ctx);
}

SH.draw = function (ctx, dt) {
  const S = SH.s; if (!S) return;
  SH.update(dt);
  if (UI.compact && UI.LW < 600) return drawCompact(ctx);
  const { text, button, panel, region, hit } = UI.h;
  const FONT = UI.h.FONT, SERIF = UI.h.SERIF, C = UI.C;
  const LW = UI.LW, LH = UI.LH;
  // the table
  const g = ctx.createRadialGradient(LW / 2, LH / 2, 60, LW / 2, LH / 2, LW * 0.7);
  g.addColorStop(0, '#173246'); g.addColorStop(1, '#050a10');
  ctx.fillStyle = g; ctx.fillRect(0, 0, LW, LH);
  ctx.strokeStyle = 'rgba(191,232,255,0.07)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(LW / 2, LH / 2 - 10, LW * 0.42, LH * 0.36, 0, 0, Math.PI * 2); ctx.stroke();
  if (S.flash > 0) { ctx.fillStyle = `rgba(255,150,60,${S.flash * 0.25})`; ctx.fillRect(0, 0, LW, LH); }
  text(ctx, 'SHITHEAD', 24, 38, { font: '700 24px ' + SERIF, col: '#eef6ff', ls: 6 });
  text(ctx, S.venue, 26, 58, { font: 'italic 500 13px ' + SERIF, col: C.dim });

  // centre: draw pile, discard pile, burned
  const cx = LW / 2, cy = LH / 2 - 66;
  if (S.deck.length) { for (let i = 0; i < Math.min(4, S.deck.length); i++) cardBack(ctx, cx - 190 + i * 2, cy - 52 - i * 2, 70, 100); }
  else { ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.setLineDash([5, 5]); ctx.strokeRect(cx - 190, cy - 52, 70, 100); ctx.setLineDash([]); }
  text(ctx, 'Draw pile: ' + S.deck.length, cx - 155, cy + 66, { align: 'center', font: '600 12px ' + FONT, col: C.dim });
  const showN = Math.min(4, S.pile.length);
  if (!showN) { ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.setLineDash([5, 5]); ctx.strokeRect(cx - 35, cy - 52, 70, 100); ctx.setLineDash([]); text(ctx, 'empty', cx, cy + 4, { align: 'center', font: 'italic 500 13px ' + SERIF, col: '#6a7a8c' }); }
  for (let i = 0; i < showN; i++) { const c = S.pile[S.pile.length - showN + i]; cardFace(ctx, cx - 35 - (showN - 1 - i) * 18, cy - 52, 70, 100, c); }
  const tr = topRank(S.pile);
  text(ctx, 'Pile: ' + S.pile.length + (tr === null ? '  ·  anything goes' : tr === 2 ? '  ·  reset: anything goes' : '  ·  beat ' + RN(tr)), cx, cy + 66, { align: 'center', font: '600 12px ' + FONT, col: C.text });
  text(ctx, 'Burned: ' + S.burned, cx + 155, cy + 66, { align: 'center', font: '600 12px ' + FONT, col: '#ff9a50' });
  if (S.burned) { ctx.fillStyle = 'rgba(255,120,40,0.18)'; ctx.fillRect(cx + 120, cy - 52, 70, 100); text(ctx, 'ash', cx + 155, cy + 4, { align: 'center', font: 'italic 500 13px ' + SERIF, col: '#ff9a50' }); }
  if (yourTurn() && S.pile.length && source(you()) !== 'down') region(cx - 100, cy - 52, 140, 100, { onClick: () => youPickUp(), tip: { t: 'The pile', d: 'Click to pick it up when you cannot play.' } });

  // opponents
  const n = S.players.length;
  for (let i = 1; i < n; i++) {
    const p = S.players[i], pos = seatPos(i, n, LW, LH);
    const active = S.phase === 'play' && S.turn === i && !p.out;
    panel(ctx, pos.x - 120, pos.y - 70, 240, 150, { fill: active ? 'rgba(30,48,70,0.9)' : 'rgba(10,14,22,0.8)', edge: active ? C.elec : C.edge });
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0a0e16'; ctx.fillRect(pos.x - 112, pos.y - 62, 52, 52);
    if (p.portrait) ctx.drawImage(A.portrait(p.look, 0), pos.x - 110, pos.y - 60, 48, 48);
    else ctx.drawImage(A.sprite(p.look, 0, 'idle', 0), 4, 0, 16, 16, pos.x - 110, pos.y - 60, 48, 48);
    text(ctx, p.name, pos.x - 52, pos.y - 44, { font: '700 13px ' + FONT, col: C.text });
    text(ctx, p.out ? (p.shithead ? 'THE SHITHEAD' : 'Out: ' + ordinal(p.place)) : 'Hand: ' + p.hand.length + (active ? '  ·  thinking…' : ''), pos.x - 52, pos.y - 26, { font: '600 11px ' + FONT, col: p.out ? C.gold : active ? C.elec : C.dim });
    for (let k = 0; k < Math.min(p.hand.length, 10); k++) cardBack(ctx, pos.x - 52 + k * 9, pos.y - 18, 22, 30);
    for (let k = 0; k < 3; k++) {
      const x = pos.x - 105 + k * 72;
      if (p.down[k]) cardBack(ctx, x, pos.y + 18, 44, 56);
      if (p.up[k]) cardFace(ctx, x + 4, pos.y + 10, 44, 56, p.up[k]);
    }
    if (p.bark) { panel(ctx, pos.x - 90, pos.y + 84, 180, 26, { fill: 'rgba(240,236,224,0.95)', edge: '#888' }); text(ctx, p.bark.text, pos.x, pos.y + 102, { align: 'center', font: 'italic 600 12px ' + SERIF, col: '#1a1a1a' }); }
  }

  // you
  const me = you();
  const myTurn = yourTurn(), src = source(me);
  const legal = myTurn ? legalRanks(me) : [];
  // table cards
  const tx = LW / 2 - 110, ty = LH - 300;
  for (let k = 0; k < 3; k++) {
    const x = tx + k * 80;
    const dCard = me.down[k];
    if (dCard) {
      const can = (myTurn && src === 'down');
      cardBack(ctx, x, ty + 14, 62, 86, { legal: can });
      if (can) region(x, ty + 14, 62, 86, { label: 'down:' + k, onClick: () => clickCard('down', k), tip: { t: 'Face-down card', d: 'Play it blind. If it cannot beat the pile, you pick up the pile and this card.' } });
    }
    const uCard = me.up[k];
    if (uCard) {
      const isLegal = myTurn && src === 'up' && legal.includes(uCard.r);
      const sel = S.sel.includes(uCard) || (S.swapPick && S.swapPick.src === 'up' && S.swapPick.idx === k);
      cardFace(ctx, x + 6, ty - (sel ? 12 : 0), 62, 86, uCard, { legal: isLegal || S.phase === 'swap', sel, dim: myTurn && src === 'up' && !isLegal });
      region(x + 6, ty, 62, 86, { label: 'up:' + k, onClick: () => clickCard('up', k), tip: { t: RNAME(uCard.r, 1) + ' (face-up)', d: S.phase === 'swap' ? 'Click it and then a hand card to swap them.' : 'Face-up cards are played once your hand and the draw pile are empty.' } });
    }
  }
  // hand
  const hw = 74, hh = 104;
  const hn = me.hand.length;
  const span = Math.min(760, hn * (hw + 8));
  const step = hn > 1 ? Math.min(hw + 8, (span - hw) / (hn - 1)) : 0;
  const hx0 = LW / 2 - (step * (hn - 1) + hw) / 2, hy = LH - 120;
  me.hand.forEach((c, k) => {
    const isLegal = myTurn && src === 'hand' && legal.includes(c.r);
    const sel = S.sel.includes(c) || (S.swapPick && S.swapPick.src === 'hand' && S.swapPick.idx === k);
    const x = hx0 + k * step, y = hy - (sel ? 16 : isLegal ? 6 : 0);
    cardFace(ctx, x, y, hw, hh, c, { legal: isLegal || (S.phase === 'swap'), sel, dim: myTurn && src === 'hand' && !isLegal });
    if (k < 9) text(ctx, String(k + 1), x + hw - 8, y + 14, { align: 'right', font: '700 10px ' + FONT, col: '#9aa' });
    region(x, y, k === hn - 1 ? hw : step, hh, { label: 'hand:' + k, onClick: () => clickCard('hand', k) });
  });
  if (me.bark) { panel(ctx, LW / 2 - 90, LH - 330, 180, 26, { fill: 'rgba(240,236,224,0.95)', edge: '#888' }); text(ctx, me.bark.text, LW / 2, LH - 312, { align: 'center', font: 'italic 600 12px ' + SERIF, col: '#1a1a1a' }); }

  // what to do now
  let instr = '';
  if (S.phase === 'swap') instr = 'Swap phase: click a hand card, then one of your face-up cards, to trade them. Strong cards face-up is the classic move.';
  else if (S.phase === 'over') instr = '';
  else if (me.out) instr = 'You are out. Watching the others fight it out…';
  else if (!myTurn) instr = S.players[S.turn].name + '’s turn.';
  else if (src === 'down') instr = 'Your turn: pick one of your face-down cards and pray.';
  else if (!legal.length) instr = 'Nothing beats ' + RN(topRank(S.pile)) + '. Pick up the pile (P, or click the pile).';
  else instr = 'Your turn: ' + (topRank(S.pile) === null || topRank(S.pile) === 2 ? 'play anything' : 'beat ' + RN(topRank(S.pile)) + ' (or play a 2 or 10)') + '. Click a glowing card, click more of the same rank to add, click again to play.';
  text(ctx, instr, LW / 2, LH - 322 + (me.bark ? -26 : 0), { align: 'center', font: '600 14px ' + FONT, col: myTurn || S.phase === 'swap' ? C.gold : C.dim, shadow: true });

  // buttons
  const bx = LW / 2 + 160, by = LH - 290;
  if (S.phase === 'swap') button(ctx, bx, by, 170, 40, 'Start  (Enter)', () => startPlay(), { primary: true });
  else if (myTurn && src !== 'down') {
    if (S.sel.length) button(ctx, bx, by, 170, 40, 'Play ' + S.sel.length + ' × ' + RN(S.sel[0].r) + '  (Enter)', () => playSel(), { primary: true });
    if (!legal.length) button(ctx, bx, by + (S.sel.length ? 46 : 0), 170, 40, 'Pick up the pile  (P)', () => youPickUp(), { primary: !S.sel.length });
  }
  if (S.reveal) { const r = S.reveal; cardFace(ctx, cx + 60, cy - 70, 70, 100, r.c, { sel: true }); text(ctx, 'blind!', cx + 95, cy - 78, { align: 'center', font: 'italic 700 13px ' + SERIF, col: '#ff9a9a' }); }

  // log
  let ly = LH / LW > 1.25 ? 400 : 90; // portrait: the top-centre seat would sit on the log
  for (const l of S.log.slice(-5)) { text(ctx, l, 26, ly, { font: '500 12px ' + FONT, col: '#c8d6e4' }); ly += 18; }

  // rules: a panel you open on purpose (shown once, the first time), centred over the table, never parked over a seat
  if (!S.showRules) button(ctx, LW - 118, 18, 100, 32, 'Rules (R)', () => { S.showRules = true; }, { font: '600 12px ' + FONT });
  text(ctx, 'Keys: 1–9 pick a hand card · Enter plays · P picks up · F speeds the table', LW / 2, LH - 6, { align: 'center', font: '500 11px ' + FONT, col: '#5a6a7c' });
  if (!S.campaign && S.phase !== 'over') button(ctx, 24, LH - 46, 120, 30, 'Leave table', () => { K.audio.music('title'); UI.go(SH.backTo || 'title'); }, { font: '600 12px ' + FONT });

  if (S.showRules) drawRules(ctx);
  if (S.phase === 'over') drawResult(ctx);
};
const RULES = [
  'Beat the top card: equal or higher.',
  'Same rank? Play them together.',
  '2 resets: plays on anything.',
  '10 burns the pile. So do four of a kind in a row. You go again.',
  'Cannot beat it? Pick up the whole pile.',
  'Hand first (refill to 3 from the draw pile), then face-up, then face-down blind.',
  'Last one holding cards is the Shithead.',
];
function drawRules(ctx) {
  const S = SH.s, { text, button, panel, region } = UI.h, FONT = UI.h.FONT, C = UI.C, LW = UI.LW, LH = UI.LH;
  ctx.fillStyle = 'rgba(4,6,10,0.6)'; ctx.fillRect(0, 0, LW, LH);
  const rw = Math.min(400, LW - 24), rx = (LW - rw) / 2;
  ctx.font = UI.fnt('500 13px ' + FONT);
  const wrapped = RULES.map((r) => K.wrap(ctx, '· ' + r, rw - 32));
  const ph = 56 + wrapped.reduce((n, l) => n + l.length, 0) * 18 + 62;
  const ry = Math.max(20, (LH - ph) / 2);
  region(0, 0, LW, LH, {});
  panel(ctx, rx, ry, rw, ph, { fill: 'rgba(6,10,16,0.97)', accent: C.elec });
  text(ctx, 'THE RULES', rx + 16, ry + 30, { font: '700 13px ' + FONT, col: C.elec, ls: 2 });
  let y = ry + 56;
  for (const lines of wrapped) for (const l of lines) { text(ctx, l, rx + 16, y, { font: '500 13px ' + FONT, col: '#c8d6e4' }); y += 18; }
  button(ctx, rx + rw - 136, ry + ph - 54, 120, 44, 'Got it', () => { S.showRules = false; if (K.save) { K.save.rulesSeen = true; K.persist(); } }, { primary: true });
}

function drawResult(ctx) {
  const S = SH.s;
  const { text, button, panel, region } = UI.h;
  const FONT = UI.h.FONT, SERIF = UI.h.SERIF, C = UI.C;
  const LW = UI.LW, LH = UI.LH;
  ctx.fillStyle = 'rgba(4,6,10,0.78)'; ctx.fillRect(0, 0, LW, LH);
  const narrow = LW < 600;
  const w = narrow ? LW - 16 : 760, h = narrow ? Math.min(LH - 40, 600) : 470, x = (LW - w) / 2, y = (LH - h) / 2;
  panel(ctx, x, y, w, h, { fill: 'rgba(8,12,20,0.97)', accent: S.result.shithead ? C.red : C.elec });
  text(ctx, S.result.shithead ? 'YOU ARE THE SHITHEAD' : S.result.place === 1 ? 'FIRST OUT' : 'YOU CAME ' + ordinal(S.result.place).toUpperCase(), x + w / 2, y + 48, { align: 'center', font: '700 ' + (narrow ? 20 : 32) + 'px ' + SERIF, col: S.result.shithead ? '#ff9a9a' : '#eef6ff', ls: narrow ? 2 : 5 });
  const order = S.players.slice().sort((a, b) => a.place - b.place);
  const pr = narrow ? 44 : 56;
  order.forEach((p, i) => {
    const colw = (w - (narrow ? 24 : 80)) / order.length;
    const rx = x + (narrow ? 12 : 40) + i * colw, ry = y + (narrow ? 66 : 80);
    ctx.imageSmoothingEnabled = false;
    if (p.portrait) ctx.drawImage(A.portrait(p.look, 0), rx, ry, pr, pr); else ctx.drawImage(A.sprite(p.look, 0, 'idle', 0), 4, 0, 16, 16, rx, ry, pr, pr);
    text(ctx, p.shithead ? 'Shithead' : ordinal(p.place), rx, ry + pr + 18, { font: '700 14px ' + SERIF, col: p.shithead ? '#ff9a9a' : C.gold });
    ctx.font = UI.fnt('600 12px ' + FONT);
    let nm = narrow ? p.name.replace(/^The /, '') : p.name; while (ctx.measureText(nm).width > colw - 6 && nm.length > 3) nm = nm.slice(0, -1);
    text(ctx, nm, rx, ry + pr + 36, { font: '600 12px ' + FONT, col: C.text });
  });
  let ty = y + (narrow ? 186 : 220);
  const say = (str, font, col, dy) => { const n = UI.h.wrapText(ctx, str, x + w / 2, ty, w - 32, 20, { align: 'center', font, col }); ty += n + (dy || 4); };
  const BW = narrow ? w - 32 : 210, BH = narrow ? 46 : 42;
  if (!S.campaign) {
    say(S.result.shithead ? 'Wear it with pride. Or deal again.' : 'Deal again?', 'italic 500 16px ' + SERIF, '#c8d6e4');
    if (narrow) {
      button(ctx, x + 16, y + h - 112, BW, BH, 'Deal again', () => SH.start({ era: S.era }), { primary: true });
      button(ctx, x + 16, y + h - 60, BW, BH, 'Leave the table', () => { K.audio.music('title'); UI.go(SH.backTo || 'title'); });
    } else {
      button(ctx, x + w / 2 - 230, y + h - 70, 210, 42, 'Deal again', () => SH.start({ era: S.era }), { primary: true });
      button(ctx, x + w / 2 + 20, y + h - 70, 210, 42, 'Leave the table', () => { K.audio.music('title'); UI.go(SH.backTo || 'title'); });
    }
    return;
  }
  if (S.result.shithead) {
    say('The penalty: you start the next battle hungover, with 100 less Quickening.', 'italic 500 15px ' + SERIF, '#ff9a9a');
    say('Times you have been the Shithead: ' + (K.save.shithead || 1) + '. Everyone at the table will remember.', 'italic 500 14px ' + SERIF, C.dim);
  } else if (!S.perkDone) {
    say(S.result.place === 1 ? 'First out: pick any one perk, and +150 Quickening for the next battle on top.' : S.result.place === 2 ? 'Second out: pick one of these two perks.' : 'Third out: you get this one.', 'italic 500 15px ' + SERIF, '#c8d6e4', 10);
    const cw = narrow ? w - 32 : 200, ch = narrow ? 70 : 110, gap = narrow ? 8 : 20, total = S.offer.length * cw + (S.offer.length - 1) * gap;
    S.offer.forEach((pk, i) => {
      const px = narrow ? x + 16 : x + (w - total) / 2 + i * (cw + gap), py = narrow ? ty + i * (ch + gap) : ty + 10;
      const hov = UI.h.hit(px, py, cw, ch);
      panel(ctx, px, py, cw, ch, { fill: hov ? 'rgba(40,64,90,0.95)' : 'rgba(18,26,38,0.95)', edge: hov ? C.elec : C.edge });
      text(ctx, pk.name, px + 12, py + 24, { font: '700 14px ' + FONT, col: C.gold });
      UI.h.wrapText(ctx, pk.desc, px + 12, py + (narrow ? 44 : 48), cw - 24, 16, { font: '500 12px ' + FONT, col: '#c8d6e4' });
      region(px, py, cw, ch, { onClick: () => { S.perkMsg = pk.name + ': ' + UI.takePerk(pk); S.perkDone = true; K.persist(); K.audio.sfx('levelup'); } });
    });
  } else say(S.perkMsg || '', '600 15px ' + FONT, C.gold);
  if (S.result.shithead || S.perkDone || !(S.offer && S.offer.length)) button(ctx, narrow ? x + 16 : x + w / 2 - 110, y + h - (narrow ? 60 : 70), narrow ? BW : 220, BH, 'On to the next era', () => { K.audio.music('title'); UI.sel.node = Math.min(K.save.unlocked - 1, K.MISSIONS.length - 1); UI.go('timeline'); }, { primary: true });
}

SH.key = function (k) {
  const S = SH.s; if (!S) return;
  const lower = k.toLowerCase();
  if (lower === 'r') { S.showRules = !S.showRules; return; }
  if (lower === 'f') { SH.fast = !SH.fast; UI.toastMsg(SH.fast ? 'The table plays fast.' : 'The table plays at a normal pace.'); return; }
  if (S.phase === 'swap') { if (k === 'Enter') startPlay(); return; }
  if (S.phase !== 'play') return;
  if (k === 'Enter') { if (S.sel.length) playSel(); return; }
  if (lower === 'p') { youPickUp(); return; }
  if (/^[1-9]$/.test(k)) {
    const p = you(), src = source(p), i = parseInt(k, 10) - 1;
    if (src === 'hand' && p.hand[i]) clickCard('hand', i);
    else if (src === 'up' && p.up[i]) clickCard('up', i);
    else if (src === 'down' && p.down[i]) clickCard('down', i);
  }
};
SH.playAllOf = playAllOf;
})();
