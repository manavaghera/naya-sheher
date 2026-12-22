// The simple version of everything, built from code at once. The finished parts replace it when they have loaded.
import * as THREE from 'three';
import { NEEDS } from './game.js';
import { drawIcon, PAINT } from './icons.js';

export const PASTEL = [0xf7a8b8, 0x9fe0d0, 0xffc9a3, 0xc9b3ec, 0x9fd3f2, 0xfbe3a2];
export const NEON = [0xff2e88, 0x22e6ff, 0xffd23f, 0xa45cff, 0x3df5a5];

const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...extra });

// Unlit, so it stays bright after dark.
export const neon = (color) => Object.assign(new THREE.MeshBasicMaterial({ color }), { userData: { glow: true } });

export function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, typeof material === 'number' ? mat(material) : material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
export const box = (p, w, h, d, m, x, y, z) => add(p, new THREE.BoxGeometry(w, h, d), m, x, y, z);
export const cyl = (p, r1, r2, h, m, x, y, z, sides = 12) => add(p, new THREE.CylinderGeometry(r1, r2, h, sides < 5 ? sides : Math.max(18, sides)), m, x, y, z);
const ball = (p, r, m, x, y, z) => add(p, new THREE.IcosahedronGeometry(r, 3), m, x, y, z);

// A painted board. bg is a colour, or the colours of a fade. line is the thin painted line inside the edge. icon stands before the text, or alone.
export function textTexture(text, { width = 512, height = 128, bg, fg = '#fff', line, icon, shade, font = '700 58px "Hind Vadodara", Hind, system-ui, sans-serif' }) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d');
  // The corners are cut in, like on old enamel signs.
  const plate = (gap, r) => {
    const [a, b, w, h] = [gap, gap, width - gap, height - gap];
    c.beginPath();
    c.arc(a, b, r, Math.PI / 2, 0, true);
    c.arc(w, b, r, Math.PI, Math.PI / 2, true);
    c.arc(w, h, r, -Math.PI / 2, Math.PI, true);
    c.arc(a, h, r, 0, -Math.PI / 2, true);
    c.closePath();
  };
  if (bg) {
    c.fillStyle = bg;
    if (Array.isArray(bg)) {
      const fade = c.createLinearGradient(0, 0, width, height * 0.4);
      bg.forEach((color, i) => fade.addColorStop(i / (bg.length - 1), color));
      c.fillStyle = fade;
    }
    plate(0, 15);
    c.fill();
  }
  if (line) {
    c.strokeStyle = line;
    c.lineWidth = 4;
    plate(9, 15);
    c.stroke();
  }
  c.font = font;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const size = icon ? height * (text ? 0.52 : 0.62) : 0;
  const room = width - 44 - (text ? size : 0);
  const wide = Math.min(room, text ? c.measureText(text).width : 0);
  const middle = width / 2 + (icon && text ? size / 2 + 8 : 0);
  if (icon) drawIcon(c, icon, text ? middle - wide / 2 - size / 2 - 14 : width / 2, height / 2, size, fg);
  if (shade) {
    c.fillStyle = shade;
    for (let i = 4; i; i--) c.fillText(text, middle + i, height / 2 + 4 + i, room);
  }
  c.fillStyle = fg;
  c.fillText(text, middle, height / 2 + 4, room);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// The player's own notes about a shop, drawn as a small board.
export function notesTexture(rows, own, more, title = 'My notes') {
  const width = 760;
  const line = (r) => (r.text ? 104 : 66);
  const height = 74 + rows.reduce((sum, r) => sum + line(r), 0) + (more ? 44 : 0) + 10;
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const c = canvas.getContext('2d');
  // A page of the player's notebook, with a red cover strip.
  c.beginPath();
  c.roundRect(0, 0, width, height, 16);
  c.clip();
  c.fillStyle = '#fffffb';
  c.fillRect(0, 0, width, height);
  const cover = c.createLinearGradient(0, 0, width, 0);
  PAINT.kirana.forEach((color, i) => cover.addColorStop(i / 2, color));
  c.fillStyle = cover;
  c.fillRect(0, 0, width, 74);
  const write = (text, x, y, font, color, align = 'left', room = width - 60) => {
    c.font = `${font} Kalam, "Hind Vadodara", system-ui, sans-serif`;
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(text, x, y, room);
  };
  c.textBaseline = 'middle';
  write(title, 30, 42, '700 34px', '#fff');
  if (own) {
    c.fillStyle = own.good ? '#0b6b3f' : '#0b2e30';
    c.font = '700 32px Kalam, "Hind Vadodara", sans-serif';
    const wide = Math.min(460, c.measureText(own.text).width);
    c.fillRect(width - wide - 54, 11, wide + 36, 52);
    write(own.text, width - 36, 42, '700 32px', '#fff', 'right', 460);
  }
  let y = 74;
  for (const r of rows) {
    c.fillStyle = '#8fc3e6';
    if (y > 74) c.fillRect(0, y, width, 2);
    write(r.name, 30, y + 36, '700 40px', '#1b3f86', 'left', r.stars ? 380 : width - 60);
    if (r.stars) write(`${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)} ${r.stars}/5`, width - 30, y + 34, '700 36px', r.up ? '#b56a00' : '#b81d18', 'right', 320);
    if (r.text) write(r.text, 30, y + 76, '400 33px', '#3d5a94');
    y += line(r);
  }
  if (more) write(`+${more} more in your notebook`, 30, height - 32, '400 29px', '#5a77a8');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { texture, ratio: height / width };
}

export function label(text, options, width) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTexture(text, options), transparent: true }));
  sprite.scale.set(width, (width * (options.height || 128)) / (options.width || 512), 1);
  return sprite;
}

export function person({ shirt, trousers = 0x3b4252, skin = 0xb57a50, hair = 0x20160f, bag, bun }) {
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

export const SHOP_COLORS = { laundry: [0x22b8d8, '#22e6ff'], kirana: [0xff8a3d, '#ffb03b'], sabzi: [0x35c27a, '#3df5a5'] };

// Lit and dark windows on one flat side of a building.
export function windows(g, { x = 0, z = 0, turn = 0, width, from, to, seed }) {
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

export function buildShop(shop, i) {
  const g = new THREE.Group();
  const [color] = SHOP_COLORS[shop.need];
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
  const board = new THREE.MeshBasicMaterial({ map: textTexture(shop.name, { bg: PAINT[shop.need], line: '#ffffffb0', icon: NEEDS[shop.need].icon }) });
  add(g, new THREE.PlaneGeometry(6.8, 1.35), board, 0, 3.6, 1.75).castShadow = false;
  for (let i = 0; i < 8; i++) {
    const strip = box(g, 1, 0.08, 1.5, i % 2 ? 0xfaf6ee : color, -3.5 + i, 2.75, 2.2);
    strip.rotation.x = 0.3;
  }

  if (shop.need === 'laundry') {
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

export const LANDMARKS = {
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

export const PLACES = {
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
    return ['BAPOD PARK', 5.4, 12, 4, -2.4];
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
    return ['BUS STAND', 5.2, 13, 6, 0, 4.2];
  },
  garden(g) {
    box(g, 12, 0.08, 8, 0x86b95a, 0, 0.04, 0);
    const petals = [0xe8743b, 0xf2c230, 0xc2387a, 0xffffff];
    for (let i = 0; i < 40; i++) ball(g, 0.25, petals[i % 4], -5.2 + (i % 10) * 1.15, 0.35, -3 + Math.floor(i / 10) * 0.9);
    return ['FLOWER GARDEN', 3.4, 12, 5, -1.5];
  },
};

export function cart(color, goods) {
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

export function cow() {
  const g = new THREE.Group();
  box(g, 1.9, 1, 0.9, 0xf3ede2, 0, 1.3, 0);
  box(g, 0.6, 0.6, 0.55, 0xf3ede2, 1.2, 1.8, 0);
  box(g, 0.25, 0.3, 0.5, 0xd9a890, 1.55, 1.65, 0);
  box(g, 0.7, 0.6, 0.94, 0x7a4f35, -0.3, 1.45, 0);
  for (const [x, z] of [[-0.7, -0.3], [-0.7, 0.3], [0.7, -0.3], [0.7, 0.3]]) box(g, 0.22, 0.85, 0.22, 0xe6dccb, x, 0.42, z);
  for (const z of [-0.2, 0.2]) cyl(g, 0.02, 0.07, 0.35, 0x555048, 1.2, 2.25, z, 5);
  return g;
}

export function palm(parent, x, z, h) {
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

export function scooter(color) {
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

export function convertible(color) {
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
export function auto() {
  const holder = new THREE.Group();
  const g = autoRickshaw();
  g.rotation.y = -Math.PI / 2;
  holder.add(g);
  return holder;
}

// Merges every still mesh into three, so weak laptops draw a few objects instead of thousands.
export function bake(scene, moving) {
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
