// The vendors the player added on the map, in 3D: a cart, a name board, a seller and a note above it.
import * as THREE from 'three';
import { VENDOR_KINDS } from './game.js';
import { ROADS, TREES, along, nearestRoad, nearJoint, otherRoad, fromWater, toLocal, toWorld } from './layout.js';
import { drawn } from './real.js';
import { buildCart } from './shops.js';
import { someLook } from './crowd.js';

const COLOR = { fruit: 0xc9402c, veg: 0x2f8a55, snacks: 0xd0861c, chai: 0x9a5a32, juice: 0xd9681f, flowers: 0xb02c5e, ironing: 0x2c5f9e, other: 0x6b46a0 };
const HALF = { x: 1.95, z: 1.1 }; // the cart seen from above
const BESIDE = 4.95; // how far a cart stands from the middle of the road
const SELLER = 1.15; // how far behind the cart the seller stands
const BOARD = 4.62; // the height of the name board
const numberOf = (id) => [...id].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7);

function boardPicture({ kind, name }) {
  const color = `#${COLOR[kind].toString(16).padStart(6, '0')}`;
  return drawn(1024, 236, (c) => {
    c.fillStyle = color;
    c.fillRect(0, 0, 1024, 236);
    const shade = c.createLinearGradient(0, 0, 0, 236);
    shade.addColorStop(0, '#fff2');
    shade.addColorStop(1, '#0007');
    c.fillStyle = shade;
    c.fillRect(0, 0, 1024, 236);
    c.fillStyle = '#ffe9b0';
    c.fillRect(0, 176, 1024, 60);
    c.strokeStyle = '#ffe9b0';
    c.lineWidth = 6;
    c.strokeRect(13, 13, 998, 150);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '900 104px Georgia, "Nirmala UI", serif';
    c.fillStyle = '#0007';
    c.fillText(name, 517, 95, 940);
    c.fillStyle = '#fff8e2';
    c.fillText(name, 512, 90, 940);
    c.font = '800 38px system-ui, "Nirmala UI", sans-serif';
    c.fillStyle = '#3a1408';
    c.fillText(VENDOR_KINDS[kind].line, 512, 207, 960);
  });
}

export function createStalls({ scene, world, targets, simple, addPerson, dropPerson, setNotes, turnTo, busyWith }) {
  const stalls = new Map();
  let finished = null; // { M, own, signs } when the real graphics are ready

  // Every place beside a road where a cart could stand. It faces the road, with the seller behind it.
  const places = ROADS.flatMap((road) => [1, -1].flatMap((side) => {
    const out = [];
    for (let s = 2; s < road.length - 2; s += 1) {
      const p = along(road, s, side * BESIDE);
      if (!world.outside(p.x, p.z, 2.4) && !nearJoint(p.x, p.z, 8) && otherRoad(road, p.x, p.z) > BESIDE && fromWater(p.x, p.z) > 2.2) out.push({ x: +p.x.toFixed(2), z: +p.z.toFixed(2), turn: nearestRoad(p.x, p.z).turn });
    }
    return out;
  }));

  function isFree(spot) {
    // Points over the cart and its seller.
    for (let a = -HALF.x; a <= HALF.x; a += HALF.x / 3) for (const b of [-1.45, -0.7, 0, HALF.z]) if (world.hit(...toWorld(spot, a, b), 0.12)) return false;
    // No tree between the cart and its road.
    if (TREES.some((t) => { const [a, b] = toLocal(spot, t.x, t.z); return Math.abs(a) < 2 && b > -1 && b < 4; })) return false;
    // Doors, people and parked vehicles stay reachable.
    if (targets.some((t) => (t.type === 'shop' ? Math.hypot(spot.x - t.x, spot.z - t.z) < 5.6 : t.type === 'local' && !t.passing && Math.hypot(spot.x - t.x, spot.z - t.z) < 3.4))) return false;
    return !busyWith().some(([bx, bz, room]) => Math.hypot(spot.x - bx, spot.z - bz) < room);
  }

  function build(v) {
    const n = numberOf(v.id);
    const { turn } = nearestRoad(v.x, v.z);
    const spot = { x: v.x, z: v.z, turn };
    const g = new THREE.Group();
    g.position.set(v.x, 0, v.z);
    g.rotation.y = turn;
    const picture = boardPicture(v);
    const sign = new THREE.MeshStandardMaterial({ map: picture, emissiveMap: picture, emissive: 0xffffff, emissiveIntensity: 0.1, roughness: 0.45 });
    g.add(finished ? buildCart(finished.M, finished.own, COLOR[v.kind], v.kind, n) : simple.cart(COLOR[v.kind], Array.from({ length: 12 }, (_, i) => [COLOR[v.kind], 0xf2c230, 0xf4efe4][i % 3])));
    // The name is on both sides of the board, so it can be read from the road and from behind.
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.92, 0.07), new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 0.8 }));
    frame.position.y = BOARD;
    frame.castShadow = true;
    for (const side of [0, Math.PI]) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(3.58, 0.825), sign);
      face.rotation.y = side;
      face.position.set(0, BOARD, side ? -0.04 : 0.04);
      g.add(face);
    }
    g.add(frame);
    scene.add(g);

    const seller = new THREE.Group();
    const [sx, sz] = toWorld(spot, 0, -SELLER);
    seller.position.set(sx, 0, sz);
    seller.rotation.y = g.rotation.y;
    scene.add(seller);
    const body = finished ? addPerson(seller, { ...someLook(n), woman: v.woman }) : null;
    if (!body) seller.add(simple.person({ shirt: COLOR[v.kind], bun: v.woman }));
    finished?.signs.push(sign);

    const solid = world.add(v.x, v.z, HALF.x - 0.1, HALF.z - 0.2, { turn });
    const roof = world.roof(v.x, v.z, 2.1, 1.2, turn, 2, BOARD + 0.6);
    const target = { type: 'vendor', id: v.id, x: v.x, z: v.z, badgeAt: [v.x, 0, v.z], boardAt: BOARD + 0.6 };
    targets.push(target);
    stalls.set(v.id, { v, g, seller, body, sign, solid, roof, target, home: g.rotation.y });

    const rows = v.stars ? [{ name: 'My rating', stars: v.stars, text: v.note, up: v.stars > 2 }] : v.note ? [{ name: v.note, stars: 0, text: '' }] : [];
    setNotes(v.id, rows, v.price ? { text: v.price, good: true } : null, 0, 'Added by me');
  }

  function remove(id) {
    const { g, seller, sign, solid, roof, target } = stalls.get(id);
    setNotes(id, [], null);
    dropPerson(seller);
    g.traverse((o) => o.geometry?.dispose());
    sign.map.dispose();
    sign.dispose();
    g.removeFromParent();
    seller.removeFromParent();
    world.remove(solid);
    world.remove(roof);
    targets.splice(targets.indexOf(target), 1);
    if (finished) finished.signs.splice(finished.signs.indexOf(sign), 1);
    stalls.delete(id);
  }

  return {
    get: (id) => stalls.get(id),
    set(list) {
      for (const [id, { v }] of [...stalls]) if (!list.includes(v)) remove(id);
      for (const v of list) if (!stalls.has(v.id)) build(v);
    },
    // Swaps the simple carts for finished ones.
    finish(parts) {
      const list = [...stalls.values()].map(({ v }) => v);
      for (const { id } of list) remove(id);
      finished = parts;
      list.forEach(build);
    },
    // Every place where a cart fits, for the map.
    freeCells: () => places.filter(isFree).map(({ x, z }) => [x, z]),
    // Sellers look at the player who comes close.
    turn(dt, player) {
      for (const { seller, home } of stalls.values()) {
        const px = player.x - seller.position.x;
        const pz = player.z - seller.position.z;
        seller.rotation.y += turnTo(seller.rotation.y, Math.hypot(px, pz) < 8 ? Math.atan2(px, pz) : home) * Math.min(1, dt * 4);
      }
    },
  };
}
