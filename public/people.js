// Moves the rigged people. Every bone rests unrotated in body space, so a pose is a list of directions.
import * as THREE from 'three';
import { gait, footAt, hipsAt, mix, smooth } from './gait.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const X = V(1, 0, 0);
const Y = V(0, 1, 0);
const Z = V(0, 0, 1);
const tmp = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const clamp = THREE.MathUtils.clamp;
const EVEN = { y: 0, x: 0, roll: 0, yaw: 0 };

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
  let clock = Math.random() * 100;
  let rush = 0; // leaning into a start or a stop
  let bank = 0; // leaning into a turn
  let gaze = 0;
  let flying = 0;
  let squat = 0;

  // speed in units per second, turn in radians per second, look is where to look, seen from the body.
  // air is 1 while jumping, landing goes from 1 to 0 after it.
  function pose(dt, { speed = 0, turn = 0, look = null, air = 0, landing = 0, sit = null, steer = 0 } = {}) {
    clock += dt;
    const ease = (rate) => 1 - Math.exp(-dt * rate);
    if (speedNow === 0 && speed > 0.1) phase = Math.random() < 0.5 ? 0.62 : 0.12; // the first step starts by lifting a foot
    const change = (speed - speedNow) * ease(8);
    speedNow += change;
    if (speedNow < 0.03 && speed < 0.03) speedNow = 0;
    const v = sit ? 0 : speedNow;
    const g = gait(v);
    const { run } = g;
    phase += g.rate * dt * (v > 0 ? 1 - flying * 0.7 : 0);
    const moving = smooth(0, 1.4, v);
    rush += (clamp((change / Math.max(dt, 0.001)) * 0.008, -0.1, 0.12) - rush) * ease(7);
    bank += (clamp(turn * v * 0.011, -0.2, 0.2) - bank) * ease(6);
    flying += (air - flying) * ease(14);
    squat += (landing - squat) * ease(20);
    talking = Math.max(0, talking - dt);
    gesture += ((talking > 0 ? 1 : 0) - gesture) * ease(4);
    riding += ((sit ? 1 : 0) - riding) * ease(7);
    gaze += (clamp(look ?? 0, -1.15, 1.15) - gaze) * ease(4);
    for (const k of Object.keys(feel)) {
      const wanted = k === 'smile' ? (mood === 'friendly' ? 0.35 + gesture * 0.2 : 0) : k === mood ? 1 : 0;
      feel[k] += (wanted - feel[k]) * ease(3);
    }

    const beat = phase * Math.PI * 2;
    const step = v > 0 ? hipsAt(phase, v) : EVEN;
    const still = (1 - moving) * (1 - riding);
    // Standing people rest on one leg and change over now and then.
    const rest = Math.tanh(3 * Math.sin(clock * 0.31)) * still;
    const breath = Math.sin(clock * 1.6) * 0.014;
    const worry = feel.nervous;
    const cross = feel.annoyed;

    const lean = mix(0.035 * moving, 0.17, run) + rush + 0.1 * riding + worry * 0.05 + squat * 0.25;
    const roll = step.roll + rest * 0.05 - bank;
    const twist = step.yaw * (1 - riding);
    euler('Root', 0);
    euler('pelvis', lean * 0.5 + 0.02 * Math.cos(beat * 2) * moving, twist, roll);
    euler('spine_01', lean * 0.8 + breath * 0.5, twist * 0.5, roll * 0.4 - bank * 0.4);
    euler('spine_02', lean + breath, -twist * 0.25, -rest * 0.02 - step.roll * 0.15 - bank);
    euler('spine_03', lean + breath * 1.6 + worry * 0.08, -twist * 0.8 + gaze * 0.12, -rest * 0.03 - step.roll * 0.25 - bank);
    euler('neck_01', lean * 0.55 + worry * 0.1, gaze * 0.4, -bank * 0.5);
    const nod = gesture * (Math.sin(clock * 5.1) * 0.04 + Math.sin(clock * 2.9) * 0.03) + 0.018 * Math.cos(beat * 2 - 0.6) * moving;
    const shifty = worry * Math.sin(clock * 1.9) * 0.28;
    const idle = Math.sin(clock * 0.43) * Math.sin(clock * 0.17 + 1) * 0.3 * still * (1 - gesture) * (look === null ? 1 : 0.15);
    euler('head', 0.02 + nod + worry * 0.14 - cross * 0.06, gaze + shifty + idle + steer * 0.2, gesture * Math.sin(clock * 2.3) * 0.05 + cross * 0.08 - bank * 0.3);
    for (const [s, side] of [['l', 1], ['r', -1]]) setTurn(`clavicle_${s}`, tmp.setFromAxisAngle(Z, side * (breath * 0.9 + flying * 0.12)).premultiply(turned.spine_03));

    // The feet come first, then the hips sink as far as the legs on the ground need.
    const feet = [['l', 0, 1], ['r', 0.5, -1]].map(([s, half, side]) => {
      const f = v > 0 ? footAt(phase + half, v) : { z: 0, y: sole, tilt: 0, toes: 0, planted: true };
      const free = Math.max(0, -side * rest); // the leg that carries no weight stands a little forward
      const wide = mix(mix(0.2, 0.12, moving), 0.075, run) + free * 0.03;
      const target = V(side * wide, f.y, at[`foot_${s}`].z + f.z + free * 0.07);
      target.y += flying * (side > 0 ? 0.42 : 0.2);
      target.z += flying * (side > 0 ? 0.22 : -0.16);
      if (sit) target.lerp(V(side * sit.feet[0], sit.feet[1], sit.feet[2]), riding);
      return { s, side, f, target };
    });
    const hips = at.pelvis.clone();
    hips.x += step.x + rest * 0.06;
    hips.z += lean * 0.12 - rush * 0.5 - squat * 0.12;
    hips.y += step.y - 0.018 - Math.abs(rest) * 0.014 - squat * 0.3;
    for (const { s, f, target } of feet) {
      if (!f.planted || flying > 0.3) continue;
      const joint = place(`thigh_${s}`, 'pelvis', hips);
      const flat = Math.hypot(joint.x - target.x, joint.z - target.z);
      const over = joint.y - target.y - Math.sqrt(Math.max(0.2, (leg * 0.992) ** 2 - flat * flat));
      // A soft limit, so the hips glide over the leg.
      hips.y -= over > 0.06 ? over : over > -0.06 ? (over + 0.06) ** 2 / 0.24 : 0;
    }
    if (sit) hips.lerp(V(0, sit.hips[0], sit.hips[1]), riding);
    bones.pelvis.position.copy(hips).sub(at.Root);

    for (const { s, side, f, target } of feet) {
      const hip = place(`thigh_${s}`, 'pelvis', hips);
      const out = side * mix(mix(0.2, 0.1, moving), 0.03, run) * (1 - riding);
      reach(`thigh_${s}`, `calf_${s}`, `foot_${s}`, hip, target, V(out + side * riding * 0.3, 0, 1));
      const tilt = (f.tilt + flying * 0.55) * (1 - riding);
      setTurn(`foot_${s}`, tmp.setFromAxisAngle(Y, out).multiply(q2.setFromAxisAngle(X, tilt)));
      // The toes stay flat on the ground while the heel comes up.
      setTurn(`ball_${s}`, tmp.setFromAxisAngle(Y, out).multiply(q2.setFromAxisAngle(X, f.planted ? Math.min(0, tilt) : f.toes * (1 - riding))));
    }

    // Arms swing against the legs, and the forearm follows a little later.
    const chest = place('spine_03', 'spine_02', place('spine_02', 'spine_01', place('spine_01', 'pelvis', hips)));
    const reachOut = Math.min(1, v / 2.1);
    for (const [s, side] of [['l', 1], ['r', -1]]) {
      const shoulder = place(`upperarm_${s}`, `clavicle_${s}`, place(`clavicle_${s}`, 'spine_03', chest));
      const forward = -side * Math.cos(beat - 0.15) * mix(0.2 + 0.055 * Math.min(v, 4), 0.68, run) * reachOut - mix(0.05, 0.16, run) * moving + lean * 0.4 + Math.sin(clock * 0.9 + side) * 0.012 * still;
      const late = -side * Math.cos(beat - 0.75);
      const bend = mix(0.17 + 0.12 * moving + 0.17 * late * reachOut, 1.5 + 0.28 * late, run) + flying * 0.5;
      const drop = V(side * (0.14 + 0.05 * run + flying * 0.45), -Math.cos(forward), Math.sin(forward)).normalize();
      const fore = V(side * (0.05 - 0.05 * moving) - side * run * (0.22 + 0.16 * late), -Math.cos(forward + bend), Math.sin(forward + bend)).normalize();
      if (sit) {
        const grip = V(side * sit.hands[0], sit.hands[1], sit.hands[2] - side * steer * 0.12);
        reach(`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`, shoulder, grip, V(side * 0.7, -0.8, -0.2));
      } else {
        // Talking hands, fidgeting hands, and hands on hips.
        const wave = gesture * (0.62 + 0.38 * Math.sin(clock * 1.9 + side * 1.3)) * (side > 0 ? 0.6 : 1) * (1 - moving * 0.6);
        drop.lerp(V(side * 0.2, -0.93, 0.25), wave * 0.8).normalize();
        fore.lerp(V(side * 0.16 + 0.14 * Math.sin(clock * 2.3 + side * 2), -0.12 + 0.24 * Math.sin(clock * 3.1 + side), 0.95), Math.min(1, wave)).normalize();
        const hold = worry * (1 - gesture * 0.6) * (1 - moving);
        drop.lerp(V(side * 0.12, -0.96, 0.2), hold).normalize();
        fore.lerp(V(-side * 0.72, -0.12 + Math.sin(clock * 6) * 0.02, 0.68), hold).normalize();
        const akimbo = cross * (1 - gesture * 0.7) * (1 - moving);
        drop.lerp(V(side * 0.72, -0.66, -0.22), akimbo).normalize();
        fore.lerp(V(-side * 0.72, -0.66, 0.22), akimbo).normalize();
        aim(`upperarm_${s}`, `lowerarm_${s}`, drop);
        aim(`lowerarm_${s}`, `hand_${s}`, fore);
      }
      // The wrist is loose and trails behind the arm.
      setTurn(`hand_${s}`, tmp.setFromAxisAngle(X, (side * Math.sin(beat - 0.9) * 0.14 * reachOut * (1 - run) + gesture * Math.sin(clock * 3.1 + side) * 0.2) * (1 - riding)).multiply(turned[`lowerarm_${s}`]));
    }
    curl(riding * 0.95 + (1 - riding) * mix(0.26, 0.75, run) + worry * 0.35 - gesture * 0.12);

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
  return { g, bones, pose, stride: () => phase, say(seconds) { talking = seconds; }, setMood(value) { mood = value; }, skipTo(value) { speedNow = value; } };
}
