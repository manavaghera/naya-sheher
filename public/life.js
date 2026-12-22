// What moves by itself: people on the footpaths, traffic around the block, and the cow.
import { PASSERS } from './game.js';
import { WALKS, WALK_AT, LOOP, COW, along, toLocal } from './layout.js';
import { KINDS, spring, still } from './mover.js';
import { person, convertible, auto, cow, bake } from './draft.js';

const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
export const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
// The circles a vehicle takes up on the ground.
export const circlesOf = (kind, { x, z, turn }) => KINDS[kind].body.map(([at, r]) => ({ x: x + Math.sin(turn) * at, z: z + Math.cos(turn) * at, r }));

export function createLife({ scene, world, targets, onHorn }) {
  const PACE = [2.3, 2.1, 1.7, 2.5, 1.9, 2.4, 2.6, 1.8];
  const walkers = Object.keys(PASSERS).map((id, i) => {
    const walk = WALKS[i % WALKS.length];
    const g = person({ shirt: [0x6a7fd0, 0xd0a03a, 0xff2e88, 0x4c9a6a, 0xc95f5f, 0x22b8d8, 0xe0a0b8, 0xffd23f][i] });
    scene.add(g);
    const target = { type: 'local', id, passing: true, x: 0, z: 0 };
    targets.push(target);
    const w = { id, g, walk, target, pace: PACE[i], dir: i % 2 ? 1 : -1, s: walk.from + (walk.to - walk.from) * (0.2 + ((i * 0.37) % 0.6)), v: PACE[i], motion: { speed: PACE[i], turn: 0, look: null } };
    const p = along(walk.road, w.s, walk.side * WALK_AT);
    g.position.set(p.x, 0, p.z);
    g.rotation.y = p.turn + (w.dir < 0 ? Math.PI : 0);
    return w;
  });

  const traffic = [['convertible', 1, 0.02, 8, 0x22b8d8], ['auto', -1, 0.3, 6.6], ['convertible', -1, 0.62, 7.6, 0xffd23f], ['auto', 1, 0.55, 6.2]].map(([kind, dir, at, cruise, color]) => {
    const g = kind === 'auto' ? auto() : convertible(color);
    bake(g, new Set());
    scene.add(g);
    return { kind, dir, g, cruise, s: at * LOOP.length, v: cruise, x: 0, z: 0, turn: null, wait: 0, long: kind === 'auto' ? 2.1 : 2.9, pitch: still(), lean: still(), body: null, roll: null };
  });

  const gai = cow();
  gai.position.set(COW.x, 0, COW.z);
  gai.rotation.y = COW.turn + 1.2;
  scene.add(gai);
  world.add(COW.x, COW.z, 0.6, 1.1, { turn: gai.rotation.y });

  function moveWalker(w, dt, { player, onFoot, talkingTo }) {
    const { g, walk, motion } = w;
    const px = player.x - g.position.x;
    const pz = player.z - g.position.z;
    const far = Math.hypot(px, pz);
    // People stop and look at you when you come close, instead of walking through you.
    const stopped = talkingTo === w.id || (onFoot && far < 2.3);
    const p = along(walk.road, w.s, walk.side * WALK_AT);
    const heading = stopped ? Math.atan2(px, pz) : p.turn + (w.dir < 0 ? Math.PI : 0);
    const off = turnTo(g.rotation.y, heading);
    const rate = clamp(off * 5, -3.4, 3.4);
    g.rotation.y += rate * dt;
    // At the end of the walk they slow down, turn round, and go on.
    const left = w.dir > 0 ? walk.to - w.s : w.s - walk.from;
    if (left < 0.15) w.dir *= -1;
    const want = stopped ? 0 : Math.abs(off) > 0.7 ? 0 : Math.min(w.pace, 0.5 + left * 1.6);
    w.v += clamp(want - w.v, -7 * dt, 4 * dt);
    if (w.v < 0.04 && !want) w.v = 0;
    w.s = clamp(w.s + w.dir * w.v * dt, walk.from, walk.to);
    const q = along(walk.road, w.s, walk.side * WALK_AT);
    g.position.x = q.x;
    g.position.z = q.z;
    motion.speed = w.v;
    motion.turn = rate;
    const seen = turnTo(g.rotation.y, Math.atan2(px, pz));
    motion.look = onFoot && far < 7 && Math.abs(seen) < 1.7 ? seen : null;
    w.target.x = q.x;
    w.target.z = q.z;
  }

  const L = LOOP.length;
  const round = (s) => ((s % L) + L) % L;
  function moveCar(t, dt, others) {
    // How much free road is ahead, in this lane.
    let room = 60;
    let you = false;
    for (const o of traffic) if (o !== t && o.dir === t.dir) room = Math.min(room, round((o.s - t.s) * t.dir) - o.long);
    for (const o of others) {
      const [lx, lz] = toLocal({ x: t.x, z: t.z, turn: t.turn ?? 0 }, o.x, o.z);
      if (lz > 0 && Math.abs(lx) < 1.25 + o.r && lz - o.r < room) { room = lz - o.r; you = true; }
    }
    room -= t.long + 1.2;
    const bend = Math.abs(turnTo(along(LOOP, round(t.s - t.dir)).turn, along(LOOP, round(t.s + t.dir * 4)).turn));
    const want = Math.min(t.cruise, bend > 0.3 ? 4.2 : 99, Math.sqrt(Math.max(0, room) * 11));
    const before = t.v;
    t.v += clamp(want - t.v, -15 * dt, 3.6 * dt);
    if (t.v < 0.05 && want < 0.3) t.v = 0;
    // A short honk after waiting for the player, like everywhere in India.
    t.wait = you && t.v === 0 ? t.wait + dt : 0;
    if (t.wait > 1.4) { t.wait = -5; onHorn?.(); }
    t.s = round(t.s + t.dir * t.v * dt);
    const p = along(LOOP, t.s, t.dir * 1.5);
    const turn = p.turn + (t.dir < 0 ? Math.PI : 0);
    const rate = t.turn === null ? 0 : turnTo(t.turn, turn) * Math.min(1, dt * 7);
    t.turn = t.turn === null ? turn : t.turn + rate;
    t.x = p.x;
    t.z = p.z;
    t.g.position.set(p.x, 0, p.z);
    t.g.rotation.y = t.turn;
    const step = Math.max(dt, 0.001);
    const pitch = spring(t.pitch, clamp((before - t.v) / step, -15, 15) * 0.003, dt);
    const lean = spring(t.lean, (rate / step) * t.v * 0.005, dt);
    if (t.body) t.body.rotation.set(pitch, 0, lean);
    t.roll?.(t.v * dt, clamp((rate / step) * 0.9, -1, 1));
  }

  return {
    walkers, traffic, gai,
    passer: (id) => walkers.find((w) => w.id === id),
    // you: { player, onFoot, talkingTo, others } where others are the circles traffic waits for
    update(dt, you) {
      for (const w of walkers) moveWalker(w, dt, you);
      for (const t of traffic) moveCar(t, dt, you.others);
    },
    // Walkers and cars as circles, for everybody who could bump into them.
    circles: () => [...walkers.map((w) => ({ x: w.g.position.x, z: w.g.position.z, r: 0.38 })), ...traffic.flatMap((t) => circlesOf(t.kind, { x: t.x, z: t.z, turn: t.turn ?? 0 }))],
  };
}
