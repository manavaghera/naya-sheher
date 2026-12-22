// The finished car, auto-rickshaw and cow. All face +z and stand on the ground at y = 0.
import * as THREE from 'three';
import { Kit, loft, smooth } from './real.js';

function wheelMaker(M, R, wide) {
  const rubber = M.plain(0x121212, 0.85);
  const chrome = M.plain(0xd6d8da, 0.12, 1);
  return () => {
    const w = new THREE.Group();
    const k = new Kit();
    const tyre = [[R * 0.62, -wide / 2], [R * 0.92, -wide / 2], [R, -wide * 0.3], [R, wide * 0.3], [R * 0.92, wide / 2], [R * 0.62, wide / 2]].map(([r, y]) => new THREE.Vector2(r, y));
    k.geo(rubber, new THREE.LatheGeometry(tyre, 30), 0, 0, 0, 0, 0, Math.PI / 2);
    k.cyl(M.steel, R * 0.63, R * 0.63, wide * 0.7, 0, 0, 0, 0, 0, Math.PI / 2, 26);
    for (const s of [-1, 1]) {
      k.geo(chrome, new THREE.TorusGeometry(R * 0.58, 0.018, 6, 26), s * wide * 0.4, 0, 0, 0, Math.PI / 2);
      k.geo(chrome, new THREE.SphereGeometry(R * 0.3, 16, 8, 0, 6.3, 0, 1.4).scale(1, 0.45, 1), s * wide * 0.34, 0, 0, 0, 0, -s * Math.PI / 2);
      for (let i = 0; i < 6; i++) k.box(M.iron, 0.012, 0.09, 0.05, s * wide * 0.37, Math.cos(i * 1.047) * R * 0.45, Math.sin(i * 1.047) * R * 0.45, -i * 1.047);
    }
    k.build(w);
    return w;
  };
}

function addWheels(g, M, R, wide, spots) {
  const make = wheelMaker(M, R, wide);
  const wheels = spots.map(([x, z, steers]) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, R, z);
    const w = make();
    pivot.add(w);
    g.add(pivot);
    return { pivot, w, steers };
  });
  g.userData.roll = (distance, turn = 0) => {
    for (const { pivot, w, steers } of wheels) {
      w.rotation.x += distance / R;
      if (steers) pivot.rotation.y += (turn * 0.42 - pivot.rotation.y) * 0.2;
    }
  };
}

const paintOf = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.34, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 });

// open: a convertible with seats. Otherwise a round-roofed city taxi.
export function buildCar(M, color, { open = false, taxi = false } = {}) {
  const g = new THREE.Group();
  const k = new Kit();
  const paint = paintOf(color);
  const chrome = M.plain(0xd6d8da, 0.12, 1);
  const leather = M.plain(open ? 0xe8dcc8 : 0x3a2418, 0.55);
  const head = M.lamp(0xfff1cf, 6, 1.2);
  const tail = M.lamp(0xff2418, 3.5, 0.7);
  // Lower body, nose to tail.
  k.geo(paint, loft(smooth([
    { y: 0.62, z: -2.28, w: 0.55, h: 0.12 }, { y: 0.68, z: -2.18, w: 0.86, h: 0.25 }, { y: 0.72, z: -1.7, w: 0.97, h: 0.33 }, { y: 0.72, z: -0.8, w: 1, h: 0.34 },
    { y: 0.72, z: 0.4, w: 1, h: 0.34 }, { y: 0.71, z: 1.3, w: 0.97, h: 0.33 }, { y: 0.67, z: 1.95, w: 0.9, h: 0.27 }, { y: 0.62, z: 2.22, w: 0.62, h: 0.14 },
  ].map((s) => ({ ...s, e: 4 }))).map((s) => ({ ...s, e: 4.2 })), 36));
  // Bonnet bulge and wheel arches.
  k.geo(paint, loft(smooth([{ y: 0.98, z: 0.72, w: 0.62, h: 0.02 }, { y: 1.0, z: 1, w: 0.68, h: 0.09 }, { y: 0.97, z: 1.6, w: 0.6, h: 0.09 }, { y: 0.86, z: 2.05, w: 0.4, h: 0.04 }])));
  for (const s of [-1, 1]) for (const z of [-1.4, 1.38]) {
    k.geo(paint, new THREE.TorusGeometry(0.47, 0.075, 8, 22, Math.PI), s * 0.95, 0.44, z, 0, Math.PI / 2);
    k.cyl(M.black, 0.46, 0.46, 0.12, s * 0.92, 0.44, z, 0, 0, Math.PI / 2, 26);
  }
  for (const s of [-1, 1]) {
    k.tube(chrome, [[s * 0.99, 0.78, -1.9], [s * 1.015, 0.8, 0], [s * 0.985, 0.78, 1.8]], 0.014, 5);
    k.tube(chrome, [[s * 1.005, 0.95, -0.1], [s * 1.04, 0.95, -0.02], [s * 1.005, 0.95, 0.08]], 0.014, 5);
    k.geo(chrome, new THREE.TorusGeometry(0.15, 0.025, 8, 22), s * 0.66, 0.74, 2.12, 0, s * 0.2);
    k.geo(head, new THREE.SphereGeometry(0.14, 16, 8, 0, 6.3, 0, 1.3).scale(1, 0.5, 1), s * 0.66, 0.74, 2.1, Math.PI / 2);
    k.round(tail, 0.24, 0.13, 0.06, 0.02, s * 0.68, 0.76, -2.2);
    k.tube(M.iron, [[s * 0.93, 1.05, 0.62], [s * 1.1, 1.12, 0.62]], 0.018, 5);
    k.round(paint, 0.1, 0.13, 0.2, 0.03, s * 1.16, 1.15, 0.62);
  }
  for (const [z, w] of [[2.25, 1.55], [-2.3, 1.6]]) k.tube(chrome, [[-w / 2, 0.5, z - Math.sign(z) * 0.22], [-w / 2 + 0.16, 0.5, z], [w / 2 - 0.16, 0.5, z], [w / 2, 0.5, z - Math.sign(z) * 0.22]], 0.055, 8);
  k.round(M.black, 0.8, 0.2, 0.06, 0.03, 0, 0.73, 2.2);
  for (let i = 0; i < 5; i++) k.box(chrome, 0.76, 0.012, 0.03, 0, 0.66 + i * 0.035, 2.235);
  k.box(M.white, 0.5, 0.13, 0.02, 0, 0.5, 2.32);
  k.box(M.white, 0.5, 0.13, 0.02, 0, 0.6, -2.31);
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x9fc4cc, roughness: 0.03, transparent: true, opacity: open ? 0.22 : 0.5, depthWrite: false, side: THREE.DoubleSide });
  if (open) {
    k.round(M.black, 1.55, 0.1, 1.75, 0.03, 0, 1.03, -0.35);
    for (const x of [-0.4, 0.4]) {
      k.round(leather, 0.62, 0.2, 0.6, 0.08, x, 1.12, -0.1);
      k.round(leather, 0.62, 0.7, 0.2, 0.08, x, 1.4, -0.45, -0.15);
    }
    k.round(leather, 1.45, 0.2, 0.42, 0.08, 0, 1.12, -0.85);
    k.round(leather, 1.45, 0.45, 0.18, 0.08, 0, 1.28, -1.12, -0.15);
    k.geo(M.black, new THREE.TorusGeometry(0.17, 0.018, 7, 24), -0.4, 1.36, 0.38, -0.5);
    const screen = new THREE.PlaneGeometry(1.62, 0.52, 12, 2);
    const p = screen.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, -((p.getX(i) / 0.81) ** 2) * 0.16);
    k.geo(glass, screen, 0, 1.28, 0.72, -0.5);
    k.tube(chrome, [[-0.81, 1.05, 0.72], [-0.77, 1.5, 0.46], [0, 1.53, 0.6], [0.77, 1.5, 0.46], [0.81, 1.05, 0.72]], 0.022, 7);
  } else {
    // Cabin: dark inside, glass around, a painted roof with a lining.
    k.geo(glass, loft(smooth([{ y: 1.06, z: -1.32, w: 0.72, h: 0.03 }, { y: 1.26, z: -1.05, w: 0.77, h: 0.26 }, { y: 1.34, z: -0.5, w: 0.79, h: 0.34 }, { y: 1.34, z: 0.1, w: 0.79, h: 0.34 }, { y: 1.22, z: 0.55, w: 0.76, h: 0.22 }, { y: 1.04, z: 0.86, w: 0.7, h: 0.03 }]), 28));
    k.geo(paint, loft(smooth([{ y: 1.6, z: -1.02, w: 0.6, h: 0.02 }, { y: 1.64, z: -0.75, w: 0.71, h: 0.06 }, { y: 1.67, z: -0.25, w: 0.73, h: 0.06 }, { y: 1.63, z: 0.2, w: 0.7, h: 0.06 }, { y: 1.58, z: 0.4, w: 0.62, h: 0.02 }])));
    for (const s of [-1, 1]) {
      k.tube(paint, [[s * 0.7, 1.02, 0.84], [s * 0.72, 1.4, 0.5], [s * 0.64, 1.62, 0.3]], 0.035, 6);
      k.tube(paint, [[s * 0.8, 1.02, -0.22], [s * 0.77, 1.4, -0.24], [s * 0.69, 1.64, -0.26]], 0.04, 6);
      k.tube(paint, [[s * 0.72, 1.02, -1.3], [s * 0.74, 1.4, -1.05], [s * 0.64, 1.62, -0.9]], 0.05, 6);
    }
    for (const [x, z] of [[-0.38, 0], [0.38, 0], [-0.38, -0.8], [0.38, -0.8]]) k.round(leather, 0.56, 0.62, 0.18, 0.07, x, 1.2, z - 0.15, -0.12);
    k.geo(M.black, new THREE.SphereGeometry(0.13, 16, 12), -0.38, 1.44, 0.02);
    k.round(M.plain(0x4a5a78, 0.9), 0.44, 0.42, 0.24, 0.08, -0.38, 1.16, 0.02);
    if (taxi) k.round(M.lamp(0xffd23f, 3, 0.9), 0.4, 0.13, 0.16, 0.03, 0, 1.79, -0.25);
  }
  k.build((g.userData.body = new THREE.Group())); // sits on springs above the wheels
  g.add(g.userData.body);
  addWheels(g, M, 0.4, 0.24, [[-0.9, 1.38, true], [0.9, 1.38, true], [-0.9, -1.4, false], [0.9, -1.4, false]]);
  return g;
}

export function buildAuto(M) {
  const g = new THREE.Group();
  const k = new Kit();
  const green = paintOf(0x1f6b3a);
  const yellow = paintOf(0xe8b21c);
  const canvas = M.plain(0x16181a, 0.8);
  const chrome = M.plain(0xd6d8da, 0.12, 1);
  // Tub, nose and mudguard.
  k.geo(green, loft(smooth([{ y: 0.72, z: -1.25, w: 0.5, h: 0.24 }, { y: 0.72, z: -1.15, w: 0.68, h: 0.36 }, { y: 0.7, z: -0.5, w: 0.72, h: 0.38 }, { y: 0.55, z: 0.02, w: 0.7, h: 0.22 }, { y: 0.48, z: 0.4, w: 0.66, h: 0.12 }]), 28));
  k.geo(green, loft(smooth([{ y: 0.5, z: 0.3, w: 0.62, h: 0.1 }, { y: 0.72, z: 0.62, w: 0.6, h: 0.32 }, { y: 0.84, z: 0.88, w: 0.5, h: 0.4 }, { y: 0.85, z: 1.08, w: 0.32, h: 0.32 }, { y: 0.84, z: 1.18, w: 0.12, h: 0.12 }]), 28));
  k.geo(yellow, loft(smooth([{ y: 1.16, z: 0.7, w: 0.5, h: 0.03 }, { y: 1.2, z: 0.84, w: 0.5, h: 0.05 }, { y: 1.15, z: 0.98, w: 0.4, h: 0.03 }])));
  k.geo(yellow, new THREE.TorusGeometry(0.33, 0.09, 8, 18, 2.4), 0, 0.32, 1.12, 0, -Math.PI / 2, 0);
  for (const s of [-1, 1]) k.geo(green, new THREE.TorusGeometry(0.34, 0.09, 8, 18, Math.PI), s * 0.68, 0.34, -0.8, 0, Math.PI / 2);
  // Canvas hood over a frame.
  k.round(canvas, 1.44, 0.92, 0.07, 0.03, 0, 1.45, -1.13);
  k.geo(own2(canvas), new THREE.CircleGeometry(1, 28, 0, Math.PI).scale(0.74, 0.34, 1), 0, 1.86, -1.12);
  k.round(M.glass, 0.8, 0.3, 0.03, 0.012, 0, 1.6, -1.16);
  k.tube(M.white, [[-0.46, 1.4, -1.18], [-0.46, 1.8, -1.18], [0.46, 1.8, -1.18], [0.46, 1.4, -1.18]], 0.008, 4);
  const hood = new THREE.CylinderGeometry(1, 1, 1.95, 28, 1, true, Math.PI * 0.5, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).scale(0.74, 0.34, 1);
  k.geo(own2(canvas), hood, 0, 1.86, -0.15);
  k.box(yellow, 1.48, 0.09, 1.95, 0, 1.87, -0.15);
  for (const s of [-1, 1]) {
    k.tube(M.iron, [[s * 0.6, 1.08, 0.86], [s * 0.66, 1.5, 0.84], [s * 0.7, 1.86, 0.78]], 0.028, 6);
    k.cyl(M.iron, 0.025, 0.025, 1.1, s * 0.7, 1.35, 0.02);
    k.box(canvas, 0.03, 0.85, 0.66, s * 0.72, 1.45, -0.82);
    k.geo(M.lamp(0xffa53a, 3, 0.8), new THREE.SphereGeometry(0.05, 10, 8), s * 0.5, 0.98, 1.02);
    k.geo(M.lamp(0xff2418, 3.5, 0.7), new THREE.SphereGeometry(0.06, 10, 8), s * 0.5, 0.78, -1.2);
    k.tube(M.iron, [[s * 0.62, 1.4, 0.88], [s * 0.86, 1.5, 0.94]], 0.012, 5);
    k.round(M.black, 0.13, 0.2, 0.03, 0.02, s * 0.9, 1.5, 0.95);
  }
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xaed0d4, roughness: 0.03, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide });
  k.geo(glass, new THREE.PlaneGeometry(1.26, 0.72), 0, 1.5, 0.83, -0.1);
  k.box(M.iron, 1.3, 0.04, 0.04, 0, 1.12, 0.87);
  k.geo(chrome, new THREE.TorusGeometry(0.11, 0.02, 7, 20), 0, 0.92, 1.18);
  k.geo(M.lamp(0xfff1cf, 6, 1.2), new THREE.SphereGeometry(0.1, 14, 8, 0, 6.3, 0, 1.3).scale(1, 0.5, 1), 0, 0.92, 1.17, Math.PI / 2);
  const seat = M.plain(0x7a1f1a, 0.55);
  k.round(seat, 1.2, 0.18, 0.5, 0.07, 0, 1.02, -0.72);
  k.round(seat, 1.2, 0.55, 0.15, 0.06, 0, 1.32, -1, -0.12);
  k.round(seat, 0.6, 0.15, 0.36, 0.06, 0, 0.98, 0.1);
  k.tube(M.iron, [[-0.36, 1.2, 0.5], [0, 1.16, 0.6], [0.36, 1.2, 0.5]], 0.022, 6);
  k.cyl(M.iron, 0.03, 0.03, 0.6, 0, 0.9, 0.66, -0.25);
  k.box(M.plain(0xe8b21c, 0.5), 0.5, 0.15, 0.02, 0, 0.55, -1.27);
  k.build((g.userData.body = new THREE.Group())); // sits on springs above the wheels
  g.add(g.userData.body);
  addWheels(g, M, 0.32, 0.15, [[0, 1.12, true], [-0.66, -0.8, false], [0.66, -0.8, false]]);
  return g;

  function own2(paint) { return Object.assign(new THREE.MeshStandardMaterial({ color: paint.color, roughness: 0.8, side: THREE.DoubleSide }), { userData: { tile: 1 } }); }
}

export function buildCow(M) {
  const g = new THREE.Group();
  const k = new Kit();
  const hide = M.plain(0xd9cdb8, 0.8);
  const dark = M.plain(0x6b5a4a, 0.85);
  const horn = M.plain(0x4a4038, 0.4);
  const flesh = M.plain(0xb98a78, 0.6);
  k.geo(hide, loft(smooth([{ y: 1.75, z: -1.32, w: 0.05, h: 0.1 }, { y: 1.7, z: -1.2, w: 0.36, h: 0.42 }, { y: 1.6, z: -0.75, w: 0.5, h: 0.56 }, { y: 1.52, z: -0.1, w: 0.56, h: 0.6 }, { y: 1.62, z: 0.5, w: 0.48, h: 0.58 }, { y: 1.78, z: 0.9, w: 0.32, h: 0.46 }, { y: 2.02, z: 1.25, w: 0.2, h: 0.32 }, { y: 2.2, z: 1.48, w: 0.17, h: 0.24 }]), 28));
  k.geo(hide, new THREE.SphereGeometry(0.34, 18, 14).scale(0.8, 0.95, 1.1), 0, 2.16, 0.52);
  k.geo(hide, loft(smooth([{ y: 2.36, z: 1.34, w: 0.12, h: 0.12 }, { y: 2.34, z: 1.5, w: 0.22, h: 0.24 }, { y: 2.2, z: 1.8, w: 0.17, h: 0.19 }, { y: 2.06, z: 2.06, w: 0.14, h: 0.14 }]), 22));
  k.geo(flesh, new THREE.SphereGeometry(0.15, 16, 12).scale(1, 0.85, 0.7), 0, 2.03, 2.08);
  // The loose skin under the neck.
  k.geo(hide, new THREE.SphereGeometry(0.4, 14, 12).scale(0.2, 1, 0.95), 0, 1.45, 1.05, 0.4);
  for (const s of [-1, 1]) {
    k.tube(horn, [[s * 0.13, 2.5, 1.44], [s * 0.3, 2.68, 1.42], [s * 0.3, 2.95, 1.52]], 0.04, 8);
    k.geo(hide, new THREE.SphereGeometry(0.17, 12, 10).scale(1.25, 0.32, 0.6), s * 0.36, 2.33, 1.42, 0, 0, -s * 0.35);
    k.geo(M.black, new THREE.SphereGeometry(0.035, 10, 8), s * 0.185, 2.33, 1.66);
    k.geo(M.black, new THREE.SphereGeometry(0.022, 8, 6), s * 0.06, 2.05, 2.18);
    for (const [z, top] of [[0.62, 1.4], [-0.95, 1.45]]) {
      k.geo(hide, loft(smooth([{ y: 0, z: 0, w: 0.09, h: 0.1 }, { y: 0, z: 0.62, w: 0.075, h: 0.085 }, { y: 0, z: 0.78, w: 0.1, h: 0.11 }, { y: 0, z: top, w: 0.2, h: 0.24 }]), 14), s * 0.27, 0.08, z, -Math.PI / 2);
      k.cyl(dark, 0.1, 0.12, 0.14, s * 0.27, 0.07, z + 0.01);
    }
  }
  k.tube(hide, [[0, 1.95, -1.25], [0.05, 1.6, -1.45], [0.03, 0.9, -1.42]], 0.035, 7);
  k.geo(dark, new THREE.SphereGeometry(0.09, 10, 8).scale(1, 2, 1), 0.03, 0.78, -1.42);
  k.geo(M.plain(0xc0392b, 0.7), new THREE.TorusGeometry(0.3, 0.03, 8, 24), 0, 1.98, 1.17, 0.75);
  k.geo(M.plain(0xc9962e, 0.35), new THREE.SphereGeometry(0.075, 12, 10), 0, 1.66, 1.36);
  k.build(g);
  return g;
}
