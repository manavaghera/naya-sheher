// Puts the area together: the simple version of every building, all obstacles, and what the player can go to.
import * as THREE from 'three';
import { Kit } from './real.js';
import { layRoads, flat, BANK } from './roads.js';
import { LOCALS, NEEDS } from './game.js';
import { PAINT } from './icons.js';
import { PASTEL, NEON, LANDMARKS, PLACES as MODELS, neon, box, cyl, add, label, person, windows, buildShop, cart, palm } from './draft.js';
import { SHOP_PLOTS, PLACES, HOUSES, LOCAL_SPOTS, LOCAL_CARTS, CARTS, TREES, LAMPS, POLES, SIGNS, LAKE_SIGN, TALAV, POND, from, shopOf, markOf } from './layout.js';

const put = (g, { x, z, turn }) => { g.position.set(x, 0, z); g.rotation.y = turn; return g; };
export const palmHeight = (i) => 5 + (i % 5) * 0.4;

export function createCity({ scene, draft, props, world }) {
  const targets = [];
  const tags = [];
  const tag = (sprite, { x, z }, y) => { sprite.position.set(x, y, z); scene.add(sprite); tags.push(sprite); };
  // A box obstacle: size in full widths, at a place seen from the plot.
  const wall = (place, dx, dz, w, d, top = 0) => { const p = from(place, dx, dz); world.add(p.x, p.z, w / 2, d / 2, { turn: place.turn, top }); };

  SHOP_PLOTS.forEach((plot, i) => {
    const { shop } = plot;
    const store = shopOf(plot);
    draft.add(put(buildShop(shop, i), store));
    wall(store, 0, 0.3, 8, 5.6, 14.6);
    const mark = new THREE.Group();
    LANDMARKS[shop.landmark](mark);
    (['water tank', 'banyan tree', 'palm trees'].includes(shop.landmark) ? draft : props).add(put(mark, markOf(plot)));
    wall(markOf(plot), 0, 0, 2.2, 2.2);
    tag(label(shop.landmark, { bg: '#fbfefb', fg: '#0b2e30', line: '#0b2e3066', font: '600 48px "Hind Vadodara", sans-serif', height: 90 }, 2.8), from(plot, 4.7, 2.2), 0.8);
    tag(label('', { width: 128, height: 128, bg: PAINT[shop.need], line: '#ffffffb0', icon: NEEDS[shop.need].icon }, 1.3), from(plot, -4.6, 2.6), 4.9);
    const door = from(store, 0, 4);
    const above = from(store, 0, 3.3);
    const corner = from(store, 3.7, 3.4);
    targets.push({ type: 'shop', id: shop.id, x: door.x, z: door.z, store, badgeAt: [above.x, 5.4, above.z], cornerAt: [corner.x, 4.9, corner.z] });
  });

  for (const place of PLACES) {
    const g = new THREE.Group();
    const [title, height, w, d, dz = 0, top = 0] = MODELS[place.kind](g);
    draft.add(put(g, place));
    wall(place, 0, dz, w, d, place.kind === 'pg' ? 15.3 : top);
    const board = label(title, { bg: PAINT.kirana, line: '#ffffffb0', height: 90, font: '46px Shrikhand, serif' }, 5.5);
    const p = from(place, 0, 2.7);
    board.position.set(p.x, height, p.z);
    draft.add(board);
  }

  // Three of the locals have a stall beside them. More street vendors make the area feel busy.
  const OWN = {
    chai: ['chai', 0xff5a5a, [0xc98d5b, 0xc98d5b, 0xc98d5b, 0xb8b8bd]],
    flower: ['flowers', 0xff2e88, [0xe8743b, 0xf2c230, 0xffffff, 0xc2387a, 0xe8743b, 0xf2c230, 0xffffff, 0xc2387a]],
    juice: ['juice', 0xff9a3d, [0xf08a24, 0xf08a24, 0xd8392b, 0xf2c230, 0x7fbf4d, 0xf08a24, 0xd8392b]],
  };
  const carts = [];
  for (const [id, [sells, color, goods]] of Object.entries(OWN)) carts.push({ ...LOCAL_CARTS[id], color, sells, goods });
  CARTS.forEach((spot, i) => carts.push({ ...spot, color: [0x1f7f96, 0x2f8a55, 0xc9962a, 0xb8602c, 0x6b46a0, 0xb02c5e][i % 6], sells: 'veg', seller: from(spot, 0, -1.4), goods: Array.from({ length: 12 }, (_, k) => [0xd8392b, 0xf2c230, 0x7fbf4d, 0xe87fb0][(k + i) % 4]) }));
  carts.forEach((c, i) => {
    draft.add(put(cart(c.color, c.goods), c));
    wall(c, 0, 0, 3.1, 1.4);
    world.roof(c.x, c.z, 2.1, 1.2, c.turn, 2, 4);
    if (!c.seller) return;
    draft.add(put(person({ shirt: c.color, hair: i % 2 ? 0x20160f : 0x6b625c }), c.seller));
    wall(c.seller, 0, 0, 0.5, 0.5);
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
  for (const [id, spot] of Object.entries(LOCAL_SPOTS)) {
    const g = put(person(looks[id]), spot);
    scene.add(g);
    tag(label(LOCALS[id].name, { bg: PAINT.people, line: '#ffffffb0', shade: '#0b2e30', height: 108, font: '56px Shrikhand, serif' }, 2.5), spot, 3.6);
    const mood = label('', { width: 128, height: 128, icon: 'drop', fg: '#4cc3d9' }, 0.9);
    mood.position.set(spot.x + 0.7, 3, spot.z + 0.3);
    mood.visible = false;
    scene.add(mood);
    locals[id] = { g, mood, home: spot.turn, motion: {} };
    wall(spot, 0, 0, 0.5, 0.5);
    targets.push({ type: 'local', id, x: spot.x, z: spot.z });
  }

  HOUSES.forEach((house, i) => {
    const { h } = house;
    const g = put(new THREE.Group(), house);
    box(g, 7.2, h, 6, PASTEL[(i * 5) % 6], 0, h / 2, 0);
    box(g, 5, 2, 4, 0xffffff, 0, h + 1, 0);
    windows(g, { z: 3.02, width: 6.6, from: 2.2, to: h, seed: i });
    box(g, 7.3, 0.18, 0.18, neon(NEON[i % 5]), 0, h, 3);
    draft.add(g);
    // A little wider than the house, so nobody gets stuck in the narrow gaps between two of them.
    wall(house, 0, 0, 8.8, 6.2, h);
  });

  TREES.forEach((t, i) => { palm(draft, t.x, t.z, palmHeight(i)); wall(t, 0, 0, 0.3, 0.3, 5); });
  const lampSpots = LAMPS.map((lamp) => {
    const g = put(new THREE.Group(), lamp);
    cyl(g, 0.07, 0.1, 4.6, 0x4a4658, 0, 2.3, 0, 6);
    box(g, 0.12, 0.1, 1.5, 0x4a4658, 0, 4.6, 0.6);
    box(g, 0.35, 0.12, 0.7, neon(0xffd9a0), 0, 4.5, 1.1);
    draft.add(g);
    wall(lamp, 0, 0, 0.3, 0.3);
    return from(lamp, 0, 1.1);
  });
  for (const p of POLES) wall(p, 0, 0, 0.36, 0.36, 9);
  for (const s of [...SIGNS.map((o) => o.at && [o.at, 1.5]), [LAKE_SIGN, 1.3]]) if (s) for (const side of [-1, 1]) wall(s[0], side * s[1], 0, 0.16, 0.16);

  // Nobody walks or drives into the water.
  for (const line of BANK) line.forEach(([x, z], i) => {
    const [nx, nz] = line[(i + 1) % line.length];
    world.add((x + nx) / 2, (z + nz) / 2, Math.hypot(nx - x, nz - z) / 2, 0.12, { turn: Math.atan2(z - nz, nx - x) });
  });

  // Simple roads and water, until the finished ones are there.
  function layDraft() {
    const kit = new Kit();
    const plain = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
    layRoads(kit, { road: plain(0x4a4658), kerb: plain(0xf6ecec), line: plain(0xffe08a) });
    const g = new THREE.Group();
    kit.build(g);
    for (const line of [TALAV, POND]) add(g, flat(line, 0.07), 0x2aa9c4);
    g.traverse((o) => { o.castShadow = false; });
    draft.add(g);
  }

  return { targets, tags, carts, locals, lampSpots, layDraft };
}
