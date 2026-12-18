// Kylander: The Long Gathering — all sound is synthesised here with WebAudio (no samples)
(function () {
'use strict';
const K = window.K;
const S = K.audio = { ctx: null, master: null, sfxBus: null, musicBus: null, muted: false, musicVol: 0.5, sfxVol: 0.7, last: {} };

S.init = function () {
  if (S.ctx) { if (S.ctx.state === 'suspended') S.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const ctx = S.ctx = new AC();
  S.master = ctx.createGain(); S.master.gain.value = S.muted ? 0 : 0.9;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
  S.master.connect(comp); comp.connect(ctx.destination);
  S.sfxBus = ctx.createGain(); S.sfxBus.gain.value = S.sfxVol; S.sfxBus.connect(S.master);
  S.musicBus = ctx.createGain(); S.musicBus.gain.value = S.musicVol; S.musicBus.connect(S.master);
  // shared reverb
  S.verb = ctx.createConvolver(); S.verb.buffer = impulse(ctx, 3.2, 2.4);
  S.verbGain = ctx.createGain(); S.verbGain.gain.value = 0.55;
  S.verb.connect(S.verbGain); S.verbGain.connect(S.master);
  S.noiseBuf = noiseBuffer(ctx, 2);
  S.brownBuf = brownBuffer(ctx, 4);
  if (S.pendingMusic) { const m = S.pendingMusic; S.pendingMusic = null; S.music(m); }
};

S.setMuted = function (m) {
  S.muted = m;
  if (S.master) S.master.gain.setTargetAtTime(m ? 0 : 0.9, S.ctx.currentTime, 0.05);
};
S.setMusicVol = function (v) { S.musicVol = v; if (S.musicBus) S.musicBus.gain.setTargetAtTime(v, S.ctx.currentTime, 0.1); };

function impulse(ctx, secs, decay) {
  const len = ctx.sampleRate * secs, buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}
function noiseBuffer(ctx, secs) {
  const buf = ctx.createBuffer(1, ctx.sampleRate * secs, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}
function brownBuffer(ctx, secs) {
  const buf = ctx.createBuffer(1, ctx.sampleRate * secs, ctx.sampleRate), d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
  return buf;
}

function ok(name, gap) {
  if (!S.ctx || S.muted) return false;
  const t = performance.now();
  if (S.last[name] && t - S.last[name] < (gap || 40)) return false;
  S.last[name] = t;
  return true;
}
function env(g, t, a, peak, d) {
  g.gain.cancelScheduledValues(t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}
function osc(type, freq, t, dur, peak, dest, opts) {
  const ctx = S.ctx, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (opts && opts.slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slide), t + dur);
  if (opts && opts.detune) o.detune.value = opts.detune;
  env(g, t, (opts && opts.a) || 0.005, peak, dur);
  o.connect(g); g.connect(dest || S.sfxBus);
  if (opts && opts.verb) { const v = ctx.createGain(); v.gain.value = opts.verb; g.connect(v); v.connect(S.verb); }
  o.start(t); o.stop(t + dur + 0.1);
  return o;
}
function noise(t, dur, peak, filterType, freq, q, dest, opts) {
  const ctx = S.ctx, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = (opts && opts.brown) ? S.brownBuf : S.noiseBuf;
  src.loop = true;
  f.type = filterType; f.frequency.setValueAtTime(freq, t); f.Q.value = q || 1;
  if (opts && opts.sweep) f.frequency.exponentialRampToValueAtTime(opts.sweep, t + dur);
  env(g, t, (opts && opts.a) || 0.003, peak, dur);
  src.connect(f); f.connect(g); g.connect(dest || S.sfxBus);
  if (opts && opts.verb) { const v = ctx.createGain(); v.gain.value = opts.verb; g.connect(v); v.connect(S.verb); }
  src.start(t, Math.random()); src.stop(t + dur + 0.1);
}
function vol(v, pan) { return v * (pan === undefined ? 1 : pan); }

// pan/attenuation for positional sounds: K.audio.at(x,y) returns 0..1 loudness by distance to camera centre
S.at = function (x, y) {
  const g = K.game; if (!g || !g.cam) return 1;
  const cx = g.cam.x + g.cam.w / 2, cy = g.cam.y + g.cam.h / 2;
  const d = Math.hypot(x - cx, y - cy);
  return K.clamp(1.2 - d / 900, 0, 1);
};

S.sfx = function (name, loud) {
  if (!ok(name, name === 'clash' ? 55 : name === 'hit' ? 45 : 30)) return;
  const ctx = S.ctx, t = ctx.currentTime;
  const L = loud === undefined ? 1 : loud;
  if (L <= 0.02) return;
  switch (name) {
    case 'clash': {
      const f = 1800 + Math.random() * 900;
      osc('triangle', f, t, 0.22, 0.09 * L, null, { verb: 0.2 });
      osc('sine', f * 1.51, t, 0.3, 0.05 * L, null, { verb: 0.3 });
      noise(t, 0.05, 0.12 * L, 'highpass', 3000, 0.7);
      break;
    }
    case 'hit': noise(t, 0.09, 0.16 * L, 'lowpass', 900, 0.8); osc('sine', 140, t, 0.08, 0.1 * L, null, { slide: 70 }); break;
    case 'arrow': osc('sawtooth', 420, t, 0.12, 0.05 * L, null, { slide: 160 }); noise(t, 0.08, 0.05 * L, 'bandpass', 2500, 2); break;
    case 'ball': noise(t, 0.35, 0.25 * L, 'lowpass', 1800, 0.7, null, { sweep: 200, verb: 0.35 }); osc('sine', 90, t, 0.2, 0.18 * L, null, { slide: 40 }); break;
    case 'paint': noise(t, 0.05, 0.12 * L, 'bandpass', 1200, 3); osc('square', 300, t, 0.04, 0.03 * L); break;
    case 'flash': osc('sine', 1200, t, 0.25, 0.04 * L, null, { slide: 4200, a: 0.15 }); noise(t + 0.25, 0.04, 0.1 * L, 'highpass', 4000, 1); break;
    case 'zap': osc('sawtooth', 900, t, 0.12, 0.04 * L, null, { slide: 300 }); break;
    case 'balloon': noise(t, 0.12, 0.12 * L, 'bandpass', 700, 1.5, null, { sweep: 300 }); break;
    case 'bolt': osc('square', 700, t, 0.1, 0.03 * L, null, { slide: 250 }); break;
    case 'die': osc('sawtooth', 220, t, 0.35, 0.05 * L, null, { slide: 70 }); noise(t, 0.2, 0.06 * L, 'lowpass', 500, 1); break;
    case 'down': // immortal falls
      osc('sine', 180, t, 0.6, 0.12 * L, null, { slide: 55, verb: 0.4 }); noise(t, 0.4, 0.06 * L, 'bandpass', 400, 2, null, { verb: 0.3 });
      break;
    case 'revive': osc('sine', 110, t, 0.9, 0.1 * L, null, { slide: 330, a: 0.3, verb: 0.5 }); break;
    case 'click': osc('square', 880, t, 0.03, 0.025); osc('square', 1320, t + 0.02, 0.03, 0.02); break;
    case 'select': osc('triangle', 520, t, 0.07, 0.05); osc('triangle', 780, t + 0.05, 0.08, 0.045); break;
    case 'heroSelect': osc('triangle', 392, t, 0.12, 0.06, null, { verb: 0.3 }); osc('triangle', 587, t + 0.07, 0.18, 0.05, null, { verb: 0.3 }); break;
    case 'order': osc('triangle', 660, t, 0.05, 0.04); osc('triangle', 990, t + 0.04, 0.05, 0.03); break;
    case 'deny': osc('square', 160, t, 0.12, 0.05); osc('square', 120, t + 0.1, 0.12, 0.05); break;
    case 'build': for (let i = 0; i < 3; i++) noise(t + i * 0.11, 0.05, 0.12, 'bandpass', 600 + i * 120, 4); break;
    case 'built': osc('triangle', 392, t, 0.15, 0.06, null, { verb: 0.3 }); osc('triangle', 523, t + 0.12, 0.15, 0.06, null, { verb: 0.3 }); osc('triangle', 784, t + 0.24, 0.3, 0.06, null, { verb: 0.4 }); break;
    case 'trained': osc('triangle', 600, t, 0.08, 0.05); osc('triangle', 900, t + 0.06, 0.1, 0.05); break;
    case 'coin': osc('sine', 1320, t, 0.08, 0.035 * L); osc('sine', 1760, t + 0.05, 0.1, 0.03 * L); break;
    case 'levelup': [523, 659, 784, 1046].forEach((f, i) => osc('triangle', f, t + i * 0.09, 0.3, 0.07, null, { verb: 0.5 })); break;
    case 'alert': osc('sawtooth', 220, t, 0.25, 0.06, null, { verb: 0.3 }); osc('sawtooth', 233, t + 0.28, 0.35, 0.06, null, { verb: 0.3 }); break;
    case 'objective': [392, 494, 587, 784].forEach((f, i) => osc('sine', f, t + i * 0.12, 0.45, 0.07, null, { verb: 0.6 })); break;
    case 'ability': noise(t, 0.3, 0.1, 'bandpass', 1400, 2, null, { sweep: 4000, verb: 0.3 }); osc('sine', 300, t, 0.3, 0.06, null, { slide: 900 }); break;
    case 'mead': osc('sine', 300, t, 0.25, 0.06, null, { slide: 500, verb: 0.4 }); noise(t + 0.05, 0.25, 0.05, 'bandpass', 900, 3); break;
    case 'holy': [659, 784, 988].forEach((f, i) => osc('sine', f, t + i * 0.02, 1.2, 0.04, null, { a: 0.2, verb: 0.8 })); break;
    case 'thunder': {
      noise(t, 0.12, 0.35 * L, 'highpass', 1500, 0.5, null, { verb: 0.2 });
      noise(t + 0.05, 2.6, 0.5 * L, 'lowpass', 900, 0.6, null, { brown: true, sweep: 80, verb: 0.5, a: 0.02 });
      break;
    }
    case 'quickening': {
      // crackling storm: many small bursts plus a rising tone
      for (let i = 0; i < 26; i++) {
        const tt = t + Math.random() * 2.4;
        noise(tt, 0.03 + Math.random() * 0.08, (0.08 + Math.random() * 0.14) * L, 'bandpass', 1500 + Math.random() * 5000, 2, null, { verb: 0.3 });
      }
      osc('sawtooth', 70, t, 2.6, 0.08 * L, null, { slide: 220, a: 0.4, verb: 0.5 });
      noise(t, 2.8, 0.22 * L, 'lowpass', 300, 0.7, null, { brown: true, a: 0.3, verb: 0.4 });
      break;
    }
    case 'dark': {
      for (let i = 0; i < 18; i++) noise(t + Math.random() * 2.6, 0.05 + Math.random() * 0.1, 0.12 * L, 'bandpass', 400 + Math.random() * 1600, 3, null, { verb: 0.5 });
      osc('sawtooth', 55, t, 3, 0.12 * L, null, { slide: 41, a: 0.3, verb: 0.7 });
      osc('sawtooth', 58, t, 3, 0.1 * L, null, { slide: 39, a: 0.3, verb: 0.7 });
      osc('sine', 880, t + 0.4, 1.6, 0.03 * L, null, { slide: 220, a: 0.3, verb: 0.9 });
      break;
    }
    case 'behead': noise(t, 0.12, 0.25 * L, 'highpass', 2500, 0.8); osc('sine', 1500, t, 0.5, 0.05 * L, null, { slide: 300, verb: 0.5 }); break;
    case 'win': [392, 523, 659, 784, 1046].forEach((f, i) => osc('triangle', f, t + i * 0.16, 0.9, 0.07, null, { verb: 0.7 })); break;
    case 'lose': [330, 311, 262, 196].forEach((f, i) => osc('sawtooth', f, t + i * 0.3, 0.8, 0.05, null, { verb: 0.7 })); break;
    case 'card': noise(t, 0.05, 0.1, 'highpass', 3500, 1); break;
    case 'shuffle': for (let i = 0; i < 8; i++) noise(t + i * 0.04, 0.03, 0.06, 'highpass', 3000 + i * 200, 1); break;
    case 'question': osc('sine', 600, t, 0.12, 0.04); osc('sine', 800, t + 0.1, 0.18, 0.04); break;
  }
};

// ---------------- generative score ----------------
// dark, near-wordless: low drones, a slow pulse, sparse notes in a minor mode, era timbres
const SCALES = {
  title: [0, 3, 5, 7, 10], highlands: [0, 2, 3, 5, 7, 9, 10], paris: [0, 2, 3, 5, 7, 8, 11],
  campus: [0, 3, 5, 7, 10], hotel: [0, 2, 3, 7, 8], reunion: [0, 1, 3, 5, 7, 8], draft: [0, 3, 5, 7, 10],
};
const ROOTS = { title: 41, highlands: 43, paris: 45, campus: 40, hotel: 42, reunion: 38, draft: 45 };
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

S.music = function (name) {
  if (!S.ctx) { S.pendingMusic = name; return; }
  if (S.cur && S.cur.name === name) return;
  S.stopMusic();
  const ctx = S.ctx;
  const bus = ctx.createGain(); bus.gain.value = 0.0001; bus.connect(S.musicBus);
  const verbSend = ctx.createGain(); verbSend.gain.value = 0.6; bus.connect(verbSend); verbSend.connect(S.verb);
  bus.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 3);
  const root = ROOTS[name] || 41, scale = SCALES[name] || SCALES.title;
  const nodes = [];
  // drone: two detuned saws through a slow lowpass + a fifth
  const dr = ctx.createBiquadFilter(); dr.type = 'lowpass'; dr.frequency.value = name === 'highlands' ? 900 : 380; dr.Q.value = 3;
  const lfo = ctx.createOscillator(), lfoG = ctx.createGain(); lfo.frequency.value = 0.05; lfoG.gain.value = name === 'highlands' ? 300 : 160;
  lfo.connect(lfoG); lfoG.connect(dr.frequency); lfo.start(); nodes.push(lfo);
  const dg = ctx.createGain(); dg.gain.value = name === 'highlands' ? 0.05 : 0.07; dr.connect(dg); dg.connect(bus);
  const droneNotes = name === 'highlands' ? [root, root + 7, root + 12] : [root - 12, root, root + 7];
  for (const m of droneNotes) for (const det of [-7, 6]) {
    const o = ctx.createOscillator(); o.type = name === 'reunion' || name === 'title' ? 'sawtooth' : (name === 'hotel' ? 'square' : 'sawtooth');
    o.frequency.value = mtof(m); o.detune.value = det; o.connect(dr); o.start(); nodes.push(o);
  }
  const state = { name, nodes, bus, step: 0, timer: null };
  const beat = name === 'hotel' ? 0.42 : name === 'campus' ? 0.5 : 0.62;
  const tick = () => {
    if (S.cur !== state) return;
    const t = ctx.currentTime + 0.05;
    const s = state.step++;
    const intensity = (K.game && K.game.music && K.game.music.intensity) || 0;
    // slow heartbeat pulse
    if (s % 4 === 0 || (intensity > 0.5 && s % 2 === 0)) {
      osc('sine', mtof(root - 12), t, 0.5, 0.11 + intensity * 0.06, bus, { slide: mtof(root - 24) });
    }
    if (intensity > 0.3 && s % 8 === 6) noise(t, 0.2, 0.05, 'lowpass', 600, 1, bus, { brown: true });
    // sparse melody
    const chance = name === 'title' ? 0.22 : 0.3 + intensity * 0.25;
    if (Math.random() < chance && s % 2 === 0) {
      const deg = scale[Math.floor(Math.random() * scale.length)];
      const oct = Math.random() < 0.3 ? 24 : 12;
      const m = root + deg + oct;
      if (name === 'paris') { osc('square', mtof(m), t, 0.4, 0.025, bus, { verb: 0.5 }); osc('square', mtof(m + 12), t, 0.25, 0.01, bus); }
      else if (name === 'highlands') { osc('sawtooth', mtof(m), t, 1.0, 0.018, bus, { a: 0.08, verb: 0.6 }); }
      else if (name === 'hotel') { osc('triangle', mtof(m), t, 1.6, 0.04, bus, { a: 0.3, verb: 0.8 }); }
      else if (name === 'campus') { osc('triangle', mtof(m - 12), t, 0.7, 0.04, bus, { verb: 0.5 }); osc('sawtooth', mtof(m - 12) * 1.005, t, 0.7, 0.015, bus); }
      else { osc('sine', mtof(m), t, 2.2, 0.045, bus, { a: 0.02, verb: 0.9 }); osc('sine', mtof(m + 12), t, 1.4, 0.012, bus, { verb: 0.9 }); }
    }
    // distant storm
    if (Math.random() < 0.012 && name !== 'draft') noise(t, 3, 0.12, 'lowpass', 300, 0.5, bus, { brown: true, a: 0.6, sweep: 90 });
    state.timer = setTimeout(tick, beat * 1000);
  };
  S.cur = state;
  state.timer = setTimeout(tick, 400);
};
S.stopMusic = function () {
  const st = S.cur; if (!st) return;
  S.cur = null;
  clearTimeout(st.timer);
  const t = S.ctx.currentTime;
  st.bus.gain.cancelScheduledValues(t);
  st.bus.gain.setValueAtTime(st.bus.gain.value, t);
  st.bus.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
  setTimeout(() => { for (const n of st.nodes) { try { n.stop(); } catch (e) { /* already stopped */ } } st.bus.disconnect(); }, 1700);
};
})();
