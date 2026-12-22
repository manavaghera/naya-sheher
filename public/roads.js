// The real roads of the area as 3D: asphalt, kerbs, paint, street signs, and the two lakes.
import * as THREE from 'three';
import { drawn, grime } from './real.js';
import { ROADS, ROAD_HALF, JOINTS, TALAV, TALAV_AT, POND, SIGNS, LAKE_SIGN, BOUNDS, along, otherRoad, nearJoint } from './layout.js';

const rnd = (n) => { const s = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s); };

function shape(points, uvs) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs.flat(), 2));
  g.computeVertexNormals();
  return g;
}
// A strip along a road. profile: points across it as [side, height], from the left to the right.
function strip(road, from, to, profile, uv, step = 1) {
  const points = [];
  const uvs = [];
  const count = Math.max(1, Math.round((to - from) / step));
  const at = (i) => { const s = from + ((to - from) * i) / count; return profile.map(([side, y]) => { const p = along(road, s, side); return { p: [p.x, y, p.z], uv: uv(p, s, side, y) }; }); };
  let last = at(0);
  for (let i = 1; i <= count; i++) {
    const next = at(i);
    for (let j = 0; j < profile.length - 1; j++) for (const q of [last[j], next[j + 1], next[j], last[j], last[j + 1], next[j + 1]]) { points.push(q.p); uvs.push(q.uv); }
    last = next;
  }
  return shape(points, uvs);
}
const onMap = (size) => (p) => [p.x / size, p.z / size];

// Parts of a road side that no other road crosses.
function openParts(road, side, room) {
  const parts = [];
  let from = null;
  for (let s = 0; s <= road.length; s += 0.25) {
    const p = along(road, s, side);
    const free = otherRoad(road, p.x, p.z) > room && s < road.length - 0.3;
    if (free) from ??= s;
    else if (from !== null) { if (s - from > 1) parts.push([from, s - 0.25]); from = null; }
  }
  return parts;
}

// roadPaint: the material of the asphalt. The simple version uses the same shapes with plain colours.
export function layRoads(kit, { road, kerb, line }) {
  ROADS.forEach((r, n) => {
    kit.geo(road, strip(r, 0, r.length, [[ROAD_HALF, 0.03 + n * 0.003], [-ROAD_HALF, 0.03 + n * 0.003]], onMap(5)));
    for (const side of [1, -1]) {
      const [a, b] = [side * ROAD_HALF, side * (ROAD_HALF + 0.3)];
      const cut = side > 0 ? [[b, 0], [b, 0.17], [a, 0.17], [a, 0]] : [[a, 0], [a, 0.17], [b, 0.17], [b, 0]];
      for (const [from, to] of openParts(r, side * (ROAD_HALF + 0.15), ROAD_HALF)) kit.geo(kerb, strip(r, from, to, cut, (p, s, w, y) => [(w + y) / 3.4, s / 3.4], 1.5));
      for (const [from, to] of openParts(r, side * (ROAD_HALF - 0.35), ROAD_HALF + 0.6)) kit.geo(line, strip(r, from, to, [[side * (ROAD_HALF - 0.35) + 0.05, 0.05], [side * (ROAD_HALF - 0.35) - 0.05, 0.05]], onMap(1), 2));
    }
    for (let s = 1; s < r.length - 2; s += 3.6) {
      const p = along(r, s + 0.8);
      if (otherRoad(r, p.x, p.z) > ROAD_HALF + 3.6) kit.geo(line, strip(r, s, s + 1.6, [[0.075, 0.05], [-0.075, 0.05]], onMap(1)));
    }
    // Zebra stripes before every crossing.
    for (const j of JOINTS) for (let s = 2; s < r.length - 2; s += 0.5) {
      const d = Math.hypot(along(r, s).x - j.x, along(r, s).z - j.z);
      if (Math.abs(d - 5.6) > 0.25 || otherRoad(r, along(r, s).x, along(r, s).z) > 6.5 || otherRoad(r, along(r, s).x, along(r, s).z) < 3.8) continue;
      for (let w = -2.6; w <= 2.6; w += 0.75) kit.geo(line, strip(r, s - 0.8, s + 0.8, [[w + 0.2, 0.051], [w - 0.2, 0.051]], onMap(1)));
      s += 3;
    }
  });
}

/* ---------- Water ---------- */

// The outline moved outwards.
function grow(line, by) {
  const area = line.reduce((sum, [x, z], i) => { const [nx, nz] = line[(i + 1) % line.length]; return sum + x * nz - nx * z; }, 0);
  return line.map((p, i) => {
    const [a, b] = [line.at(i - 1), line[(i + 1) % line.length]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const out = Math.sign(area) * by;
    return [p[0] + ((b[1] - a[1]) / long) * out, p[1] - ((b[0] - a[0]) / long) * out];
  });
}
export const BANK = [TALAV, POND].map((line) => grow(line, 0.75));

function belt(a, ya, b, yb) {
  const points = [];
  const uvs = [];
  for (let i = 0; i < a.length; i++) {
    const n = (i + 1) % a.length;
    const quad = [[a[i], ya], [a[n], ya], [b[n], yb], [b[i], yb]].map(([[x, z], y]) => ({ p: [x, y, z], uv: [(x + y) / 3.4, (z + y) / 3.4] }));
    for (const q of [0, 1, 2, 0, 2, 3]) { points.push(quad[q].p); uvs.push(quad[q].uv); }
  }
  const g = shape(points, uvs);
  // Steps and walls look up or outwards, whichever way round the outline runs.
  if (g.attributes.normal.getY(0) < -0.1) {
    for (let i = 0; i < points.length; i += 3) [points[i + 1], points[i + 2], uvs[i + 1], uvs[i + 2]] = [points[i + 2], points[i + 1], uvs[i + 2], uvs[i + 1]];
    return shape(points, uvs);
  }
  return g;
}
export const flat = (line, y) => {
  const g = new THREE.ShapeGeometry(new THREE.Shape(line.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2);
  return g.translate(0, y, 0);
};

// Stone steps go down to the water, like at every old talav.
export function fillLakes(kit, M, pond) {
  const stone = Object.assign(M.concrete.clone(), { userData: { tile: 3.4 }, side: THREE.DoubleSide });
  stone.onBeforeCompile = M.concrete.onBeforeCompile;
  stone.customProgramCacheKey = M.concrete.customProgramCacheKey;
  for (const line of [TALAV, POND]) {
    kit.geo(pond, flat(line, 0.07));
    const [a, b, c, d] = [0.02, 0.3, 0.6, 0.95].map((by) => grow(line, by));
    kit.geo(stone, belt(a, 0.02, a, 0.16));
    kit.geo(stone, belt(a, 0.16, b, 0.16));
    kit.geo(stone, belt(b, 0.16, b, 0.3));
    kit.geo(stone, belt(b, 0.3, c, 0.3));
    kit.geo(stone, belt(c, 0.3, c, 0.44));
    kit.geo(stone, belt(c, 0.44, d, 0.44));
    kit.geo(stone, belt(d, 0.44, d, 0));
  }
  // Lotus pads, flowers and a wooden boat on Bapod Talav.
  const [cx, cz] = TALAV_AT;
  const pad = M.plain(0x3f7a35, 0.5);
  const petal = M.plain(0xe58ab0, 0.6);
  for (let i = 0; i < 46; i++) {
    const [ex, ez] = TALAV[Math.floor(rnd(i) * TALAV.length)];
    const t = 0.55 + rnd(i + 40) * 0.36;
    const [x, z] = [cx + (ex - cx) * t, cz + (ez - cz) * t];
    kit.geo(pad, new THREE.CircleGeometry(0.2 + rnd(i + 80) * 0.2, 16, 0.3, 5.9), x, 0.085 + i * 0.0006, z, -Math.PI / 2, 0, rnd(i + 9) * 6);
    if (i % 4 === 0) for (let q = 0; q < 8; q++) kit.geo(petal, new THREE.SphereGeometry(0.1, 6, 5).scale(0.5, 1.3, 0.3), x + Math.sin(q * 0.785) * 0.07, 0.2, z + Math.cos(q * 0.785) * 0.07, Math.cos(q * 0.785) * 0.6, 0, -Math.sin(q * 0.785) * 0.6);
  }
  const keep = kit.place.clone();
  kit.place.makeRotationY(0.9).setPosition(cx + 0.5, 0, cz + 1.5);
  const hull = new THREE.MeshStandardMaterial({ color: 0x6d3a1f, roughness: 0.6, side: THREE.DoubleSide });
  kit.geo(hull, new THREE.SphereGeometry(1, 26, 12, 0, 6.2832, Math.PI / 2, Math.PI / 2).scale(1.9, 0.6, 0.66), 0, 0.55, 0);
  kit.geo(M.wood, new THREE.TorusGeometry(1, 0.045, 6, 40).scale(1.9, 0.66, 1), 0, 0.55, 0, Math.PI / 2);
  for (const s of [-0.8, 0.1, 0.9]) kit.box(M.wood, 0.26, 0.05, 1.1, s, 0.44, 0);
  kit.place.copy(keep);
}

/* ---------- Signs ---------- */

// A green or blue board with the name in English and Gujarati, readable from both sides.
function nameBoard(kit, M, signs, { name, local }, { x, z, turn }, back, w = 3.6, high = 3.3) {
  const picture = drawn(1024, 300, (c, cw, ch) => {
    c.fillStyle = back;
    c.fillRect(0, 0, cw, ch);
    c.strokeStyle = '#fff';
    c.lineWidth = 9;
    c.strokeRect(16, 16, cw - 32, ch - 32);
    c.textAlign = 'center';
    c.fillStyle = '#fff';
    c.font = '800 104px "Nirmala UI", "Noto Sans Gujarati", system-ui, sans-serif';
    c.fillText(local, cw / 2, 132, cw - 90);
    c.font = '800 82px system-ui, sans-serif';
    c.fillText(name.toUpperCase(), cw / 2, 240, cw - 90);
    grime(c, cw, ch, 0.06);
  });
  const face = new THREE.MeshStandardMaterial({ map: picture, emissiveMap: picture, emissive: 0xffffff, emissiveIntensity: 0.1, roughness: 0.45 });
  signs.push(face);
  const keep = kit.place.clone();
  kit.place.makeRotationY(turn).setPosition(x, 0, z);
  const h = (w * 300) / 1024;
  for (const s of [-1, 1]) kit.cyl(M.steel, 0.05, 0.05, high + h / 2, s * (w / 2 - 0.3), (high + h / 2) / 2, 0, 0, 0, 0, 10);
  kit.box(M.steel, w + 0.1, h + 0.1, 0.05, 0, high, 0);
  kit.geo(face, new THREE.PlaneGeometry(w, h), 0, high, 0.035);
  kit.geo(face, new THREE.PlaneGeometry(w, h), 0, high, -0.035, 0, Math.PI);
  kit.place.copy(keep);
}

export function putSigns(kit, M, signs) {
  for (const s of SIGNS) if (s.at) nameBoard(kit, M, signs, s, s.at, '#0b6b3a');
  nameBoard(kit, M, signs, { name: 'Bapod Talav', local: 'બાપોદ તળાવ' }, LAKE_SIGN, '#14508c', 3.2, 3);
}

// Yellow barricades where the playable part of a road ends.
export const ENDS = ROADS.flatMap((road) => {
  const out = [];
  let was = null;
  for (let s = 0; s <= road.length; s += 0.5) {
    const p = along(road, s);
    const inside = p.x > BOUNDS.minX + 1.2 && p.x < BOUNDS.maxX - 1.2 && p.z > BOUNDS.minZ + 1.2 && p.z < BOUNDS.maxZ - 1.2;
    if (was !== null && inside !== was && !nearJoint(p.x, p.z, 4)) out.push(p);
    was = inside;
  }
  return out;
});
export function putBarricades(kit, M) {
  const yellow = M.plain(0xe0a90f, 0.5);
  const word = drawn(512, 128, (c) => {
    c.fillStyle = '#e0a90f';
    c.fillRect(0, 0, 512, 128);
    c.fillStyle = '#14100a';
    c.font = '900 74px system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText('ROAD CLOSED', 256, 90, 480);
    grime(c, 512, 128, 0.2);
  });
  const face = new THREE.MeshStandardMaterial({ map: word, roughness: 0.6, side: THREE.DoubleSide });
  for (const p of ENDS) for (const side of [-1.55, 1.55]) {
    kit.place.makeRotationY(p.turn).setPosition(p.x + Math.cos(p.turn) * side, 0, p.z - Math.sin(p.turn) * side);
    for (const s of [-1.2, 1.2]) for (const d of [-0.35, 0.35]) kit.cyl(M.steel, 0.035, 0.035, 1.75, s, 0.86, d * 0.6, d > 0 ? -0.24 : 0.24, 0, 0, 8);
    for (const y of [0.55, 1.1]) kit.box(yellow, 2.7, 0.32, 0.04, 0, y, 0.12);
    for (const s of [1, -1]) kit.geo(face, new THREE.PlaneGeometry(1.7, 0.42), 0, 1.62, s * 0.05, 0, s > 0 ? 0 : Math.PI);
  }
  kit.place.identity();
}
