// Kylander: The Long Gathering — game data (eras, rosters, heroes, items)
(function () {
'use strict';
const K = window.K;

// tile types
K.T = { GROUND: 0, ALT: 1, ROAD: 2, WATER: 3, ROCK: 4, TREE: 5, HOLY: 6, WALL: 7, FLOOR: 8, BRIDGE: 9, VOID: 10 };
K.BLOCKS = [0, 0, 0, 1, 1, 1, 0, 1, 0, 0, 1];

K.TEAM = [
  { main: '#4f86b8', light: '#a8d4ff', dark: '#1f3d5c', name: 'You' },        // player: steel blue
  { main: '#b3242b', light: '#f07070', dark: '#55121a', name: 'Enemy' },      // enemy: tartan red
  { main: '#8a8a8a', light: '#cccccc', dark: '#444444', name: 'Neutral' },
];

// ---------------- eras ----------------
K.ERAS = {
  highlands: {
    key: 'highlands', year: '1592', title: 'The Highlands', place: 'Glen of the Standing Stones, Scotland',
    pal: {
      ground: ['#4b5832', '#55633a', '#5f6d40'], alt: ['#6e5b3c', '#5e4d33', '#7b6745'],
      road: ['#7d6c52', '#6e5e46', '#8a7a5e'], water: ['#1b3047', '#223b54', '#2c4a66'],
      rock: ['#6e6f6a', '#55564f', '#8a8b84'], holy: ['#8c8878', '#7a7666', '#9d9a8a'],
      tree: ['#1c3123', '#28432f', '#35553b'], floor: ['#6a5a44', '#5d4f3b', '#76664f'],
      fleck: ['#7a4f7a', '#8d5d8b', '#c9b04a'], wall: '#7b7a72', roof: '#8a6a3a',
    },
    treeStyle: 'pine', wallStyle: 'stone', dark: 0.32, tint: '#1a2840', weather: 'mist', music: 'highlands',
    names: { hq: 'Bothy', house: 'Croft', barracks: 'Training Yard', tower: 'Watch Cairn',
      worker: 'Crofter', melee: 'Clansman', ranged: 'Bowman', stone: 'Standing Stone' },
    stoneStyle: 'standing',
  },
  paris: {
    key: 'paris', year: '1789', title: 'Paris', place: 'The Left Bank, the night before everything',
    pal: {
      ground: ['#625a4f', '#575046', '#6d6558'], alt: ['#4c5634', '#56603a', '#434c2e'],
      road: ['#7f735f', '#736853', '#8b7f6a'], water: ['#24363a', '#2b4145', '#345055'],
      rock: ['#8a8478', '#77716a', '#9b958a'], holy: ['#a9a18b', '#9a927c', '#b8b09a'],
      tree: ['#24391f', '#2f4a28', '#3d5c33'], floor: ['#6b5a48', '#5e4f3f', '#786652'],
      fleck: ['#3a342c', '#8a7c66', '#c8a050'], wall: '#d6cbb0', roof: '#4c5868',
    },
    treeStyle: 'plane', wallStyle: 'plaster', dark: 0.5, tint: '#140f22', weather: 'embers', music: 'paris',
    names: { hq: 'Atelier', house: 'Garret', barracks: "Salle d'Armes", tower: 'Barricade Post',
      worker: 'Porter', melee: 'Fencing Master', ranged: 'Musketeer', stone: 'Lightning Rod' },
    stoneStyle: 'rod',
  },
  campus: {
    key: 'campus', year: '1998', title: 'Corvallis, Oregon', place: 'Oregon State campus in the rain: freshman year (again)',
    pal: {
      ground: ['#3d6833', '#447238', '#4b7b3e'], alt: ['#5b5034', '#4f462e', '#665a3b'],
      road: ['#8a5646', '#7a4a3c', '#965f4e'], water: ['#284555', '#2e5062', '#375d70'],
      rock: ['#8b8b86', '#777772', '#9d9d97'], holy: ['#a29d8c', '#938e7e', '#b1ac9b'],
      tree: ['#7a4a1c', '#a8661e', '#c98a2a'], floor: ['#7d6b52', '#6f5f49', '#8a785e'],
      fleck: ['#c86a20', '#d8a030', '#8a3a1a'], wall: '#8e3b2e', roof: '#5b5b5e',
    },
    treeStyle: 'oak', wallStyle: 'brick', dark: 0.28, tint: '#1c2630', weather: 'rain', music: 'campus',
    names: { hq: 'Cauthorn Hall', house: 'Co-op House', barracks: 'Langton Hall', tower: 'Campus Watch',
      worker: 'Undergrad', melee: 'Varsity Fencer', ranged: 'Paintballer', stone: 'Struck Oak' },
    stoneStyle: 'oak',
  },
  hotel: {
    key: 'hotel', year: '2017', title: 'Los Angeles', place: 'A convention hotel by the airport: The Gathering',
    pal: {
      ground: ['#a89c86', '#9a8e78', '#b4a992'], alt: ['#3f6a3a', '#477541', '#365d32'],
      road: ['#34343b', '#2d2d33', '#3d3d45'], water: ['#1fa4bd', '#1993ab', '#35bfd8'],
      rock: ['#8f8577', '#7c7366', '#a1978a'], holy: ['#5c6684', '#525b77', '#687293'],
      tree: ['#2f5a2a', '#3d7034', '#4d8540'], floor: ['#5a2430', '#4a1c27', '#6b2d39'],
      fleck: ['#c8a040', '#2a8a8a', '#e0c060'], wall: '#c9b596', roof: '#6c6a66',
    },
    treeStyle: 'palm', wallStyle: 'stucco', dark: 0.5, tint: '#0c1430', weather: 'none', music: 'hotel',
    names: { hq: 'Hospitality Suite', house: 'Overflow Room', barracks: 'Prop Weapon Check', tower: 'Security Desk',
      worker: 'Con Volunteer', melee: 'Cosplay Knight', ranged: 'Photographer', stone: 'Struck Ice Machine' },
    stoneStyle: 'icebox',
  },
  reunion: {
    key: 'reunion', year: '2027', title: 'Corvallis, Oregon', place: 'Oregon State, the night of the reunion. It is not really a reunion.',
    pal: {
      // wet asphalt and lamplight: night, but readable (it used to be near-black under a heavy tint)
      ground: ['#3b414c', '#353a45', '#424854'], alt: ['#2f5236', '#365c3d', '#2a4a31'],
      road: ['#636873', '#5a5f6a', '#6d727d'], water: ['#1d3346', '#223a50', '#2a4560'],
      rock: ['#6e7178', '#62656c', '#7c7f86'], holy: ['#4a6a50', '#527558', '#5a7e60'],
      tree: ['#24402c', '#2d4d35', '#37593f'], floor: ['#4d4640', '#463f3a', '#564e47'],
      fleck: ['#ff4fa3', '#3fe0ff', '#ffd36b'], wall: '#3e4350', roof: '#2c2f38',
    },
    treeStyle: 'street', wallStyle: 'modern', dark: 0.32, tint: '#0a1636', weather: 'rain', music: 'reunion',
    names: { hq: 'Memorial Union', house: 'Rental Cottage', barracks: 'Langton Hall', tower: 'Floodlight Mast',
      worker: 'Caterer', melee: 'Bouncer', ranged: 'Drone Operator', stone: 'Struck EV Charger' },
    stoneStyle: 'charger',
  },
};

// ---------------- player roles ----------------
// stats in tiles and seconds; converted on spawn
K.ROLES = {
  worker: { hp: 55, armor: 0, dmg: 4, range: 0.7, cd: 1.3, speed: 2.6, sight: 6, cost: 50, time: 10, pop: 1, worker: true, xp: 6 },
  melee: { hp: 150, armor: 2, dmg: 13, range: 0.8, cd: 1.1, speed: 2.4, sight: 6.5, cost: 70, time: 13, pop: 1, xp: 14 },
  ranged: { hp: 80, armor: 0, dmg: 11, range: 5.5, cd: 1.6, speed: 2.4, sight: 8, cost: 80, time: 15, pop: 1, ranged: true, xp: 14 },
  special: { hp: 100, armor: 1, dmg: 8, range: 0.8, cd: 1.2, speed: 2.4, sight: 7, cost: 100, time: 16, pop: 1, xp: 14 },
};

// every era plays differently: workers, prices, a unique unit, upgrades and gear for sale
K.ERA_COSTS = {
  highlands: { house: 50, barracks: 100, tower: 90, hq: 220 }, // the yard must stay affordable after the tutorial's first Crofter (150 - 45)
  paris: { house: 70, barracks: 140, tower: 70, hq: 260 },
  campus: { house: 85, barracks: 120, tower: 130, hq: 240 },
  hotel: { house: 90, barracks: 150, tower: 120, hq: 280 },
  reunion: { house: 80, barracks: 140, tower: 150, hq: 300 },
};
K.UPGRADES = {
  weapons: { key: 'Z', cost: 120, desc: 'Every fighter you have, and every one you train, hits harder (+3 melee, +2 ranged).' },
  armour: { key: 'X', cost: 140, desc: 'Every fighter gets +2 armour.' },
  drill: { key: 'C', cost: 160, desc: 'Every fighter gets +20% health.' },
};
K.UPGRADE_NAMES = {
  highlands: { weapons: 'Whetstones', armour: 'Boiled Leather', drill: 'Clan Drill' },
  paris: { weapons: 'Fine Steel', armour: 'Buff Coats', drill: 'Salle Drill' },
  campus: { weapons: 'Varsity Gear', armour: 'Padding', drill: 'Two-a-Days' },
  hotel: { weapons: 'Real Props', armour: 'Foam Armour', drill: 'Con Survival' },
  reunion: { weapons: 'Hardware', armour: 'Kevlar', drill: 'Old Habits' },
};
// gear an era's town hall sells to your heroes (once each, for the whole campaign)
K.SHOP = {
  highlands: [['targe', 180], ['uisge', 200]],
  paris: [['swordcane', 220], ['buffcoat', 200]],
  campus: [['walkman', 200], ['letterman', 220]],
  hotel: [['allaccess', 200], ['replica', 240]],
  reunion: [['kevlar', 240], ['hipflask', 220]],
};

// per-era skins and tweaks for player roles. look = sprite params
K.ROSTER = {
  highlands: {
    worker: { look: { skin: '#d9a882', hair: '#6b4a2a', hairStyle: 'bonnet', hat: 'TEAM', shirt: '#9a8a66', kilt: '#4a5a3a', legs: '#c9b48a', shoes: '#4a3a2a', weapon: 'hammer' }, carry: 5, gather: 3.0, speed: 2.5, hp: 60, cost: 45, desc: 'Hardy. Carries 5 a trip.' },
    melee: { look: { skin: '#e0b090', hair: '#8a5a2a', hairStyle: 'long', beard: '#7a4a22', shirt: '#cfc6a6', kilt: 'TARTAN', legs: '#d9b48c', shoes: '#4a3a2a', weapon: 'claymore', targe: true } },
    ranged: { look: { skin: '#d9a882', hair: '#5a3a22', hairStyle: 'bonnet', hat: 'TEAM', shirt: '#7a6a4a', kilt: 'TARTAN', legs: '#c9a882', shoes: '#4a3a2a', weapon: 'bow' }, proj: 'arrow', cost: 75 },
    special: { name: 'Piper', look: { skin: '#e0b090', hair: '#8a3a1a', hairStyle: 'bonnet', hat: 'TEAM', beard: '#8a3a1a', shirt: '#cfc6a6', kilt: 'TARTAN', legs: '#d9b48c', shoes: '#4a3a2a', weapon: 'pipes' },
      hp: 80, dmg: 0, cost: 90, aura: 'pipes', desc: 'Cannot fight. Fighters within 3 tiles hit 20% harder and move 10% faster. Loud.' },
  },
  paris: {
    worker: { look: { skin: '#e2b896', hair: '#4a3020', hairStyle: 'cap', hat: '#7a6a58', shirt: '#d8d0c0', vest: '#6a5a4a', legs: '#5a4a3a', shoes: '#2a2420', weapon: 'hammer' }, carry: 8, gather: 4.0, speed: 2.2, hp: 65, cost: 55, desc: 'Slow, but carries 8 a trip.' },
    melee: { look: { skin: '#e8c0a0', hair: '#3a2a1a', hairStyle: 'queue', coat: 'TEAM', shirt: '#eee8dc', legs: '#e0d8c0', shoes: '#1a1a1a', weapon: 'rapier' }, dmg: 14, cd: 0.95 },
    ranged: { look: { skin: '#e2b896', hair: '#3a2a1a', hairStyle: 'tricorn', hat: '#1a1a22', coat: 'TEAM_D', shirt: '#eee8dc', legs: '#d8d0bc', shoes: '#1a1a1a', weapon: 'musket' }, proj: 'ball', dmg: 22, cd: 2.7, range: 6.2, cost: 95 },
    special: { name: 'Grenadier', look: { skin: '#e2b896', hair: '#3a2a1a', hairStyle: 'mitre', hat: 'TEAM', coat: 'TEAM_D', shirt: '#eee8dc', legs: '#d8d0bc', shoes: '#1a1a1a', weapon: 'grenade', stocky: true },
      hp: 110, armor: 1, dmg: 15, range: 4.5, cd: 3.0, ranged: true, proj: 'grenade', splash: 1.3, cost: 110, desc: 'Lobs a smoking grenade: hits everything in a small area. Slow to throw.' },
  },
  campus: {
    worker: { look: { skin: '#e8c0a0', hair: '#5a3a1a', hairStyle: 'messy', shirt: 'FLANNEL', legs: '#4a5a80', shoes: '#3a3a3a', weapon: 'books' }, carry: 4, gather: 2.2, speed: 3.1, hp: 45, cost: 40, desc: 'Fast and cheap, carries only 4 a trip.' },
    melee: { look: { skin: '#e8c0a0', hair: '#3a2a1a', hairStyle: 'mask', shirt: '#ecebe6', legs: '#ecebe6', shoes: '#d0d0d0', weapon: 'foil', sash: 'TEAM' }, dmg: 12, cd: 0.85 },
    ranged: { look: { skin: '#d9a882', hair: '#2a1a10', hairStyle: 'cap', hat: 'TEAM', shirt: 'CAMO', legs: '#3a4030', shoes: '#2a2a2a', weapon: 'paintgun' }, proj: 'paint', dmg: 7, cd: 0.75, range: 5 },
    special: { name: 'Frisbee Captain', look: { skin: '#e8c0a0', hair: '#c8a050', hairStyle: 'messy', shirt: '#e8e4d8', sash: 'TEAM', legs: '#3a5a8a', shoes: '#eee', weapon: 'frisbee' },
      hp: 90, dmg: 10, range: 5.5, cd: 1.1, ranged: true, proj: 'frisbee', ricochet: 0.7, speed: 2.9, cost: 85, desc: 'Throws a disc that bounces to a second enemy. Fast on his feet.' },
  },
  hotel: {
    worker: { look: { skin: '#c8956e', hair: '#2a1a12', hairStyle: 'messy', shirt: '#e0c040', lanyard: 'TEAM', legs: '#3a3a44', shoes: '#eaeaea', weapon: 'clipboard' }, carry: 6, gather: 3.0, speed: 2.6, hp: 50, cost: 50, desc: 'Unpaid. Carries 6 a trip.' },
    melee: { look: { skin: '#e8c0a0', hair: '#5a3a1a', hairStyle: 'helmet', hat: '#b8c0c8', shirt: '#a8b0ba', legs: '#8a929c', shoes: '#5a5a5a', weapon: 'foamsword', sash: 'TEAM' }, hp: 175, dmg: 11 },
    ranged: { look: { skin: '#e2b896', hair: '#1a1a1a', hairStyle: 'short', shirt: '#26262a', lanyard: 'TEAM', legs: '#2a2a30', shoes: '#111', weapon: 'camera' }, proj: 'flash', dmg: 8, cd: 1.6, range: 5, stun: 0.25 },
    special: { name: 'Panel Moderator', look: { skin: '#c8956e', hair: '#9a9a96', hairStyle: 'short', shirt: '#2a3a5a', coat: '#1a1a22', lanyard: 'TEAM', legs: '#2a2a30', shoes: '#111', weapon: 'mic', stocky: true },
      hp: 250, armor: 3, dmg: 6, cd: 1.3, cost: 120, shout: 9, desc: 'A wall in a blazer. Every 9 seconds: "Next question!" stuns enemies around him.' },
  },
  reunion: {
    worker: { look: { skin: '#e8c0a0', hair: '#3a2a1a', hairStyle: 'short', shirt: '#e8e8e8', vest: '#151515', legs: '#151515', shoes: '#111', weapon: 'tray' }, carry: 6, gather: 3.2, speed: 2.7, hp: 55, cost: 55, desc: 'Professional. Carries 6 a trip on a tray.' },
    melee: { look: { skin: '#b07a55', hair: '#1a1a1a', hairStyle: 'bald', shirt: '#151518', legs: '#22222a', shoes: '#111', weapon: 'flashlight', sash: 'TEAM' }, hp: 170 },
    ranged: { look: { skin: '#e8c0a0', hair: '#4a3020', hairStyle: 'hood', hat: 'TEAM_D', shirt: 'TEAM', legs: '#2a2a33', shoes: '#ddd', weapon: 'controller', drone: true }, proj: 'zap', dmg: 10, cd: 1.15, range: 6.5 },
    special: { name: 'Paramedic', look: { skin: '#b07a55', hair: '#1a1a1a', hairStyle: 'short', shirt: '#e8e8e8', vest: '#c02a2a', legs: '#2a2a33', shoes: '#ddd', weapon: 'medkit' },
      hp: 110, dmg: 0, cost: 100, heal: 14, desc: 'Cannot fight. Patches up the most hurt ally nearby every second or so. Even immortals.' },
  },
};

// ---------------- enemies, allies, NPCs ----------------
K.UNITS = {
  // 1592
  raider: { name: 'Raider', hp: 105, armor: 1, dmg: 10, range: 0.8, cd: 1.15, speed: 2.3, sight: 6, xp: 14,
    look: { skin: '#e0a882', hair: '#9a3a1a', hairStyle: 'wild', beard: '#8a3418', shirt: 'SKIN', kilt: 'TARTAN', legs: '#d9a882', shoes: '#3a2a1a', weapon: 'axe' } },
  raider_archer: { name: 'Raider Archer', hp: 70, armor: 0, dmg: 9, range: 5, cd: 1.7, speed: 2.3, sight: 7.5, xp: 14, ranged: true, proj: 'arrow',
    look: { skin: '#d9a882', hair: '#4a3a2a', hairStyle: 'hood', hat: '#4a3d30', shirt: '#5a4a38', kilt: 'TARTAN', legs: '#c9a07a', shoes: '#3a2a1a', weapon: 'bow' } },
  chieftain: { name: 'Raider Chieftain', boss: true, immortal: true, duelist: true, hp: 470, armor: 3, dmg: 17, range: 0.95, cd: 1.15, speed: 2.4, sight: 7, xp: 30, xpBehead: 140, qe: 150, scale: 1.25,
    look: { skin: '#e0a882', hair: '#b0401a', hairStyle: 'wild', beard: '#b0401a', beardStyle: 'full', shirt: '#6a5a48', coat: '#5a4636', coatLong: true, fur: true, kilt: 'TARTAN', legs: '#d9a882', shoes: '#3a2a1a', weapon: 'claymore', stocky: true } },
  // 1789
  blade: { name: 'Hired Blade', hp: 125, armor: 2, dmg: 12, range: 0.85, cd: 1.0, speed: 2.4, sight: 6.5, xp: 15,
    look: { skin: '#e8c0a0', hair: '#2a1a10', hairStyle: 'queue', coat: 'TEAM', shirt: '#e8e0d0', legs: '#2a2a2a', shoes: '#1a1a1a', weapon: 'rapier' } },
  fusilier: { name: 'Fusilier', hp: 80, armor: 0, dmg: 19, range: 6, cd: 2.6, speed: 2.3, sight: 7.5, xp: 15, ranged: true, proj: 'ball',
    look: { skin: '#e2b896', hair: '#3a2a1a', hairStyle: 'tricorn', hat: '#1a1a1a', coat: 'TEAM_D', shirt: '#e8e0d0', legs: '#d0c8b0', shoes: '#1a1a1a', weapon: 'musket' } },
  marquis: { name: 'The Marquis', boss: true, immortal: true, hp: 650, armor: 4, dmg: 20, range: 0.95, cd: 0.85, speed: 2.6, sight: 7.5, xp: 40, xpBehead: 200, qe: 200, scale: 1.25,
    look: { skin: '#f0d0c0', hair: '#ecece8', hairStyle: 'wig', coat: '#5a2a6a', coatLong: true, shirt: '#f4f0e8', legs: '#ecece0', shoes: '#1a1a1a', weapon: 'rapier', tall: true } },
  // 1998
  pledge: { name: 'Pledge', hp: 95, armor: 0, dmg: 9, range: 0.8, cd: 1.0, speed: 2.5, sight: 6, xp: 12,
    look: { skin: '#e8c0a0', hair: '#6a4a2a', hairStyle: 'cap', hat: 'TEAM', shirt: 'LETTER', legs: '#7a7a6a', shoes: '#eee', weapon: 'paddle' } },
  slinger: { name: 'Water Balloon Guy', hp: 65, armor: 0, dmg: 8, range: 5, cd: 1.2, speed: 2.5, sight: 7, xp: 12, ranged: true, proj: 'balloon',
    look: { skin: '#d9a882', hair: '#2a1a10', hairStyle: 'messy', shirt: 'TEAM', legs: '#4a5a80', shoes: '#eee', weapon: 'balloon' } },
  varsity: { name: 'Varsity Immortal', immortal: true, hp: 210, armor: 2, dmg: 14, range: 0.85, cd: 1.05, speed: 2.5, sight: 6.5, xp: 20, xpBehead: 60, qe: 60,
    look: { skin: '#e8c0a0', hair: '#2a1a10', hairStyle: 'slick', shirt: 'LETTERMAN', legs: '#3a3a44', shoes: '#eee', weapon: 'katana' } },
  rushchair: { name: 'The Rush Chair', boss: true, immortal: true, hp: 820, armor: 4, dmg: 24, range: 0.95, cd: 1.05, speed: 2.5, sight: 7.5, xp: 40, xpBehead: 240, qe: 240, scale: 1.25,
    look: { skin: '#e8c0a0', hair: '#c8a050', hairStyle: 'slick', shirt: 'LETTERMAN', legs: '#2a2a33', shoes: '#eee', weapon: 'claymore', stocky: true } },
  // 2017
  younger: { name: 'Younger Immortal', immortal: true, hp: 200, armor: 2, dmg: 15, range: 0.85, cd: 1.0, speed: 2.6, sight: 6.5, xp: 20, xpBehead: 60, qe: 60,
    look: { skin: '#e8c0a0', hair: '#2a1a10', hairStyle: 'short', shirt: '#7a1a1a', coat: '#151515', legs: '#22222a', shoes: '#111', weapon: 'katana' } },
  fanboy: { name: 'Overzealous Fan', hp: 105, armor: 0, dmg: 10, range: 0.8, cd: 1.0, speed: 2.5, sight: 6, xp: 12,
    look: { skin: '#e8c0a0', hair: '#5a3a1a', hairStyle: 'messy', shirt: 'TEAM', legs: '#4a5a80', shoes: '#eee', weapon: 'foamsword' } },
  propgunner: { name: 'Prop Blaster Kid', hp: 75, armor: 0, dmg: 10, range: 5.5, cd: 1.3, speed: 2.5, sight: 7.5, xp: 12, ranged: true, proj: 'zap',
    look: { skin: '#c8956e', hair: '#1a1a1a', hairStyle: 'short', shirt: '#2a2a30', coat: 'TEAM_D', legs: '#2a2a30', shoes: '#111', weapon: 'paintgun' } },
  longcoat: { name: 'The Long Coat', boss: true, immortal: true, legend: true, hp: 1300, armor: 5, dmg: 28, range: 1.0, cd: 0.95, speed: 2.7, sight: 8, xp: 60, xpBehead: 420, qe: 400, scale: 1.3,
    look: { skin: '#e8c0a0', hair: '#1e140c', hairStyle: 'ponytail', coat: '#9a8f78', coatLong: true, shirt: '#2a2a2a', legs: '#2a2a30', shoes: '#1a1a1a', weapon: 'katana', tall: true } },
  // 2027
  hooded: { name: 'Hooded Immortal', immortal: true, hp: 230, armor: 3, dmg: 16, range: 0.85, cd: 1.0, speed: 2.6, sight: 7, xp: 22, xpBehead: 70, qe: 70,
    look: { skin: '#cfa888', hair: '#1a1a1a', hairStyle: 'hood', hat: '#22252e', shirt: '#2a2d36', sash: 'TARTAN', legs: '#1a1c22', shoes: '#111', weapon: 'katana' } },
  muscle: { name: 'Hired Muscle', hp: 140, armor: 1, dmg: 12, range: 0.8, cd: 1.05, speed: 2.4, sight: 6, xp: 14,
    look: { skin: '#b07a55', hair: '#1a1a1a', hairStyle: 'bald', shirt: '#151515', legs: '#22222a', shoes: '#111', weapon: 'paddle', stocky: true } },
  lookout: { name: 'Lookout', hp: 85, armor: 0, dmg: 12, range: 6, cd: 1.4, speed: 2.5, sight: 8, xp: 14, ranged: true, proj: 'bottle',
    look: { skin: '#e8c0a0', hair: '#2a1a10', hairStyle: 'hood', hat: 'TEAM_D', shirt: 'TEAM', legs: '#22222a', shoes: '#ddd', weapon: 'balloon' } },
  elder: { name: 'The Clan Elder', boss: true, immortal: true, hp: 1400, armor: 6, dmg: 24, range: 1.05, cd: 1.0, speed: 2.6, sight: 8, xp: 80, xpBehead: 600, qe: 500, scale: 1.35, cleave: true,
    look: { skin: '#3a302c', hair: '#0e0c0c', hairStyle: 'long', coat: '#14161c', coatLong: true, shirt: '#1e2026', kilt: 'DARKTARTAN', legs: '#14161c', shoes: '#0a0a0a', weapon: 'broadsword', tall: true, shadowFace: true } },
  // allies & NPCs
  cameo_a: { name: 'Uncredited Ally', hp: 260, armor: 3, dmg: 22, range: 0.9, cd: 0.8, speed: 3.0, sight: 8, xp: 0, ally: true,
    look: { skin: '#e8c0a0', hair: '#1a1210', hairStyle: 'longF', shirt: '#22222a', coat: '#8a1a1a', legs: '#1a1a22', shoes: '#111', weapon: 'katana' } },
  cameo_b: { name: 'Uncredited Ally', hp: 220, armor: 2, dmg: 18, range: 5.5, cd: 0.9, speed: 3.0, sight: 8.5, xp: 0, ally: true, ranged: true, proj: 'knife',
    look: { skin: '#f0d0b8', hair: '#e8d070', hairStyle: 'ponyF', shirt: '#151515', coat: '#151515', legs: '#151515', shoes: '#111', weapon: 'knives' } },
  loner: { name: 'The Blond Loner', immortal: true, hp: 380, armor: 4, dmg: 20, range: 0.9, cd: 1.0, speed: 2.6, sight: 8, xp: 0, ally: true, canBehead: true,
    look: { skin: '#f0c8a8', hair: '#e2c46a', hairStyle: 'messy', beard: '#d8b45a', beardStyle: 'full', shirt: '#5a5f66', coat: '#3a3d44', legs: '#3a4a6a', shoes: '#2a2a2a', weapon: 'katana' } },
  s_action: { name: 'Josh Jackson, Man of Action', npc: true, hp: 999, armor: 99, dmg: 0, range: 1, cd: 9, speed: 0, sight: 4,
    look: { skin: '#e0b090', hair: '#2a1a12', hairStyle: 'short', beard: '#3a2a1a', beardStyle: 'stubble', shirt: 'FLANNEL', coat: '#1a1a1a', legs: '#3b4f7a', shoes: '#5a3a22', weapon: 'none', stocky: true } },
  s_tulip: { name: 'The Man with the Tulips', npc: true, hp: 999, armor: 99, dmg: 0, range: 1, cd: 9, speed: 0, sight: 4,
    look: { skin: '#e0b090', hair: '#7a4a2a', hairStyle: 'cap', hat: '#1a1a22', beard: '#8a5a32', beardStyle: 'full', glasses: 'blue', shirt: 'CAMO', legs: '#2a3a3a', shoes: '#3a3a3a', weapon: 'tulips', stocky: true } },
  s_polo: { name: 'The Badventist', npc: true, hp: 999, armor: 99, dmg: 0, range: 1, cd: 9, speed: 0, sight: 4,
    look: { skin: '#e8c0a0', hair: '#9a9a96', hairStyle: 'short', shirt: '#141414', collar: '#3a3a3a', legs: '#a89a7a', shoes: '#2a2a2a', weapon: 'none' } },
  s_loner: { name: 'The Blond Loner', npc: true, hp: 999, armor: 99, dmg: 0, range: 1, cd: 9, speed: 0, sight: 4,
    look: { skin: '#f0c8a8', hair: '#e2c46a', hairStyle: 'messy', beard: '#d8b45a', beardStyle: 'full', shirt: '#5a5f66', coat: '#3a3d44', legs: '#3a4a6a', shoes: '#2a2a2a', weapon: 'none' } },
};

// ---------------- heroes ----------------
K.HEROES = {
  kylander: {
    key: 'kylander', name: 'The Kylander', title: 'Duelist. Stubborn. Still here.',
    hp: 380, armor: 3, dmg: 20, range: 0.85, cd: 1.0, speed: 2.7, sight: 8.5, regen: 1.0,
    look: { skin: '#e2b08c', hair: '#4a3020', hairStyle: 'messyK', beard: '#5a3a24', beardStyle: 'stubble', shirt: '#3f6fa8', henley: true,
      coat: '#6b4a2a', coatLong: true, open: true, legs: '#3b4f7a', shoes: '#5a3a22', weapon: 'katana', stocky: true },
    abilities: [
      { key: 'Q', id: 'lunge', name: 'Lightning Lunge', lvl: 1, cd: 9, target: 'enemy', range: 6,
        desc: 'Dash to an enemy and strike for 220% damage. Stuns briefly.' },
      { key: 'W', id: 'burst', name: 'Quickening Burst', lvl: 3, cd: 18, target: 'self',
        desc: 'Release stored lightning: damages and knocks back everything nearby.' },
      { key: 'E', id: 'oath', name: "Duelist's Oath", lvl: 5, cd: 40, target: 'self',
        desc: 'For 8 seconds take 45% less damage and deal 20% more.' },
    ],
    quotes: ['There can be maybe some.', 'I had a whole evening planned.', 'Fine. One more.', 'Is this about the henley?'],
  },
  potzer: {
    key: 'potzer', name: 'The Potzer', title: 'Shades on, day or night.',
    hp: 470, armor: 5, dmg: 17, range: 0.85, cd: 1.1, speed: 2.6, sight: 8.5, regen: 1.2,
    look: { skin: '#e8c0a0', hair: '#e8c0a0', hairStyle: 'bald', glasses: 'shades', shirt: '#1a1a1e', coat: '#121216', coatLong: true,
      scarf: 'TARTANRED', legs: '#141418', shoes: 'SNEAKERS', weapon: 'katana' },
    abilities: [
      { key: 'Q', id: 'shades', name: 'Shades On', lvl: 1, cd: 14, target: 'self',
        desc: 'Every enemy nearby must fight the Potzer for 3 seconds. He takes 50% less damage for 6.' },
      { key: 'W', id: 'sprint', name: 'Sneaker Sprint', lvl: 3, cd: 16, target: 'self',
        desc: '+80% speed for 4 seconds. The next hit stuns for 1.5 seconds.' },
      { key: 'E', id: 'badhand', name: 'Bad Hand', lvl: 5, cd: 26, target: 'point', range: 6,
        desc: 'Throw a whole deck. Damages and slows enemies in an area. Nobody wins at this game.' },
    ],
    quotes: ["I'm not here for your head.", 'Shades stay on.', 'Deal me in.', 'Wrong roommate.'],
  },
  darichris: {
    key: 'darichris', name: 'Darichris', title: 'Lives on Holy Ground. Pours generously.',
    hp: 320, armor: 2, dmg: 11, range: 0.8, cd: 1.2, speed: 2.5, sight: 9, regen: 1.5,
    look: { skin: '#f0c8a8', hair: '#c9a46a', hairStyle: 'swept', beard: '#b5532e', beardStyle: 'full', glasses: 'clear', robe: '#6e4b2e',
      shirt: '#6e4b2e', legs: '#6e4b2e', shoes: '#3a2a1a', weapon: 'stein', tall: true, slim: true },
    abilities: [
      { key: 'Q', id: 'mead', name: 'Round of Mead', lvl: 1, cd: 12, target: 'self', cost: 30,
        desc: 'Heal allies nearby and speed up their attacks for 10 seconds. Free on Holy Ground (the house pours).' },
      { key: 'W', id: 'confess', name: 'Confession', lvl: 1, cd: 15, target: 'self', cost: 80,
        desc: 'On Holy Ground, with another hero beside him: channel 5 seconds to lift 20 Dark Quickening.' },
      { key: 'E', id: 'sanctuary', name: 'Sanctuary', lvl: 3, cd: 28, target: 'point', range: 7,
        desc: 'Bless a patch of ground for 7 seconds. Nobody can fight, or take a head, inside it.' },
    ],
    quotes: ['Mead?', 'This is Holy Ground. Behave.', 'Confession is at nine. And whenever.', 'Bless this mess.'],
  },
};
K.HERO_ORDER = ['kylander', 'potzer', 'darichris'];
K.xpForLevel = (lvl) => 80 * lvl;
K.MAX_LEVEL = 10;

// ---------------- buildings ----------------
K.BUILDINGS = {
  hq: { w: 3, h: 3, hp: 1500, armor: 4, sight: 8, trains: ['worker'], dropoff: true, pop: 8, cost: 250, time: 35, key: 'R', desc: 'A new town hall: workers bring stones here, trains workers, +8 kin.' },
  house: { w: 2, h: 2, hp: 420, armor: 2, sight: 5, pop: 6, cost: 60, time: 14, key: 'Q', desc: '+6 kin (room for more units).' },
  barracks: { w: 3, h: 3, hp: 800, armor: 3, sight: 6, trains: ['melee', 'ranged', 'special'], upgrades: true, cost: 120, time: 22, key: 'W', desc: 'Trains fighters.' },
  tower: { w: 2, h: 2, hp: 600, armor: 4, sight: 8, cost: 110, time: 20, key: 'E', atk: { dmg: 13, range: 6.5, cd: 1.4, proj: 'bolt' }, desc: 'Defensive post. Shoots at enemies in range.' },
  bell: { w: 2, h: 2, hp: 3000, armor: 5, sight: 7, name: 'Bell Tower', special: true },
  // enemy
  raider_tent: { w: 2, h: 2, hp: 520, armor: 2, sight: 6, name: 'Raider Tent', enemy: true },
  recruit_post: { w: 2, h: 2, hp: 650, armor: 3, sight: 6, name: 'Recruiting Post', enemy: true },
  frathouse: { w: 3, h: 3, hp: 1000, armor: 3, sight: 6, name: 'Frat House on Greek Row', enemy: true },
  panelroom: { w: 3, h: 2, hp: 950, armor: 3, sight: 6, name: 'Panel Room', enemy: true },
  van: { w: 2, h: 2, hp: 900, armor: 4, sight: 6, name: 'Black Van', enemy: true },
  outpost: { w: 2, h: 2, hp: 600, armor: 2, sight: 6, name: 'Forward Camp', enemy: true, time: 30 }, // raised by the enemy commander
};
K.POP_MAX = 40;

// ---------------- items & perks ----------------
K.ITEMS = {
  claymore: { name: "Chieftain's Claymore", slot: 'weapon', desc: '+20% damage, a little slower.', dmg: 0.2, cdMul: 0.08, icon: 'sword' },
  rapier: { name: "Marquis's Rapier", slot: 'weapon', desc: 'Attacks 15% faster.', cdMul: -0.15, icon: 'rapier' },
  katana: { name: 'Antique Katana', slot: 'weapon', desc: '+15% damage.', dmg: 0.15, icon: 'sword' },
  duster: { name: 'Long Brown Duster', slot: 'charm', desc: '+15% health.', hp: 0.15, icon: 'coat' },
  scarf: { name: 'Tartan Scarf', slot: 'charm', desc: '+3 armour.', armor: 3, icon: 'scarf' },
  sneakers: { name: 'Black-and-White Sneakers', slot: 'charm', desc: '+15% speed.', speed: 0.15, icon: 'shoe' },
  stein: { name: 'Bottomless Stein', slot: 'charm', desc: '+2 health per second.', regen: 2, icon: 'stein' },
  ledger: { name: "Watcher's Ledger", slot: 'charm', desc: '+30% experience.', xp: 0.3, icon: 'book' },
  ten: { name: 'The Lucky Ten', slot: 'charm', desc: 'Abilities recharge 20% faster. It burns the pile.', cdr: 0.2, icon: 'card' },
  tulips: { name: 'Pot of Tulips', slot: 'charm', desc: '+3 sight, +1 health per second. Thoughtful.', sight: 3, regen: 1, icon: 'tulip' },
  targe: { name: 'Highland Targe', slot: 'charm', desc: '+4 armour.', armor: 4, icon: 'shield' },
  uisge: { name: 'Flask of Uisge', slot: 'charm', desc: '+2.5 health per second, even mid-fight.', regen: 2.5, combatRegen: true, icon: 'stein' },
  swordcane: { name: 'Sword-Cane', slot: 'weapon', desc: '+12% damage, attacks 8% faster.', dmg: 0.12, cdMul: -0.08, icon: 'rapier' },
  buffcoat: { name: 'Buff Coat', slot: 'charm', desc: '+18% health.', hp: 0.18, icon: 'coat' },
  walkman: { name: 'Walkman', slot: 'charm', desc: '+15% speed. Side B is better.', speed: 0.15, icon: 'tape' },
  letterman: { name: 'Letterman Jacket', slot: 'charm', desc: '+2 armour, +10% health.', armor: 2, hp: 0.1, icon: 'coat' },
  allaccess: { name: 'All-Access Lanyard', slot: 'charm', desc: '+30% experience. Gets you into the green room.', xp: 0.3, icon: 'book' },
  replica: { name: 'Replica Claymore (it is real)', slot: 'weapon', desc: '+20% damage.', dmg: 0.2, icon: 'sword' },
  kevlar: { name: 'Kevlar Vest', slot: 'charm', desc: '+5 armour.', armor: 5, icon: 'shield' },
  hipflask: { name: 'Hip Flask', slot: 'charm', desc: '+3 health per second, even mid-fight.', regen: 3, combatRegen: true, icon: 'stein' },
};

K.PERKS = [
  { id: 'energy', name: 'Deep Pockets', desc: 'Start the next battle with +150 Quickening.' },
  { id: 'xp', name: 'War Stories', desc: '+120 experience for every hero.' },
  { id: 'cleanse', name: 'Long Talk at the Bar', desc: 'Lift 15 Dark Quickening.' },
  { id: 'item', name: 'Found in the Lost and Found', desc: 'A random piece of gear you do not own.' },
  { id: 'kin', name: 'Old Friends', desc: 'Start the next battle with two extra fighters.' },
  { id: 'mead', name: 'Open Tab', desc: 'Round of Mead costs nothing next battle.' },
];

K.CARD_RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
K.CARD_SUITS = ['♠', '♥', '♦', '♣'];
})();
