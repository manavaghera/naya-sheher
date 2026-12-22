// Loose things with real rigid-body physics (Rapier): footballs, crates, boxes, drums, cones and chairs.
// They fall, tumble, bounce and roll, and everybody who walks or drives into them pushes them away.
import * as THREE from 'three';
import { METRE } from './real.js';
import { HOME, SHOP_PLOTS, LOCAL_SPOTS, placeAt, from } from './layout.js';

const ENGINE = 'https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.21.0/dist/rapier.mjs';
const STEP = 1 / 60;

// What stands where: [kind, place, height]
function plan() {
  const list = [['ball', from(HOME, 2.3, 6.9)], ['ball', from(HOME, -4, 7.2)], ['ball', from(placeAt('park'), 0.6, 3.4)], ['ball', from(placeAt('garden'), -2, 5.4)]];
  for (const [dx, y] of [[-2.2, 0], [-1.35, 0], [-1.78, 1]]) list.push(['crate', from(HOME, dx, 6.3), y]);
  for (const dz of [5.3, 6.4, 7.4]) list.push(['cone', from(HOME, -17.6, dz)]);
  for (const [dx, dz] of [[5.8, 0.1], [6.8, 0.5]]) list.push(['chair', from(LOCAL_SPOTS.chai, dx, dz)]);
  SHOP_PLOTS.forEach((plot, i) => {
    if (plot.shop.need === 'laundry') list.push(['drum', from(plot, 6.6, 2.2)], ['drum', from(plot, 6.5, 3.1)]);
    else if (plot.shop.need === 'kirana') list.push(['box', from(plot, 6.4, 2.4), 0], ['box', from(plot, 6.45, 2.4), 1], ['box', from(plot, 6.5, 3.2), 0]);
    else list.push(['crate', from(plot, 6.5, 2.3), 0], ['crate', from(plot, 6.5, 2.35), 1]);
    if (i % 4 === 1) list.push(['ball', from(plot, 3.8, 5.6)]);
  });
  return list;
}

function makeModels(M, assets) {
  // Black patches around the twelve corners of an icosahedron, like on a real football.
  const spots = new THREE.IcosahedronGeometry(1, 0).attributes.position;
  const ball = new THREE.SphereGeometry(0.195, 40, 28);
  const p = ball.attributes.position;
  const colour = new Float32Array(p.count * 3);
  const [a, b] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < p.count; i++) {
    a.fromBufferAttribute(p, i).normalize();
    let near = 0;
    for (let k = 0; k < spots.count; k++) near = Math.max(near, a.dot(b.fromBufferAttribute(spots, k).normalize()));
    colour.fill(near > 0.93 ? 0.02 : 0.82, i * 3, i * 3 + 3);
  }
  ball.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  const model = (name, scale) => {
    const source = assets.model[name];
    if (!source) return null;
    const m = source.clone();
    m.scale.multiplyScalar(scale);
    // The middle of the thing becomes the middle of the group.
    const size = new THREE.Box3().setFromObject(m);
    m.position.sub(size.getCenter(new THREE.Vector3()));
    const g = new THREE.Group();
    g.add(m);
    g.userData.size = size.getSize(new THREE.Vector3());
    return g;
  };
  const cone = new THREE.Group();
  const orange = new THREE.MeshStandardMaterial({ color: 0xd9480f, roughness: 0.55 });
  const pale = new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.5 });
  for (const [g, m, y] of [[new THREE.CylinderGeometry(0.04, 0.27, 1.05, 24), orange, 0.03], [new THREE.CylinderGeometry(0.118, 0.19, 0.27, 24), pale, 0.05], [new THREE.BoxGeometry(0.66, 0.06, 0.66), orange, -0.5]]) cone.add(new THREE.Mesh(g, m).translateY(y));
  const drum = new THREE.Group();
  const blue = new THREE.MeshStandardMaterial({ color: 0x14509c, roughness: 0.42 });
  drum.add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.3, 30), blue));
  for (const y of [-0.62, -0.22, 0.22, 0.62]) drum.add(new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.028, 8, 30).rotateX(Math.PI / 2), blue).translateY(y));
  return { ball: new THREE.Mesh(ball, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 })), cone, drum, crate: model('plastic_crate_01', METRE * 1.25), box: model('cardboard_box_01', METRE * 1.05), chair: model('plastic_monobloc_chair_01', METRE) };
}

export async function createToys({ scene, world, M, assets, onHit }) {
  const { default: loaded, ...rest } = await import(ENGINE);
  const R = loaded?.World ? loaded : rest;
  await R.init();
  const space = new R.World({ x: 0, y: -9.81 * METRE, z: 0 });
  space.timestep = STEP;
  space.createCollider(R.ColliderDesc.cuboid(200, 1, 200).setTranslation(0, -0.98, 0).setFriction(0.8).setRestitution(0.35));
  const spin = (turn) => ({ x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) });

  // Every solid thing of the city, also stalls that are added later.
  const walls = new Map();
  let version = -1;
  function syncWalls() {
    version = world.version;
    for (const o of world.list) {
      if (walls.has(o) || o.high < 0) continue;
      const shape = o.w ? R.ColliderDesc.cuboid(o.w, 4, o.d) : R.ColliderDesc.cylinder(4, 0.16);
      walls.set(o, space.createCollider(shape.setTranslation(o.x, 4, o.z).setRotation(spin(o.turn)).setRestitution(0.3)));
    }
    for (const [o, c] of walls) if (!world.list.has(o)) { space.removeCollider(c, true); walls.delete(o); }
  }
  syncWalls();

  const models = makeModels(M, assets);
  const SHAPE = {
    ball: () => [R.ColliderDesc.ball(0.195).setRestitution(0.72).setFriction(0.6).setDensity(0.35), 0.195, 0.7],
    cone: () => [R.ColliderDesc.cone(0.5, 0.33).setFriction(0.7).setDensity(0.5), 0.53, 0.4],
    drum: () => [R.ColliderDesc.cylinder(0.65, 0.42).setRestitution(0.2).setFriction(0.6).setDensity(0.25), 0.66, 0.3],
  };
  const toys = [];
  for (const [kind, { x, z, turn }, level = 0] of plan()) {
    const model = models[kind];
    if (!model || world.hit(x, z, 0.3)) continue;
    const { size } = model.userData;
    const [shape, half, slow] = SHAPE[kind]?.() || [R.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2).setRestitution(0.15).setFriction(0.7).setDensity(0.3), size.y / 2, 0.4];
    const body = space.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, 0.04 + half + level * (half * 2 + 0.01), z).setRotation(spin(turn + level * 0.3)).setLinearDamping(kind === 'ball' ? 0.35 : 0.15).setAngularDamping(slow).setCcdEnabled(kind === 'ball'));
    space.createCollider(shape, body);
    const g = model.clone();
    g.traverse((o) => { o.castShadow = o.receiveShadow = true; });
    scene.add(g);
    toys.push({ kind, g, body, home: { x, y: body.translation().y, z, turn }, kicked: 0 });
  }

  // People and vehicles push with the speed they really have.
  const pushers = new Map();
  function pusher({ id, long = 0 }) {
    if (!pushers.has(id)) {
      const body = space.createRigidBody(R.RigidBodyDesc.kinematicPositionBased());
      space.createCollider(long ? R.ColliderDesc.cuboid(long * 0.44, 0.95, long).setTranslation(0, 1.05, 0) : R.ColliderDesc.capsule(0.95, 0.36).setTranslation(0, 1.35, 0), body);
      pushers.set(id, { body, fresh: true });
    }
    return pushers.get(id);
  }

  let owed = 0;
  let clock = 0;
  return {
    // movers: [{ id, x, z, y, turn, long }], long is half the length of a vehicle. player: { x, z, vx, vz, y }
    update(dt, movers, player) {
      clock += dt;
      if (version !== world.version) syncWalls();
      for (const m of movers) {
        const p = pusher(m);
        const at = { x: m.x, y: m.y || 0, z: m.z };
        const old = p.body.translation();
        // A jump to another place must not sweep things away.
        if (p.fresh || Math.hypot(old.x - at.x, old.z - at.z) > 3) { p.body.setTranslation(at, true); p.body.setRotation(spin(m.turn), true); p.fresh = false; }
        p.body.setNextKinematicTranslation(at);
        p.body.setNextKinematicRotation(spin(m.turn));
      }
      if (player) for (const t of toys) {
        if (t.kind !== 'ball' || clock - t.kicked < 0.35) continue;
        const b = t.body.translation();
        const [dx, dz] = [b.x - player.x, b.z - player.z];
        const far = Math.hypot(dx, dz);
        const pace = Math.hypot(player.vx, player.vz);
        if (far > 0.82 || pace < 1.5 || b.y > 1.2 || (dx * player.vx + dz * player.vz) < 0) continue;
        // A kick: the ball leaves faster than the foot, and a run lifts it.
        t.kicked = clock;
        const hard = 2.2 + pace * 1.35;
        t.body.setLinvel({ x: ((player.vx / pace) * 0.7 + (dx / far) * 0.3) * hard, y: 0.6 + pace * 0.42, z: ((player.vz / pace) * 0.7 + (dz / far) * 0.3) * hard }, true);
        onHit?.(Math.min(1, pace / 9));
      }
      owed = Math.min(owed + dt, STEP * 4);
      while (owed >= STEP) { space.step(); owed -= STEP; }
      for (const { g, body } of toys) {
        if (body.isSleeping() && g.userData.set) continue;
        g.position.copy(body.translation());
        g.quaternion.copy(body.rotation());
        g.userData.set = true;
      }
    },
    // Everything back to its place for a new game.
    reset() {
      for (const { body, home, g } of toys) {
        body.setTranslation(home, true);
        body.setRotation(spin(home.turn), true);
        body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        g.userData.set = false;
      }
    },
    where: () => toys.map(({ kind, body }) => ({ kind, ...body.translation() })),
  };
}
