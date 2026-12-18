// Kylander: The Long Gathering — procedural pixel art (all original, drawn in code)
(function () {
'use strict';
const K = window.K;
const A = K.art = {};

A.canvas = function (w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0);
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  return c;
};

function pen(ctx) {
  const p = {
    px(x, y, c) { if (!c) return; ctx.fillStyle = c; ctx.fillRect(x | 0, y | 0, 1, 1); },
    rect(x, y, w, h, c) { if (!c || w <= 0 || h <= 0) return; ctx.fillStyle = c; ctx.fillRect(x | 0, y | 0, w | 0, h | 0); },
    line(x0, y0, x1, y1, c) {
      x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let err = dx + dy;
      for (let i = 0; i < 200; i++) {
        p.px(x0, y0, typeof c === 'function' ? c(i) : c);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; x0 += sx; }
        if (e2 <= dx) { err += dx; y0 += sy; }
      }
    },
  };
  return p;
}
A.pen = pen;

// ---------- colour & pattern resolution ----------
function teamCol(owner) { return K.TEAM[owner] || K.TEAM[2]; }
function resolve(v, owner) {
  if (!v) return null;
  const t = teamCol(owner);
  if (v === 'TEAM') return t.main;
  if (v === 'TEAM_D') return t.dark;
  if (v === 'TEAM_L') return t.light;
  return v;
}
// returns colour for pixel (x,y) of a patterned fabric
function fabric(v, owner, x, y) {
  const t = teamCol(owner);
  switch (v) {
    case 'TARTAN': {
      const base = owner === 1 ? '#8e1d24' : owner === 0 ? '#2b4a3a' : '#4a4a40';
      const band = owner === 1 ? '#2a1a1e' : '#1c2c3c';
      const thin = owner === 1 ? '#d8b048' : '#9ab8d8';
      if (x % 4 === 1 || y % 4 === 1) return (x % 4 === 1 && y % 4 === 1) ? K.shade(band, -0.3) : band;
      if ((x + y) % 7 === 0) return thin;
      return base;
    }
    case 'TARTANRED': {
      if (x % 3 === 0 && y % 3 === 0) return '#1a1a1a';
      if (x % 3 === 0 || y % 3 === 0) return '#5e1418';
      if ((x + y) % 5 === 0) return '#e0c060';
      return '#b3242b';
    }
    case 'DARKTARTAN': {
      if (x % 3 === 0 || y % 3 === 0) return '#0c1a14';
      if ((x * 3 + y) % 7 === 0) return '#3a5a8a';
      return '#1c3a2c';
    }
    case 'FLANNEL': {
      const r = '#a8262a', d = '#3a1414';
      if (x % 3 === 0 && y % 3 === 0) return '#1a0a0a';
      return (x % 3 === 0 || y % 3 === 0) ? d : r;
    }
    case 'CAMO': {
      const n = K.hash2(Math.floor(x / 2), Math.floor(y / 2), 77);
      return n < 0.33 ? '#5a6035' : n < 0.66 ? '#7a6a3a' : '#3d4428';
    }
    case 'LETTER': return (x === 11 || x === 12) && y > 12 && y < 16 ? '#f2f2f2' : t.main;
    case 'LETTERMAN': return t.main;
    case 'SKIN': return null;
    case 'SNEAKERS': return null;
    default: return resolve(v, owner);
  }
}

// ---------- humanoid sprites ----------
const SW = 24, SH = 30;
A.SPRITE_W = SW; A.SPRITE_H = SH;
const lookIds = new WeakMap(); let lookN = 0;
function lookId(L) { let i = lookIds.get(L); if (!i) { i = ++lookN; lookIds.set(L, i); } return i; }
const spriteCache = new Map();

A.sprite = function (L, owner, pose, f) {
  const key = lookId(L) + '|' + owner + '|' + pose + f;
  let c = spriteCache.get(key);
  if (!c) { c = drawHumanoid(L, owner, pose, f); spriteCache.set(key, c); }
  return c;
};

function drawHumanoid(L, owner, pose, f) {
  const c = A.canvas(SW, SH), ctx = c.getContext('2d'), P = pen(ctx);
  const team = teamCol(owner);
  const skin = L.skin || '#e0b090';
  const skinD = K.shade(skin, -0.22);
  const tall = L.tall ? -2 : 0;
  const bob = (pose === 'idle' && f === 1) ? 1 : 0;
  const stocky = !!L.stocky, slim = !!L.slim;
  const tL = stocky ? 7 : slim ? 9 : 8, tR = stocky ? 16 : slim ? 14 : 15; // torso bounds
  const headY = 5 + tall + bob; // first face row
  const torsoY = 12 + tall + bob;
  const legY = 19 + tall;
  const shoeY = 26;
  const cx = 12;

  // ----- legs -----
  const legW = stocky ? 3 : 2;
  const lx = stocky ? cx - 3 : cx - 3, rx = stocky ? cx : cx;
  let lo = 0, ro = 0, ls = 0, rs = 0;
  if (pose === 'walk') { if (f === 0) { lo = -1; ro = 1; rs = -1; } else { lo = 1; ro = -1; ls = -1; } }
  const legCol = fabric(L.legs, owner, 0, 0) || '#3a3a44';
  const drawLeg = (x, off, lift) => {
    for (let y = legY; y < shoeY; y++) {
      const o = y > legY + 2 ? off : 0;
      for (let i = 0; i < legW; i++) {
        let col = fabric(L.legs, owner, x + i + o, y) || legCol;
        if (i === 0) col = K.shade(col, -0.12);
        P.px(x + i + o, y + lift, col);
      }
    }
    // shoe
    const sx = x + off;
    if (L.shoes === 'SNEAKERS') {
      P.rect(sx, shoeY + lift, legW + 1, 1, '#151515'); P.px(sx + 1, shoeY + lift, '#f4f4f4');
      P.rect(sx, shoeY + 1 + lift, legW + 1, 1, '#f4f4f4');
    } else {
      P.rect(sx, shoeY + lift, legW + 1, 2, resolve(L.shoes, owner) || '#2a2a2a');
    }
  };
  if (!L.robe) { drawLeg(lx, lo, ls); drawLeg(rx, ro, rs); }

  // ----- back arm -----
  const sleeve = L.coat ? resolve(L.coat, owner) : (fabric(L.shirt, owner, tL - 1, torsoY) || skin);
  const backArmCol = K.shade(L.shirt === 'SKIN' ? skin : (L.robe ? L.robe : sleeve), -0.3);
  P.rect(tL - 1, torsoY + 1, 1, 5, backArmCol);
  P.px(tL - 1, torsoY + 6, skinD);

  // targe on the back
  if (L.targe) {
    P.rect(tL - 3, torsoY + 1, 4, 5, '#6a4a2a'); P.rect(tL - 2, torsoY, 2, 7, '#6a4a2a');
    P.px(tL - 2, torsoY + 3, '#c8b070'); P.px(tL - 1, torsoY + 3, '#c8b070');
  }

  // ----- torso -----
  for (let y = torsoY; y < legY; y++) {
    for (let x = tL; x <= tR; x++) {
      let col;
      if (L.shirt === 'SKIN') col = (x === tL || (y === torsoY + 3 && x > tL + 1 && x < tR - 1)) ? skinD : skin;
      else if (L.shirt === 'LETTERMAN') col = (x === tL || x === tR) ? '#efefef' : team.main;
      else col = fabric(L.shirt, owner, x, y) || '#777';
      if (x === tL && L.shirt !== 'SKIN') col = K.shade(col, -0.15);
      P.px(x, y, col);
    }
  }
  if (L.henley) { P.px(cx, torsoY, K.shade(fabric(L.shirt, owner, 0, 0), -0.35)); P.px(cx, torsoY + 1, '#cfe0f0'); P.px(cx, torsoY + 2, '#cfe0f0'); }
  if (L.collar) { P.rect(tL + 2, torsoY, tR - tL - 3, 1, L.collar); }
  if (L.vest) { P.rect(tL, torsoY, 2, legY - torsoY, L.vest); P.rect(tR - 1, torsoY, 2, legY - torsoY, L.vest); }
  // kilt
  if (L.kilt) {
    for (let y = legY - 1; y < legY + 3; y++) for (let x = tL; x <= tR; x++) P.px(x, y, fabric(L.kilt, owner, x, y));
  } else if (!L.robe && !L.coatLong) {
    P.rect(tL, legY - 1, tR - tL + 1, 1, '#2a2018'); // belt
  }
  // robe (monk habit)
  if (L.robe) {
    const rc = L.robe;
    for (let y = torsoY; y < shoeY + 1; y++) {
      const spread = y > legY + 2 ? 1 : 0;
      for (let x = tL - spread; x <= tR + spread; x++) {
        let col = rc;
        if (x === tL - spread) col = K.shade(rc, -0.25);
        else if ((x + y) % 5 === 0 && y > legY) col = K.shade(rc, -0.12);
        P.px(x, y, col);
      }
    }
    P.rect(tL, legY - 2, tR - tL + 1, 1, '#d8c49a'); // rope belt
    P.px(cx + 1, legY - 1, '#d8c49a'); P.px(cx + 1, legY, '#d8c49a');
    P.rect(tL - 1, torsoY - 1, 3, 3, K.shade(rc, -0.2)); // hood fold
    P.rect(lx + lo, shoeY + 1, 3, 1, '#3a2a1a'); P.rect(rx + ro, shoeY + 1, 3, 1, '#3a2a1a');
  }
  // coat
  if (L.coat) {
    const cc = resolve(L.coat, owner);
    const ccD = K.shade(cc, -0.25);
    const bottom = L.coatLong ? shoeY - 1 : legY;
    for (let y = torsoY; y < bottom; y++) {
      const flare = (L.coatLong && y > legY + 2) ? 1 : 0;
      for (let x = tL - flare; x <= tR + flare; x++) {
        const center = x >= cx - 1 && x <= cx + 1;
        if (L.open && center && y < legY + 1) continue; // open duster shows shirt
        if (L.coatLong && y >= legY && x > tL + 1 && x < tR - 1) {
          if (L.open) continue; // legs show between open tails
          if (y >= shoeY - 3) continue;
        }
        P.px(x, y, x <= tL - flare + 0 ? ccD : (x === cx + 2 && L.open ? K.shade(cc, 0.12) : cc));
      }
    }
    if (L.fur) { for (let x = tL - 1; x <= tR + 1; x++) { P.px(x, torsoY, (x % 2) ? '#9a8a6a' : '#7a6a50'); P.px(x, torsoY + 1, (x % 2) ? '#7a6a50' : '#a89878'); } }
    if (!L.open && L.coatLong) P.rect(cx, torsoY + 1, 1, legY - torsoY, K.shade(cc, -0.4));
  }
  if (L.sash) { for (let i = 0; i < 7; i++) P.px(tL + i, torsoY + i, fabric(L.sash, owner, i, i) || team.main); }
  if (L.lanyard) { const lc = resolve(L.lanyard, owner); P.px(cx - 1, torsoY, lc); P.px(cx, torsoY + 1, lc); P.px(cx, torsoY + 2, lc); P.rect(cx - 1, torsoY + 3, 2, 2, '#f0f0f0'); }
  if (L.scarf) {
    for (let x = tL + 1; x <= tR - 1; x++) { P.px(x, torsoY - 1, fabric(L.scarf, owner, x, 0)); P.px(x, torsoY, fabric(L.scarf, owner, x, 1)); }
    for (let y = torsoY + 1; y < torsoY + 5; y++) { P.px(tR - 2, y, fabric(L.scarf, owner, 0, y)); P.px(tR - 1, y, fabric(L.scarf, owner, 1, y)); }
  }

  // ----- neck & head -----
  P.rect(cx - 1, torsoY - 1, 3, 1, skinD);
  const hx0 = 9, hx1 = 14;
  const shadowFace = !!L.shadowFace;
  for (let y = headY; y < headY + 6; y++) for (let x = hx0; x <= hx1; x++) {
    let col = x === hx0 ? skinD : skin;
    if (shadowFace) col = x > 12 ? '#2e2828' : '#1e1a1a';
    P.px(x, y, col);
  }
  P.px(hx0, headY + 5, null);
  // ear
  P.px(hx0 + 1, headY + 2, skinD);
  // eye
  const eyeC = shadowFace ? '#cfd8ff' : '#1a1210';
  P.px(13, headY + 2, eyeC);
  if (!shadowFace) P.px(14, headY + 4, K.shade(skin, -0.3)); // mouth hint
  // beard
  if (L.beard) {
    const bc = L.beard;
    if (L.beardStyle === 'stubble') {
      for (let x = hx0 + 1; x <= hx1; x++) for (let y = headY + 4; y < headY + 6; y++) if ((x + y) % 2 === 0) P.px(x, y, K.mix(skin, bc, 0.65));
      P.px(hx0 + 1, headY + 3, K.mix(skin, bc, 0.5));
    } else {
      P.rect(hx0 + 1, headY + 4, hx1 - hx0, 2, bc); P.rect(hx0 + 2, headY + 6, hx1 - hx0 - 1, 1, K.shade(bc, -0.15));
      P.px(14, headY + 4, K.shade(bc, -0.35));
      P.px(hx0 + 1, headY + 3, bc);
    }
  }
  // hair / hat
  const hair = L.hair || '#3a2a1a', hairD = K.shade(hair, -0.25), hairL = K.shade(hair, 0.18);
  const hat = resolve(L.hat, owner);
  const hy = headY;
  switch (L.hairStyle) {
    case 'messyK':
      P.rect(9, hy - 1, 6, 2, hair); P.px(10, hy - 2, hair); P.px(12, hy - 2, hair); P.px(13, hy - 2, hairL); P.px(15, hy - 1, hair);
      P.rect(9, hy + 1, 1, 3, hair); P.px(10, hy + 1, hairD); P.px(13, hy + 1, hair); P.px(11, hy - 1, hairL);
      break;
    case 'messy':
      P.rect(9, hy - 1, 6, 2, hair); P.px(10, hy - 2, hair); P.px(13, hy - 2, hair); P.rect(9, hy + 1, 1, 2, hair); P.px(12, hy - 1, hairL);
      break;
    case 'short':
      P.rect(9, hy - 1, 6, 2, hair); P.rect(9, hy + 1, 1, 2, hairD); P.px(12, hy - 1, hairL);
      break;
    case 'bald':
      P.rect(10, hy - 1, 4, 1, skin); P.px(11, hy - 1, K.shade(skin, 0.35)); P.px(12, hy, K.shade(skin, 0.2));
      break;
    case 'swept':
      P.rect(9, hy - 1, 6, 2, hair); P.rect(10, hy - 2, 4, 1, hair); P.px(8, hy, hair); P.rect(9, hy + 1, 1, 3, hair);
      P.px(11, hy - 2, hairL); P.px(12, hy - 1, hairL); P.px(10, hy, hairD);
      break;
    case 'long': case 'longF':
      P.rect(9, hy - 1, 6, 2, hair); P.rect(8, hy, 2, L.hairStyle === 'longF' ? 9 : 7, hair); P.px(12, hy - 1, hairL);
      break;
    case 'ponyF': case 'ponytail':
      P.rect(9, hy - 1, 6, 2, hair); P.rect(9, hy + 1, 1, 2, hair); P.rect(7, hy + 1, 2, L.hairStyle === 'ponyF' ? 6 : 4, hair); P.px(12, hy - 1, hairL);
      break;
    case 'wild':
      P.rect(8, hy - 2, 8, 3, hair); P.px(7, hy - 1, hair); P.px(16, hy, hair); P.rect(7, hy + 1, 3, 5, hair); P.px(9, hy - 3, hair); P.px(13, hy - 3, hair); P.px(11, hy - 2, hairL);
      break;
    case 'slick':
      P.rect(9, hy - 1, 6, 2, hair); P.rect(9, hy + 1, 1, 2, hair); P.px(11, hy - 1, hairL); P.px(12, hy - 1, hairL);
      break;
    case 'bonnet':
      P.rect(8, hy - 2, 8, 2, hat || '#2a3a5a'); P.rect(9, hy - 3, 6, 1, hat || '#2a3a5a'); P.px(12, hy - 4, '#b3242b');
      P.rect(9, hy, 1, 2, hair);
      break;
    case 'cap':
      P.rect(9, hy - 2, 6, 2, hat || '#333'); P.rect(15, hy - 1, 2, 1, K.shade(hat || '#333', -0.3)); P.rect(9, hy, 1, 2, hair);
      break;
    case 'mitre': // a grenadier's tall cap
      P.rect(9, hy - 5, 6, 5, hat || '#333'); P.rect(10, hy - 7, 4, 2, hat || '#333'); P.rect(12, hy - 4, 3, 3, '#c8a040'); P.px(11, hy - 8, '#e8e0d0'); P.rect(9, hy, 1, 2, hair);
      break;
    case 'tricorn':
      P.rect(7, hy - 2, 10, 2, hat || '#1a1a1a'); P.rect(9, hy - 3, 6, 1, hat || '#1a1a1a'); P.px(7, hy - 3, hat); P.px(16, hy - 3, hat); P.rect(9, hy, 1, 2, hair);
      break;
    case 'queue':
      P.rect(9, hy - 1, 6, 2, hair); P.rect(9, hy + 1, 1, 2, hair); P.px(8, hy + 2, '#1a1a1a'); P.px(7, hy + 3, hair); P.px(7, hy + 4, hair);
      break;
    case 'wig':
      P.rect(9, hy - 2, 6, 3, hair); P.rect(8, hy + 1, 2, 3, hair); P.px(8, hy + 1, '#d0d0c8'); P.px(8, hy + 3, '#d0d0c8'); P.px(7, hy + 4, '#1a1a1a'); P.px(7, hy + 5, hair);
      break;
    case 'hood': {
      const hc = hat || '#333';
      P.rect(8, hy - 2, 8, 2, hc); P.rect(8, hy, 3, 6, hc); P.px(15, hy - 1, hc); P.rect(11, hy, 4, 1, K.shade(hc, -0.4));
      break;
    }
    case 'helmet': {
      const hc = hat || '#aab';
      P.rect(8, hy - 2, 8, 6, hc); P.rect(11, hy + 2, 4, 1, '#1a1a1a'); P.px(10, hy - 1, K.shade(hc, 0.3)); P.px(12, hy - 3, '#b3242b'); P.px(11, hy - 3, owner === 0 ? team.main : '#b3242b');
      break;
    }
    case 'mask':
      P.rect(10, hy - 1, 5, 7, '#3a3a3a'); for (let y = hy; y < hy + 5; y++) for (let x = 11; x < 15; x++) if ((x + y) % 2) P.px(x, y, '#6a6a6a');
      P.rect(9, hy - 1, 1, 3, hair);
      break;
    default:
      P.rect(9, hy - 1, 6, 2, hair);
  }
  // glasses
  if (L.glasses === 'shades') { P.rect(11, hy + 2, 4, 1, '#050505'); P.px(10, hy + 2, '#111'); P.px(13, hy + 2, '#8fd0ff'); }
  else if (L.glasses === 'blue') { P.rect(11, hy + 2, 4, 1, '#1f4f9a'); P.px(13, hy + 2, '#9fe0ff'); }
  else if (L.glasses === 'clear') { P.px(11, hy + 2, '#2a2a2a'); P.px(12, hy + 2, '#cfe6ff'); P.px(13, hy + 2, '#1a1a1a'); P.px(14, hy + 2, '#2a2a2a'); P.px(12, hy + 1, '#2a2a2a'); }

  // ----- front arm & weapon -----
  let hand, ang;
  const ranged = ['bow', 'musket', 'paintgun', 'camera', 'controller', 'balloon', 'knives', 'grenade', 'frisbee'].includes(L.weapon);
  if (pose === 'atk') {
    if (ranged) { hand = f === 0 ? [17, torsoY + 3] : [16, torsoY + 3]; ang = f === 0 ? 0 : -10; }
    else { hand = f === 0 ? [14, torsoY - 3] : [18, torsoY + 3]; ang = f === 0 ? -145 : 18; }
  } else if (pose === 'chan') { hand = [14, torsoY - 5]; ang = -92; }
  else if (pose === 'walk') { hand = [tR + 1, torsoY + 5 - (f === 0 ? 1 : 0)]; ang = -48; }
  else { hand = [tR + 1, torsoY + 5]; ang = -55; }
  if (L.weapon === 'tray' && pose !== 'atk') { hand = [tR + 1, torsoY + 1]; }
  // arm line from shoulder
  const armCol = L.shirt === 'SKIN' ? skin : (L.robe ? L.robe : (L.coat ? resolve(L.coat, owner) : (L.shirt === 'LETTERMAN' ? '#efefef' : fabric(L.shirt, owner, tR + 1, torsoY + 1) || '#777')));
  P.line(tR + 1, torsoY + 1, hand[0], hand[1] - 1, armCol);
  drawWeapon(P, L.weapon, hand[0], hand[1], ang, pose, f, owner);
  P.px(hand[0], hand[1], skin);
  if (L.drone) { // hovering drone
    P.rect(16, 0, 5, 1, '#2a2a2e'); P.px(16, 1, '#555'); P.px(20, 1, '#555'); P.px(18, 1, f ? '#ff4040' : '#40ff80');
  }
  return c;
}

function drawWeapon(P, w, hx, hy, ang, pose, f, owner) {
  const rad = ang * Math.PI / 180, ca = Math.cos(rad), sa = Math.sin(rad);
  const blade = (len, col, hilt, guard, thick) => {
    // hilt behind the hand
    P.line(hx - ca * 2, hy - sa * 2, hx, hy, hilt || '#2a1a10');
    for (let i = 1; i <= len; i++) {
      const x = hx + ca * i, y = hy + sa * i;
      P.px(x, y, i === len ? '#ffffff' : col);
      if (thick && i < len - 1) P.px(x + (Math.abs(sa) > 0.5 ? 1 : 0), y + (Math.abs(sa) > 0.5 ? 0 : 1), K.shade(col, -0.25));
    }
    if (guard) { P.px(hx + ca + sa, hy + sa - ca, guard); P.px(hx + ca - sa, hy + sa + ca, guard); }
  };
  switch (w) {
    case 'katana': blade(10, '#dfe6ee', '#1a1a1a', '#c8a040'); break;
    case 'claymore': blade(12, '#d0d8e0', '#4a3018', '#9a9aa0', true); break;
    case 'broadsword': blade(12, '#b8c0c8', '#2a1a10', '#c8a040', true); P.px(hx, hy + 1, '#c8a040'); break;
    case 'rapier': blade(10, '#e8eef5', '#c8a040', '#c8a040'); break;
    case 'foil': blade(10, '#cfd6dd', '#888', '#bbb'); break;
    case 'foamsword': blade(8, owner === 0 ? '#7fd3ff' : '#ff6a6a', '#333', '#e0e0e0', true); break;
    case 'axe': {
      P.line(hx - ca, hy - sa, hx + ca * 6, hy + sa * 6, '#6a4a2a');
      const ex = hx + ca * 6, ey = hy + sa * 6;
      P.rect(ex - 1, ey - 1, 3, 3, '#9aa2aa'); P.px(ex + 1, ey - 1, '#e0e6ea');
      break;
    }
    case 'paddle': P.line(hx, hy, hx + ca * 3, hy + sa * 3, '#6a4a2a'); P.rect(hx + ca * 4 - 1, hy + sa * 4 - 1, 3, 3, '#a87a4a'); P.rect(hx + ca * 6 - 1, hy + sa * 6 - 1, 3, 3, '#a87a4a'); break;
    case 'flashlight': P.line(hx, hy, hx + ca * 4, hy + sa * 4, '#151515'); P.px(hx + ca * 5, hy + sa * 5, '#fff2a0'); break;
    case 'hammer': P.line(hx, hy, hx + ca * 4, hy + sa * 4, '#6a4a2a'); P.rect(hx + ca * 4 - 1, hy + sa * 4 - 1, 2, 2, '#8a8a90'); break;
    case 'bow':
      P.px(hx + 1, hy - 5, '#7a5a30'); P.px(hx + 2, hy - 4, '#7a5a30'); P.rect(hx + 2, hy - 3, 1, 7, '#8a6a3a'); P.px(hx + 2, hy + 4, '#7a5a30'); P.px(hx + 1, hy + 5, '#7a5a30');
      P.line(hx + 1, hy - 5, hx + (pose === 'atk' && f === 0 ? -1 : 0), hy, '#dddddd'); P.line(hx + (pose === 'atk' && f === 0 ? -1 : 0), hy, hx + 1, hy + 5, '#dddddd');
      break;
    case 'musket': P.line(hx - 3, hy + 1, hx + 6, hy - 1, '#6a4422'); P.line(hx + 6, hy - 1, hx + 9, hy - 1, '#555b60'); break;
    case 'paintgun': P.rect(hx - 1, hy - 1, 5, 2, '#2a2a2e'); P.rect(hx, hy - 3, 2, 2, owner === 1 ? '#ff5050' : '#50d0ff'); P.px(hx + 4, hy - 1, '#555'); break;
    case 'camera': P.rect(hx - 1, hy - 2, 4, 3, '#151515'); P.px(hx + 2, hy - 1, '#7090b0'); P.px(hx, hy - 3, (pose === 'atk' && f === 1) ? '#ffffff' : '#555'); break;
    case 'clipboard': P.rect(hx - 1, hy - 3, 3, 4, '#b08a58'); P.rect(hx - 1, hy - 2, 3, 2, '#f0f0f0'); break;
    case 'tray': P.rect(hx - 2, hy - 1, 6, 1, '#c8ccd0'); P.px(hx - 1, hy - 2, '#f0e8c0'); P.px(hx + 2, hy - 2, '#d04050'); break;
    case 'controller': P.rect(hx - 1, hy - 1, 3, 2, '#2a2a2e'); P.px(hx, hy - 1, '#ff4040'); break;
    case 'books': P.rect(hx - 1, hy - 2, 3, 1, '#a02a2a'); P.rect(hx - 1, hy - 1, 3, 1, '#2a4aa0'); break;
    case 'stein':
      P.rect(hx, hy - 4, 3, 4, '#a8acb0'); P.rect(hx, hy - 5, 3, 1, '#ffffff'); P.px(hx + 3, hy - 3, '#8a8e92'); P.px(hx + 3, hy - 2, '#8a8e92'); P.px(hx + 1, hy - 3, '#e0c060');
      break;
    case 'tulips':
      P.rect(hx - 1, hy - 2, 4, 3, '#b05a30'); P.px(hx - 1, hy - 3, '#3a8a2a'); P.px(hx + 1, hy - 4, '#3a8a2a'); P.px(hx + 2, hy - 3, '#3a8a2a');
      P.px(hx - 1, hy - 4, '#f0d020'); P.px(hx + 1, hy - 5, '#f0d020'); P.px(hx + 2, hy - 4, '#f0d020'); P.px(hx, hy - 4, '#3a8a2a');
      break;
    case 'balloon': P.rect(hx, hy - 3, 2, 2, owner === 1 ? '#ff6060' : '#60c0ff'); break;
    case 'knives': P.line(hx, hy, hx + 3, hy - 3, '#e0e6ee'); P.line(hx - 2, hy + 1, hx + 1, hy - 2, '#c0c6ce'); break;
    case 'pipes': { // bagpipes: tartan bag under the arm, three drones over the shoulder
      for (let yy = hy - 5; yy < hy; yy++) for (let xx = hx - 5; xx < hx; xx++) P.px(xx, yy, ((xx + yy) % 3 === 0) ? '#1c2c3c' : (owner === 1 ? '#8e1d24' : '#2b4a3a'));
      P.line(hx - 4, hy - 5, hx - 7, hy - 13, '#2a1a10'); P.line(hx - 3, hy - 5, hx - 4, hy - 14, '#2a1a10'); P.line(hx - 2, hy - 5, hx - 1, hy - 12, '#2a1a10');
      P.px(hx - 7, hy - 14, '#e8e0c8'); P.px(hx - 4, hy - 15, '#e8e0c8'); P.px(hx - 1, hy - 13, '#e8e0c8');
      P.line(hx, hy, hx + 1, hy + 4, '#2a1a10');
      break;
    }
    case 'grenade': P.rect(hx, hy - 3, 3, 3, '#1a1a1a'); P.px(hx + 1, hy - 4, '#6a5a3a'); P.px(hx + 2, hy - 5, (pose === 'atk' && f === 0) ? '#ffd060' : '#ff6a20'); break;
    case 'frisbee': P.rect(hx - 1, hy - 2, 5, 2, '#f4f4f4'); P.px(hx + 1, hy - 2, owner === 1 ? '#b3242b' : '#4f86b8'); break;
    case 'mic': P.line(hx, hy, hx + 2, hy - 3, '#151515'); P.rect(hx + 2, hy - 5, 2, 2, '#9a9a9a'); break;
    case 'medkit': P.rect(hx - 1, hy - 2, 5, 4, '#f0f0f0'); P.rect(hx + 1, hy - 2, 1, 4, '#c02a2a'); P.rect(hx, hy - 1, 3, 1, '#c02a2a'); break;
    default: break;
  }
}

// ---------- portraits (32x32) ----------
const portraitCache = new Map();
A.portrait = function (L, owner) {
  const key = lookId(L) + '|' + owner;
  let c = portraitCache.get(key);
  if (!c) { c = drawPortrait(L, owner || 0); portraitCache.set(key, c); }
  return c;
};

function drawPortrait(L, owner) {
  const c = A.canvas(32, 32), ctx = c.getContext('2d'), P = pen(ctx);
  const skin = L.skin || '#e0b090', skinD = K.shade(skin, -0.2), skinDD = K.shade(skin, -0.38), skinL = K.shade(skin, 0.15);
  const shadow = !!L.shadowFace;
  const wide = L.stocky ? 1 : 0, slim = L.slim ? 1 : 0;
  const x0 = 9 - wide + slim, x1 = 22 + wide - slim, y0 = 7 - (L.tall ? 1 : 0), y1 = 22;
  // clothing / shoulders
  const shirtAt = (x, y) => {
    if (L.robe) return ((x + y) % 6 === 0) ? K.shade(L.robe, -0.12) : L.robe;
    if (L.shirt === 'LETTERMAN') return (x < 8 || x > 23) ? '#efefef' : teamCol(owner).main;
    return fabric(L.shirt, owner, x, y) || (L.shirt === 'SKIN' ? skin : '#666');
  };
  for (let y = 23; y < 32; y++) {
    const half = 8 + Math.min(8, (y - 23) * 2);
    for (let x = 16 - half; x < 16 + half; x++) P.px(x, y, shirtAt(x, y));
  }
  if (L.coat) {
    const cc = resolve(L.coat, owner), ccD = K.shade(cc, -0.3);
    for (let y = 24; y < 32; y++) {
      const half = 8 + Math.min(8, (y - 23) * 2);
      const gap = L.open ? 4 : (L.coatLong ? 0 : 3);
      for (let x = 16 - half; x < 16 + half; x++) {
        if (Math.abs(x - 15.5) < gap) continue;
        P.px(x, y, (x === 16 - gap - 1 || x === 16 + gap) ? K.shade(cc, 0.15) : (x < 10 ? ccD : cc));
      }
    }
    if (L.fur) for (let x = 6; x < 26; x++) { P.px(x, 24, x % 2 ? '#a89878' : '#7a6a50'); P.px(x, 25, x % 2 ? '#7a6a50' : '#9a8a6a'); }
  }
  if (L.henley) {
    const sc = fabric(L.shirt, owner, 0, 0);
    P.rect(15, 24, 2, 6, K.shade(sc, -0.25)); P.px(15, 25, '#dfeaf5'); P.px(15, 27, '#dfeaf5'); P.px(15, 29, '#dfeaf5');
    P.rect(12, 23, 8, 1, K.shade(sc, -0.3));
  }
  if (L.collar) { P.rect(11, 23, 4, 2, L.collar); P.rect(17, 23, 4, 2, L.collar); P.px(16, 25, '#2a2a2a'); P.px(16, 27, '#2a2a2a'); }
  if (L.vest) { for (let y = 24; y < 32; y++) { P.rect(6, y, 6, 1, L.vest); P.rect(20, y, 6, 1, L.vest); } }
  if (L.robe) { // hood folds around the neck
    for (let x = 7; x < 25; x++) { P.px(x, 23, K.shade(L.robe, 0.15)); P.px(x, 24, K.shade(L.robe, -0.2)); }
    P.rect(6, 22, 3, 3, K.shade(L.robe, -0.1)); P.rect(23, 22, 3, 3, K.shade(L.robe, -0.1));
  }
  if (L.lanyard) { const lc = resolve(L.lanyard, owner); P.line(12, 23, 15, 29, lc); P.line(20, 23, 17, 29, lc); P.rect(14, 29, 4, 3, '#f4f4f4'); }
  if (L.sash) { for (let i = 0; i < 9; i++) { P.px(8 + i * 2, 23 + i, fabric(L.sash, owner, i, i) || teamCol(owner).main); P.px(9 + i * 2, 23 + i, fabric(L.sash, owner, i + 1, i) || teamCol(owner).main); } }
  if (L.kilt === 'DARKTARTAN') { for (let y = 26; y < 32; y++) for (let x = 20; x < 27; x++) P.px(x, y, fabric('DARKTARTAN', owner, x, y)); }
  // neck
  P.rect(13, 20, 6, 4, shadow ? '#1a1616' : skinD);
  // head
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const corner = (y === y0 || y === y1) && (x === x0 || x === x1) || (y === y1 && (x === x0 + 1 || x === x1 - 1));
      if (corner) continue;
      let col = skin;
      if (x === x0 || (x === x0 + 1 && y > y0 + 2)) col = skinD;
      if (y === y1 || (y === y1 - 1 && (x < x0 + 3 || x > x1 - 3))) col = skinD;
      if (x === x1) col = skinD;
      if (shadow) col = (x < 16) ? '#1a1616' : '#2a2424';
      P.px(x, y, col);
    }
  }
  // ears
  P.rect(x0 - 1, 13, 1, 4, shadow ? '#1a1616' : skinD); P.rect(x1 + 1, 13, 1, 4, shadow ? '#1a1616' : skinD);
  // eyes & brows
  const browC = L.hairStyle === 'bald' ? K.shade(skin, -0.35) : K.shade(L.hair || '#3a2a1a', -0.1);
  if (shadow) {
    P.px(13, 14, '#cfd8ff'); P.px(19, 14, '#cfd8ff');
  } else {
    P.rect(11, 12, 4, 1, browC); P.rect(17, 12, 4, 1, browC);
    P.rect(12, 14, 2, 1, '#f4f0ea'); P.rect(18, 14, 2, 1, '#f4f0ea');
    P.px(13, 14, '#2a1a12'); P.px(18, 14, '#2a1a12');
    P.px(12, 15, skinD); P.px(19, 15, skinD);
    // nose
    P.px(16, 15, skinD); P.px(16, 16, skinD); P.px(15, 17, skinDD); P.px(17, 17, skinDD); P.px(14, 14, skinL);
    // mouth
    P.rect(14, 19, 4, 1, '#8a4a3a');
    if (L.henley) P.px(18, 18, '#8a4a3a'); // smirk
    P.px(11, 10, skinL); P.px(12, 10, skinL);
  }
  // beard
  if (L.beard && !shadow) {
    const bc = L.beard;
    if (L.beardStyle === 'stubble') {
      for (let y = 17; y <= 22; y++) for (let x = x0 + 1; x < x1; x++) {
        if (y === 19 && x >= 14 && x <= 17) continue;
        if (y < 18 && (x > 12 && x < 19)) continue;
        if ((x * 7 + y * 3) % 3 !== 0) P.px(x, y, K.mix(skin, bc, 0.55 + ((x + y) % 2) * 0.2));
      }
      P.rect(x0, 13, 1, 5, K.mix(skinD, bc, 0.6)); P.rect(x1, 13, 1, 5, K.mix(skinD, bc, 0.6));
    } else {
      for (let y = 17; y <= 24; y++) for (let x = x0; x <= x1; x++) {
        if (y > 22 && (x < x0 + 3 + (y - 22) || x > x1 - 3 - (y - 22))) continue;
        if (y === 19 && x >= 14 && x <= 17) continue;
        if (y < 18 && x > 12 && x < 19) continue;
        P.px(x, y, ((x + y * 2) % 4 === 0) ? K.shade(bc, -0.2) : ((x + y) % 5 === 0 ? K.shade(bc, 0.15) : bc));
      }
      P.rect(13, 18, 6, 1, K.shade(bc, -0.1)); // moustache
      P.rect(14, 19, 4, 1, '#6a2a22');
    }
  }
  // hair
  const hair = L.hair || '#3a2a1a', hairD = K.shade(hair, -0.28), hairL = K.shade(hair, 0.2);
  const hat = resolve(L.hat, owner);
  const H = (x, y, w, h, c) => P.rect(x, y, w, h, c);
  switch (L.hairStyle) {
    case 'messyK':
      H(x0, 6, x1 - x0 + 1, 4, hair); H(x0 - 1, 8, 2, 7, hair); H(x1, 8, 2, 6, hair);
      [10, 11, 14, 15, 16, 19, 20].forEach((x, i) => P.px(x, 5, i % 2 ? hairL : hair));
      [9, 12, 13, 17, 18, 21].forEach((x) => P.px(x, 4 + (x % 2), hair));
      P.px(12, 10, hair); P.px(13, 11, hairD); P.px(16, 10, hair); P.px(19, 10, hairD); P.px(21, 10, hair);
      for (let x = x0; x <= x1; x += 2) P.px(x, 7, hairL);
      break;
    case 'messy': case 'short':
      H(x0, 6, x1 - x0 + 1, 3, hair); H(x0 - 1, 8, 2, 5, hair); H(x1, 8, 2, 4, hair);
      if (L.hairStyle === 'messy') { [10, 13, 17, 20].forEach((x) => P.px(x, 5, hair)); P.px(14, 9, hair); P.px(18, 9, hair); }
      for (let x = x0 + 1; x <= x1; x += 3) P.px(x, 7, hairL);
      break;
    case 'bald':
      H(x0 + 1, 6, x1 - x0 - 1, 2, skin); P.rect(x0 + 2, 5, x1 - x0 - 3, 1, skin);
      P.px(12, 7, K.shade(skin, 0.45)); P.px(13, 7, K.shade(skin, 0.35)); P.px(12, 8, K.shade(skin, 0.3)); P.px(14, 6, K.shade(skin, 0.3));
      P.rect(x0, 9, 1, 4, skinD); P.rect(x1, 9, 1, 4, skinD);
      break;
    case 'swept':
      H(x0, 5, x1 - x0 + 1, 4, hair); H(x0 + 1, 4, x1 - x0 - 1, 1, hair); H(x0 - 1, 7, 2, 7, hair); H(x1, 7, 2, 6, hair);
      for (let i = 0; i < 6; i++) P.px(x0 + 2 + i * 2, 5 + (i % 2), hairL);
      for (let i = 0; i < 5; i++) P.px(x0 + 3 + i * 2, 7, hairD);
      P.rect(x0 + 1, 9, 2, 1, hair); P.rect(x1 - 2, 9, 2, 1, hair);
      break;
    case 'long': case 'longF': case 'wild':
      H(x0 - 1, 5, x1 - x0 + 3, 4, hair); H(x0 - 2, 8, 3, 14, hair); H(x1, 8, 3, 14, hair);
      if (L.hairStyle === 'wild') { [8, 11, 15, 19, 23].forEach((x) => P.px(x, 4, hair)); P.px(7, 12, hair); P.px(25, 14, hair); }
      for (let x = x0; x <= x1; x += 3) P.px(x, 6, hairL);
      break;
    case 'ponytail': case 'ponyF': case 'queue': case 'slick':
      H(x0, 5, x1 - x0 + 1, 4, hair); H(x0 - 1, 8, 2, 5, hair); H(x1, 8, 2, 5, hair);
      for (let x = x0 + 1; x <= x1; x += 2) P.px(x, 6, hairL);
      break;
    case 'wig':
      H(x0 - 1, 4, x1 - x0 + 3, 5, hair); H(x0 - 3, 9, 4, 3, hair); H(x1, 9, 4, 3, hair); H(x0 - 3, 13, 4, 3, hair); H(x1, 13, 4, 3, hair);
      P.rect(x0 - 3, 12, 4, 1, '#c8c8c0'); P.rect(x1, 12, 4, 1, '#c8c8c0');
      break;
    case 'cap': case 'bonnet': case 'tricorn': {
      const hc = hat || '#2a2a33';
      H(x0 - 1, 4, x1 - x0 + 3, 5, hc); H(x0 - 2, 9, x1 - x0 + 6, 2, K.shade(hc, -0.3));
      P.rect(x0 + 2, 5, 3, 1, K.shade(hc, 0.2));
      if (L.hairStyle === 'bonnet') P.rect(15, 2, 2, 2, '#b3242b');
      H(x0 - 1, 11, 2, 4, hair); H(x1, 11, 2, 4, hair);
      break;
    }
    case 'hood': {
      const hc = hat || '#333';
      H(x0 - 3, 3, x1 - x0 + 7, 6, hc); H(x0 - 3, 9, 4, 15, hc); H(x1, 9, 4, 15, hc);
      P.rect(x0 + 1, 9, x1 - x0 - 1, 1, K.shade(hc, -0.4));
      break;
    }
    case 'helmet': {
      const hc = hat || '#aab';
      H(x0 - 1, 3, x1 - x0 + 3, 20, hc); P.rect(x0 + 1, 13, x1 - x0 - 1, 2, '#141414'); P.rect(x0 + 2, 5, 3, 1, K.shade(hc, 0.3));
      break;
    }
    case 'mask':
      H(x0 - 1, 4, x1 - x0 + 3, 20, '#3a3a3a');
      for (let y = 8; y < 22; y++) for (let x = x0 + 1; x < x1; x++) if ((x + y) % 2) P.px(x, y, '#5a5a5a');
      break;
    default:
      H(x0, 6, x1 - x0 + 1, 3, hair);
  }
  // glasses
  if (L.glasses === 'clear') {
    const fr = '#2a2420';
    for (const gx of [11, 17]) {
      P.rect(gx, 13, 4, 1, fr); P.rect(gx, 16, 4, 1, fr); P.rect(gx, 13, 1, 4, fr); P.rect(gx + 3, 13, 1, 4, fr);
      P.px(gx + 1, 14, K.mix('#f4f0ea', '#bfe0ff', 0.4));
    }
    P.px(13, 14, '#2a1a12'); P.px(18, 14, '#2a1a12');
    P.rect(15, 14, 2, 1, fr); P.px(x0, 14, fr); P.px(x1, 14, fr);
  } else if (L.glasses === 'shades' || L.glasses === 'blue') {
    const lens = L.glasses === 'blue' ? '#1f4f9a' : '#060606';
    P.rect(10, 13, 5, 3, lens); P.rect(17, 13, 5, 3, lens); P.rect(15, 13, 2, 1, lens);
    P.rect(x0 - 1, 13, 2, 1, lens); P.rect(x1, 13, 2, 1, lens);
    P.px(11, 13, '#9fd8ff'); P.px(12, 13, '#5fa8e0'); P.px(18, 13, '#9fd8ff');
  }
  // scarf over everything at the neck
  if (L.scarf) {
    for (let y = 21; y < 26; y++) for (let x = 9; x < 24; x++) P.px(x, y, fabric(L.scarf, owner, x, y));
    for (let y = 26; y < 32; y++) for (let x = 19; x < 23; x++) P.px(x, y, fabric(L.scarf, owner, x, y));
  }
  // held prop in frame
  if (L.weapon === 'stein') {
    P.rect(24, 22, 6, 9, '#a8acb0'); P.rect(24, 21, 6, 2, '#ffffff'); P.rect(25, 20, 3, 1, '#ffffff');
    P.rect(30, 24, 1, 5, '#8a8e92'); P.rect(25, 23, 1, 7, '#c8ccd0'); P.rect(27, 25, 2, 3, '#e0c060');
  } else if (L.weapon === 'tulips') {
    P.rect(23, 27, 7, 5, '#b05a30'); P.rect(23, 27, 7, 1, '#8a4020');
    for (const [x, y] of [[24, 22], [26, 20], [28, 22], [25, 24]]) { P.rect(x, y + 2, 1, 27 - y - 2, '#3a8a2a'); P.rect(x - 1, y, 3, 2, '#f0d020'); P.px(x, y - 1, '#f0d020'); }
  } else if (L.weapon === 'katana' || L.weapon === 'claymore' || L.weapon === 'broadsword') {
    P.line(27, 31, 30, 6, '#cfd6de'); P.line(28, 31, 31, 6, '#8a929a'); P.rect(26, 27, 4, 1, '#c8a040');
  }
  return c;
}

// ---------- small icons ----------
const ICONS = {
  bolt: ['....##', '...##.', '..##..', '.#####', '...##.', '..##..', '.##...', '##....'],
  kin: ['..##..', '..##..', '.####.', '#.##.#', '..##..', '.#..#.', '.#..#.'],
  sword: ['......#', '.....#.', '....#..', '.#.#...', '..#....', '.#.#...', '#......'],
  shield: ['######', '#....#', '#.##.#', '#.##.#', '.#..#.', '..##..'],
  boot: ['.##...', '.##...', '.##...', '.####.', '######'],
  eye: ['.####.', '#.##.#', '######', '.####.'],
  heart: ['.#.#.', '#####', '#####', '.###.', '..#..'],
  skull: ['.####.', '######', '#.##.#', '######', '.#.#..', '.####.'],
  clock: ['.###.', '#.#.#', '#.###', '#...#', '.###.'],
  house: ['..##..', '.####.', '######', '.#..#.', '.#..#.'],
  card: ['####', '#..#', '#.##', '#..#', '####'],
  star: ['..#..', '.###.', '#####', '.###.', '.#.#.'],
};
A.icon = function (ctx, name, x, y, s, col) {
  const m = ICONS[name]; if (!m) return;
  ctx.fillStyle = col;
  for (let r = 0; r < m.length; r++) for (let q = 0; q < m[r].length; q++) if (m[r][q] === '#') ctx.fillRect(x + q * s, y + r * s, s, s);
};

// ---------- buildings ----------
const bCache = new Map();
A.building = function (era, kind, owner) {
  const key = era + '|' + kind + '|' + owner;
  let c = bCache.get(key);
  if (!c) { c = drawBuilding(era, kind, owner); bCache.set(key, c); }
  return c;
};
A.ROOF = 16; // native px of building above its footprint

function wallTexture(P, style, x, y, w, h, base, seed) {
  for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
    const gx = x + xx, gy = y + yy;
    let col = base;
    const n = K.hash2(gx, gy, seed);
    switch (style) {
      case 'stone': {
        const row = Math.floor(yy / 3), off = (row % 2) * 2;
        if (yy % 3 === 2 || (xx + off) % 5 === 0) col = K.shade(base, -0.3);
        else col = K.shade(base, (n - 0.5) * 0.18);
        break;
      }
      case 'brick': {
        const row = Math.floor(yy / 2), off = (row % 2) * 2;
        if (yy % 2 === 1 || (xx + off) % 4 === 0) col = '#c8b8a8';
        else col = K.shade(base, (n - 0.5) * 0.2);
        if (yy % 2 === 1) col = K.shade(base, -0.35);
        break;
      }
      case 'plaster': col = K.shade(base, (n - 0.5) * 0.08 - (yy === 0 ? 0.15 : 0)); break;
      case 'stucco': col = K.shade(base, (n - 0.5) * 0.06 - (yy % 6 === 0 ? 0.08 : 0)); break;
      case 'modern': col = (xx % 6 === 0) ? K.shade(base, -0.25) : K.shade(base, (n - 0.5) * 0.06); break;
      default: col = base;
    }
    P.px(gx, gy, col);
  }
}

function roofTexture(P, style, x, y, w, h, base, seed) {
  for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
    const gx = x + xx, gy = y + yy, n = K.hash2(gx, gy, seed);
    let col = base;
    switch (style) {
      case 'thatch': col = (xx % 2 === 0 && n < 0.5) ? K.shade(base, -0.18) : K.shade(base, (n - 0.5) * 0.25 + (yy < 2 ? 0.1 : 0)); if (yy === h - 1) col = K.shade(base, -0.35); break;
      case 'slate': col = (yy % 3 === 0) ? K.shade(base, -0.25) : K.shade(base, ((xx + (Math.floor(yy / 3) % 2) * 2) % 4 === 0 ? -0.15 : 0.05)); if (yy === 0) col = K.shade(base, 0.25); break;
      case 'flat': col = (xx === 0 || yy === 0 || xx === w - 1) ? K.shade(base, 0.2) : K.shade(base, (n - 0.5) * 0.08); if (yy === h - 1) col = K.shade(base, -0.3); break;
      case 'dark': col = (xx === 0 || xx === w - 1 || yy === 0) ? K.shade(base, 0.15) : K.shade(base, (n - 0.5) * 0.05); break;
      default: col = base;
    }
    P.px(gx, gy, col);
  }
}

function eraBuildStyle(era) {
  return {
    highlands: { wall: 'stone', wallC: '#7d7b72', roof: 'thatch', roofC: '#8a6a3a', win: '#2a1f14', winLit: '#e8a040', door: '#3a2614' },
    paris: { wall: 'plaster', wallC: '#d6cbb0', roof: 'slate', roofC: '#4c5868', win: '#1f2630', winLit: '#f0c060', door: '#3a2a20' },
    campus: { wall: 'brick', wallC: '#8e3b2e', roof: 'flat', roofC: '#5e5e60', win: '#2a3440', winLit: '#ffe6a0', door: '#2a2a2a', trim: '#e8e4da' },
    hotel: { wall: 'stucco', wallC: '#cbb796', roof: 'flat', roofC: '#8a8782', win: '#1a3a48', winLit: '#a0e0ff', door: '#2a6a7a' },
    reunion: { wall: 'modern', wallC: '#454b58', roof: 'dark', roofC: '#2c3039', win: '#1a2130', winLit: '#ffd38a', door: '#151515' },
  }[era];
}
A.eraBuildStyle = eraBuildStyle;

function drawBuilding(era, kind, owner) {
  const def = K.BUILDINGS[kind];
  const W = def.w * 16, FH = def.h * 16, R = A.ROOF;
  const c = A.canvas(W, FH + R), ctx = c.getContext('2d'), P = pen(ctx);
  const st = eraBuildStyle(era);
  const team = teamCol(owner);
  const baseY = R + FH; // bottom of footprint
  // ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(2, baseY - 5, W - 2, 5);

  if (kind === 'tower' || kind === 'bell') return drawTower(c, P, era, kind, owner, W, FH, R, st, team);
  if (def.enemy) return drawEnemyBuilding(c, P, era, kind, owner, W, FH, R, team);

  const frontH = Math.round(FH * (kind === 'house' ? 0.5 : 0.45)) + 2;
  const wallTop = baseY - frontH - 1;
  // roof
  if (era === 'highlands') {
    // thatch with rounded ridge
    for (let y = 2; y < wallTop + 2; y++) {
      const inset = y < 5 ? 5 - y : 0;
      roofTexture(P, 'thatch', 1 + inset, y, W - 2 - inset * 2, 1, st.roofC, y);
    }
    if (kind !== 'barracks') { P.rect(W - 10, 0, 4, 6, '#5a5a54'); P.rect(W - 10, 0, 4, 1, '#3a3a36'); }
  } else if (era === 'paris') {
    roofTexture(P, 'slate', 1, 3, W - 2, wallTop - 1, st.roofC, 3);
    P.rect(1, wallTop + 1, W - 2, 1, '#d8d0b8');
    // dormers
    for (let x = 6; x < W - 8; x += 10) { P.rect(x, wallTop - 7, 5, 6, '#d6cbb0'); P.rect(x + 1, wallTop - 5, 3, 3, '#1f2630'); P.rect(x - 1, wallTop - 8, 7, 1, '#3c4654'); }
    P.rect(4, 0, 3, 5, '#a86a4a'); P.rect(W - 8, 0, 3, 5, '#a86a4a');
  } else {
    roofTexture(P, st.roof, 1, 4, W - 2, wallTop - 3, st.roofC, 5);
    if (era === 'hotel') { P.rect(6, 7, 6, 4, '#b0b0aa'); P.rect(7, 8, 4, 1, '#6a6a66'); if (W > 40) { P.rect(W - 16, 8, 8, 5, '#b0b0aa'); P.rect(W - 15, 9, 6, 1, '#555'); } }
    if (era === 'campus') { P.rect(5, 7, 4, 3, '#4a4a4c'); }
    if (era === 'reunion') { P.rect(1, wallTop - 1, W - 2, 1, team.light); P.rect(1, 4, W - 2, 1, K.shade(team.main, -0.2)); }
  }
  // front wall
  wallTexture(P, st.wall, 1, wallTop, W - 2, frontH, st.wallC, kind.length);
  if (st.trim) { P.rect(1, wallTop, W - 2, 1, st.trim); }
  // windows
  const winY = wallTop + 3;
  const nWin = Math.max(1, Math.floor((W - 8) / 9));
  for (let i = 0; i < nWin; i++) {
    const wx = 4 + i * Math.floor((W - 8) / nWin);
    if (Math.abs(wx + 2 - W / 2) < 5) continue; // leave room for the door
    const lit = K.hash2(i, kind.length, 3) < 0.6;
    P.rect(wx, winY, 4, 4, lit ? st.winLit : st.win);
    if (st.trim) { P.rect(wx - 1, winY - 1, 6, 1, st.trim); P.rect(wx - 1, winY + 4, 6, 1, st.trim); }
    else P.rect(wx, winY + 2, 4, 1, K.shade(lit ? st.winLit : st.win, -0.3));
    if (era === 'hotel') P.px(wx, winY, '#e0ffff');
  }
  // door
  const dw = kind === 'hq' ? 6 : 4, dx = Math.round(W / 2 - dw / 2);
  P.rect(dx, baseY - 8, dw, 7, st.door);
  if (era === 'hotel' || era === 'reunion') { P.rect(dx, baseY - 8, dw, 1, team.light); }
  P.px(dx + dw - 2, baseY - 5, '#c8a040');
  if (era === 'hotel') {
    // awning over the door and a lit vertical sign: it is a convention, after all
    P.rect(dx - 4, baseY - 11, dw + 8, 2, team.main); P.rect(dx - 4, baseY - 9, dw + 8, 1, team.dark);
    for (let i = dx - 4; i < dx + dw + 4; i += 2) P.px(i, baseY - 11, team.light);
    P.rect(W - 7, wallTop - 12, 4, 14, '#1a1a20');
    for (let i = 0; i < 4; i++) P.px(W - 6, wallTop - 11 + i * 3, i % 2 ? '#ff4fa3' : team.light);
    P.rect(2, wallTop + 1, W - 4, 1, '#e8dcc4');
  } else if (era === 'campus') {
    // ivy on the brick
    for (let i = 0; i < W * 1.2; i++) { const ix = (i * 7) % (W - 2) + 1, iy = wallTop + ((i * 13) % frontH); if (K.hash2(ix, iy, 5) < 0.35 && ix < W * 0.35) P.px(ix, iy, i % 3 ? '#3a6a2a' : '#4d8a36'); }
  }
  // kind details
  if (kind === 'hq') {
    // banners
    for (const bx of [3, W - 6]) { P.rect(bx, wallTop - 2, 3, 8, team.main); P.rect(bx, wallTop + 6, 1, 1, team.main); P.rect(bx + 2, wallTop + 6, 1, 1, team.main); P.px(bx + 1, wallTop + 1, team.light); }
    // flag on the roof
    P.rect(W / 2, 0, 1, 7, '#2a2a2a'); P.rect(W / 2 + 1, 0, 5, 3, team.main); P.px(W / 2 + 2, 1, team.light);
  } else if (kind === 'barracks') {
    // weapon rack & dummy in the yard front
    P.rect(3, baseY - 9, 9, 1, '#5a3a20'); for (let i = 0; i < 4; i++) P.line(4 + i * 2, baseY - 10, 5 + i * 2, baseY - 16, '#cfd6de');
    P.rect(W - 9, baseY - 12, 3, 8, '#c8a860'); P.rect(W - 10, baseY - 10, 5, 1, '#8a6a3a'); P.rect(W - 9, baseY - 14, 3, 2, '#d8b870');
    // crossed swords sign
    P.line(dx - 2, wallTop - 1, dx + dw + 1, wallTop + 4, team.light); P.line(dx + dw + 1, wallTop - 1, dx - 2, wallTop + 4, team.light);
  } else if (kind === 'house') {
    P.rect(2, baseY - 5, 3, 3, '#5a4a32');
  }
  return c;
}

function drawTower(c, P, era, kind, owner, W, FH, R, st, team) {
  const baseY = R + FH;
  if (kind === 'bell') {
    // tall stone bell tower with a spire
    wallTexture(P, 'plaster', 6, 10, W - 12, baseY - 12, '#c8bea6', 9);
    P.rect(5, 10, W - 10, 1, '#8a826e');
    P.rect(10, 14, W - 20, 8, '#1a1410'); P.rect(12, 16, W - 24, 5, '#c8a040'); P.px(W / 2, 22, '#c8a040');
    for (let y = 0; y < 10; y++) P.rect(W / 2 - (10 - y) / 2, y, 10 - y, 1, y % 2 ? '#4c5868' : '#5c6878');
    P.rect(W / 2, 0, 1, 2, '#c8a040');
    P.rect(W / 2 - 3, baseY - 9, 6, 8, '#3a2a20');
    P.rect(3, 26, 3, 9, team.main);
    return c;
  }
  switch (era) {
    case 'highlands': {
      // cairn of stones with a brazier
      for (let y = 12; y < baseY - 1; y++) {
        const half = 6 + Math.floor((y - 12) / 3);
        for (let x = W / 2 - half; x < W / 2 + half; x++) {
          const n = K.hash2(x >> 1, y >> 1, 3);
          P.px(x, y, ((x + y) % 4 === 0) ? '#4a4a44' : K.shade('#8a8880', (n - 0.5) * 0.4));
        }
      }
      P.rect(W / 2 - 5, 8, 10, 4, '#3a2a1a'); P.rect(W / 2 - 4, 6, 8, 2, '#5a3a1a');
      P.rect(W / 2 - 7, 14, 2, 8, team.main);
      break;
    }
    case 'paris': {
      // barricade: cart, barrels, lantern pole
      P.rect(2, baseY - 12, W - 4, 8, '#6a4a2a'); for (let x = 3; x < W - 3; x += 4) P.rect(x, baseY - 12, 1, 8, '#4a3018');
      P.rect(4, baseY - 18, 7, 7, '#7a5a34'); P.rect(4, baseY - 16, 7, 1, '#3a2a18'); P.rect(W - 12, baseY - 17, 7, 7, '#7a5a34'); P.rect(W - 12, baseY - 15, 7, 1, '#3a2a18');
      P.rect(W / 2, 4, 1, baseY - 12, '#2a2a2a'); P.rect(W / 2 - 2, 2, 5, 4, '#f0c060'); P.rect(W / 2 - 2, 1, 5, 1, '#2a2a2a');
      P.rect(W / 2 + 1, 8, 6, 4, team.main);
      break;
    }
    case 'campus': {
      P.rect(4, baseY - 16, W - 8, 15, '#d8d4c8'); P.rect(6, baseY - 13, W - 12, 5, '#3a4a5a'); P.rect(4, baseY - 18, W - 8, 2, team.main);
      P.rect(W - 6, 2, 2, baseY - 4, '#3a3a3a'); P.rect(W - 9, 1, 7, 3, '#ffe6a0');
      break;
    }
    case 'hotel': {
      P.rect(2, baseY - 14, W - 4, 12, '#2a2a30'); P.rect(2, baseY - 15, W - 4, 2, '#5a5a66');
      P.rect(6, baseY - 22, 10, 8, '#151518'); P.rect(7, baseY - 21, 8, 5, '#7fd3ff'); P.rect(18, baseY - 20, 6, 6, '#151518'); P.rect(19, baseY - 19, 4, 3, '#a8ffd8');
      P.rect(4, baseY - 10, W - 8, 2, team.main);
      break;
    }
    case 'reunion': {
      P.rect(W / 2 - 1, 2, 3, baseY - 4, '#4a4d55'); P.rect(W / 2 - 8, 1, 17, 5, '#2a2c33');
      for (let i = 0; i < 4; i++) P.rect(W / 2 - 7 + i * 4, 2, 3, 3, '#fff6d0');
      P.rect(W / 2 - 6, baseY - 6, 13, 4, '#2a2c33'); P.rect(W / 2 - 5, baseY - 5, 11, 1, team.light);
      break;
    }
  }
  return c;
}

function drawEnemyBuilding(c, P, era, kind, owner, W, FH, R, team) {
  const baseY = R + FH;
  switch (kind) {
    case 'raider_tent': {
      for (let y = 8; y < baseY - 2; y++) {
        const half = Math.floor((y - 8) * 0.75) + 2;
        for (let x = W / 2 - half; x < W / 2 + half; x++) {
          let col = ((x + 2) % 6 < 2) ? '#8e1d24' : '#7a6248';
          if (x < W / 2 - half + 2) col = K.shade(col, -0.3);
          P.px(x, y, col);
        }
      }
      P.rect(W / 2 - 3, baseY - 9, 6, 7, '#1a120c');
      P.rect(W / 2, 0, 1, 10, '#4a3420'); P.rect(W / 2 + 1, 1, 6, 3, '#b3242b');
      P.rect(2, baseY - 4, 4, 2, '#d8d0c0'); P.rect(W - 6, baseY - 4, 3, 2, '#d8d0c0');
      break;
    }
    case 'recruit_post': {
      for (let y = 10; y < baseY - 2; y++) for (let x = 3; x < W - 3; x++) P.px(x, y, (x % 6 < 3) ? '#b3242b' : '#e8e0d0');
      for (let x = 2; x < W - 2; x++) P.px(x, 9, '#5a1014');
      P.rect(W / 2 - 3, baseY - 9, 6, 7, '#1a1010');
      P.rect(4, baseY - 8, 6, 6, '#c8a040'); P.rect(4, baseY - 6, 6, 1, '#5a1014');
      P.rect(W / 2, 0, 1, 9, '#2a2a2a'); P.rect(W / 2 + 1, 1, 5, 3, '#b3242b');
      break;
    }
    case 'frathouse': {
      wallTexture(P, 'plaster', 2, 18, W - 4, baseY - 20, '#e8e2d2', 4);
      roofTexture(P, 'slate', 1, 4, W - 2, 14, '#3a3a40', 4);
      P.rect(1, 17, W - 2, 1, '#ffffff');
      for (let x = 5; x < W - 4; x += 8) P.rect(x, 18, 2, baseY - 20, '#ffffff');
      // letters
      const L = [[0, 0], [1, 0], [2, 0], [1, 1], [0, 2], [1, 2], [2, 2]];
      for (const ox of [W / 2 - 6, W / 2 + 2]) for (const [lx, ly] of L) P.px(ox + lx, 8 + ly * 2, '#b3242b');
      P.rect(W / 2 - 3, baseY - 9, 6, 7, '#2a1a10');
      P.rect(3, baseY - 4, 4, 2, '#5a8ad0'); P.rect(W - 8, baseY - 3, 5, 1, '#d0d0d0'); // cooler & cups
      break;
    }
    case 'panelroom': {
      wallTexture(P, 'stucco', 1, 12, W - 2, baseY - 14, '#bfae90', 6);
      roofTexture(P, 'flat', 1, 3, W - 2, 9, '#8a8782', 6);
      P.rect(6, 13, W - 12, 6, '#b3242b'); P.rect(8, 15, W - 16, 2, '#f0e0c0');
      P.rect(W / 2 - 5, baseY - 10, 10, 9, '#1a1a20'); P.rect(W / 2 - 4, baseY - 9, 8, 7, '#2a3a4a');
      P.rect(W / 2 - 3, baseY - 2, 6, 2, '#b3242b');
      break;
    }
    case 'outpost': {
      // the enemy commander's forward camp: a dark canvas lean-to under a red war banner
      for (let y = 12; y < baseY - 2; y++) {
        const inset = Math.max(0, Math.floor((y - 12) * -0.2 + 3));
        for (let x = 2 + inset; x < W - 2 - inset; x++) P.px(x, y, ((x + y) % 7 < 1) ? '#3a2a22' : (y < 15 ? '#5a2a26' : '#4a3a30'));
      }
      P.rect(W / 2 - 3, baseY - 8, 6, 6, '#120c0a');
      P.rect(3, 2, 1, baseY - 4, '#2a2018'); P.rect(4, 3, 7, 5, '#b3242b'); P.rect(4, 8, 5, 1, '#7a161c');
      P.rect(W - 7, baseY - 6, 4, 3, '#6a5a40'); P.rect(W - 6, baseY - 7, 2, 1, '#e0a040');
      break;
    }
    case 'van': {
      P.rect(2, 10, W - 4, baseY - 13, '#141418'); P.rect(3, 11, W - 6, 4, '#2a2a33'); P.rect(W - 9, 16, 6, 5, '#3a4a5a');
      P.rect(4, baseY - 5, 5, 3, '#0a0a0a'); P.rect(W - 10, baseY - 5, 5, 3, '#0a0a0a');
      P.rect(3, 22, W - 6, 1, '#b3242b');
      break;
    }
  }
  return c;
}

// ---------- quickening sources (16x28) ----------
const stoneCache = new Map();
A.stone = function (style) {
  let c = stoneCache.get(style);
  if (c) return c;
  c = A.canvas(16, 28); const P = pen(c.getContext('2d'));
  const glow = '#7fe6ff', glowD = '#3ab0e0';
  c.getContext('2d').fillStyle = 'rgba(0,0,0,0.35)'; c.getContext('2d').fillRect(2, 24, 12, 3);
  switch (style) {
    case 'standing':
      for (let y = 3; y < 26; y++) for (let x = 4; x < 12; x++) {
        if ((y < 5 && (x === 4 || x === 11)) || (y === 3 && (x === 5 || x === 10))) continue;
        const n = K.hash2(x, y, 5);
        P.px(x, y, x === 4 ? '#55564f' : x > 9 ? '#8e8f88' : K.shade('#727369', (n - 0.5) * 0.3));
      }
      P.px(6, 9, '#5a7a4a'); P.px(9, 18, '#5a7a4a'); P.px(7, 21, '#6a8a5a');
      P.line(8, 6, 7, 11, glow); P.line(7, 11, 9, 15, glowD); P.line(9, 15, 8, 20, glow);
      break;
    case 'rod':
      P.rect(5, 20, 6, 6, '#8a8478'); P.rect(5, 20, 6, 1, '#a09a8c');
      P.rect(7, 4, 2, 16, '#3a3a40'); P.rect(6, 8, 4, 1, '#3a3a40'); P.rect(5, 12, 6, 1, '#3a3a40');
      P.rect(6, 1, 4, 4, '#bfe8ff'); P.px(7, 2, '#ffffff'); P.px(8, 0, '#3a3a40');
      P.line(7, 6, 8, 18, glowD);
      break;
    case 'oak':
      P.rect(3, 14, 10, 12, '#3a2a1c'); P.rect(4, 10, 3, 5, '#3a2a1c'); P.rect(9, 8, 3, 7, '#2e2216');
      P.rect(3, 14, 1, 12, '#241a10'); P.line(8, 10, 7, 24, '#1a120a');
      P.line(8, 11, 7, 18, glow); P.line(7, 18, 8, 23, glowD); P.px(10, 9, glow);
      break;
    case 'icebox':
      P.rect(2, 6, 12, 20, '#dfe4ea'); P.rect(2, 6, 12, 2, '#a8b0b8'); P.rect(3, 10, 10, 6, '#b8c0c8');
      P.rect(4, 11, 2, 3, '#2a6a8a'); P.rect(7, 11, 2, 3, '#2a6a8a'); P.rect(10, 11, 2, 3, '#2a6a8a');
      P.rect(5, 19, 6, 4, '#7a828a'); P.line(2, 16, 13, 16, glow); P.line(2, 8, 2, 25, glowD);
      break;
    case 'charger':
      P.rect(4, 4, 8, 22, '#2a2d34'); P.rect(5, 6, 6, 5, '#7fe6ff'); P.rect(6, 7, 4, 1, '#ffffff');
      P.rect(12, 12, 2, 8, '#111'); P.rect(11, 19, 3, 2, '#111'); P.line(4, 14, 11, 14, glowD); P.rect(4, 24, 8, 2, '#4a4d55');
      break;
  }
  stoneCache.set(style, c);
  return c;
};

// ---------- terrain ----------
A.renderTerrain = function (map) {
  const T = K.T, era = K.ERAS[map.era], pal = era.pal;
  const W = map.w, H = map.h, S = 16;
  const c = A.canvas(W * S, H * S), ctx = c.getContext('2d');
  const img = ctx.createImageData(W * S, H * S), d = img.data;
  const cache = {};
  const rgb = (h) => cache[h] || (cache[h] = K.hex(h));
  const seed = map.seed || 1;
  const tileAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? T.VOID : map.terrain[y * W + x];

  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    let t = map.terrain[ty * W + tx];
    let baseT = t;
    if (t === T.TREE || t === T.WALL) baseT = map.under ? map.under[ty * W + tx] : T.GROUND;
    if (t === T.BRIDGE) baseT = T.WATER;
    for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
      const gx = tx * S + px, gy = ty * S + py;
      const col = texel(baseT, gx, gy, px, py, tx, ty);
      const [r, g, b] = rgb(col);
      const i = (gy * W * S + gx) * 4;
      d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
    }
  }

  function pick3(arr, gx, gy, sc, s2) {
    const n = K.fbm(gx / sc, gy / sc, seed + s2) * 0.75 + K.hash2(gx, gy, seed + s2) * 0.25;
    return arr[n < 0.42 ? 1 : n < 0.62 ? 0 : 2];
  }
  function texel(t, gx, gy, px, py, tx, ty) {
    const h = K.hash2(gx, gy, seed);
    switch (t) {
      case T.GROUND: case T.ALT: {
        const arr = t === T.GROUND ? pal.ground : pal.alt;
        if (map.era === 'paris' && t === T.GROUND) { // cobbles
          const row = Math.floor(gy / 3), off = (row % 2) * 2;
          if (gy % 3 === 2 || (gx + off) % 4 === 3) return K.shade(arr[1], -0.25);
          return K.shade(arr[(K.hash2(Math.floor((gx + off) / 4), row, seed) * 3) | 0], (h - 0.5) * 0.08);
        }
        if (map.era === 'hotel' && t === T.GROUND) { // pavers
          if (gx % 8 === 0 || gy % 8 === 0) return K.shade(arr[0], -0.12);
          return K.shade(arr[(K.hash2(gx >> 3, gy >> 3, seed) * 3) | 0], (h - 0.5) * 0.05);
        }
        if (map.era === 'campus' && t === T.GROUND) { // mown stripes
          const stripe = (Math.floor(gx / 16) % 2) ? 0.04 : -0.03;
          if (h < 0.012) return pal.fleck[(h * 300 | 0) % 3];
          return K.shade(pick3(arr, gx, gy, 9, 2), stripe);
        }
        if (map.era === 'reunion' && t === T.GROUND) { // wet asphalt
          const puddle = K.fbm(gx / 22, gy / 22, seed + 9);
          if (puddle > 0.68) {
            if (h < 0.03) return pal.fleck[(h * 100 | 0) % 3];
            return K.mix(arr[1], '#2a3550', 0.5 + (h - 0.5) * 0.2);
          }
          if (h < 0.05) return '#3a3e48';
          return K.shade(arr[0], (h - 0.5) * 0.1);
        }
        const col = pick3(arr, gx, gy, 10, 1);
        if (t === T.GROUND && map.era === 'highlands') {
          const heather = K.fbm(gx / 18, gy / 18, seed + 3);
          if (heather > 0.62 && h < 0.35) return pal.fleck[h < 0.06 ? 2 : (h < 0.2 ? 0 : 1)];
        }
        if (t === T.ALT && map.era === 'campus' && h < 0.05) return pal.fleck[(h * 60 | 0) % 3];
        return K.shade(col, (h - 0.5) * 0.12);
      }
      case T.ROAD: {
        const arr = pal.road;
        if (map.era === 'campus') { // herringbone brick
          const bx = Math.floor((gx + (Math.floor(gy / 2) % 2) * 2) / 4);
          if (gy % 2 === 1 && gx % 4 === 0) return K.shade(arr[1], -0.3);
          if (gy % 2 === 0 && (gx + 2) % 4 === 0) return K.shade(arr[1], -0.3);
          return K.shade(arr[(K.hash2(bx, gy >> 1, seed) * 3) | 0], (h - 0.5) * 0.06);
        }
        if (map.era === 'hotel') { // parking asphalt with bay lines
          if (gx % 48 === 0 && (gy % 64) < 40) return '#d8d8d0';
          return K.shade(arr[0], (h - 0.5) * 0.12);
        }
        if (map.era === 'reunion') { // sidewalk slabs
          if (gx % 16 === 0 || gy % 16 === 0) return K.shade(arr[0], -0.25);
          return K.shade(arr[0], (h - 0.5) * 0.1);
        }
        if (map.era === 'highlands') { // ruts
          return K.shade(pick3(arr, gx, gy, 6, 5), ((gx % 7 === 2) ? -0.1 : 0) + (h - 0.5) * 0.1);
        }
        return K.shade(pick3(arr, gx, gy, 6, 5), (h - 0.5) * 0.14);
      }
      case T.WATER: {
        const arr = pal.water;
        // shoreline
        const n = tileAt(tx, ty - 1), s = tileAt(tx, ty + 1), w = tileAt(tx - 1, ty), e = tileAt(tx + 1, ty);
        const shore = (k) => k !== T.WATER && k !== T.BRIDGE && k !== T.VOID;
        const edge = (shore(n) && py < 2) || (shore(s) && py > 13) || (shore(w) && px < 2) || (shore(e) && px > 13);
        if (map.era === 'hotel') {
          if (edge) return (px + py) % 2 ? '#e8f4f8' : '#bfe0ea';
          const ca = K.vnoise(gx / 5, gy / 5, seed + 2);
          if (Math.abs(ca - 0.5) < 0.04) return '#8ff0ff';
          if (gx % 64 === 32) return '#1872a0';
          return K.shade(arr[0], (K.fbm(gx / 14, gy / 14, seed) - 0.5) * 0.25);
        }
        if (edge) return K.mix(arr[2], pal.rock[2], 0.5);
        if (h < 0.04 && (gy % 3 === 0)) return K.shade(arr[2], 0.25);
        return K.shade(pick3(arr, gx, gy, 14, 7), 0);
      }
      case T.ROCK: {
        const arr = pal.rock;
        if (map.era === 'highlands') {
          const b = K.fbm(gx / 6, gy / 6, seed + 11);
          if (b < 0.38) return K.shade(arr[1], -0.35);
          const lt = K.fbm((gx - 1) / 6, (gy - 1) / 6, seed + 11);
          if (lt < b - 0.03) return arr[2];
          return K.shade(arr[0], (h - 0.5) * 0.15);
        }
        const up = tileAt(tx, ty - 1) !== T.ROCK, dn = tileAt(tx, ty + 1) !== T.ROCK;
        if (up && py < 2) return arr[2];
        if (dn && py > 12) return K.shade(arr[1], -0.3);
        return K.shade(arr[0], (h - 0.5) * 0.12);
      }
      case T.HOLY: {
        const arr = pal.holy;
        if (map.era === 'hotel') { // soft carpet with a pattern
          if ((gx + gy) % 12 === 0 || (gx - gy + 600) % 12 === 0) return K.shade(arr[0], 0.1);
          return K.shade(arr[0], (h - 0.5) * 0.06);
        }
        if (map.era === 'reunion') { // memorial lawn + stone path
          if (Math.abs((gx % 32) - 16) < 3) return K.shade('#6a6a64', (h - 0.5) * 0.2);
          return K.shade(arr[(h * 3) | 0], 0);
        }
        // flagstones
        const fx = Math.floor((gx + (Math.floor(gy / 5) % 2) * 3) / 6), fy = Math.floor(gy / 5);
        if (gy % 5 === 4 || (gx + (Math.floor(gy / 5) % 2) * 3) % 6 === 5) return K.shade(arr[1], -0.3);
        if (h < 0.04) return '#5a7a4a';
        return K.shade(arr[(K.hash2(fx, fy, seed) * 3) | 0], (h - 0.5) * 0.06);
      }
      case T.FLOOR: {
        const arr = pal.floor;
        if (map.era === 'hotel') { // gloriously ugly convention carpet
          const mx = gx % 16, my = gy % 16;
          const dia = Math.abs(mx - 8) + Math.abs(my - 8);
          if (dia === 6) return '#c8a040';
          if (dia === 2) return '#2a8a8a';
          if ((mx === 0 || my === 0) && (gx + gy) % 2 === 0) return '#3a121a';
          return K.shade(arr[0], (h - 0.5) * 0.08);
        }
        // wooden floorboards
        if (gy % 4 === 3) return K.shade(arr[1], -0.25);
        return K.shade(arr[(K.hash2(Math.floor(gx / 12 + (gy >> 2) * 3.7), gy >> 2, seed) * 3) | 0], (h - 0.5) * 0.06);
      }
      case T.VOID: return '#07090d';
      default: return pal.ground[0];
    }
  }
  ctx.putImageData(img, 0, 0);

  // bridges
  const P = pen(ctx);
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    if (map.terrain[ty * W + tx] !== T.BRIDGE) continue;
    const vertical = tileAt(tx, ty - 1) === T.BRIDGE || tileAt(tx, ty + 1) === T.BRIDGE;
    for (let i = 0; i < 16; i++) {
      for (let j = 0; j < 16; j++) {
        const along = vertical ? j : i, across = vertical ? i : j;
        let col = map.era === 'paris' ? '#9a927e' : '#7a5a3a';
        if (along % 4 === 3) col = K.shade(col, -0.3);
        if (across < 2 || across > 13) col = K.shade(col, -0.45);
        P.px(tx * 16 + i, ty * 16 + j, col);
      }
    }
  }

  // structures (blocks of WALL drawn as buildings)
  const st = eraBuildStyle(map.era);
  for (const s of map.structures || []) drawStructure(P, ctx, s, st, map);

  // stray WALL tiles not covered by a structure: interior walls
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    if (map.terrain[ty * W + tx] !== T.WALL || (map.structMask && map.structMask[ty * W + tx])) continue;
    const x = tx * 16, y = ty * 16;
    const wc = map.era === 'hotel' ? '#d9cbb0' : map.era === 'highlands' ? '#7a786e' : st.wallC;
    P.rect(x, y, 16, 16, K.shade(wc, -0.1));
    P.rect(x, y, 16, 3, K.shade(wc, 0.2));
    if (tileAt(tx, ty + 1) !== T.WALL) P.rect(x, y + 12, 16, 4, K.shade(wc, -0.35));
    if (map.era === 'highlands') for (let i = 0; i < 6; i++) P.px(x + ((i * 5 + ty * 3) % 16), y + 4 + i * 2, K.shade(wc, -0.3));
  }

  // trees
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    if (map.terrain[ty * W + tx] !== T.TREE) continue;
    drawTree(P, era.treeStyle, tx * 16, ty * 16, K.hash2(tx, ty, seed), pal);
  }

  // decor
  for (const dcr of map.decor || []) drawDecor(P, ctx, dcr, map);

  return c;
};

function drawStructure(P, ctx, s, st, map) {
  const x = s.x * 16, y = s.y * 16, w = s.w * 16, h = s.h * 16;
  const era = map.era;
  const wallC = s.wall || st.wallC, roofC = s.roof || st.roofC;
  if (s.kind === 'ruin') { // low broken kirk walls
    P.rect(x, y, w, h, K.shade(wallC, -0.05));
    for (let i = 0; i < w; i += 3) P.rect(x + i, y + ((i * 7) % 5), 2, 2, K.shade(wallC, 0.15));
    P.rect(x, y + h - 4, w, 4, K.shade(wallC, -0.4));
    return;
  }
  if (s.kind === 'car') {
    const col = s.color || '#5a6a8a';
    P.rect(x + 2, y + 3, w - 4, h - 5, K.shade(col, -0.2)); P.rect(x + 3, y + 4, w - 6, h - 8, col);
    P.rect(x + 5, y + 6, w - 10, h - 12, '#1a2430'); P.rect(x + 6, y + 6, 3, 2, '#6a8aa0');
    P.rect(x + 2, y + h - 3, w - 4, 1, '#0a0a0a');
    return;
  }
  if (s.kind === 'fountain') {
    P.rect(x + 1, y + 1, w - 2, h - 2, '#9a958a'); P.rect(x + 3, y + 3, w - 6, h - 6, '#2c5a6a'); P.rect(x + w / 2 - 2, y + h / 2 - 2, 4, 4, '#bfb8a8');
    return;
  }
  if (s.kind === 'stage') {
    P.rect(x, y, w, h, '#1a1a20'); P.rect(x, y, w, 3, '#3a3a48');
    for (let i = 4; i < w - 4; i += 8) P.rect(x + i, y + 4, 3, 3, '#ffe0a0');
    return;
  }
  const frontH = Math.min(h - 6, Math.max(10, Math.round(h * 0.4)));
  const wallTop = y + h - frontH;
  // roof
  if (era === 'highlands') roofTexture(P, 'thatch', x, y, w, wallTop - y, roofC, s.x);
  else if (era === 'paris') {
    roofTexture(P, 'slate', x, y, w, wallTop - y, roofC, s.x);
    for (let dx = x + 5; dx < x + w - 8; dx += 12) { P.rect(dx, wallTop - 8, 5, 6, wallC); P.rect(dx + 1, wallTop - 6, 3, 3, '#1f2630'); }
    for (let dx = x + 3; dx < x + w - 3; dx += 20) P.rect(dx, y + 2, 3, 5, '#a86a4a');
  } else {
    roofTexture(P, st.roof, x, y, w, wallTop - y, roofC, s.x);
    if (era === 'hotel') for (let dx = x + 6; dx < x + w - 12; dx += 22) { P.rect(dx, y + 6, 8, 5, '#b0b0aa'); P.rect(dx + 1, y + 7, 6, 1, '#6a6a66'); }
    if (era === 'campus') for (let dx = x + 8; dx < x + w - 8; dx += 26) P.rect(dx, y + 6, 4, 3, '#4a4a4c');
  }
  // facade
  wallTexture(P, st.wall, x, wallTop, w, frontH, wallC, s.x + s.y);
  if (st.trim) P.rect(x, wallTop, w, 1, st.trim);
  for (let wx = x + 4; wx < x + w - 6; wx += 9) {
    const lit = K.hash2(wx, wallTop, map.seed) < (map.era === 'reunion' ? 0.55 : 0.35);
    for (let wy = wallTop + 3; wy < y + h - 6; wy += 8) {
      P.rect(wx, wy, 4, 4, lit ? st.winLit : st.win);
      if (st.trim) P.rect(wx - 1, wy + 4, 6, 1, st.trim);
    }
  }
  if (s.door !== false) P.rect(x + Math.floor(w / 2) - 3, y + h - 8, 6, 8, st.door);
  if (s.neon) { // neon sign
    const nc = s.neon;
    P.rect(x + 4, wallTop + 1, Math.min(w - 8, 22), 3, K.shade(nc, -0.5));
    for (let i = 0; i < Math.min(w - 10, 20); i += 2) P.px(x + 5 + i, wallTop + 2, nc);
  }
  if (s.cross) { P.rect(x + w / 2 - 1, y - 6, 2, 8, '#d8d0b0'); P.rect(x + w / 2 - 3, y - 4, 6, 2, '#d8d0b0'); }
}

function drawTree(P, style, x, y, h, pal) {
  const [d, m, l] = pal.tree;
  switch (style) {
    case 'pine':
      P.rect(x + 7, y + 11, 2, 5, '#3a2a1a');
      for (let i = 0; i < 4; i++) {
        const w = 4 + i * 3, yy = y - 2 + i * 4;
        P.rect(x + 8 - w / 2, yy, w, 4, i % 2 ? m : d);
        P.rect(x + 8 - w / 2, yy, Math.max(1, w / 3), 4, d);
        P.px(x + 8 + w / 2 - 2, yy + 1, l);
      }
      break;
    case 'plane': case 'oak': case 'street': {
      const r = style === 'street' ? 6 : 7;
      P.rect(x + 7, y + 9, 2, 7, '#3a2a1a');
      for (let yy = -r; yy <= r; yy++) for (let xx = -r; xx <= r; xx++) {
        if (xx * xx + yy * yy > r * r + (K.hash2(x + xx, y + yy, 1) * 8)) continue;
        const n = K.hash2(x + xx, y + yy, 2);
        let col = yy < -2 && xx > -2 ? l : (yy > 2 || xx < -3 ? d : m);
        if (n < 0.15) col = d;
        P.px(x + 8 + xx, y + 4 + yy, col);
      }
      break;
    }
    case 'palm': {
      P.line(x + 8, y + 15, x + 9, y + 4, '#7a6040'); P.line(x + 7, y + 15, x + 8, y + 4, '#5a4430');
      const fr = [[-7, -2], [7, -1], [-5, 4], [6, 5], [0, -7], [-6, -6], [6, -6]];
      for (const [fx, fy] of fr) P.line(x + 8, y + 3, x + 8 + fx, y + 3 + fy, (fx < 0 ? d : m));
      P.rect(x + 7, y + 2, 3, 3, '#5a4a30');
      break;
    }
  }
}

function drawDecor(P, ctx, d, map) {
  const x = Math.round(d.x * 16), y = Math.round(d.y * 16);
  switch (d.t) {
    case 'lamp': P.rect(x - 1, y - 14, 2, 14, '#2a2a2e'); P.rect(x - 2, y - 16, 4, 3, '#fff0c0'); P.rect(x - 2, y, 4, 1, '#111'); break;
    case 'lantern': P.rect(x, y - 10, 1, 10, '#2a2a2a'); P.rect(x - 1, y - 12, 3, 3, '#f0c060'); break;
    case 'candles': for (let i = 0; i < 4; i++) { P.rect(x - 4 + i * 3, y - 2 - (i % 2), 1, 2 + (i % 2), '#f0ecd8'); P.px(x - 4 + i * 3, y - 3 - (i % 2), '#ffd060'); } break;
    case 'flowers': for (let i = 0; i < 5; i++) P.px(x - 3 + i * 2 + (i % 2), y - (i % 3), d.c || ['#f0d020', '#e04060', '#f0f0f0'][i % 3]); break;
    case 'barrel': P.rect(x - 3, y - 6, 6, 7, '#6a4a2a'); P.rect(x - 3, y - 4, 6, 1, '#3a2a18'); P.rect(x - 3, y - 1, 6, 1, '#3a2a18'); break;
    case 'rocks': P.rect(x - 3, y - 2, 4, 3, '#6e6f6a'); P.rect(x + 1, y - 1, 3, 2, '#5a5b56'); P.px(x - 2, y - 2, '#8a8b84'); break;
    case 'bonfire': P.rect(x - 4, y - 1, 8, 2, '#3a2a1a'); P.rect(x - 3, y - 4, 6, 3, '#e06020'); P.rect(x - 1, y - 6, 2, 2, '#ffd060'); break;
    case 'bench': P.rect(x - 6, y - 3, 12, 2, '#6a4a2a'); P.rect(x - 5, y - 1, 1, 2, '#2a2a2a'); P.rect(x + 4, y - 1, 1, 2, '#2a2a2a'); break;
    case 'lounger': P.rect(x - 3, y - 7, 6, 12, '#f0f0f0'); P.rect(x - 3, y - 7, 6, 4, '#e8e0d0'); P.rect(x - 2, y - 2, 4, 1, '#c0c0c0'); break;
    case 'umbrella': for (let yy = -6; yy <= 6; yy++) for (let xx = -6; xx <= 6; xx++) if (xx * xx + yy * yy <= 36) P.px(x + xx, y + yy, ((Math.atan2(yy, xx) * 3 / Math.PI + 6) | 0) % 2 ? '#e8e8e8' : (d.c || '#b3242b')); break;
    case 'sign': P.rect(x - 6, y - 10, 12, 6, d.c || '#1a1a20'); P.rect(x - 5, y - 9, 10, 1, '#ffd060'); P.rect(x - 1, y - 4, 2, 4, '#2a2a2a'); break;
    case 'cart': P.rect(x - 7, y - 6, 14, 5, '#6a4a2a'); P.rect(x - 6, y - 1, 3, 3, '#2a1a10'); P.rect(x + 3, y - 1, 3, 3, '#2a1a10'); break;
    case 'grave': P.rect(x - 2, y - 6, 4, 6, '#8a8a84'); P.rect(x - 2, y - 7, 4, 1, '#a0a09a'); break;
    case 'hedge': P.rect(x - 8, y - 4, 16, 6, '#2a4a22'); P.rect(x - 8, y - 4, 16, 1, '#3a6a30'); break;
    case 'poster': P.rect(x - 4, y - 8, 8, 10, '#e8e0c8'); P.rect(x - 3, y - 7, 6, 3, '#b3242b'); P.rect(x - 3, y - 3, 6, 1, '#333'); break;
    case 'puddle': ctx.fillStyle = 'rgba(80,110,160,0.35)'; ctx.fillRect(x - 6, y - 2, 12, 4); break;
    case 'bike': P.rect(x - 5, y - 3, 3, 3, '#2a2a2a'); P.rect(x + 2, y - 3, 3, 3, '#2a2a2a'); P.line(x - 3, y - 2, x + 3, y - 2, '#a02a2a'); break;
    case 'van': break;
    default: break;
  }
}

// ---------- cursors ----------
A.drawCursor = function (ctx, kind, x, y, t) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  const s = 2;
  const R = (px, py, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(px * s, py * s, w * s, h * s); };
  switch (kind) {
    case 'attack': // small sword
      for (let i = 0; i < 7; i++) { R(i, i, 1, 1, '#ffffff'); R(i + 1, i, 1, 1, '#9fb8d0'); }
      R(5, 7, 3, 1, '#c8a040'); R(7, 5, 1, 3, '#c8a040'); R(7, 7, 2, 2, '#5a3a20');
      break;
    case 'behead':
      ctx.translate(-12, -12);
      R(3, 0, 6, 1, '#ffffff'); R(2, 1, 8, 5, '#ffffff'); R(3, 2, 2, 2, '#b3242b'); R(7, 2, 2, 2, '#b3242b'); R(3, 6, 6, 2, '#ffffff'); R(4, 7, 1, 1, '#000'); R(6, 7, 1, 1, '#000');
      if (Math.floor(t * 4) % 2) R(1, 9, 10, 1, '#7fd3ff');
      break;
    case 'gather':
      R(0, 0, 1, 1, '#fff'); R(1, 1, 5, 1, '#7fe6ff'); R(3, 2, 2, 2, '#7fe6ff'); R(2, 4, 3, 1, '#7fe6ff'); R(4, 5, 1, 2, '#7fe6ff');
      break;
    case 'build':
      R(0, 0, 6, 2, '#b0b0b0'); R(2, 2, 2, 7, '#8a5a2a');
      break;
    case 'holy':
      ctx.translate(-9, -9);
      R(4, 0, 1, 9, '#ffe9a0'); R(1, 3, 7, 1, '#ffe9a0');
      R(0, 0, 9, 1, 'rgba(0,0,0,0)');
      break;
    case 'target':
      ctx.translate(-10, -10);
      R(0, 4, 3, 1, '#ffe080'); R(7, 4, 3, 1, '#ffe080'); R(4, 0, 1, 3, '#ffe080'); R(4, 7, 1, 3, '#ffe080'); R(4, 4, 1, 1, '#ffffff');
      break;
    case 'question':
      R(1, 0, 4, 1, '#ffe080'); R(4, 1, 1, 2, '#ffe080'); R(2, 3, 2, 1, '#ffe080'); R(2, 4, 1, 2, '#ffe080'); R(2, 7, 1, 1, '#ffe080');
      break;
    case 'move':
    default: {
      const ARROW = ['X.........', 'XX........', 'XWX.......', 'XWWX......', 'XWWWX.....', 'XWWWWX....', 'XWWWWWX...', 'XWWWWWWX..', 'XWWWWWWWX.', 'XWWWWXXXXX', 'XWWXWWX...', 'XWX.XWWX..', 'XX...XWWX.', 'X.....XWWX', '.......XX.'];
      for (let r = 0; r < ARROW.length; r++) for (let c = 0; c < ARROW[r].length; c++) {
        const ch = ARROW[r][c];
        if (ch === 'X') R(c, r, 1, 1, '#05070c'); else if (ch === 'W') R(c, r, 1, 1, c === 1 ? '#ffffff' : '#d8ecff');
      }
    }
  }
  ctx.restore();
};
})();
