// Moves the rigged people. Every bone rests unrotated in body space, so a pose is a list of directions.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const X = V(1, 0, 0);
const Y = V(0, 1, 0);
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

// One walking or running cycle. The planted foot travels back exactly as fast as the body goes forward.
export function gait(speed) {
  const rate = Math.min(1.75, 0.62 + 0.1 * speed);
  const plant = speed < 0.05 ? 0.62 : Math.min(0.62, (1.3 * rate) / speed);
  return { rate, plant, stride: (speed * plant) / rate };
}

export function footAt(phase, speed) {
  const { plant, stride } = gait(speed);
  const p = phase - Math.floor(phase);
  if (p < plant) {
    const t = p / plant;
    return { z: stride * (0.5 - t), y: Math.max(0, t - 0.65) * 0.4 * Math.min(1, speed / 3), tilt: Math.max(0, t - 0.6) * 1.5 * Math.min(1, speed / 3), planted: true };
  }
  const t = (p - plant) / (1 - plant);
  const ease = t * t * (3 - 2 * t);
  const lift = Math.sin(Math.PI * Math.min(1, t * 1.05)) * (0.12 + speed * 0.045);
  return { z: stride * (ease - 0.5), y: lift + (1 - t) * 0.14 * Math.min(1, speed / 3), tilt: lerp(0.6, -0.25, Math.min(1, t * 1.4)) * Math.min(1, speed / 3), planted: false };
}

export function makePerson(model, { bag } = {}) {
  const g = new THREE.Group();
  g.add(model);
  const bones = {};
  const faces = [];
  model.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
    if (o.material.alphaTest) o.material.alphaToCoverage = true;
    if (o.morphTargetDictionary) faces.push(o);
  });

  // Rest positions in body space, measured before anything moves.
  const at = {};
  model.updateMatrixWorld(true);
  const back = model.matrixWorld.clone().invert();
  for (const [name, bone] of Object.entries(bones)) at[name] = V().setFromMatrixPosition(bone.matrixWorld).applyMatrix4(back);
  const turned = {};
  for (const name of Object.keys(bones)) turned[name] = new THREE.Quaternion();
  const q = new THREE.Quaternion();

  const setTurn = (name, world) => {
    turned[name].copy(world);
    const parent = turned[bones[name].parent.name];
    bones[name].quaternion.copy(parent ? q.copy(parent).invert().multiply(world) : world);
  };
  const euler = (name, x, y = 0, z = 0) => setTurn(name, new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')));
  const restDir = (a, b) => at[b].clone().sub(at[a]).normalize();
  const aim = (name, child, direction) => setTurn(name, new THREE.Quaternion().setFromUnitVectors(restDir(name, child), direction));
  const place = (name, parentName, parentAt) => at[name].clone().sub(at[parentName]).applyQuaternion(turned[parentName]).add(parentAt);

  // Two bones reaching a target, bending towards the pole.
  function reach(upper, lower, end, from, target, pole) {
    const a = at[lower].distanceTo(at[upper]);
    const b = at[end].distanceTo(at[lower]);
    const line = target.clone().sub(from);
    const d = clamp(line.length(), 0.05, (a + b) * 0.998);
    line.normalize();
    const side = pole.clone().addScaledVector(line, -pole.dot(line)).normalize();
    const angle = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
    const first = line.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle));
    const middle = from.clone().addScaledVector(first, a);
    aim(upper, lower, first);
    aim(lower, end, from.clone().addScaledVector(line, d).sub(middle).normalize());
  }

  const curls = [];
  for (const s of ['l', 'r']) {
    const along = restDir(`hand_${s}`, `middle_01_${s}`);
    const across = at[`index_01_${s}`].clone().sub(at[`pinky_01_${s}`]).normalize();
    const axis = along.clone().cross(across).cross(along).normalize().multiplyScalar(s === 'l' ? 1 : -1);
    for (const f of ['index', 'middle', 'ring', 'pinky']) for (const n of ['01', '02', '03']) curls.push([bones[`${f}_${n}_${s}`], axis, n === '01' ? 0.8 : 1]);
  }
  function curl(amount) {
    for (const [bone, axis, k] of curls) bone.quaternion.setFromAxisAngle(axis, amount * k);
  }

  if (bag) {
    const cloth = new THREE.MeshStandardMaterial({ color: bag, roughness: 0.82 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1d2328, roughness: 0.7 });
    const pack = new THREE.Group();
    const part = (geometry, material, x, y, z) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      pack.add(m);
      return m;
    };
    const s3 = at.spine_03;
    const spine = V(0, s3.y - 0.02, s3.z - 0.36);
    part(new RoundedBoxGeometry(0.52, 0.78, 0.26, 5, 0.11), cloth, 0, 0, -0.03);
    part(new RoundedBoxGeometry(0.42, 0.36, 0.14, 5, 0.06), cloth, 0, -0.15, -0.18);
    part(new THREE.TorusGeometry(0.06, 0.014, 6, 16, Math.PI), dark, 0, 0.38, 0.02);
    part(new THREE.BoxGeometry(0.36, 0.012, 0.012), dark, 0, -0.02, -0.255);
    part(new THREE.TorusGeometry(0.235, 0.007, 5, 24, Math.PI), dark, 0, 0.1, -0.155).scale.y = 0.9;
    for (const side of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([V(side * 0.17, 0.3, 0.1), V(side * 0.2, 0.39, 0.22), V(side * 0.22, 0.35, 0.44), V(side * 0.235, 0.18, 0.565), V(side * 0.27, -0.05, 0.53), V(side * 0.32, -0.22, 0.3), V(side * 0.24, -0.3, 0.06)]);
      const strap = part(new THREE.TubeGeometry(curve, 28, 0.034, 6), dark, 0, 0, 0);
      strap.renderOrder = 1;
    }
    pack.position.copy(spine).sub(s3);
    bones.spine_03.add(pack);
  }

  const leg = at.thigh_l.distanceTo(at.calf_l) + at.calf_l.distanceTo(at.foot_l);
  const sole = at.foot_l.y;
  let phase = Math.random();
  let speedNow = 0;
  let talking = 0;
  let mood = 'friendly';
  const feel = { smile: 0.35, nervous: 0, annoyed: 0 };
  let gesture = 0;
  let riding = 0;
  let clock = Math.random() * 10;

  function pose(dt, { speed = 0, sit = null, steer = 0 } = {}) {
    clock += dt;
    speedNow += (speed - speedNow) * Math.min(1, dt * 9);
    if (speedNow < 0.02) speedNow = 0;
    const v = sit ? 0 : speedNow;
    phase += gait(v).rate * dt * (v > 0 ? 1 : 0);
    const moving = clamp(v / 1.2, 0, 1);
    const run = clamp((v - 3) / 6, 0, 1);
    talking = Math.max(0, talking - dt);
    gesture += ((talking > 0 ? 1 : 0) - gesture) * Math.min(1, dt * 4);
    riding += ((sit ? 1 : 0) - riding) * Math.min(1, dt * 7);
    for (const k of Object.keys(feel)) {
      const wanted = k === 'smile' ? (mood === 'friendly' ? 0.35 + gesture * 0.2 : 0) : k === mood ? 1 : 0;
      feel[k] += (wanted - feel[k]) * Math.min(1, dt * 3);
    }

    const swing = Math.sin(phase * Math.PI * 2);
    const breath = Math.sin(clock * 1.7) * 0.012;
    const sway = Math.sin(clock * 0.6) * (1 - moving) * (1 - riding);
    const worry = feel.nervous;
    const cross = feel.annoyed;

    const hips = at.pelvis.clone();
    hips.y += -leg * (0.03 * moving + 0.055 * run) + Math.cos(phase * Math.PI * 4) * -0.035 * moving * (1 - run * 2) - 0.012;
    hips.x += sway * 0.035;
    if (sit) hips.lerp(V(0, sit.hips[0], sit.hips[1]), riding);
    bones.pelvis.position.copy(hips).sub(at.Root);
    euler('Root', 0);
    const lean = 0.03 * moving + 0.2 * run + 0.1 * riding + worry * 0.05;
    euler('pelvis', lean * 0.5, swing * 0.12 * moving, sway * 0.02);
    euler('spine_01', lean * 0.8 + breath, swing * 0.03 * moving, -sway * 0.015);
    euler('spine_02', lean + breath, -swing * 0.08 * moving);
    euler('spine_03', lean + breath * 2 + worry * 0.08, -swing * 0.16 * moving);
    euler('neck_01', lean * 0.6 + worry * 0.1, 0);
    const nod = gesture * Math.sin(clock * 5.1) * 0.05;
    const shifty = worry * Math.sin(clock * 1.9) * 0.28;
    euler('head', 0.02 + nod + worry * 0.14 - cross * 0.06, shifty + Math.sin(clock * 0.43) * 0.12 * (1 - moving) * (1 - gesture) + steer * 0.2, gesture * Math.sin(clock * 2.3) * 0.05 + cross * 0.08);
    for (const s of ['l', 'r']) setTurn(`clavicle_${s}`, turned.spine_03);

    // Legs.
    for (const [s, half, side] of [['l', 0, 1], ['r', 0.5, -1]]) {
      const hip = place(`thigh_${s}`, 'pelvis', hips);
      const foot = footAt(phase + half, v);
      const rest = at[`foot_${s}`];
      const target = V(lerp(rest.x * 0.62, rest.x * 0.3, run), sole + foot.y * moving, rest.z + foot.z);
      if (v === 0) target.z += side * 0.05;
      if (sit) target.lerp(V(side * sit.feet[0], sit.feet[1], sit.feet[2]), riding);
      reach(`thigh_${s}`, `calf_${s}`, `foot_${s}`, hip, target, V(side * (0.12 + riding * 0.25), 0, 1));
      const tilt = foot.tilt * moving * (1 - riding);
      setTurn(`foot_${s}`, new THREE.Quaternion().setFromAxisAngle(X, tilt).multiply(new THREE.Quaternion().setFromAxisAngle(Y, side * 0.08)));
      setTurn(`ball_${s}`, new THREE.Quaternion().setFromAxisAngle(X, foot.planted ? 0 : tilt * 0.6));
    }

    // Arms.
    const chest = place('spine_03', 'spine_02', place('spine_02', 'spine_01', place('spine_01', 'pelvis', hips)));
    for (const [s, side] of [['l', 1], ['r', -1]]) {
      const shoulder = place(`upperarm_${s}`, `clavicle_${s}`, place(`clavicle_${s}`, 'spine_03', chest));
      const forward = -side * swing * lerp(0.32, 0.75, run) * moving;
      const bend = lerp(0.14 + 0.16 * moving, 1.55, run) + Math.max(0, forward) * 0.3;
      const drop = V(side * (0.13 + 0.05 * run), -Math.cos(forward), Math.sin(forward)).normalize();
      const fore = V(side * 0.04 - side * run * 0.25, -Math.cos(forward + bend), Math.sin(forward + bend)).normalize();
      if (sit) {
        const grip = V(side * sit.hands[0], sit.hands[1], sit.hands[2] - side * steer * 0.12);
        reach(`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`, shoulder, grip, V(side * 0.7, -0.8, -0.2));
      } else {
        // Talking hands, fidgeting hands, and hands on hips.
        const wave = gesture * (0.75 + 0.35 * Math.sin(clock * 3.1 + side)) * (side > 0 ? 0.75 : 1);
        drop.lerp(V(side * 0.2, -0.93, 0.25), wave * 0.8).normalize();
        fore.lerp(V(side * 0.12 + 0.12 * Math.sin(clock * 2.7 + side * 2), -0.1 + 0.3 * Math.sin(clock * 3.7 + side), 0.95), Math.min(1, wave)).normalize();
        const hold = worry * (1 - gesture * 0.6) * (1 - moving);
        drop.lerp(V(side * 0.12, -0.96, 0.2), hold).normalize();
        fore.lerp(V(-side * 0.72, -0.12 + Math.sin(clock * 6) * 0.02, 0.68), hold).normalize();
        const akimbo = cross * (1 - gesture * 0.7) * (1 - moving);
        drop.lerp(V(side * 0.72, -0.66, -0.22), akimbo).normalize();
        fore.lerp(V(-side * 0.72, -0.66, 0.22), akimbo).normalize();
        aim(`upperarm_${s}`, `lowerarm_${s}`, drop);
        aim(`lowerarm_${s}`, `hand_${s}`, fore);
      }
      setTurn(`hand_${s}`, turned[`lowerarm_${s}`]);
    }
    curl(riding * 0.95 + (1 - riding) * lerp(0.22, 0.75, run) + worry * 0.35);

    const blinkAt = clock % 3.7;
    const values = {
      smile: feel.smile,
      nervous: feel.nervous,
      annoyed: feel.annoyed,
      talk: gesture * Math.max(0, Math.sin(clock * 13) * 0.35 + Math.sin(clock * 7.3) * 0.25),
      blink: blinkAt < 0.16 ? Math.sin((blinkAt / 0.16) * Math.PI) : 0,
    };
    for (const face of faces) for (const [k, i] of Object.entries(face.morphTargetDictionary)) face.morphTargetInfluences[i] = values[k] ?? 0;
  }

  pose(0.016);
  return { g, bones, pose, say(seconds) { talking = seconds; }, setMood(value) { mood = value; }, skipTo(value) { speedNow = value; } };
}
