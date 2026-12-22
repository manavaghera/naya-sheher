// The finished shopfronts and street carts. Shops near each other share a Kit, so a whole street costs a few draws.
import * as THREE from 'three';
import { shopOf } from './layout.js';
import { Kit, facade, rooftop, drawn, grime, packets, brandUV, put, METRE } from './real.js';

const V2 = (x, y) => new THREE.Vector2(x, y);
const WALLS = [0xd8a47f, 0x8fb3a4, 0xd9c48c, 0xb3c0cc, 0xc98f7a, 0xe0d0ac, 0x93a7bd, 0xd6a9a0, 0xa9b58c];
const GLOW = { laundry: 0x35c8ff, kirana: 0xffa02e, sabzi: 0x52f59a };
const CLOTH = [0x2f5f94, 0xe6e2d8, 0xa8383c, 0x476a3c, 0xc9a02c, 0x6b4b86, 0xd9d2c0, 0x20808a, 0xc4683a, 0x394150];
export const FRONT = 1.5;
const BACK = -2.3;
export const TALL = 4.3;
const floorsOf = (i) => 1 + ((i * 5) % 3);
// Where the shopkeeper stands, measured from the middle of the shop.
export const KEEPER_AT = [1.05, 0.15];

const rnd = (n) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };

/* ---------- Boards: one picture for all shops ---------- */

const STYLE = {
  laundry: { back: ['#1f5fae', '#0d2f63'], strip: '#e9f4ff', ink: '#0d2f63', line: 'धुलाई और इस्त्री  •  WASH  •  IRON  •  DRY CLEAN' },
  kirana: { back: ['#c8371a', '#8f1a12'], strip: '#ffd34d', ink: '#5d1008', line: 'किराना  •  GENERAL STORE  •  आटा दाल चावल मसाले' },
  sabzi: { back: ['#1f8a48', '#0c4a26'], strip: '#fff3c2', ink: '#0c4a26', line: 'ताज़ी सब्ज़ी  •  FRESH EVERY MORNING  •  ताज़ा फल' },
};
const FONTS = ['900 116px Georgia, serif', '900 112px "Segoe UI", system-ui, sans-serif', 'italic 900 112px Georgia, serif', '900 118px Impact, "Arial Black", sans-serif'];

function boards(shops) {
  const picture = drawn(2048, 2048, (c) => {
    shops.forEach(({ shop }, i) => {
      const s = STYLE[shop.need];
      c.save();
      c.translate((i % 2) * 1024, Math.floor(i / 2) * 227);
      c.beginPath();
      c.rect(0, 0, 1024, 227);
      c.clip();
      const g = c.createLinearGradient(0, 0, 0, 227);
      g.addColorStop(0, s.back[0]);
      g.addColorStop(1, s.back[1]);
      c.fillStyle = g;
      c.fillRect(0, 0, 1024, 227);
      c.fillStyle = s.strip;
      c.fillRect(0, 173, 1024, 54);
      c.strokeStyle = s.strip;
      c.lineWidth = 5;
      c.strokeRect(12, 12, 1000, 150);
      c.textAlign = 'center';
      c.fillStyle = '#0006';
      c.font = FONTS[i % 4];
      c.fillText(shop.name, 517, 128, 940);
      c.fillStyle = '#fff8e2';
      c.fillText(shop.name, 512, 123, 940);
      c.fillStyle = s.ink;
      c.font = '800 33px system-ui, sans-serif';
      c.fillText(s.line, 512, 211, 970);
      grime(c, 1024, 227, 0.08);
      c.restore();
    });
  });
  const material = new THREE.MeshStandardMaterial({ map: picture, emissiveMap: picture, emissive: 0xffffff, roughness: 0.42 });
  const plane = (i, w, h) => {
    const g = new THREE.PlaneGeometry(w, h);
    const { uv } = g.attributes;
    for (let k = 0; k < 4; k++) uv.setXY(k, ((i % 2) + uv.getX(k)) / 2, 1 - ((Math.floor(i / 2) + 1 - uv.getY(k)) * 227) / 2048);
    return g;
  };
  return { material, plane };
}

const STRIPES = [['#a8431d', '#d9cfb8'], ['#1f5f8f', '#e4e0d2'], ['#2d7a4a', '#e8e0c4'], ['#8c2f52', '#e6d3b8'], ['#c98a1c', '#efe6cf'], ['#365a5e', '#d8d2c0']];
function awningCloth() {
  return new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide, roughness: 0.9,
    map: drawn(512, 384, (c, w) => STRIPES.forEach((pair, r) => {
      c.save();
      c.translate(0, r * 64);
      for (let i = 0; i < 16; i++) { c.fillStyle = pair[i % 2]; c.fillRect(i * 32, 0, 33, 64); }
      c.beginPath();
      c.rect(0, 0, w, 64);
      c.clip();
      grime(c, w, 64, 0.13);
      c.restore();
    })),
  });
}
function band(g, row) {
  const { uv } = g.attributes;
  for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (row + 0.06 + (1 - uv.getY(k)) * 0.88) / STRIPES.length);
  return g;
}

/* ---------- The building around the shop ---------- */

function shell(k, M, own, i, need) {
  const wall = M.wall(WALLS[i % WALLS.length]);
  const trim = M.wall(i % 3 === 1 ? 0xf0ead8 : 0xe3d5bb);
  const inside = M.wall({ laundry: 0xdfe6e8, kirana: 0xcfc6ae, sabzi: 0xb9c7a4 }[need]);
  const floors = floorsOf(i);
  const top = 6.3 + floors * TALL;
  k.box(inside, 7.9, 4.4, 0.2, 0, 2.2, BACK - 0.1);
  for (const s of [-1, 1]) k.box(wall, 0.35, 4.6, FRONT - BACK, s * 3.83, 2.3, (FRONT + BACK) / 2);
  k.box(M.concrete, 7.4, 0.14, FRONT - BACK + 0.4, 0, 0.07, (FRONT + BACK) / 2);
  k.box(inside, 7.6, 0.15, FRONT - BACK, 0, 4.2, (FRONT + BACK) / 2);
  k.box(wall, 8, top - 4.3, 4, 0, (top + 4.3) / 2, -0.5);
  k.box(wall, 8, 4.3, 0.2, 0, 2.15, BACK - 0.3);
  const washing = i % 2 ? own.washing.slice(i % 4, (i % 4) + 3) : null;
  facade(k, M, { wall, trim, width: 8, z: FRONT, base: 6.3, floors, tall: TALL, seed: i, laundry: washing });
  // Side windows, the back door and the pipes, seen from the lanes.
  for (let f = 0; f < floors; f++) {
    const y = 8.3 + f * TALL;
    for (const s of [-1, 1]) {
      k.box(M.glass, 0.05, 1.9, 1.5, s * 4.01, y, -0.5);
      for (const e of [-1, 1]) {
        k.box(M.wood, 0.16, 2.1, 0.1, s * 4.05, y, -0.5 + e * 0.78);
        k.box(M.wood, 0.16, 0.1, 1.7, s * 4.05, y + e * 1, -0.5);
      }
      k.box(trim, 0.7, 0.12, 2.1, s * 4.3, y + 1.25, -0.5);
    }
    for (const x of [-2.4, 2.4]) {
      k.box(M.glass, 1.5, 1.8, 0.05, x, y, -2.52);
      k.box(trim, 2, 0.12, 0.6, x, y + 1.15, -2.75);
      k.box(M.wood, 1.7, 0.12, 0.14, x, y - 0.95, -2.56);
    }
  }
  k.box(M.shutter, 2, 2.9, 0.08, -1.5, 1.45, BACK - 0.42);
  for (const [x, z] of [[3.85, FRONT + 0.12], [-3.7, BACK - 0.5]]) k.cyl(M.pipe, 0.07, 0.07, top - 0.4, x, top / 2, z, 0, 0, 0, 8);
  rooftop(k, M, { width: 8, depth: 4, y: top + 0.1, z: -0.5, trim });

  // Rolled shutter, awning, board, tube lights.
  k.box(M.shutter, 7.3, 0.55, 0.5, 0, 4.05, FRONT - 0.2);
  for (const s of [-1, 1]) k.box(M.steel, 0.12, 4.1, 0.14, s * 3.6, 2.05, FRONT - 0.05);
  const shade = new THREE.PlaneGeometry(7.9, 1.75, 32, 6);
  const p = shade.attributes.position;
  for (let v = 0; v < p.count; v++) p.setZ(v, Math.abs(Math.sin(p.getX(v) * 1.2 + i)) * -0.05 * (1 + p.getY(v)));
  shade.computeVertexNormals();
  const row = i % STRIPES.length;
  k.geo(own.cloth, band(shade, row), 0, 3.75, FRONT + 0.82, -1.18);
  k.geo(own.cloth, band(new THREE.PlaneGeometry(7.9, 0.34, 32, 1), row), 0, 3.26, FRONT + 1.63);
  for (const s of [-1, 1]) k.tube(M.iron, [[s * 3.8, 4.05, FRONT], [s * 3.8, 3.72, FRONT + 0.8], [s * 3.8, 3.42, FRONT + 1.6]], 0.03, 5);
  k.box(M.iron, 7.8, 1.72, 0.22, 0, 5.2, FRONT + 0.22);
  k.geo(own.boards.material, own.boards.plane(i, 7.6, 1.54), 0, 5.2, FRONT + 0.34);
  const rim = own.rim[need];
  for (const s of [-1, 1]) {
    k.box(rim, 7.8, 0.055, 0.055, 0, 5.2 + s * 0.85, FRONT + 0.36);
    k.box(rim, 0.055, 1.7, 0.055, s * 3.88, 5.2, FRONT + 0.36);
  }
  for (const x of [-2, 1.4]) k.cyl(own.tube, 0.04, 0.04, 2, x, 4.05, 0.3, 0, 0, Math.PI / 2, 8);
}

/* ---------- What each kind of shop sells ---------- */

const shirtShape = new THREE.Shape([[-0.16, 0], [-0.3, -0.05], [-0.46, -0.34], [-0.34, -0.42], [-0.25, -0.26], [-0.25, -0.95], [0.25, -0.95], [0.25, -0.26], [0.34, -0.42], [0.46, -0.34], [0.3, -0.05], [0.16, 0], [0, -0.07]].map(([x, y]) => V2(x, y)));

function laundry(k, M, own, i) {
  // Shelves of folded clothes, tied in bundles.
  for (let r = 0; r < 4; r++) {
    const y = 0.8 + r * 0.82;
    k.box(M.wood, 7.2, 0.06, 0.62, 0, y, BACK + 0.36);
    for (let n = 0; n < 11; n++) {
      if (rnd(i * 31 + r * 7 + n) < 0.12) continue;
      const count = 2 + Math.floor(rnd(n + r * 5 + i) * 4);
      for (let c = 0; c < count; c++) k.round(own.fabric[(n * 3 + c + r + i) % own.fabric.length], 0.5, 0.1, 0.44, 0.035, -3.2 + n * 0.64, y + 0.09 + c * 0.105, BACK + 0.38, 0, (rnd(n * c + r) - 0.5) * 0.12, 0, 1);
    }
  }
  for (const x of [-3.6, -1.2, 1.2, 3.6]) k.box(M.wood, 0.07, 3.6, 0.62, x, 1.9, BACK + 0.36);
  // A rail of finished shirts.
  k.cyl(M.steel, 0.025, 0.025, 3.6, -1.75, 3.35, 0.2, 0, 0, Math.PI / 2, 8);
  for (let n = 0; n < 12; n++) {
    const x = -3.4 + n * 0.3;
    const shirt = new THREE.ExtrudeGeometry(shirtShape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.03, bevelSegments: 1 });
    k.geo(own.fabric[(n * 7 + i) % own.fabric.length], shirt, x, 3.16, 0.2, 0, Math.PI / 2 - 0.25 + rnd(n + i) * 0.2, 0);
    k.tube(M.steel, [[x, 3.16, 0.2], [x, 3.28, 0.2], [x + 0.03, 3.38, 0.2]], 0.008, 4);
  }
  // Two washing machines with round doors.
  for (const x of [-3, -1.85]) {
    k.round(M.white, 1.05, 1.35, 0.95, 0.06, x, 0.83, -0.75);
    k.geo(M.steel, new THREE.TorusGeometry(0.33, 0.05, 10, 28), x, 0.8, -0.26);
    k.geo(M.glass, new THREE.SphereGeometry(0.31, 20, 8, 0, 6.3, 0, 1.2).scale(1, 0.4, 1), x, 0.8, -0.3, Math.PI / 2);
    k.box(M.black, 0.4, 0.12, 0.02, x + 0.18, 1.37, -0.27);
    k.cyl(M.steel, 0.05, 0.05, 0.04, x - 0.3, 1.37, -0.26, Math.PI / 2, 0, 0, 14);
  }
  // Ironing table with a folded sheet, the iron and work in progress.
  k.round(M.wood, 3.6, 0.1, 0.95, 0.03, 1.2, 1.34, FRONT - 0.5);
  k.round(M.white, 3.5, 0.09, 0.9, 0.04, 1.2, 1.43, FRONT - 0.5);
  for (const [a, b] of [[-0.4, -0.35], [2.8, -0.35], [-0.4, 0.3], [2.8, 0.3]]) k.box(M.wood, 0.1, 1.2, 0.1, a, 0.73, FRONT - 0.5 + b);
  k.geo(own.fabric[i % 5], new THREE.BoxGeometry(1.15, 0.03, 0.72, 8, 1, 4), 1.1, 1.49, FRONT - 0.48, 0, 0.08, 0);
  const iron = new THREE.ExtrudeGeometry(new THREE.Shape([V2(-0.14, -0.24), V2(0.14, -0.24), V2(0.13, 0.05), V2(0, 0.3), V2(-0.13, 0.05)]), { depth: 0.1, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.015, bevelSegments: 2 });
  k.geo(M.steel, iron, 1.75, 1.53, FRONT - 0.42, -Math.PI / 2, 0, 0.7);
  k.tube(M.black, [[1.6, 1.66, FRONT - 0.3], [1.62, 1.83, FRONT - 0.34], [1.86, 1.83, FRONT - 0.54], [1.9, 1.66, FRONT - 0.58]], 0.03, 7);
  for (let c = 0; c < 6; c++) k.round(own.fabric[(c + i) % own.fabric.length], 0.55, 0.1, 0.48, 0.035, 2.6, 1.54 + c * 0.105, FRONT - 0.5, 0, rnd(c) * 0.15, 0);
  // Bundles waiting on the floor.
  for (const [x, z, s] of [[-0.9, FRONT + 0.35, 0.42], [-1.75, FRONT + 0.5, 0.5], [-3, FRONT + 0.45, 0.46]]) {
    const bag = new THREE.SphereGeometry(s, 18, 12).scale(1, 0.82, 1);
    const p = bag.attributes.position;
    for (let v = 0; v < p.count; v++) {
      const f = 1 + Math.sin(p.getX(v) * 13 + p.getZ(v) * 9 + x) * 0.035;
      p.setXYZ(v, p.getX(v) * f, Math.max(p.getY(v), -s * 0.62), p.getZ(v) * f);
    }
    bag.computeVertexNormals();
    const cloth = own.fabric[Math.floor(rnd(x * 3 + i) * own.fabric.length)];
    k.geo(cloth, bag, x, s * 0.64, z);
    k.geo(cloth, new THREE.ConeGeometry(0.13, 0.24, 9), x, s * 1.5, z, Math.PI);
  }
}

function kirana(k, M, own, i) {
  for (let r = 0; r < 5; r++) {
    const y = 0.75 + r * 0.72;
    k.box(M.wood, 7.2, 0.06, 0.62, 0, y, BACK + 0.36);
    for (let n = 0; n < 25; n++) {
      const h = 0.4 + ((n * 7 + r + i) % 3) * 0.07;
      k.geo(own.goods, brandUV(new THREE.BoxGeometry(0.25, h, 0.2), (Math.floor(n / 3) * 3 + r * 5 + i) % 8), -3.42 + n * 0.285, y + 0.03 + h / 2, BACK + 0.52, 0, (rnd(n * 13 + r + i) - 0.5) * 0.2, 0);
    }
  }
  for (const x of [-3.6, -1.2, 1.2, 3.6]) k.box(M.wood, 0.07, 4, 0.62, x, 2.05, BACK + 0.36);
  k.round(M.plain([0x7d4a26, 0x35566b, 0x6b3a2a][i % 3], 0.4), 4.7, 1.55, 0.75, 0.05, 1.05, 0.9, FRONT - 0.55);
  k.box(M.white, 4.8, 0.07, 0.85, 1.05, 1.7, FRONT - 0.55);
  for (let n = 0; n < 3; n++) k.geo(own.goods, brandUV(new THREE.PlaneGeometry(1.4, 0.95), (n * 3 + i) % 8), -0.35 + n * 1.45, 0.95, FRONT - 0.165);
  k.round(M.steel, 0.62, 0.2, 0.46, 0.04, 2.45, 1.84, FRONT - 0.5);
  k.cyl(M.steel, 0.27, 0.27, 0.03, 2.45, 1.97, FRONT - 0.5);
  for (let n = 0; n < 5; n++) {
    k.cyl(own.jar, 0.18, 0.18, 0.48, -1 + n * 0.44, 1.98, FRONT - 0.45);
    k.cyl(own.fruit[n % 4], 0.15, 0.15, 0.3, -1 + n * 0.44, 1.9, FRONT - 0.45);
    k.cyl(own.fruit[0], 0.17, 0.17, 0.09, -1 + n * 0.44, 2.26, FRONT - 0.45);
  }
  for (let n = 0; n < 13; n++) {
    // The shopkeeper's face stays free.
    if (n % 5 === 4 || Math.abs(-3.3 + n * 0.55 - KEEPER_AT[0]) < 0.95) continue;
    for (let s = 0; s < 4 + ((n + i) % 3); s++) k.geo(own.goods, brandUV(new THREE.BoxGeometry(0.25, 0.22, 0.02), (n * 3 + i) % 8), -3.3 + n * 0.55, 3.42 - s * 0.23, FRONT + 0.03, 0, Math.sin(n * 2 + i) * 0.35, 0);
  }
  const sack = [[0.02, 0], [0.38, 0], [0.45, 0.2], [0.44, 0.55], [0.4, 0.82], [0.46, 0.92], [0.43, 0.98], [0.36, 0.86]].map(([r, y]) => V2(r, y));
  [[-3.1, 0xe8dcc0], [-2.2, 0xd39a34], [-1.35, 0x8d1f14], [3.2, 0xdac8a0]].forEach(([x, c], n) => {
    const z = FRONT + 0.55 + (n % 2) * 0.15;
    k.geo(own.jute, new THREE.LatheGeometry(sack, 18), x, 0.02, z);
    k.geo(M.plain(c, 0.85), new THREE.SphereGeometry(0.4, 16, 8, 0, 6.3, 0, 0.95).scale(1, 0.62, 1), x, 0.63, z);
  });
}

// A heap of one vegetable in a wooden tray. shape: 0 round, 1 long, 2 leafy, 3 pointed.
const VEG = [[0xc92a1c, 0, 0.15], [0xe0761a, 3, 0.09], [0x3c7a2a, 1, 0.09], [0x5b2a68, 1, 0.13], [0xd9c79a, 0, 0.14], [0x4f9a34, 2, 0.2], [0xe3b52a, 0, 0.14], [0xb8466a, 0, 0.13], [0x7da83a, 0, 0.17], [0xe8e2d2, 0, 0.17], [0xe8821a, 0, 0.15], [0x2f6e33, 0, 0.23]];
const VEGETABLES = 10; // the ones after that are only on fruit carts
function heap(k, own, kind, x, y, z, w, d, seed, tilt = 0) {
  const [, shape, r] = VEG[kind];
  const paint = own.veg[kind];
  const cols = Math.max(2, Math.floor(w / (r * 2.1)));
  const rows = Math.max(2, Math.floor(d / (r * (shape === 1 || shape === 3 ? 3.6 : 2.1))));
  for (let layer = 0; layer < 2; layer++) {
    for (let a = 0; a < cols - layer; a++) for (let b = 0; b < rows - layer; b++) {
      const j = seed + a * 7 + b * 13 + layer * 29;
      const px = x + (a - (cols - layer - 1) / 2) * r * 2.05 + (rnd(j) - 0.5) * r * 0.5;
      const dz = (b - (rows - layer - 1) / 2) * (d / rows) + (rnd(j + 1) - 0.5) * r * 0.5;
      const py = y + r * 0.8 + layer * r * 1.35 - dz * Math.sin(tilt);
      const pz = z + dz;
      if (shape === 0) k.geo(paint, new THREE.IcosahedronGeometry(r * (0.88 + rnd(j + 2) * 0.24), 2), px, py, pz, j, j * 2);
      else if (shape === 1) k.geo(paint, new THREE.CapsuleGeometry(r * 0.75, r * 2.2, 3, 10), px, py, pz, Math.PI / 2 + tilt, (rnd(j) - 0.5) * 0.5, 0);
      else if (shape === 3) k.geo(paint, new THREE.LatheGeometry([[0, -2], [0.75, -1.85], [0.85, -1.4], [0.7, 0], [0.4, 1.4], [0.08, 2.2]].map(([a, b]) => V2(a * r, b * r)), 10), px, py, pz, Math.PI / 2 + tilt, (rnd(j) - 0.5) * 0.4, 0);
      else for (let q = 0; q < 7; q++) k.geo(paint, new THREE.SphereGeometry(r * 0.62, 7, 5).scale(0.75, 1.35, 0.2).translate(0, r * 0.7, 0), px, py - r * 0.75, pz, 0.35 + rnd(j + q) * 0.5, q * 0.9 + rnd(j + q) * 0.4, 0);
    }
  }
}

function sabzi(k, M, own, i) {
  // Three steps of trays facing the street.
  for (let step = 0; step < 3; step++) {
    const y = 0.55 + step * 0.34;
    const z = FRONT + 1.15 - step * 0.62;
    for (let n = 0; n < 5; n++) {
      const x = -2.92 + n * 1.46;
      k.box(M.wood, 1.38, 0.05, 0.6, x, y, z, 0.2);
      for (const s of [-1, 1]) {
        k.box(own.crate, 1.4, 0.17, 0.035, x, y + 0.07 - s * 0.06, z + s * 0.3, 0.2);
        k.box(own.crate, 0.035, 0.17, 0.6, x + s * 0.69, y + 0.07, z, 0.2);
      }
      heap(k, own, (n * 3 + step * 4 + i) % VEGETABLES, x, y + 0.03, z, 1.2, 0.46, i * 50 + n * 9 + step, 0.2);
    }
    k.box(own.crate, 7.3, y - 0.1, 0.05, 0, (y - 0.1) / 2, z + 0.3);
  }
  // Hanging bananas, a scale and sacks of onions and potatoes at the back.
  for (const x of [-2.6, -1.9, 2.9]) for (let n = 0; n < 9; n++) {
    const a = (n / 9) * Math.PI * 2;
    k.geo(own.veg[6], new THREE.TorusGeometry(0.2, 0.042, 6, 8, 1.5), x + Math.cos(a) * 0.08, 3.05 - (n % 3) * 0.13, FRONT + 0.25 + Math.sin(a) * 0.08, 0, a, -2.1);
  }
  k.tube(M.steel, [[-0.9, 4, FRONT + 0.1], [-0.9, 3.1, FRONT + 0.1]], 0.012, 4);
  k.cyl(M.steel, 0.2, 0.2, 0.09, -0.9, 3, FRONT + 0.1, Math.PI / 2, 0, 0, 24);
  for (const s of [-1, 1]) k.tube(M.steel, [[-0.9, 2.85, FRONT + 0.1], [-0.9 + s * 0.24, 2.5, FRONT + 0.1]], 0.008, 4);
  k.cyl(M.steel, 0.3, 0.2, 0.09, -0.9, 2.45, FRONT + 0.1, 0, 0, 0, 28);
  for (let n = 0; n < 6; n++) {
    k.box(own.crate, 1, 0.5, 0.6, -3 + n * 1.2, 0.4 + (n % 2) * 0.52, BACK + 0.45);
    if (n % 2) k.box(own.crate, 1, 0.5, 0.6, -3 + n * 1.2, 0.4, BACK + 0.45);
    heap(k, own, [4, 7, 0, 9, 8, 5][n], -3 + n * 1.2, 0.62 + (n % 2) * 0.52, BACK + 0.45, 0.85, 0.45, n * 20);
  }
}

const pause = () => new Promise((go) => setTimeout(go));

// Builds every shop except the ones in skip. plots: [{ shop, x, z, turn }]. carts: [{ x, z, turn, color, sells }]
export async function buildShops(M, assets, plots, skip, carts) {
  const g = new THREE.Group();
  const own = {
    boards: boards(plots), cloth: awningCloth(),
    goods: Object.assign(new THREE.MeshStandardMaterial({ map: packets(), roughness: 0.38 }), { userData: { tile: 1 } }),
    jar: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false }),
    fabric: CLOTH.map((c) => M.plain(c, 0.9)), washing: CLOTH.map((c) => M.plain(c, 0.9, 0, { side: THREE.DoubleSide })),
    veg: VEG.map(([c, shape]) => (shape === 2 ? M.plain(c, 0.8, 0, { side: THREE.DoubleSide }) : M.plain(c, 0.42))),
    fruit: [0xb3231b, 0xe7c46a, 0x7a3b1d, 0x4d7a35].map((c) => M.plain(c, 0.45)),
    jute: M.plain(0xa98a5c, 0.95), crate: M.plain(0x9a7446, 0.85),
    rim: Object.fromEntries(Object.entries(GLOW).map(([need, c]) => [need, M.lamp(c, 4.5, 0.6)])),
    tube: M.lamp(0xf4fbff, 4, 1.6),
  };
  // One group for every part of the area, so shops behind the camera are not drawn.
  const parts = Map.groupBy(plots.map((p, i) => ({ ...p, i })), (p) => Math.round(Math.atan2(p.z - 5, p.x + 5) * 1.6));
  for (const part of parts.values()) {
    const k = new Kit();
    for (const { shop, i, ...plot } of part) {
      if (skip.includes(shop.name)) continue;
      const { x, z, turn } = shopOf(plot);
      k.place.makeRotationY(turn).setPosition(x, 0, z);
      shell(k, M, own, i, shop.need);
      ({ laundry, kirana, sabzi })[shop.need](k, M, own, i);
      const props = new THREE.Group();
      props.position.set(x, 0, z);
      props.rotation.y = turn;
      put(props, assets, 'exterior_aircon_unit', METRE * 0.95, i % 2 ? 2.7 : -2.7, 7.3, FRONT + 0.42);
      if (shop.need !== 'sabzi') put(props, assets, 'potted_plant_04', METRE * 1.4, 3.55, 0.02, FRONT + 0.45, i);
      g.add(props);
      await pause();
    }
    if (k.parts.size) k.build(g);
  }
  const k = new Kit();
  carts.forEach((spot, n) => cart(k, M, own, spot, n));
  k.build(g);
  return { g, own, sign: own.boards.material };
}

// One more cart, for a vendor the player adds. It stands at the middle of the returned group.
export function buildCart(M, own, color, sells, n) {
  const g = new THREE.Group();
  const k = new Kit();
  cart(k, M, own, { x: 0, z: 0, turn: 0, color, sells }, n);
  k.build(g);
  return g;
}

/* ---------- Street carts ---------- */

// color is the roof, sells is what lies on it
function cart(k, M, own, { x, z, turn, color, sells }, n) {
  k.place.makeRotationY(turn).scale(new THREE.Vector3(1.22, 1.22, 1.22)).setPosition(x, 0, z);
  const roof = M.plain(color, 0.85);
  for (let p = 0; p < 5; p++) k.box(own.crate, 2.7, 0.06, 0.23, 0, 1.12, -0.48 + p * 0.24);
  for (const s of [-1, 1]) {
    k.box(M.wood, 2.8, 0.2, 0.05, 0, 1.2, s * 0.62);
    k.box(M.wood, 0.05, 0.2, 1.24, s * 1.38, 1.2, 0);
    k.box(M.wood, 2.5, 0.08, 0.08, 0, 0.82, s * 0.45);
    for (const w of [-0.85, 0.85]) {
      k.geo(M.black, new THREE.TorusGeometry(0.36, 0.045, 8, 24), w, 0.4, s * 0.55);
      for (let r = 0; r < 4; r++) k.cyl(M.steel, 0.012, 0.012, 0.7, w, 0.4, s * 0.55, 0, 0, (r * Math.PI) / 4, 5);
      k.cyl(M.iron, 0.05, 0.05, 0.12, w, 0.4, s * 0.55, Math.PI / 2, 0, 0, 10);
    }
    for (const e of [-1.3, 1.3]) k.cyl(M.iron, 0.025, 0.025, 1.9, e, 2.15, s * 0.55, 0, 0, 0, 6);
  }
  // A cloth roof that sags between its poles.
  const cloth = new THREE.BoxGeometry(3.1, 0.04, 1.8, 14, 1, 8);
  const p = cloth.attributes.position;
  for (let v = 0; v < p.count; v++) p.setY(v, p.getY(v) + 0.28 * (1 - (p.getZ(v) / 0.9) ** 2) - 0.1 * (1 - (p.getX(v) / 1.55) ** 2));
  cloth.computeVertexNormals();
  k.geo(roof, cloth, 0, 3.05, 0);
  for (let f = 0; f < 10; f++) k.geo(f % 2 ? M.white : roof, new THREE.CylinderGeometry(0.155, 0.155, 0.03, 12, 1, false, 0, Math.PI), -1.4 + f * 0.311, 3.02, 0.91, Math.PI / 2, 0, Math.PI / 2);
  if (sells === 'chai') {
    k.cyl(M.steel, 0.3, 0.3, 0.12, -0.8, 1.32, 0, 0, 0, 0, 20);
    k.cyl(M.steel, 0.24, 0.2, 0.36, -0.8, 1.55, 0, 0, 0, 0, 20);
    k.tube(M.steel, [[-0.58, 1.5, 0], [-0.4, 1.56, 0], [-0.32, 1.7, 0]], 0.035, 7);
    k.geo(M.steel, new THREE.TorusGeometry(0.2, 0.018, 6, 18, Math.PI), -0.8, 1.74, 0);
    for (let c = 0; c < 15; c++) k.cyl(own.fruit[2], 0.055, 0.04, 0.13, 0.05 + (c % 5) * 0.17, 1.25, -0.25 + Math.floor(c / 5) * 0.2, 0, 0, 0, 10);
    for (let c = 0; c < 3; c++) {
      k.cyl(own.jar, 0.14, 0.14, 0.36, 0.25 + c * 0.38, 1.35, -0.42);
      k.cyl(own.fruit[1], 0.12, 0.12, 0.24, 0.25 + c * 0.38, 1.3, -0.42);
      k.cyl(own.fruit[0], 0.14, 0.14, 0.06, 0.25 + c * 0.38, 1.55, -0.42);
    }
  } else if (sells === 'flowers') {
    const petals = [0xe8741a, 0xf2b81c, 0xd12f5e, 0xf4efe2].map((c) => M.plain(c, 0.8));
    for (let c = 0; c < 4; c++) for (let q = 0; q < 34; q++) {
      const r = Math.sqrt(q / 34) * 0.29;
      k.geo(petals[c], new THREE.IcosahedronGeometry(0.06, 0), -0.98 + c * 0.65 + Math.cos(q * 2.4) * r, 1.3 + (0.3 - r) * 0.7, Math.sin(q * 2.4) * r * 1.5, q, q);
    }
    for (let c = 0; c < 9; c++) for (let q = 0; q < 9; q++) k.geo(petals[c % 2], new THREE.IcosahedronGeometry(0.05, 0), -1.2 + c * 0.3, 2.9 - q * 0.085, -0.52, q, c);
  } else if (sells === 'fruit') {
    for (let c = 0; c < 4; c++) heap(k, own, [0, 10, 11, 8][(c + n) % 4], -0.98 + c * 0.65, 1.15, 0, 0.55, 1, n * 40 + c * 9);
    for (const x of [-1.05, -0.35, 0.4, 1.1]) for (let q = 0; q < 8; q++) {
      const a = (q / 8) * Math.PI * 2;
      k.geo(own.veg[6], new THREE.TorusGeometry(0.17, 0.036, 6, 8, 1.5), x + Math.cos(a) * 0.06, 2.72 - (q % 2) * 0.12, Math.sin(a) * 0.06, 0, a, -2.1);
    }
  } else if (sells === 'snacks') {
    // Two pots, a glass box of golden puris and leaf plates.
    for (const x of [-1, -0.45]) {
      k.cyl(M.steel, 0.24, 0.2, 0.34, x, 1.33, -0.12, 0, 0, 0, 22);
      k.geo(M.steel, new THREE.TorusGeometry(0.24, 0.02, 6, 24), x, 1.5, -0.12, Math.PI / 2);
      k.cyl(own.fruit[x < -0.7 ? 3 : 2], 0.22, 0.22, 0.02, x, 1.46, -0.12, 0, 0, 0, 22);
    }
    k.box(own.jar, 1.2, 0.62, 0.8, 0.55, 1.47, -0.08);
    for (let q = 0; q < 70; q++) k.geo(own.fruit[1], new THREE.IcosahedronGeometry(0.085, 1), 0.1 + (q % 7) * 0.15 + rnd(q) * 0.04, 1.23 + Math.floor(q / 35) * 0.13, -0.38 + (Math.floor(q / 7) % 5) * 0.15, q, q);
    for (let q = 0; q < 6; q++) k.cyl(own.fruit[3], 0.15, 0.1, 0.03, -0.75, 1.17 + q * 0.03, 0.4, 0, 0, 0, 14);
  } else if (sells === 'ironing') {
    // A cloth to iron on, the heavy iron and piles of folded clothes.
    k.box(M.white, 1.5, 0.05, 1, -0.5, 1.19, 0);
    k.box(own.fabric[0], 0.75, 0.03, 0.62, -0.62, 1.23, 0.05, 0, 0.1);
    k.box(M.black, 0.36, 0.11, 0.2, -0.3, 1.31, 0.08, 0, 0.5);
    k.tube(M.wood, [[-0.42, 1.36, 0.13], [-0.38, 1.47, 0.12], [-0.24, 1.47, 0.04], [-0.19, 1.36, 0.02]], 0.022, 7);
    for (let p = 0; p < 4; p++) for (let q = 0; q < 6 - (p % 2) * 2; q++) k.box(own.fabric[(p * 3 + q + n) % own.fabric.length], 0.42, 0.055, 0.36, 0.6 + (p % 2) * 0.48, 1.2 + q * 0.06, -0.25 + Math.floor(p / 2) * 0.48, 0, (rnd(p * 9 + q) - 0.5) * 0.12);
  } else if (sells === 'other') {
    for (let q = 0; q < 24; q++) k.box(own.fabric[(q * 7 + n) % own.fabric.length], 0.26, 0.16 + rnd(q) * 0.16, 0.2, -1.15 + (q % 8) * 0.33, 1.27, -0.36 + Math.floor(q / 8) * 0.34, 0, (rnd(q + 5) - 0.5) * 0.3);
  } else {
    for (let c = 0; c < 4; c++) heap(k, own, sells === 'juice' ? [1, 6, 0, 8][c] === 1 ? 6 : [6, 6, 0, 8][c] : (n * 3 + c * 2) % VEGETABLES, -0.98 + c * 0.65, 1.15, 0, 0.55, 1, n * 40 + c * 9);
    if (sells === 'juice') for (let c = 0; c < 6; c++) k.cyl(own.fruit[c % 2 ? 1 : 0], 0.06, 0.045, 0.2, -0.6 + c * 0.24, 1.62, 0.3, 0, 0, 0, 10);
  }
}
