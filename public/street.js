// The 3D neighbourhood. A simple version is built from code at once, then real.js replaces the finished parts.
import * as THREE from 'three';
import { makePerson } from './people.js';
import { loadAssets, makeSky, makeEffects, makeMaterials, makePalms, buildPG, buildKirana, buildTank, buildScooter, dressStreet, Kit, POLES, SCOOTER_SEAT } from './real.js';
import { SHOPS, LOCALS, NEEDS } from './game.js';

// S is a shop. Everything else is a landmark plot where one of the locals can be found.
const GRID = [
  ['S', 'S', 'pg', 'S', 'S', 'S'],
  ['S', 'park', 'S', 'S', 'office', 'S'],
  ['S', 'S', 'S', 'S', 'station', 'S'],
  ['S', 'S', 'garden', 'S', 'S', 'lake'],
];
const colX = (c) => -40 + c * 16;
const rowZ = (r) => 27 - r * 18;
const PLOTS = GRID.flatMap((row, r) => row.map((kind, c) => ({ kind, x: colX(c), z: rowZ(r) })));
const SHOP_PLOTS = PLOTS.filter((p) => p.kind === 'S').map((p, i) => ({ ...p, shop: SHOPS[i] }));
const LOCAL_AT = { aunty: 'pg', chai: 'park', friend: 'office', auto: 'station', flower: 'garden', juice: 'lake' };
const LOCAL_SPOTS = Object.fromEntries(Object.entries(LOCAL_AT).map(([id, kind]) => {
  const plot = PLOTS.find((p) => p.kind === kind);
  return [id, [plot.x - 1, plot.z + 5.5]];
}));
const ROADS_X = [-32, -16, 0, 16, 32];
const ROADS_Z = [36, 18, 0, -18];
const BOUNDS = { x: 50, minZ: -31, maxZ: 51 };
export const MAP = { shops: SHOP_PLOTS, places: PLOTS.filter((p) => p.kind !== 'S'), locals: LOCAL_SPOTS, roadsX: ROADS_X, roadsZ: ROADS_Z, bounds: BOUNDS };
const REACH = 3.4;
const SPEED = 7;
const RUN = 13;
// The one shop finished at full quality so far.
const FINISHED_SHOP = 'Shree Kirana';
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const PASTEL = [0xf7a8b8, 0x9fe0d0, 0xffc9a3, 0xc9b3ec, 0x9fd3f2, 0xfbe3a2];
const NEON = [0xff2e88, 0x22e6ff, 0xffd23f, 0xa45cff, 0x3df5a5];

const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...extra });

// Unlit, so it stays bright after dark.
const neon = (color) => Object.assign(new THREE.MeshBasicMaterial({ color }), { userData: { glow: true } });

function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, typeof material === 'number' ? mat(material) : material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
const box = (p, w, h, d, m, x, y, z) => add(p, new THREE.BoxGeometry(w, h, d), m, x, y, z);
const cyl = (p, r1, r2, h, m, x, y, z, sides = 12) => add(p, new THREE.CylinderGeometry(r1, r2, h, sides), m, x, y, z);
const ball = (p, r, m, x, y, z) => add(p, new THREE.IcosahedronGeometry(r, 1), m, x, y, z);

function textTexture(text, { width = 512, height = 128, bg, fg = '#fff', glow, font = 'bold 58px system-ui, sans-serif' }) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d');
  if (bg) {
    c.fillStyle = bg;
    c.beginPath();
    c.roundRect(0, 0, width, height, 18);
    c.fill();
  }
  if (glow) {
    c.strokeStyle = c.shadowColor = glow;
    c.shadowBlur = 16;
    c.lineWidth = 6;
    c.beginPath();
    c.roundRect(9, 9, width - 18, height - 18, 14);
    c.stroke();
  }
  c.fillStyle = fg;
  c.font = font;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, width / 2, height / 2 + 4, width - 30);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function label(text, options, width) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTexture(text, options), transparent: true }));
  sprite.scale.set(width, (width * (options.height || 128)) / (options.width || 512), 1);
  return sprite;
}

function person({ shirt, trousers = 0x3b4252, skin = 0xb57a50, hair = 0x20160f, bag, bun }) {
  const g = new THREE.Group();
  add(g, new THREE.CapsuleGeometry(0.42, 0.7, 4, 10), shirt, 0, 1.5, 0);
  ball(g, 0.4, skin, 0, 2.55, 0);
  const cap = ball(g, 0.43, hair, 0, 2.68, -0.08);
  cap.scale.y = 0.75;
  if (bun) ball(g, 0.2, hair, 0, 2.75, -0.45);
  for (const x of [-0.14, 0.14]) add(g, new THREE.SphereGeometry(0.045, 6, 6), 0x111111, x, 2.55, 0.38);
  if (bag) box(g, 0.65, 0.85, 0.32, bag, 0, 1.6, -0.5);
  const limb = (x, y, length, color, r) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    add(pivot, new THREE.CapsuleGeometry(r, length, 3, 8), color, 0, -length / 2, 0).castShadow = false;
    g.add(pivot);
    return pivot;
  };
  const legs = [limb(-0.2, 0.95, 0.6, trousers, 0.15), limb(0.2, 0.95, 0.6, trousers, 0.15)];
  const arms = [limb(-0.52, 1.95, 0.6, shirt, 0.12), limb(0.52, 1.95, 0.6, shirt, 0.12)];
  bake(g, new Set([...legs, ...arms]));
  g.userData.walk = (phase, amount) => {
    const swing = Math.sin(phase) * amount;
    legs[0].rotation.x = arms[1].rotation.x = swing;
    legs[1].rotation.x = arms[0].rotation.x = -swing;
  };
  return g;
}

const SHOP_COLORS = { barber: [0x22b8d8, '#22e6ff'], kirana: [0xff8a3d, '#ffb03b'], sabzi: [0x35c27a, '#3df5a5'] };

// Lit and dark windows on one flat side of a building.
function windows(g, { x = 0, z = 0, turn = 0, width, from, to, seed }) {
  const count = Math.max(2, Math.floor(width / 1.9));
  for (let y = from, row = 0; y < to; y += 2.6, row++) {
    for (let i = 0; i < count; i++) {
      const lit = (i * 7 + row * 5 + seed * 3) % 5 < 2;
      const along = (i - (count - 1) / 2) * (width / count);
      const material = lit ? neon([0xffdf9e, 0xffb7d5, 0xa8f0ff][(i + row + seed) % 3]) : 0x35406b;
      const pane = add(g, new THREE.PlaneGeometry(1.05, 1.35), material, x + Math.cos(turn) * along, y, z - Math.sin(turn) * along);
      pane.rotation.y = turn;
      pane.castShadow = false;
    }
  }
}

function buildShop(shop, i) {
  const g = new THREE.Group();
  const [color, glow] = SHOP_COLORS[shop.need];
  const wall = PASTEL[i % PASTEL.length];
  const floors = 1 + ((i * 5) % 4);
  const top = 4.3 + floors * 2.6;
  g.userData.top = top;
  box(g, 8, 4.2, 4, wall, 0, 2.1, -0.5);
  box(g, 7.6, floors * 2.6, 3.6, wall, 0, 4.3 + floors * 1.3, -0.7);
  windows(g, { z: 1.12, width: 7, from: 5.8, to: top, seed: i });
  windows(g, { z: -2.52, turn: Math.PI, width: 7, from: 2, to: top, seed: i + 1 });
  windows(g, { x: 3.82, z: -0.7, turn: Math.PI / 2, width: 3.4, from: 5.8, to: top, seed: i + 2 });
  windows(g, { x: -3.82, z: -0.7, turn: -Math.PI / 2, width: 3.4, from: 5.8, to: top, seed: i + 3 });
  box(g, 8, 0.25, 4, 0xffffff, 0, top + 0.1, -0.7);
  box(g, 7.8, 0.12, 0.12, neon(NEON[i % NEON.length]), 0, top + 0.1, 1.35);
  box(g, 0.35, floors * 2.6 + 1.2, 0.5, 0xffffff, 3.4, 4.6 + floors * 1.3, 1.3);
  box(g, 0.12, floors * 2.6 + 1, 0.1, neon(NEON[(i + 2) % NEON.length]), 3.4, 4.6 + floors * 1.3, 1.6);
  box(g, 6.6, 2.7, 0.1, 0x3a2a22, 0, 1.45, 1.52);
  box(g, 8.4, 0.25, 4.6, color, 0, 4.3, -0.4);
  const board = new THREE.MeshBasicMaterial({ map: textTexture(`${NEEDS[shop.need].icon} ${shop.name}`, { bg: '#1a0f33', glow, fg: '#fff' }) });
  add(g, new THREE.PlaneGeometry(6.8, 1.35), board, 0, 3.6, 1.75).castShadow = false;
  for (let i = 0; i < 8; i++) {
    const strip = box(g, 1, 0.08, 1.5, i % 2 ? 0xfaf6ee : color, -3.5 + i, 2.75, 2.2);
    strip.rotation.x = 0.3;
  }

  if (shop.need === 'barber') {
    for (const x of [-1.6, 1.6]) {
      box(g, 1, 0.35, 0.9, 0xa33a3a, x, 0.85, 2.3);
      box(g, 1, 1.1, 0.2, 0xa33a3a, x, 1.4, 1.95);
      cyl(g, 0.15, 0.35, 0.7, 0x888888, x, 0.35, 2.3);
      box(g, 1.3, 1.1, 0.05, mat(0xbfe3f2, { roughness: 0.15 }), x, 1.9, 1.6);
    }
    for (let i = 0; i < 6; i++) cyl(g, 0.2, 0.2, 0.3, [0xd13b3b, 0xffffff, 0x2f5fb0][i % 3], 3.7, 0.9 + i * 0.3, 2);
  } else if (shop.need === 'kirana') {
    const packets = [0xd9483b, 0xf2c230, 0x3b8ed9, 0x7fbf4d, 0xe87fb0];
    for (let row = 0; row < 3; row++) {
      box(g, 6.2, 0.08, 0.5, 0x8a5a35, 0, 0.7 + row * 0.75, 1.8);
      for (let i = 0; i < 10; i++) box(g, 0.42, 0.5, 0.3, packets[(i * 2 + row) % 5], -2.8 + i * 0.62, 1 + row * 0.75, 1.85);
    }
    cyl(g, 0.45, 0.35, 0.8, 0xc9a26b, -3.4, 0.4, 2.7);
    cyl(g, 0.45, 0.35, 0.8, 0xe6d3a8, 3.4, 0.4, 2.7);
  } else {
    const veg = [0xd8392b, 0x4c9a3a, 0x7a3f86, 0xf08a24];
    for (let c = 0; c < 4; c++) {
      const crate = new THREE.Group();
      crate.position.set(-2.55 + c * 1.7, 0.75, 2.6);
      crate.rotation.x = 0.25;
      box(crate, 1.5, 0.4, 1.3, 0x9c6b3f);
      for (let i = 0; i < 12; i++) ball(crate, 0.2, veg[c], -0.52 + (i % 4) * 0.35, 0.28, -0.4 + Math.floor(i / 4) * 0.4);
      g.add(crate);
    }
  }
  return g;
}

const LANDMARKS = {
  'blue temple'(g) {
    box(g, 2.2, 1.6, 2.2, 0x4a8fd0, 0, 0.8, 0);
    cyl(g, 0.15, 1.3, 2.4, 0x6fb0ea, 0, 2.8, 0, 8);
    ball(g, 0.25, 0xf4c542, 0, 4.1, 0);
    box(g, 0.8, 1.1, 0.1, 0x2b1d14, 0, 0.6, 1.12);
  },
  'banyan tree'(g) {
    cyl(g, 0.45, 0.7, 2.6, 0x7a5230, 0, 1.3, 0, 7);
    for (const [x, y, z, r] of [[0, 3.6, 0, 1.6], [1, 3, 0.4, 1], [-1, 3.1, 0.2, 1.1]]) ball(g, r, 0x3f7d3a, x, y, z);
    for (const x of [-1, 0.8]) cyl(g, 0.06, 0.06, 2.4, 0x7a5230, x, 1.4, 0.5, 5);
  },
  'water tank'(g) {
    for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) cyl(g, 0.12, 0.12, 3.2, 0x9a9a9a, x, 1.6, z, 6);
    cyl(g, 1.3, 1.3, 1.6, 0x2c2c30, 0, 4, 0);
    cyl(g, 0.4, 1.3, 0.4, 0x3a3a40, 0, 5, 0);
  },
  'bus stop'(g) {
    for (const x of [-1.1, 1.1]) cyl(g, 0.08, 0.08, 2.8, 0x666666, x, 1.4, 0, 6);
    box(g, 2.8, 0.15, 1.6, 0xd9483b, 0, 2.85, 0.2);
    box(g, 2, 0.15, 0.6, 0x8a5a35, 0, 0.7, 0);
    box(g, 1.1, 0.8, 0.08, 0x2b63b8, 0, 3.4, 0.2);
  },
  'red post box'(g) {
    cyl(g, 0.6, 0.6, 2, 0xc92f2a, 0, 1, 0, 16);
    cyl(g, 0.2, 0.75, 0.45, 0xa82420, 0, 2.2, 0, 16);
    box(g, 0.7, 0.12, 0.1, 0x111111, 0, 1.6, 0.58);
  },
  'clock tower'(g) {
    box(g, 1.5, 5, 1.5, 0xc98d5b, 0, 2.5, 0);
    const face = cyl(g, 0.55, 0.55, 0.1, 0xffffff, 0, 4.2, 0.78, 20);
    face.rotation.x = Math.PI / 2;
    box(g, 0.07, 0.4, 0.05, 0x111111, 0, 4.35, 0.87);
    box(g, 0.3, 0.07, 0.05, 0x111111, 0.13, 4.2, 0.87);
    cyl(g, 0, 1.2, 1.2, 0x9c3f2e, 0, 5.6, 0, 4).rotation.y = Math.PI / 4;
  },
  'old well'(g) {
    cyl(g, 1.1, 1.2, 1, 0x9b9488, 0, 0.5, 0, 14);
    cyl(g, 0.85, 0.85, 0.05, 0x1f3a4a, 0, 1.02, 0, 14);
    for (const x of [-1, 1]) cyl(g, 0.08, 0.08, 2.4, 0x7a5230, x, 1.4, 0, 6);
    cyl(g, 0.1, 0.1, 2.2, 0x7a5230, 0, 2.5, 0, 6).rotation.z = Math.PI / 2;
  },
  'mobile tower'(g) {
    for (const [x, z] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) {
      const leg = cyl(g, 0.06, 0.08, 6.2, 0xd9483b, x * 0.6, 3.1, z * 0.6, 5);
      leg.rotation.set(-z * 0.1, 0, x * 0.1);
    }
    for (let i = 1; i < 5; i++) box(g, 1.3 - i * 0.18, 0.08, 1.3 - i * 0.18, 0xffffff, 0, i * 1.25, 0);
    for (const x of [-0.45, 0.45]) box(g, 0.25, 1, 0.2, 0xe8e8e8, x, 5.9, 0);
  },
  'elephant statue'(g) {
    box(g, 2.4, 0.6, 1.8, 0xb8ad9a, 0, 0.3, 0);
    ball(g, 0.9, 0x8b8f98, -0.1, 1.9, 0).scale.set(1.2, 1, 0.85);
    ball(g, 0.55, 0x8b8f98, 0.95, 2.2, 0);
    cyl(g, 0.12, 0.18, 1.2, 0x8b8f98, 1.45, 1.6, 0, 7).rotation.z = 0.2;
    for (const [x, z] of [[-0.7, -0.4], [-0.7, 0.4], [0.5, -0.4], [0.5, 0.4]]) cyl(g, 0.2, 0.22, 0.9, 0x8b8f98, x, 1, z, 7);
    box(g, 1, 0.1, 1.5, 0xc92f6a, -0.1, 2.72, 0);
  },
  fountain(g) {
    cyl(g, 1.3, 1.4, 0.6, 0xc9c2b4, 0, 0.3, 0, 18);
    cyl(g, 1.15, 1.15, 0.05, 0x5bb8dc, 0, 0.62, 0, 18);
    cyl(g, 0.15, 0.2, 1.6, 0xc9c2b4, 0, 1.2, 0, 8);
    cyl(g, 0.7, 0.2, 0.3, 0xc9c2b4, 0, 2, 0, 14);
    ball(g, 0.35, 0x9adcf2, 0, 2.4, 0);
  },
  'stone arch'(g) {
    for (const x of [-1, 1]) box(g, 0.7, 3.2, 0.9, 0xc98d5b, x, 1.6, 0);
    box(g, 2.9, 0.8, 1, 0xb97a48, 0, 3.5, 0);
    for (const x of [-1, 0, 1]) ball(g, 0.25, 0xf4c542, x, 4.1, 0);
  },
  'palm trees'(g) {
    for (const [x, z, h] of [[-0.6, 0, 4.4], [0.8, -0.3, 3.5]]) {
      cyl(g, 0.12, 0.22, h, 0x8a6440, x, h / 2, z, 6);
      for (let i = 0; i < 6; i++) {
        const leaf = box(g, 1.6, 0.06, 0.4, 0x3f8f45, x + Math.cos(i * 1.05) * 0.7, h - 0.1, z + Math.sin(i * 1.05) * 0.7);
        leaf.rotation.set(0, -i * 1.05, -0.35);
      }
    }
  },
  'hand pump'(g) {
    cyl(g, 1.1, 1.1, 0.15, 0xa8a39a, 0, 0.08, 0, 14);
    cyl(g, 0.2, 0.2, 1.8, 0x2f6fb0, 0, 1, 0, 8);
    box(g, 1.5, 0.1, 0.12, 0x2f6fb0, 0.6, 2, 0).rotation.z = 0.35;
    box(g, 0.12, 0.12, 0.6, 0x2f6fb0, 0, 1.4, 0.4);
    cyl(g, 0.28, 0.2, 0.4, 0xd9483b, 0, 0.35, 0.75, 10);
  },
  'giant kite'(g) {
    cyl(g, 0.07, 0.07, 3, 0x7a5230, 0, 1.5, 0, 6);
    const kite = box(g, 1.7, 1.7, 0.08, 0xc2387a, 0, 3.7, 0);
    kite.rotation.z = Math.PI / 4;
    box(g, 0.8, 0.8, 0.1, 0xf2c230, 0, 3.7, 0).rotation.z = Math.PI / 4;
    for (let i = 0; i < 3; i++) box(g, 0.35, 0.18, 0.06, 0x3b8ed9, 0.2 * (i % 2 ? 1 : -1), 2.2 - i * 0.4, 0.1);
  },
  'phone booth'(g) {
    box(g, 1.3, 2.8, 1.3, 0xf2c230, 0, 1.4, 0);
    box(g, 0.9, 1.6, 0.1, 0x9ccbdc, 0, 1.5, 0.65);
    box(g, 1.5, 0.45, 1.5, 0x26262b, 0, 2.95, 0);
  },
  'cinema poster'(g) {
    for (const x of [-1, 1]) cyl(g, 0.08, 0.08, 4, 0x666666, x, 2, 0, 6);
    box(g, 2.8, 2.6, 0.15, 0x7a1f3d, 0, 3, 0);
    ball(g, 0.5, 0xb57a50, -0.5, 3.2, 0.1).scale.z = 0.2;
    ball(g, 0.4, 0xa86d45, 0.5, 3, 0.1).scale.z = 0.2;
    box(g, 2.4, 0.4, 0.05, 0xf4c542, 0, 2.1, 0.1);
  },
  'school bus'(g) {
    box(g, 2.9, 1.5, 1.5, 0xf4b81f, 0, 1.25, 0);
    box(g, 2.5, 0.5, 1.55, 0x2f3b55, 0, 1.55, 0);
    for (const x of [-0.9, 0.9]) cyl(g, 0.38, 0.38, 1.6, 0x1a1a1a, x, 0.38, 0).rotation.x = Math.PI / 2;
  },
  'cricket pitch'(g) {
    box(g, 2.8, 0.06, 2.6, 0x6fa650, 0, 0.05, 0);
    for (const x of [-0.2, 0, 0.2]) cyl(g, 0.05, 0.05, 1.3, 0xf3ede2, x, 0.7, -0.6, 6);
    box(g, 0.28, 1, 0.1, 0xd9b06a, 0.7, 0.6, -0.5).rotation.z = -0.3;
    ball(g, 0.14, 0xb02a2a, -0.6, 0.2, 0.5);
  },
};

const PLACES = {
  pg(g) {
    box(g, 11, 6.5, 5, 0xffa3bd, 0, 3.25, -0.6);
    windows(g, { z: -3.12, turn: Math.PI, width: 10, from: 2, to: 6, seed: 2 });
    box(g, 11.4, 0.14, 0.14, neon(0x22e6ff), 0, 6.8, 2.2);
    box(g, 11.5, 0.3, 5.6, 0x8c4f45, 0, 6.6, -0.6);
    for (const x of [-3.8, -1.3, 1.3, 3.8]) for (const y of [2.1, 5]) box(g, 1.3, 1.3, 0.1, 0x4a5a6a, x, y, 1.95);
    box(g, 1.4, 2.4, 0.15, 0x5a3322, 0, 1.2, 2);
    return ['PG HOUSE', 7.6, 11, 5, 0, 6.6];
  },
  park(g) {
    box(g, 12, 0.08, 8, 0x86b95a, 0, 0.04, 0);
    for (const [x, z] of [[-4.5, -2.5], [4.5, -2.5], [0, -3]]) {
      cyl(g, 0.25, 0.35, 1.8, 0x7a5230, x, 0.9, z, 7);
      ball(g, 1.5, 0x4c8f42, x, 2.7, z);
    }
    for (const x of [-2.4, 2.4]) box(g, 2, 0.15, 0.6, 0x8a5a35, x, 0.6, 0.3);
    return ['GANDHI PARK', 5.4, 12, 4, -2.4];
  },
  office(g) {
    box(g, 11, 20, 5, 0x8fc7e8, 0, 10, -0.6);
    windows(g, { z: 1.92, width: 10, from: 3, to: 20, seed: 1 });
    windows(g, { z: -3.12, turn: Math.PI, width: 10, from: 3, to: 20, seed: 4 });
    windows(g, { x: 5.52, z: -0.6, turn: Math.PI / 2, width: 4.6, from: 3, to: 20, seed: 2 });
    windows(g, { x: -5.52, z: -0.6, turn: -Math.PI / 2, width: 4.6, from: 3, to: 20, seed: 3 });
    box(g, 11.4, 0.4, 5.4, 0xffffff, 0, 20.2, -0.6);
    for (const x of [-5.4, 5.4]) box(g, 0.16, 19, 0.16, neon(0xff2e88), x, 10, 2);
    return ['TECH OFFICE', 5, 11, 5, 0, 20];
  },
  station(g) {
    box(g, 13, 4, 4, 0xff9d7a, 0, 2, -1);
    box(g, 13.6, 0.3, 6.4, 0xf0e2c8, 0, 4.1, 0);
    for (const x of [-6, -2, 2, 6]) cyl(g, 0.18, 0.18, 4, 0xf0e2c8, x, 2, 2.6, 8);
    box(g, 3, 2.4, 3, 0xff9d7a, 0, 5.3, -1);
    return ['RAILWAY STATION', 5.2, 13, 6, 0, 4.2];
  },
  garden(g) {
    box(g, 12, 0.08, 8, 0x86b95a, 0, 0.04, 0);
    const petals = [0xe8743b, 0xf2c230, 0xc2387a, 0xffffff];
    for (let i = 0; i < 40; i++) ball(g, 0.25, petals[i % 4], -5.2 + (i % 10) * 1.15, 0.35, -3 + Math.floor(i / 10) * 0.9);
    return ['FLOWER GARDEN', 3.4, 12, 5, -1.5];
  },
  lake(g) {
    cyl(g, 5.4, 5.4, 0.1, 0xd9cda8, 0, 0.05, 0, 28);
    cyl(g, 4.8, 4.8, 0.12, 0x4fa6cf, 0, 0.07, 0, 28);
    box(g, 2, 0.4, 0.9, 0x9c5a35, 1, 0.35, -1).rotation.y = 0.5;
    for (const [x, z] of [[-2, 1], [-1.4, 1.6]]) ball(g, 0.25, 0xffffff, x, 0.3, z);
    return ['SURSAGAR LAKE', 3.4, 9.6, 6.4];
  },
};

function cart(color, goods) {
  const g = new THREE.Group();
  box(g, 2.6, 0.9, 1.1, 0x9c6b3f, 0, 0.65, 0);
  for (const x of [-0.9, 0.9]) cyl(g, 0.32, 0.32, 1.2, 0x26262b, x, 0.32, 0).rotation.x = Math.PI / 2;
  for (const x of [-1.2, 1.2]) cyl(g, 0.05, 0.05, 2.2, 0x555555, x, 2, -0.45, 6);
  box(g, 3.2, 0.1, 2, color, 0, 3.1, 0).rotation.x = 0.12;
  goods.forEach((c, i) => ball(g, 0.19, c, -1 + (i % 6) * 0.4, 1.25, i < 6 ? -0.2 : 0.2));
  return g;
}

function autoRickshaw() {
  const g = new THREE.Group();
  box(g, 2.4, 0.9, 1.4, 0x3f9a4a, 0, 0.8, 0);
  box(g, 1.7, 0.9, 1.35, 0x26262b, -0.2, 1.6, 0);
  box(g, 2, 0.2, 1.5, 0xf2c230, -0.2, 2.15, 0);
  for (const [x, z] of [[1, 0], [-0.8, 0.65], [-0.8, -0.65]]) cyl(g, 0.35, 0.35, 0.2, 0x1a1a1a, x, 0.35, z).rotation.x = Math.PI / 2;
  return g;
}

function cow() {
  const g = new THREE.Group();
  box(g, 1.9, 1, 0.9, 0xf3ede2, 0, 1.3, 0);
  box(g, 0.6, 0.6, 0.55, 0xf3ede2, 1.2, 1.8, 0);
  box(g, 0.25, 0.3, 0.5, 0xd9a890, 1.55, 1.65, 0);
  box(g, 0.7, 0.6, 0.94, 0x7a4f35, -0.3, 1.45, 0);
  for (const [x, z] of [[-0.7, -0.3], [-0.7, 0.3], [0.7, -0.3], [0.7, 0.3]]) box(g, 0.22, 0.85, 0.22, 0xe6dccb, x, 0.42, z);
  for (const z of [-0.2, 0.2]) cyl(g, 0.02, 0.07, 0.35, 0x555048, 1.2, 2.25, z, 5);
  return g;
}

function palm(parent, x, z, h) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = x * 1.7 + z;
  const trunk = cyl(g, 0.13, 0.24, h, 0xa98467, 0, h / 2, 0, 6);
  trunk.rotation.z = 0.05;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const inner = box(g, 1.3, 0.07, 0.5, 0x2f9e62, Math.cos(a) * 0.6, h + 0.12, Math.sin(a) * 0.6);
    inner.rotation.set(0, -a, 0.12);
    const outer = box(g, 1.4, 0.06, 0.34, 0x27875a, Math.cos(a) * 1.7, h - 0.18, Math.sin(a) * 1.7);
    outer.rotation.set(0, -a, -0.5);
  }
  parent.add(g);
}

function scooter(color) {
  const g = new THREE.Group();
  box(g, 0.5, 0.55, 1.1, color, 0, 0.75, -0.45);
  box(g, 0.46, 0.14, 0.95, 0x2a1b2e, 0, 1.08, -0.4);
  box(g, 0.45, 0.1, 0.7, color, 0, 0.42, 0.35);
  box(g, 0.55, 0.95, 0.14, color, 0, 0.9, 0.75).rotation.x = -0.2;
  box(g, 0.95, 0.09, 0.09, 0x222222, 0, 1.5, 0.62);
  ball(g, 0.15, neon(0xfff2b0), 0, 1.3, 0.8);
  for (const z of [-0.65, 0.95]) cyl(g, 0.32, 0.32, 0.16, 0x1a1a1a, 0, 0.32, z).rotation.z = Math.PI / 2;
  return g;
}

function convertible(color) {
  const g = new THREE.Group();
  box(g, 2, 0.6, 4.4, color, 0, 0.7, 0);
  box(g, 1.7, 0.1, 1.7, 0xffffff, 0, 0.98, -0.35);
  box(g, 1.7, 0.6, 0.2, 0xffffff, 0, 1.2, -1.15);
  box(g, 1.8, 0.55, 0.06, 0xa8e6f5, 0, 1.28, 0.65).rotation.x = -0.4;
  box(g, 2.06, 0.1, 4.46, 0xffffff, 0, 0.55, 0);
  for (const x of [-0.7, 0.7]) {
    box(g, 0.35, 0.2, 0.06, neon(0xfff2b0), x, 0.8, 2.22);
    box(g, 0.35, 0.16, 0.06, neon(0xff3050), x, 0.8, -2.22);
    for (const z of [-1.4, 1.4]) cyl(g, 0.42, 0.42, 0.3, 0x1a1a1a, x * 1.35, 0.42, z).rotation.z = Math.PI / 2;
  }
  return g;
}

// Vehicles face +z. The auto-rickshaw is modelled along x, so it is turned inside a holder.
function auto() {
  const holder = new THREE.Group();
  const g = autoRickshaw();
  g.rotation.y = -Math.PI / 2;
  holder.add(g);
  return holder;
}

// Merges every still mesh into three, so weak laptops draw a few objects instead of thousands.
function bake(scene, moving) {
  scene.updateMatrixWorld(true);
  const groups = { solid: [], flat: [], glow: [] };
  const visit = (node) => {
    if (moving.has(node)) return;
    if (node.isMesh && node.material.isMeshStandardMaterial) groups[node.castShadow ? 'solid' : 'flat'].push(node);
    else if (node.isMesh && node.material.userData.glow) groups.glow.push(node);
    node.children.forEach(visit);
  };
  visit(scene);
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  for (const [kind, meshes] of Object.entries(groups)) {
    if (!meshes.length) continue;
    const position = [];
    const normal = [];
    const color = [];
    for (const mesh of meshes) {
      const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      geometry.applyMatrix4(mesh.matrixWorld);
      const count = geometry.attributes.position.count;
      for (const v of geometry.attributes.position.array) position.push(v);
      for (const v of geometry.attributes.normal.array) normal.push(v);
      for (let i = 0; i < count; i++) color.push(...mesh.material.color.toArray());
      geometry.dispose();
      mesh.removeFromParent();
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    merged.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    add(scene, merged, kind === 'glow' ? glow : mat(0xffffff, { vertexColors: true })).castShadow = kind === 'solid';
  }
  return glow;
}

const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function createStreet(canvas, { onNear, onInteract, onRide, onLoad = () => {}, onQuality = () => {} }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xffffff, 45, 190);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
  const hemi = new THREE.HemisphereLight(0xffe3f0, 0xb58aa8, 1.5);
  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, far: 120 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  scene.add(hemi, sun, sun.target);

  // Sky dome, from horizon colour up to zenith colour.
  const skyColors = { top: { value: new THREE.Color() }, low: { value: new THREE.Color() } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyColors,
    vertexShader: 'varying float h; void main() { h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 low; varying float h; void main() { gl_FragColor = vec4(mix(low, top, smoothstep(0.0, 0.55, h)), 1.0); \n#include <colorspace_fragment>\n }',
  }));
  scene.add(dome);

  // The big sun sits over the sea, behind the beach.
  const sunCanvas = document.createElement('canvas');
  sunCanvas.width = sunCanvas.height = 256;
  const sc = sunCanvas.getContext('2d');
  const gradient = sc.createLinearGradient(0, 20, 0, 236);
  gradient.addColorStop(0, '#fff0a0');
  gradient.addColorStop(0.5, '#ff9a5a');
  gradient.addColorStop(1, '#ff3d8b');
  sc.fillStyle = gradient;
  sc.beginPath();
  sc.arc(128, 128, 108, 0, 7);
  sc.fill();
  const sunTexture = new THREE.CanvasTexture(sunCanvas);
  sunTexture.colorSpace = THREE.SRGBColorSpace;
  const bigSun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTexture, fog: false, transparent: true, depthWrite: false }));
  bigSun.scale.setScalar(90);
  scene.add(bigSun);

  // Everything in here disappears once its finished version has loaded.
  const draft = new THREE.Group();
  scene.add(draft);

  const ground = add(scene, new THREE.PlaneGeometry(500, 500), 0xd9c3c4);
  ground.rotation.x = -Math.PI / 2;
  for (const z of ROADS_Z) {
    box(draft, 130, 0.04, 6, 0x4a4658, 0, 0.02, z).castShadow = false;
    for (let x = -62; x < 62; x += 4) box(draft, 1.6, 0.02, 0.16, 0xffe08a, x, 0.07, z).castShadow = false;
    for (const side of [-3.15, 3.15]) box(draft, 130, 0.1, 0.25, 0xf6ecec, 0, 0.04, z + side).castShadow = false;
  }
  for (const x of ROADS_X) box(draft, 3.6, 0.05, 75, 0x565166, x, 0.02, -0.5).castShadow = false;

  // Beach and sea.
  box(draft, 260, 0.06, 15, 0xffe2b0, 0, 0.03, 47.5).castShadow = false;
  const sea = add(scene, new THREE.PlaneGeometry(700, 330), new THREE.MeshStandardMaterial({ color: 0x2aa9c4, roughness: 0.25, metalness: 0.35 }), 0, 0.08, 219);
  sea.rotation.x = -Math.PI / 2;
  sea.castShadow = false;
  const foam = box(scene, 500, 0.05, 0.7, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }), 0, 0.1, 54);
  foam.castShadow = false;

  const solids = [];
  // top: how high the obstacle reaches for the camera. 0 lets the camera pass.
  const solid = (x, z, w, d, top = 0) => solids.push({ x, z, w: w / 2 + 0.5, d: d / 2 + 0.5, top });
  const targets = [];
  const tags = [];

  for (let i = 0; i < 9; i++) {
    const x = -44 + i * 11;
    const z = 46 + (i % 3);
    cyl(scene, 0.06, 0.06, 2.6, 0xffffff, x, 1.3, z, 6);
    cyl(scene, 0.1, 1.7, 0.7, [0xff2e88, 0x22b8d8, 0xffd23f][i % 3], x, 2.7, z, 10);
    box(scene, 0.8, 0.25, 2, [0x22b8d8, 0xffd23f, 0xff2e88][i % 3], x + 1.5, 0.35, z);
  }

  SHOP_PLOTS.forEach(({ shop, x, z }, i) => {
    const g = buildShop(shop, i);
    g.position.set(x - 1, 0, z);
    const finished = shop.name === FINISHED_SHOP;
    (finished ? draft : scene).add(g);
    solid(x - 1, z + 0.3, 8, 5.6, finished ? 14.6 : g.userData.top);

    const mark = new THREE.Group();
    LANDMARKS[shop.landmark](mark);
    mark.position.set(x + 4.7, 0, z + 0.4);
    (finished ? draft : scene).add(mark);
    solid(x + 4.7, z + 0.4, 2.2, 2.2);
    const tag = label(shop.landmark, { bg: 'rgba(26,15,51,.85)', font: '600 50px system-ui, sans-serif', height: 90 }, 2.8);
    tag.position.set(x + 4.7, 0.8, z + 2.2);
    scene.add(tag);
    tags.push(tag);
    const icon = label(NEEDS[shop.need].icon, { width: 128, height: 128, bg: '#1a0f33', glow: SHOP_COLORS[shop.need][1], font: '70px system-ui, sans-serif' }, 1.3);
    icon.position.set(x - 4.6, 4.9, z + 2.6);
    scene.add(icon);
    tags.push(icon);
    targets.push({ type: 'shop', id: shop.id, x: x - 1, z: z + 4, badgeAt: [x - 1, 5.4, z + 2.8] });
  });

  for (const { kind, x, z } of MAP.places) {
    const g = new THREE.Group();
    const [title, height, w, d, dz = 0, top = 0] = PLACES[kind](g);
    g.position.set(x, 0, z);
    const holder = kind === 'pg' ? draft : scene;
    holder.add(g);
    solid(x, z + dz, w, d, kind === 'pg' ? 15.3 : top);
    const board = label(title, { bg: '#1a0f33', glow: '#ff2e88', height: 90, font: 'bold 52px system-ui, sans-serif' }, 5.5);
    board.position.set(x, height, z + 2.7);
    holder.add(board);
  }

  // Every local except the PG owner, office friend and auto driver has a stall beside them.
  const stalls = {
    chai: [0xff5a5a, [0xc98d5b, 0xc98d5b, 0xc98d5b, 0xb8b8bd]],
    flower: [0xff2e88, [0xe8743b, 0xf2c230, 0xffffff, 0xc2387a, 0xe8743b, 0xf2c230, 0xffffff, 0xc2387a]],
    juice: [0xff9a3d, [0xf08a24, 0xf08a24, 0xd8392b, 0xf2c230, 0x7fbf4d, 0xf08a24, 0xd8392b]],
  };
  for (const [id, [color, goods]] of Object.entries(stalls)) {
    const g = cart(color, goods);
    const [x, z] = LOCAL_SPOTS[id];
    g.position.set(x + 2.7, 0, z - 0.6);
    scene.add(g);
    solid(x + 2.7, z - 0.6, 2.6, 1.1);
  }

  // Extra street vendors that make the lanes feel busy.
  [[-36, 21.8, 0x22b8d8], [4, 3.8, 0x35c27a], [44, 21.8, 0xffd23f], [-20, -14.2, 0xff8a3d], [12, -14.2, 0xa45cff], [-44, 3.8, 0xff2e88], [-12, 43, 0xffd23f], [20, 43, 0x22b8d8]].forEach(([x, z, color], i) => {
    const g = cart(color, Array.from({ length: 12 }, (_, k) => [0xd8392b, 0xf2c230, 0x7fbf4d, 0xe87fb0][(k + i) % 4]));
    g.position.set(x, 0, z);
    scene.add(g);
    solid(x, z, 2.6, 1.1);
    const seller = person({ shirt: color, hair: i % 2 ? 0x20160f : 0x6b625c });
    seller.position.set(x, 0, z - 1.3);
    scene.add(seller);
  });

  const locals = {};
  const looks = {
    aunty: { shirt: 0xc2387a, trousers: 0xc2387a, bun: true, skin: 0xa86d45 },
    chai: { shirt: 0xf4efe4, trousers: 0xe6dccb, hair: 0x8a8580 },
    friend: { shirt: 0x2d9c8f, bag: 0xe8743b },
    auto: { shirt: 0xb39a62, trousers: 0xb39a62, hair: 0x4a4440 },
    flower: { shirt: 0x7a4fb0, trousers: 0x7a4fb0, bun: true },
    juice: { shirt: 0xf08a24, trousers: 0x37506a },
  };
  for (const [id, [x, z]] of Object.entries(LOCAL_SPOTS)) {
    const g = person(looks[id]);
    g.position.set(x, 0, z);
    scene.add(g);
    const name = label(LOCALS[id].name, { bg: '#1a0f33', glow: '#ffd23f', height: 100 }, 2.4);
    name.position.set(x, 3.6, z);
    scene.add(name);
    tags.push(name);
    const mood = label('💧', { width: 128, height: 128, font: '90px system-ui, sans-serif' }, 0.9);
    mood.position.set(x + 0.7, 3, z + 0.3);
    mood.visible = false;
    scene.add(mood);
    locals[id] = { g, mood };
    solid(x, z, 0.8, 0.8);
    targets.push({ type: 'local', id, x, z });
  }

  // Skyline around the other three sides.
  const tower = (x, z, i, turn) => {
    const h = 14 + ((i * 11) % 7) * 4.5;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    box(g, 7.4, h, 6, PASTEL[(i * 5) % 6], 0, h / 2, 0);
    box(g, 5, 2, 4, 0xffffff, 0, h + 1, 0);
    windows(g, { z: 3.02, width: 6.8, from: 2.2, to: h, seed: i });
    box(g, 7.5, 0.18, 0.18, neon(NEON[i % 5]), 0, h, 3);
    if (i % 2) box(g, 0.16, h * 0.8, 0.12, neon(NEON[(i + 3) % 5]), 3.5, h * 0.55, 3.05);
    scene.add(g);
  };
  for (let i = 0; i < 16; i++) tower(-60 + i * 8, -39, i, 0);
  for (let i = 0; i < 9; i++) {
    tower(-57, -30 + i * 8, i + 2, Math.PI / 2);
    tower(57, -30 + i * 8, i + 5, -Math.PI / 2);
  }

  // Palms on the sea side of every road, lamps on the shop side.
  const lampSpots = [];
  const palmSpots = [];
  for (const road of ROADS_Z) {
    for (let x = -48; x <= 48; x += 6) {
      if (ROADS_X.some((r) => Math.abs(r - x) < 2.8)) continue;
      palmSpots.push([x, road + 4.1, 5 + ((x + 48) % 5) * 0.4]);
      palm(draft, ...palmSpots.at(-1));
      solid(x, road + 4.1, 0, 0, 5);
    }
    for (const r of ROADS_X) {
      const x = r + 2.7;
      const z = road - 3.7;
      cyl(scene, 0.07, 0.1, 4.6, 0x4a4658, x, 2.3, z, 6);
      box(scene, 0.12, 0.1, 1.5, 0x4a4658, x, 4.6, z + 0.6);
      box(scene, 0.35, 0.12, 0.7, neon(0xffd9a0), x, 4.5, z + 1.1);
      lampSpots.push([x, z + 1.1]);
      solid(x, z, 0, 0);
    }
  }
  const poolCanvas = document.createElement('canvas');
  poolCanvas.width = poolCanvas.height = 64;
  const pc = poolCanvas.getContext('2d');
  const fade = pc.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgba(255,205,140,.75)');
  fade.addColorStop(1, 'rgba(255,120,180,0)');
  pc.fillStyle = fade;
  pc.fillRect(0, 0, 64, 64);
  const poolMaterial = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(poolCanvas), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2), poolMaterial, lampSpots.length);
  lampSpots.forEach(([x, z], i) => pools.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0.12, z)));
  scene.add(pools);

  // Festival bunting across the lanes keeps it an Indian street.
  for (const z of [14.5, -21.5]) {
    for (let i = 0; i < 80; i++) {
      const x = -48 + i * 1.2;
      const flag = add(scene, new THREE.ConeGeometry(0.28, 0.6, 3), NEON[i % 5], x, 7.2 - Math.sin((((x + 48) % 16) / 16) * Math.PI) * 0.9, z);
      flag.rotation.x = Math.PI;
      flag.castShadow = false;
    }
  }

  const traffic = ROADS_Z.map((z, i) => {
    const g = i % 2 ? auto() : convertible([0x22b8d8, 0, 0xffd23f, 0][i]);
    bake(g, new Set());
    const side = i % 2 ? -1 : 1;
    g.rotation.y = (side * Math.PI) / 2;
    scene.add(g);
    return { g, z: z + side * 1.5, speed: side * (6 + i), x: -40 + i * 27 };
  });
  const gai = cow();
  gai.position.set(-47, 0, 19);
  gai.rotation.y = 0.5;
  scene.add(gai);
  solid(-47, 19, 2.2, 1.6);

  const walkers = [[0x6a7fd0, 20.6, 1.6], [0xd0a03a, 2.8, -1.3], [0xff2e88, 41, 1.1], [0x4c9a6a, 33, -1.7], [0xc95f5f, 15, -1.2], [0x22b8d8, -15, 1.5], [0xe0a0b8, -20.8, -1.4], [0xffd23f, 50, 1.8]].map(([shirt, z, speed], i) => {
    const g = person({ shirt });
    g.position.set(-44 + ((i * 29) % 88), 0, z);
    g.rotation.y = speed > 0 ? Math.PI / 2 : -Math.PI / 2;
    scene.add(g);
    return { g, speed };
  });

  const player = person({ shirt: 0xff7ab0, trousers: 0xf4efe4, bag: 0x22b8d8 });
  scene.add(player);

  const vehicles = [
    { name: 'scooter', g: scooter(0xff2e88), home: [3.2, 34.4, Math.PI / 2], top: 19, seat: 0.4 },
    { name: 'convertible', g: convertible(0xff2e88), home: [11, 38, -Math.PI / 2], top: 27, seat: 0.05, long: 1.8 },
    { name: 'auto', g: auto(), home: [LOCAL_SPOTS.auto[0] + 3, LOCAL_SPOTS.auto[1], Math.PI / 2], top: 16, seat: 0.1, long: 1 },
    { name: 'scooter', g: scooter(0x22e6ff), home: [LOCAL_SPOTS.chai[0] - 3, LOCAL_SPOTS.chai[1] + 0.5, Math.PI / 2], top: 19, seat: 0.4 },
    { name: 'scooter', g: scooter(0xffd23f), home: [LOCAL_SPOTS.juice[0] - 3.4, LOCAL_SPOTS.juice[1] + 0.5, -Math.PI / 2], top: 19, seat: 0.4 },
  ];
  for (const v of vehicles) {
    bake(v.g, new Set());
    scene.add(v.g);
  }

  const ring = add(scene, new THREE.RingGeometry(1.1, 1.35, 32), new THREE.MeshBasicMaterial({ color: 0xff2e88, transparent: true, opacity: 0.9 }), 0, 0.14, 0);
  ring.rotation.x = -Math.PI / 2;
  ring.castShadow = false;
  ring.visible = false;

  bake(draft, new Set());
  const glow = bake(scene, new Set([draft, ground, sea, foam, player, ...vehicles.map((v) => v.g), ...traffic.map((t) => t.g), ...walkers.map((w) => w.g), ...Object.values(locals).map((l) => l.g)]));

  const badges = {};
  function setBadge(shopId, text) {
    badges[shopId]?.removeFromParent();
    delete badges[shopId];
    if (!text) return;
    const badge = label(text, { width: 256, height: 128, font: '96px system-ui, sans-serif' }, 2.6);
    badge.position.set(...targets.find((t) => t.id === shopId).badgeAt);
    scene.add(badge);
    badges[shopId] = badge;
  }

  // Afternoon, sunset, neon night.
  const palette = (...hex) => hex.map((h) => new THREE.Color(h));
  const TOP = palette(0x4fa8e8, 0x6b3fa8, 0x120a35);
  const LOW = palette(0xffc9c2, 0xff7a7a, 0x7a2a86);
  const SUN = palette(0xffe6c4, 0xff8a5c, 0x8f7dff);
  const mix = (out, list, t) => (t < 0.5 ? out.lerpColors(list[0], list[1], t * 2) : out.lerpColors(list[1], list[2], t * 2 - 1));
  let time = 0.2;
  let wantedTime = 0.2;
  function paintSky() {
    mix(skyColors.top.value, TOP, time);
    mix(skyColors.low.value, LOW, time);
    scene.fog.color.copy(skyColors.low.value);
    mix(sun.color, SUN, time);
    sun.intensity = 2.7 - time * 1.6;
    hemi.intensity = 1.6 - time * 0.55;
    glow.color.setScalar(0.72 + time * 0.55);
    poolMaterial.opacity = Math.max(0, time - 0.3) * 1.3;
    bigSun.position.set(-40, 62 - time * 95, 330);
    if (real) paintReal();
  }

  /* The finished look. */
  const SUN_AT = Math.atan2(26, -14);
  const WARM = palette(0xffdcb0, 0xff9a58, 0x8a7bd8);
  const HAZE = palette(0xd9cdbd, 0xd99a78, 0x2b1a35);
  let real = null;
  let hero = null;
  let seen = null;
  const lights = [];
  function paintReal() {
    mix(sun.color, WARM, time);
    sun.intensity = time < 0.5 ? 4.6 - time * 3 : THREE.MathUtils.lerp(3.1, 0.35, time * 2 - 1);
    hemi.intensity = 0;
    scene.environmentIntensity = 0.75 - time * 0.15;
    mix(scene.fog.color, HAZE, time);
    real.sky.update(time);
    real.M.update(time, performance.now());
    real.signs.forEach((m) => { m.emissiveIntensity = 0.08 + real.M.night.value * 0.42; });
    lights.forEach(({ light, power, day }) => { light.intensity = power * (day + (1 - day) * real.M.night.value); });
  }

  function finish(assets) {
    const has = (kind, ...names) => names.every((n) => kind[n]);
    // Lighting and surfaces come as one set. Without it the simple version stays.
    if (assets.hdr.filter(Boolean).length < 3 || assets.sky.filter(Boolean).length < 3 || Object.values(assets.tex).some((t) => !has(t, 'diff', 'nor', 'arm'))) return;
    const M = makeMaterials(assets);
    const sky = makeSky(renderer, scene, assets, SUN_AT);
    draft.visible = dome.visible = bigSun.visible = foam.visible = false;
    scene.fog.near = 30;
    scene.fog.far = 210;

    const land = new Kit();
    for (const z of ROADS_Z) {
      land.box(M.road, 130, 0.04, 6, 0, 0.02, z);
      for (const side of [-3.15, 3.15]) land.box(M.kerb, 130, 0.2, 0.28, 0, 0.06, z + side);
    }
    for (const x of ROADS_X) land.box(M.road, 3.6, 0.05, 75, x, 0.021, -0.5);
    land.box(M.sand, 260, 0.06, 26, 0, 0.03, 53);
    const surfaces = new THREE.Group();
    land.build(surfaces);
    surfaces.children.forEach((m) => { m.castShadow = false; });
    scene.add(surfaces);
    const uv = ground.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * 500) / 3.4, (uv.getY(i) * 500) / 3.4);
    ground.material = M.path;
    sea.material = M.water;
    sea.position.z = 217.6;

    makePalms(scene, M, palmSpots);
    const pg = PLOTS.find((p) => p.kind === 'pg');
    const shop = SHOP_PLOTS.find((p) => p.shop.name === FINISHED_SHOP);
    const house = buildPG(M, assets);
    house.g.position.set(pg.x, 0, pg.z);
    const store = buildKirana(M, assets, FINISHED_SHOP);
    store.g.position.set(shop.x - 1, 0, shop.z);
    const tank = buildTank(M);
    tank.position.set(shop.x + 4.7, 0, shop.z + 0.4);
    scene.add(house.g, store.g, tank, dressStreet(M, assets));

    const lamp = (color, power, reach, x, y, z, day = 0) => {
      const light = new THREE.PointLight(color, 0, reach, 1.6);
      light.position.set(x, y, z);
      scene.add(light);
      lights.push({ light, power, day });
    };
    lamp(0xffd9a0, 34, 16, pg.x + 0.2, 4.3, pg.z + 5);
    lamp(0xf2f8ff, 42, 13, shop.x - 1, 3.5, shop.z + 0.3, 0.3);
    lamp(0xff9a3a, 20, 17, shop.x - 1, 4.8, shop.z + 5);
    lamp(0xffbe78, 60, 20, 2.7, 4.3, 33.4);

    for (const [x, z] of POLES) solid(x, z, 0, 0, 9);

    if (assets.model.player) {
      hero = makePerson(assets.model.player, { bag: 0x1e5f66 });
      player.clear();
      player.add(hero.g);
    }
    if (assets.model.aunty) {
      const { g, mood } = locals.aunty;
      const body = makePerson(assets.model.aunty);
      g.clear();
      g.add(body.g);
      g.position.y = 0;
      mood.visible = false;
      locals.aunty.body = body;
    }
    for (const v of vehicles.filter((v) => v.name === 'scooter')) {
      const model = buildScooter(M, [0xb01e3c, 0x1f7f86, 0xd29a1c][vehicles.filter((o) => o.name === 'scooter').indexOf(v)]);
      v.g.clear();
      v.g.add(model);
      Object.assign(v, { roll: model.userData.roll, sit: SCOOTER_SEAT, seat: 0 });
    }
    real = { M, sky, signs: [house.sign, store.sign] };
    setQuality(quality);
  }

  // Quality steps. The last one is only reached automatically.
  const LEVELS = ['high', 'medium', 'low', 'lowest'];
  let quality = 'high';
  let effects = null;
  let chosen = false;
  // A level picked by the player stays. Otherwise a slow machine steps down by itself.
  function setQuality(level, byPlayer = false) {
    chosen ||= byPlayer;
    measuredFrom = 0;
    quality = LEVELS.includes(level) ? level : 'high';
    renderer.setPixelRatio(Math.min(devicePixelRatio, { high: 1.5, medium: 1, low: 0.75, lowest: 0.6 }[quality]));
    sun.castShadow = quality !== 'lowest';
    if (real && !effects && quality === 'high') effects = makeEffects(renderer, scene, camera);
    resize();
    onQuality(quality);
  }

  const keys = new Set();
  const moves = { arrowup: [1, 0], w: [1, 0], arrowdown: [-1, 0], s: [-1, 0], arrowleft: [0, -1], a: [0, -1], arrowright: [0, 1], d: [0, 1] };
  let paused = true;
  let touring = true;
  let walkTo = null;
  let near = null;
  let ride = null;
  let rideNear = null;
  let speed = 0;
  let yaw = Math.PI;
  let pitch = 0.3;

  const blocked = (x, z) =>
    Math.abs(x) > BOUNDS.x || z < BOUNDS.minZ || z > BOUNDS.maxZ ||
    solids.some((s) => Math.abs(x - s.x) < s.w && Math.abs(z - s.z) < s.d);

  function toggleRide() {
    if (paused) return;
    if (ride) {
      const { x, z } = ride.g.position;
      const a = ride.g.rotation.y;
      const spots = [Math.PI / 2, -Math.PI / 2, Math.PI, 0].map((side) => [x + Math.sin(a + side) * 2, z + Math.cos(a + side) * 2]);
      const free = spots.find(([sx, sz]) => !blocked(sx, sz)) || [x, z];
      player.position.set(free[0], 0, free[1]);
      player.rotation.z = ride.g.rotation.z = 0;
      ride = null;
    } else if (rideNear) ride = rideNear;
    speed = 0;
    walkTo = null;
    showRide();
  }
  let rideText = null;
  function showRide() {
    const text = ride ? 'Get off (F)' : rideNear ? `Take the ${rideNear.name} (F)` : null;
    if (text !== rideText) onRide((rideText = text));
  }

  const typing = (e) => /INPUT|TEXTAREA|BUTTON|SUMMARY/.test(e.target.tagName);
  addEventListener('keydown', (e) => {
    if (paused || typing(e) || e.ctrlKey || e.metaKey) return;
    const key = e.key.toLowerCase();
    if (key === 'shift') keys.add(key);
    else if (moves[key]) {
      keys.add(key);
      walkTo = null;
      e.preventDefault();
    } else if (key === 'f' && !e.repeat) toggleRide();
    else if ((key === 'e' || key === 'enter') && near && !e.repeat) {
      e.preventDefault();
      onInteract(near);
    }
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());

  // Drag looks around, a short click or tap walks or drives there.
  const ray = new THREE.Raycaster();
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (paused) return;
    document.activeElement?.blur();
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, moved: 0 };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag = { x: e.clientX, y: e.clientY, moved: drag.moved + Math.abs(dx) + Math.abs(dy) };
    if (drag.moved < 8) return;
    yaw -= dx * 0.006;
    pitch = THREE.MathUtils.clamp(pitch + dy * 0.004, 0.08, 1.1);
  });
  canvas.addEventListener('pointerup', (e) => {
    const click = drag && drag.moved < 8;
    drag = null;
    if (!click || paused) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
    const hit = ray.intersectObject(ground)[0];
    if (hit) walkTo = hit.point;
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });

  function parkAll() {
    for (const v of vehicles) {
      v.g.position.set(v.home[0], 0, v.home[1]);
      v.g.rotation.y = v.home[2];
    }
  }
  function resetPlayer() {
    ride = null;
    speed = 0;
    parkAll();
    player.position.set(0, 0, 37);
    player.rotation.z = 0;
    player.rotation.y = yaw = Math.PI;
    pitch = 0.3;
    walkTo = null;
    touring = false;
    showRide();
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    renderer.setSize(w, h, false);
    effects?.composer.setPixelRatio(renderer.getPixelRatio());
    effects?.composer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w < h ? 72 : 60;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  parkAll();
  player.position.set(0, 0, 37);

  function walk(dt) {
    let dx = 0;
    let dz = 0;
    if (walkTo) {
      dx = walkTo.x - player.position.x;
      dz = walkTo.z - player.position.z;
      if (Math.hypot(dx, dz) < 0.25) {
        walkTo = null;
        dx = dz = 0;
      }
    } else {
      for (const k of keys) {
        if (!moves[k]) continue;
        const [forward, right] = moves[k];
        dx += Math.sin(yaw) * forward - Math.cos(yaw) * right;
        dz += Math.cos(yaw) * forward + Math.sin(yaw) * right;
      }
    }
    const length = Math.hypot(dx, dz);
    if (length < 0.001) return player.userData.walk(0, 0);
    const running = keys.has('shift') || length > 14;
    const step = ((running ? RUN : SPEED) * dt) / length;
    const { x, z } = player.position;
    const movedX = Math.abs(dx) > 0.01 && !blocked(x + dx * step, z);
    if (movedX) player.position.x += dx * step;
    const movedZ = Math.abs(dz) > 0.01 && !blocked(player.position.x, z + dz * step);
    if (movedZ) player.position.z += dz * step;
    if (!movedX && !movedZ) walkTo = null;
    const facing = Math.atan2(dx, dz);
    player.rotation.y += turnTo(player.rotation.y, facing) * Math.min(1, dt * 12);
    // The camera swings behind the player, but not while walking straight at it.
    if (!drag) yaw += Math.sin(turnTo(yaw, facing)) * dt * 1.5;
    phase += dt * (running ? 15 : 10);
    player.userData.walk(phase, running ? 0.95 : 0.65);
  }

  function drive(dt) {
    let gas = 0;
    let steer = 0;
    for (const k of keys) {
      if (!moves[k]) continue;
      gas += moves[k][0];
      steer -= moves[k][1];
    }
    const g = ride.g;
    if (walkTo) {
      const dx = walkTo.x - g.position.x;
      const dz = walkTo.z - g.position.z;
      const off = turnTo(g.rotation.y, Math.atan2(dx, dz));
      if (Math.hypot(dx, dz) < 2.5) walkTo = null;
      else {
        steer = THREE.MathUtils.clamp(off * 2, -1, 1);
        gas = speed < (Math.abs(off) > 0.6 ? 5 : 12) ? 1 : 0;
      }
    }
    if (gas) speed += gas * (gas * speed < 0 ? 34 : 13) * dt;
    else speed -= Math.sign(speed) * Math.min(Math.abs(speed), 9 * dt);
    speed = THREE.MathUtils.clamp(speed, -6, ride.top);
    g.rotation.y += steer * THREE.MathUtils.clamp(speed / 6, -1, 1) * (2.3 - Math.abs(speed) * 0.035) * dt;
    const sin = Math.sin(g.rotation.y);
    const cos = Math.cos(g.rotation.y);
    const nx = g.position.x + sin * speed * dt;
    const nz = g.position.z + cos * speed * dt;
    const nose = (ride.long || 0.8) * Math.sign(speed);
    if (blocked(nx + sin * nose, nz + cos * nose) || blocked(nx, nz)) {
      speed *= -0.3;
      walkTo = null;
    } else g.position.set(nx, 0, nz);
    g.rotation.z = ride.long ? 0 : -steer * Math.min(1, Math.abs(speed) / 12) * 0.25;
    player.position.set(g.position.x, ride.seat, g.position.z);
    player.rotation.y = g.rotation.y;
    player.rotation.z = g.rotation.z;
    turning = steer;
    ride.roll?.(speed * dt, steer);
    if (!drag) yaw += turnTo(yaw, g.rotation.y) * Math.min(1, dt * 2.6);
  }

  const look = new THREE.Vector3();
  const goal = new THREE.Vector3();
  let last = performance.now();
  let phase = 0;
  let turning = 0;
  let view = 60;
  let boom = 7;
  let close = 0;
  const face = new THREE.Vector3();
  const lens = new THREE.Vector3();
  const TOY_SEAT = { hips: [1.2, -0.35], feet: [0.2, 0.7, 0.4], hands: [0.3, 1.5, 0.35] };
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const beam = new THREE.Vector3();

  // On slow machines give up effects first, then resolution, then shadows.
  let frames = 0;
  let measuredFrom = last;
  function checkSpeed(now, gap) {
    // A long gap means a hidden tab or a one-off stall, not a slow machine.
    if (gap > 500 || !measuredFrom) {
      frames = 0;
      measuredFrom = now;
      return;
    }
    frames++;
    const passed = now - measuredFrom;
    if (chosen || passed < 2500) return;
    const fps = (frames * 1000) / passed;
    if (fps < 28 && quality !== 'lowest') setQuality(LEVELS[LEVELS.indexOf(quality) + 1]);
    frames = 0;
    measuredFrom = now;
  }

  renderer.setAnimationLoop((now) => {
    const gap = now - last;
    const dt = Math.min(gap / 1000, 0.05);
    last = now;
    if (real) checkSpeed(now, gap);
    if (!paused) (ride ? drive : walk)(dt);
    else player.userData.walk(0, 0);
    if (hero) {
      // The legs follow the distance really covered, so walking into a wall stops them.
      const moved = seen && !ride ? Math.hypot(player.position.x - seen.x, player.position.z - seen.z) / Math.max(dt, 0.001) : 0;
      seen = { x: player.position.x, z: player.position.z };
      hero.pose(dt, { speed: moved > 20 ? 0 : moved, sit: ride && (ride.sit || TOY_SEAT), steer: ride ? turning : 0 });
    }

    let best = null;
    let bestDistance = ride ? REACH + 2 : REACH;
    for (const t of targets) {
      const d = Math.hypot(t.x - player.position.x, t.z - player.position.z);
      if (d < bestDistance) {
        best = t;
        bestDistance = d;
      }
    }
    if (best !== near) {
      near = best;
      ring.visible = Boolean(best);
      if (best) ring.position.set(best.x, 0.14, best.z);
      onNear(near);
    }
    rideNear = ride ? null : vehicles.find((v) => v.g.position.distanceTo(player.position) < 2.8 + (v.long || 0) * 0.4) || null;
    showRide();

    for (const [id, { g, mood, body }] of Object.entries(locals)) {
      const px = player.position.x - g.position.x;
      const pz = player.position.z - g.position.z;
      const facing = Math.hypot(px, pz) < 8 ? Math.atan2(px, pz) : 0;
      if (body) {
        g.rotation.y += turnTo(g.rotation.y, facing) * Math.min(1, dt * 4);
        body.pose(dt);
        continue;
      }
      g.rotation.y = facing;
      g.position.y = Math.abs(Math.sin(now / 600 + id.length)) * 0.05;
      if (mood.visible) mood.position.y = 3 + Math.sin(now / 200) * 0.12;
    }
    for (const { g, speed: pace } of walkers) {
      g.position.x += pace * dt;
      if (Math.abs(g.position.x) > 52) g.position.x = -Math.sign(pace) * 52;
      g.userData.walk(now / 180, 0.5);
    }
    for (const t of traffic) {
      // Traffic waits for the player instead of driving through them.
      const gap = (player.position.x - t.x) * Math.sign(t.speed);
      if (!(gap > 0 && gap < 7 && Math.abs(player.position.z - t.z) < 2)) t.x += t.speed * dt;
      if (Math.abs(t.x) > 62) t.x = -Math.sign(t.speed) * 62;
      t.g.position.set(t.x, 0, t.z);
    }
    foam.position.z = 54 + Math.sin(now / 1400) * 0.7;

    time += (wantedTime - time) * Math.min(1, dt * 1.5);
    paintSky();
    // The shadow picture moves in whole pixels, so edges do not crawl while walking.
    beam.set(-14, 26 - time * 14, 26);
    up.copy(beam).normalize();
    right.set(0, 1, 0).cross(up).normalize();
    const tall = goal.copy(up).cross(right);
    const pixel = 76 / 2048;
    const a1 = player.position.dot(right);
    const a2 = player.position.dot(tall);
    sun.target.position.copy(player.position).addScaledVector(right, Math.round(a1 / pixel) * pixel - a1).addScaledVector(tall, Math.round(a2 / pixel) * pixel - a2);
    sun.position.copy(sun.target.position).addScaledVector(beam, 1.4);

    if (touring) {
      // Slow flight along the beach behind the title card.
      const a = calm.matches ? 0 : now / 9000;
      camera.position.set(Math.sin(a) * 34, 13, 62);
      camera.lookAt(Math.sin(a) * 18, 9, 0);
    } else {
      const reach = ride ? 9.5 : 7;
      const shoulder = hero && !ride ? 0.55 : 0;
      goal.set(player.position.x - Math.cos(yaw) * shoulder, 2.55, player.position.z + Math.sin(yaw) * shoulder);
      const flat = Math.cos(pitch);
      let distance = 1.2;
      for (let d = distance; d <= reach; d += 0.35) {
        const cx = goal.x - Math.sin(yaw) * flat * d;
        const cz = goal.z - Math.cos(yaw) * flat * d;
        const cy = goal.y + Math.sin(pitch) * d;
        if (Math.abs(cx) > 52.5 || cz < -34.5 || solids.some((s) => cy < s.top && Math.abs(cx - s.x) < s.w && Math.abs(cz - s.z) < s.d)) break;
        distance = d;
      }
      boom = distance = distance < boom ? distance : boom + (distance - boom) * Math.min(1, dt * 4);
      camera.position.set(goal.x - Math.sin(yaw) * flat * distance, goal.y + Math.sin(pitch) * distance, goal.z - Math.cos(yaw) * flat * distance);
      look.set(goal.x + Math.sin(yaw) * 4, goal.y + 0.5, goal.z + Math.cos(yaw) * 4);
      // While talking, the camera moves in on the local's face, which sits above the chat panel.
      const speaker = paused && near?.type === 'local' && locals[near.id].body ? near : null;
      if (speaker) {
        const angle = Math.atan2(player.position.x - speaker.x, player.position.z - speaker.z);
        face.set(speaker.x, 1.75, speaker.z);
        lens.set(speaker.x + Math.sin(angle + 0.25) * 3.1, 2.55, speaker.z + Math.cos(angle + 0.25) * 3.1);
      }
      close = calm.matches ? Number(Boolean(speaker)) : THREE.MathUtils.clamp(close + (speaker ? dt : -dt) * 2.5, 0, 1);
      const eased = close * close * (3 - 2 * close);
      camera.position.lerp(lens, eased);
      look.lerp(face, eased);
      player.visible = close < 0.35;
      camera.lookAt(look);
    }
    dome.position.copy(camera.position);
    real?.sky.dome.position.copy(camera.position);
    // Far labels are too small to read, so they are not drawn.
    for (const tag of tags) tag.visible = tag.position.distanceToSquared(camera.position) < 1600;
    const wide = (camera.aspect < 1 ? 72 : 60) + (ride && !calm.matches ? Math.min(9, Math.abs(speed) * 0.45) : 0);
    if (Math.abs(wide - view) > 0.05) {
      view += (wide - view) * Math.min(1, dt * 3);
      camera.fov = view;
      camera.updateProjectionMatrix();
    }
    renderer.info.reset();
    if (effects && quality === 'high') effects.composer.render();
    else renderer.render(scene, camera);
  });

  loadAssets(onLoad).then(finish).catch((error) => console.error('Finished graphics are unavailable', error)).finally(() => onLoad(1));

  return {
    setQuality,
    setPaused(value) {
      paused = value;
      keys.clear();
      walkTo = null;
      drag = null;
      speed = 0;
    },
    setTime(value) { wantedTime = value; },
    setMood(id, mood) {
      const { mood: sprite, body } = locals[id];
      if (body) {
        body.setMood(mood);
        if (paused) body.say(4);
        return;
      }
      sprite.visible = mood !== 'friendly';
      if (!sprite.visible) return;
      sprite.material.map.dispose();
      sprite.material.map = textTexture(mood === 'nervous' ? '💧' : '💢', { width: 128, height: 128, font: '90px system-ui, sans-serif' });
    },
    getPlayer: () => ({ x: player.position.x, z: player.position.z, angle: player.rotation.y }),
    getVehicles: () => vehicles.map((v) => [v.g.position.x, v.g.position.z]),
    toggleRide,
    setBadge,
    resetPlayer,
  };
}
