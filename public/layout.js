// Where everything stands in the real part of Vadodara. Pure numbers, no 3D, so it can be tested in Node.
// A turn is an angle around the up axis. Something with turn 0 faces +z, which is south.
import { AREA } from './area.js';
import { SHOPS } from './game.js';

export const ROAD_HALF = 3.1; // the asphalt, from the middle to the kerb
const PLOT_AT = 11; // how far a building plot stands from the middle of the road
const LOT = { w: 7.3, back: 4.2, front: 4.5 }; // the room a plot needs, seen from its own middle
export const BOUNDS = { minX: -64, maxX: 66, minZ: -58, maxZ: 60 };

const hash = (n) => { const s = Math.sin(n * 91.7 + 3.3) * 43758.5453; return s - Math.floor(s); };
export const toWorld = ({ x, z, turn }, lx, lz) => [x + lx * Math.cos(turn) + lz * Math.sin(turn), z - lx * Math.sin(turn) + lz * Math.cos(turn)];
export const toLocal = ({ x, z, turn }, wx, wz) => [(wx - x) * Math.cos(turn) - (wz - z) * Math.sin(turn), (wx - x) * Math.sin(turn) + (wz - z) * Math.cos(turn)];

/* ---------- Roads ---------- */

// A smooth line through the points, with a point about every unit.
function smooth(line) {
  const out = [];
  for (let i = 0; i < line.length - 1; i++) {
    const [p0, p1, p2, p3] = [line[Math.max(0, i - 1)], line[i], line[i + 1], line[Math.min(line.length - 1, i + 2)]];
    const steps = Math.max(2, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1])));
    // Centripetal timing keeps the curve from swinging out at uneven points.
    const gap = (a, b) => Math.max(0.001, Math.hypot(b[0] - a[0], b[1] - a[1]) ** 0.5);
    const [t1, t2, t3] = [gap(p0, p1), gap(p0, p1) + gap(p1, p2), gap(p0, p1) + gap(p1, p2) + gap(p2, p3)];
    for (let s = 0; s < steps; s++) {
      const t = t1 + ((t2 - t1) * s) / steps;
      const mix = (a, b, ta, tb) => (tb - ta < 0.002 ? b : [0, 1].map((k) => (a[k] * (tb - t) + b[k] * (t - ta)) / (tb - ta)));
      const a1 = mix(p0, p1, 0, t1);
      const a2 = mix(p1, p2, t1, t2);
      const a3 = t3 - t2 < 0.002 ? p2 : mix(p2, p3, t2, t3);
      out.push(mix(mix(a1, a2, 0, t2), mix(a2, a3, t1, t3), t1, t2));
    }
  }
  out.push(line.at(-1));
  return out;
}

function measure(points) {
  let s = 0;
  const path = points.map(([x, z], i) => {
    if (i) s += Math.hypot(x - points[i - 1][0], z - points[i - 1][1]);
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
    return { x, z, s, turn: Math.atan2(b[0] - a[0], b[1] - a[1]) };
  });
  return { path, length: s };
}

// Roads run on past the edge of the area, so they fade into the distance instead of stopping.
const longer = (line, name) => {
  const on = ([ax, az], [bx, bz], far) => { const d = Math.hypot(bx - ax, bz - az); return [bx + ((bx - ax) / d) * far, bz + ((bz - az) / d) * far]; };
  const start = name === 'Bapod Road' ? [] : [on(line[1], line[0], 34)];
  return [...start, ...line, on(line.at(-2), line.at(-1), 34)];
};
export const ROADS = AREA.roads.map(({ name, local, line }) => ({ name, local, ...measure(smooth(longer(line, name))) }));

const spin = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
// The place at a distance along a road, moved sideways. A positive side is to the left of the driving direction.
export function along(road, s, side = 0) {
  const { path, length } = road;
  const want = Math.max(0, Math.min(length, s));
  let i = Math.min(path.length - 2, Math.max(0, Math.floor((want / length) * (path.length - 1))));
  while (i > 0 && path[i].s > want) i--;
  while (i < path.length - 2 && path[i + 1].s < want) i++;
  const [a, b] = [path[i], path[i + 1]];
  const t = (want - a.s) / (b.s - a.s || 1);
  const turn = a.turn + spin(a.turn, b.turn) * t;
  return { x: a.x + (b.x - a.x) * t + Math.cos(turn) * side, z: a.z + (b.z - a.z) * t - Math.sin(turn) * side, turn };
}

// The closest road: how far its middle is, how far along it, and which side the point is on.
export function nearestRoad(x, z) {
  let best = { far: Infinity };
  for (const road of ROADS) {
    for (let i = 1; i < road.path.length; i++) {
      const a = road.path[i - 1];
      const b = road.path[i];
      const long = b.s - a.s || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / long ** 2));
      const far = Math.hypot(a.x + (b.x - a.x) * t - x, a.z + (b.z - a.z) * t - z);
      if (far < best.far) best = { road, far, s: a.s + long * t, x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
    }
  }
  best.turn = Math.atan2(best.x - x, best.z - z); // looking at the road from the point
  return best;
}

export const CROSSINGS = AREA.crossings.map(({ name, local, at }) => ({ name, local, x: at[0], z: at[1] }));
// Where Bapod Road leaves the ring road there is no named crossing, but the kerb has to open too.
export const JOINTS = [...CROSSINGS, { x: ROADS[4].path[0].x, z: ROADS[4].path[0].z }];
export const nearJoint = (x, z, room) => JOINTS.some((j) => Math.hypot(j.x - x, j.z - z) < room);
// Distance to every road except one, to find out where roads run into each other.
export const otherRoad = (road, x, z) => Math.min(...ROADS.filter((r) => r !== road).map((r) => Math.min(...r.path.map((p) => Math.hypot(p.x - x, p.z - z)))));

/* ---------- Water ---------- */

const LAKE_MOVE = -4.4; // The real lake almost touches the road. A little to the west leaves room for people.
const middleOf = (line) => [line.reduce((s, p) => s + p[0], 0) / line.length, line.reduce((s, p) => s + p[1], 0) / line.length];
const calm = (line, step) => smooth([...line.filter((_, i) => i % step === 0), line[0]]).slice(0, -1);
export const TALAV = calm(AREA.talav.map(([x, z]) => [x + LAKE_MOVE, z]), 2);
export const POND = calm(AREA.pond, 2);
export const TALAV_AT = middleOf(TALAV);
export const POND_AT = middleOf(POND);
const inside = (line, x, z) => {
  let odd = false;
  for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
    const [ax, az] = line[i];
    const [bx, bz] = line[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
  }
  return odd;
};
const shoreAt = (line, x, z) => Math.min(...line.map((p) => Math.hypot(p[0] - x, p[1] - z)));
// How far a point is from the water. Below 0 is in it.
export const fromWater = (x, z) => Math.min(...[TALAV, POND].map((line) => (inside(line, x, z) ? -shoreAt(line, x, z) : shoreAt(line, x, z))));

/* ---------- Plots ---------- */

const corners = (o, { w, back, front }) => [[-w, -back], [w, -back], [w, front], [-w, front]].map(([a, b]) => toWorld(o, a, b));
// Two turned rectangles touch unless some side of one keeps them apart.
function touch(a, b) {
  for (const turn of [a.turn, a.turn + Math.PI / 2, b.turn, b.turn + Math.PI / 2]) {
    const [ax, az] = [Math.sin(turn), Math.cos(turn)];
    const range = (o) => { const v = o.corners.map(([x, z]) => x * ax + z * az); return [Math.min(...v), Math.max(...v)]; };
    const [a0, a1] = range(a);
    const [b0, b1] = range(b);
    if (a1 <= b0 || b1 <= a0) return false;
  }
  return true;
}
const used = [];
function claim(o, size, { water = 1.6, street = 5.4, edge = 0 } = {}) {
  const lot = { ...o, corners: corners(o, size) };
  const rim = lot.corners.flatMap((c, i) => { const n = lot.corners[(i + 1) % 4]; return [0, 0.25, 0.5, 0.75].map((t) => [c[0] + (n[0] - c[0]) * t, c[1] + (n[1] - c[1]) * t]); });
  if (rim.some(([x, z]) => x < BOUNDS.minX - edge || x > BOUNDS.maxX + edge || z < BOUNDS.minZ - edge || z > BOUNDS.maxZ + edge || fromWater(x, z) < water || nearestRoad(x, z).far < street)) return null;
  if (used.some((u) => Math.hypot(u.x - o.x, u.z - o.z) < 24 && touch(u, lot))) return null;
  used.push(lot);
  return lot;
}
// A plot beside a road, looking at it.
const beside = (road, s, side, at = PLOT_AT) => {
  const p = along(road, s, side * at);
  return { x: p.x, z: p.z, turn: p.turn - (side * Math.PI) / 2, road, s, side };
};

// The player's own house and Shree Kirana stand side by side, on the straight part before Vrundavan char rasta.
const [waghodia] = ROADS;
const homeS = nearestRoad(4, 37.5).s;
export const HOME = beside(waghodia, homeS, 1);
const home = [-8, 8].map((dx) => { const [x, z] = toWorld(HOME, dx, 0); return claim({ x, z, turn: HOME.turn }, LOT); });
home.forEach((lot) => Object.assign(lot, { s: nearestRoad(lot.x, lot.z).s, road: waghodia, side: 1 }));

const lots = [];
for (const road of ROADS) for (const side of [1, -1]) for (let s = 8; s < road.length - 8; s += 0.5) {
  const lot = claim(beside(road, s, side), LOT);
  if (lot) { lots.push(Object.assign(lot, { road, s, side })); s += 14; }
}

// Places go to fitting spots, then the shops spread over the rest.
const take = (x, z) => lots.splice(lots.reduce((best, l, i) => (Math.hypot(l.x - x, l.z - z) < Math.hypot(lots[best].x - x, lots[best].z - z) ? i : best), 0), 1)[0];
const PLACE_AT = { park: [TALAV_AT[0] + 8, TALAV_AT[1] - 16], station: [30, 50], office: [36, -6], garden: [-34, 24] };
export const PLACES = [
  { kind: 'pg', ...home[0] },
  ...Object.entries(PLACE_AT).map(([kind, [x, z]]) => ({ kind, ...take(x, z) })),
];
const kirana = SHOPS.findIndex((s) => s.name === 'Shree Kirana');
// Every k-th plot around the block, so shops of one kind do not stand together.
const ring = [...lots].sort((a, b) => Math.atan2(a.z - 5, a.x + 5) - Math.atan2(b.z - 5, b.x + 5));
const chosen = Array.from({ length: SHOPS.length - 1 }, (_, i) => ring[Math.floor(((i + 0.5) * ring.length) / (SHOPS.length - 1))]);
export const SHOP_PLOTS = SHOPS.map((shop, i) => ({ kind: 'S', shop, ...(i === kirana ? home[1] : chosen[i > kirana ? i - 1 : i]) }));

/* ---------- Houses in the gaps, behind the shops and around the area ---------- */

export const HOUSES = [];
{
  const spare = ring.filter((l) => !chosen.includes(l));
  for (const l of spare) used.splice(used.findIndex((u) => u.x === l.x && u.z === l.z), 1);
  const size = { w: 4, back: 3.3, front: 4 };
  const build = (o, from, more, edge) => {
    const lot = claim(o, size, { edge, street: 6.6, water: 3 });
    const n = HOUSES.length;
    if (lot) HOUSES.push({ x: o.x, z: o.z, turn: o.turn, h: from + Math.floor(hash(n) * more) * 3.2 });
    return lot;
  };
  for (const [at, from, more] of [[10.8, 7, 3], [20.5, 10, 4], [29.5, 13, 5], [38.5, 13, 6]]) {
    for (const road of ROADS) for (const side of [1, -1]) for (let s = -2; s < road.length + 2; s += 0.7) if (build(beside(road, s, side, at), from, more, 22)) s += 7.4;
  }
}

/* ---------- Things along the street ---------- */

// The juice seller stands between the lake and the ring road.
const lakeside = (() => {
  const { s } = nearestRoad(28.9, TALAV_AT[1] + 2);
  return beside(ROADS[1], s, along(ROADS[1], s, 1).x < along(ROADS[1], s).x ? 1 : -1, 4.7);
})();
const LOCAL_AT = { aunty: 'pg', chai: 'park', friend: 'office', auto: 'station', flower: 'garden' };
const placeOf = (kind) => PLACES.find((p) => p.kind === kind);
export const LOCAL_SPOTS = {
  ...Object.fromEntries(Object.entries(LOCAL_AT).map(([id, kind]) => { const p = placeOf(kind); const [x, z] = toWorld(p, -1, 6.3); return [id, { x, z, turn: p.turn }]; })),
  juice: { x: lakeside.x, z: lakeside.z, turn: lakeside.turn },
};
// Three of them have a cart beside them.
export const LOCAL_CARTS = Object.fromEntries(['chai', 'flower', 'juice'].map((id) => { const p = LOCAL_SPOTS[id]; const [x, z] = toWorld(p, 2.9, -0.6); return [id, { x, z, turn: p.turn }]; }));
// Vehicles the player can take, parked on the footpath: [kind, x, z, turn]
const parkedBy = (spot, dx, dz, turn) => { const [x, z] = toWorld(spot, dx, dz); return { x, z, turn: spot.turn + turn }; };
export const PARKED = [
  { name: 'scooter', ...parkedBy(HOME, 4.9, 6.4, Math.PI / 2) },
  { name: 'convertible', ...parkedBy(HOME, -14.5, 6.35, -Math.PI / 2) },
  { name: 'auto', ...parkedBy(LOCAL_SPOTS.auto, 3.6, -0.2, Math.PI / 2) },
  { name: 'scooter', ...parkedBy(LOCAL_SPOTS.chai, -3, 0.4, Math.PI / 2) },
  { name: 'scooter', ...parkedBy(LOCAL_SPOTS.juice, -3.4, 0.2, -Math.PI / 2) },
];
export const LAKE_SIGN = beside(ROADS[1], lakeside.s - 7.5, lakeside.side, 4.9);
const people = [LAKE_SIGN, ...Object.values(LOCAL_SPOTS), ...Object.values(LOCAL_CARTS), ...PARKED];

const doorway = (x, z, room) => [...SHOP_PLOTS, ...PLACES].some((p) => { const [a, b] = toLocal(p, x, z); return Math.abs(a) < room && b > 0 && b < 12; });
const inBounds = (p, more) => p.x > BOUNDS.minX - more && p.x < BOUNDS.maxX + more && p.z > BOUNDS.minZ - more && p.z < BOUNDS.maxZ + more;
const everyRoad = (step, side, at, ok) => ROADS.flatMap((road) => {
  const out = [];
  for (let s = 4; s < road.length - 4; s += 0.5) {
    const p = along(road, s, side * at);
    if (nearJoint(p.x, p.z, 8.5) || otherRoad(road, p.x, p.z) < 5 || fromWater(p.x, p.z) < 0.8 || !inBounds(p, 14) || !ok(p, road, s)) continue;
    out.push({ x: p.x, z: p.z, turn: p.turn - (side * Math.PI) / 2, road, s, side });
    s += step;
  }
  return out;
});
const awayFrom = (list, p, room) => list.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > room);
// More street vendors stand where two plots meet, so no shop front is hidden.
export const CARTS = [];
for (const side of [1, -1]) for (const p of everyRoad(3, side, 5, (q) => !doorway(q.x, q.z, 6.6) && awayFrom(people, q, 5.5))) if (CARTS.length < 9 && inBounds(p, -3) && awayFrom(CARTS, p, 21) && nearestRoad(p.x, p.z).far > 4.8) CARTS.push(p);
people.push(...CARTS);
export const COW = everyRoad(5, -1, 5.2, (q) => !doorway(q.x, q.z, 5.5) && inBounds(q, -6) && awayFrom(people, q, 5)).find((p) => p.road === ROADS[3] || p.road === ROADS[1]);
people.push(COW);
// Poles carry the wires on one side, lamps stand on the other, trees fill the free places.
export const POLES = everyRoad(16.5, 1, 3.95, (p) => !doorway(p.x, p.z, 2.2) && awayFrom(people, p, 2.6));
export const LAMPS = everyRoad(17, -1, 3.8, (p) => !doorway(p.x, p.z, 2.4) && awayFrom(people, p, 2.6));
export const TREES = [];
for (const side of [1, -1]) for (const p of everyRoad(3.2, side, 4.35, (q) => !doorway(q.x, q.z, 5.6) && awayFrom([...POLES, ...LAMPS], q, 2.2) && awayFrom(people, q, 3.6))) if (awayFrom(TREES, p, 6)) TREES.push(p);

// Strings of flags over the road, from one side to the other.
export const FLAGS = [[ROADS[0], homeS - 22, homeS + 18], [ROADS[2], 60, 100]].flatMap(([road, a, b]) => {
  const out = [];
  for (let s = a; s <= b; s += 8) out.push([along(road, s, 7.6), along(road, s + 2, -7.6)]);
  return out;
});
// A street sign at every crossing, on the first free corner.
export const SIGNS = CROSSINGS.map((c) => {
  for (const r of [6.6, 7.2, 8]) for (let a = 0.4; a < 6.6; a += 0.2) {
    const [x, z] = [c.x + Math.sin(a) * r, c.z + Math.cos(a) * r];
    if (nearestRoad(x, z).far > 4 && fromWater(x, z) > 1 && awayFrom([...POLES, ...LAMPS, ...TREES, ...people], { x, z }, 2) && !used.some((u) => { const [p, q] = toLocal(u, x, z); return Math.abs(p) < 5 && Math.abs(q) < 5; })) return { ...c, at: { x, z, turn: a + Math.PI } };
  }
  return { ...c, at: null };
});

// The people walking by keep to the footpath of one block each, and turn around at its end.
export const WALK_AT = 6.85;
export const WALKS = [];
for (const road of ROADS) for (const side of [1, -1]) {
  let from = null;
  for (let s = 3; s <= road.length - 3; s += 0.5) {
    const p = along(road, s, side * WALK_AT);
    const free = otherRoad(road, p.x, p.z) > 5 && fromWater(p.x, p.z) > 0.6 && p.x > BOUNDS.minX + 1 && p.x < BOUNDS.maxX - 1 && p.z > BOUNDS.minZ + 1 && p.z < BOUNDS.maxZ - 1 && s < road.length - 3.5;
    if (free) from ??= s;
    else if (from !== null) {
      if (s - from > 16) WALKS.push({ road, side, from, to: s - 0.5 });
      from = null;
    }
  }
}
WALKS.sort((a, b) => b.to - b.from - (a.to - a.from));

// One loop around the block for the traffic. Left-hand driving: one lane goes each way round.
export const LOOP = (() => {
  const [w, r, a, u] = ROADS;
  const [vr, aj, um, ma] = CROSSINGS;
  const part = (road, from, to) => {
    const [s0, s1] = [from, to].map((c) => nearestRoadOf(road, c.x, c.z));
    const steps = Math.ceil(Math.abs(s1 - s0) / 2);
    return Array.from({ length: steps }, (_, i) => { const p = along(road, s0 + ((s1 - s0) * i) / steps); return [p.x, p.z]; });
  };
  const line = [...part(r, vr, aj), ...part(a, aj, ma), ...part(u, ma, um), ...part(w, um, vr)];
  // Round the corners, so cars turn instead of snapping.
  let soft = line;
  for (let k = 0; k < 5; k++) soft = soft.map((p, i) => { const [b, n] = [soft.at(i - 1), soft[(i + 1) % soft.length]]; return [(b[0] + p[0] * 2 + n[0]) / 4, (b[1] + p[1] * 2 + n[1]) / 4]; });
  return measure([...soft, soft[0]]);
})();
function nearestRoadOf(road, x, z) {
  return road.path.reduce((best, p) => (Math.hypot(p.x - x, p.z - z) < Math.hypot(best.x - x, best.z - z) ? p : best)).s;
}

/* ---------- Where people stand ---------- */

// A point seen from a plot, as a place of its own.
export const from = (plot, lx, lz) => { const [x, z] = toWorld(plot, lx, lz); return { x, z, turn: plot.turn }; };
// The shop of a plot stands a little to the left of its landmark.
export const SHOP_SHIFT = -1;
export const shopOf = (plot) => from(plot, SHOP_SHIFT, 0);
export const markOf = (plot) => from(plot, 4.7, 0.4);
export const placeAt = (kind) => placeOf(kind);
export const START = (() => { const [x, z] = toWorld(HOME, 0, 8.6); return { x, z, turn: HOME.turn + Math.PI }; })();
