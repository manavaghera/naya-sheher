// The finished houses, office, bus stand, park, garden, trees and flags.
import * as THREE from 'three';
import { Kit, drawn, grime, put, METRE } from './real.js';
import { PLACES, HOUSES, FLAGS, LAMPS, SHOP_PLOTS, from, markOf } from './layout.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (n) => { const s = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s); };

/* ---------- Materials ---------- */

// Windows are drawn by the shader, so a whole skyline of rooms is one draw. The box needs no window geometry.
function windowed(M, { cell, pane, glass, frame, lit, curtain = false }) {
  const setup = `
    vec3 side = inverseTransformDirection(normalize(vNormal), viewMatrix);
    float upright = step(abs(side.y), 0.5);
    float along = vPlace.x * side.z - vPlace.z * side.x;
    vec2 room = vec2(along / ${cell[0].toFixed(2)}, vPlace.y / ${cell[1].toFixed(2)});
    vec2 at = fract(room); vec2 soft_ = clamp(fwidth(room) * 1.2, 0.004, 0.5);
    vec2 open_ = smoothstep(vec2(${pane[0]}, ${pane[1]}) - soft_, vec2(${pane[0]}, ${pane[1]}) + soft_, at) * (1.0 - smoothstep(vec2(${pane[2]}, ${pane[3]}) - soft_, vec2(${pane[2]}, ${pane[3]}) + soft_, at));
    float window_ = open_.x * open_.y * upright;
    float bar = (1.0 - smoothstep(0.012, 0.012 + soft_.x, abs(at.x - 0.5))) * window_;
    float who_ = hash2(floor(room) + floor(vPlace.xz * 0.02));`;
  return M.worn(M.scan('plaster', 3.4, { vertexColors: true, normalScale: new THREE.Vector2(0.6, 0.6) }), {
    uniforms: { night: M.night },
    color: `${setup}
      float dirt_ = cloudy(vec2(along * 0.12, vPlace.y * 0.05));
      float runs = cloudy(vec2(along * 1.7, vPlace.y * 0.07));
      diffuseColor.rgb *= mix(0.72, 1.08, dirt_) * (1.0 - smoothstep(0.55, 0.85, runs) * 0.3);
      float slab = upright * (1.0 - smoothstep(0.05, 0.05 + soft_.y, at.y));
      diffuseColor.rgb = mix(diffuseColor.rgb, ${frame}, slab * 0.7);
      vec3 pane_ = mix(${glass}, ${glass} * 2.4, step(0.7, who_)) + step(0.82, fract(who_ * 9.0)) * vec3(0.16, 0.13, 0.1);
      diffuseColor.rgb = mix(diffuseColor.rgb, pane_, window_);
      diffuseColor.rgb = mix(diffuseColor.rgb, ${frame} * 0.6, bar);`,
    rough: `roughnessFactor = mix(roughnessFactor, ${curtain ? '0.08' : '0.14'}, window_ * (1.0 - bar));`,
    normal: 'normal = normalize(mix(normal, nonPerturbedNormal, window_));',
    glow: `totalEmissiveRadiance += window_ * (1.0 - bar) * step(${(1 - lit).toFixed(2)}, who_) * night * mix(vec3(1.0, 0.6, 0.26), vec3(0.62, 0.82, 1.0), step(0.78, fract(who_ * 7.0))) * (0.45 + 0.5 * fract(who_ * 13.0));`,
  });
}

const RIPPLE = `
  vec2 w = vPlace.xz;
  vec2 slope = vec2(cos(w.x * 2.1 + w.y * 1.3 + clock * 1.2) + (soft(w * 3.0 + clock * 0.6) - 0.5) * 3.0, cos(w.y * 2.6 - w.x * 0.8 + clock) + (soft(w * 3.0 - clock * 0.6 + 7.0) - 0.5) * 3.0);
  normal = normalize((viewMatrix * vec4(normalize(vec3(slope.x * 0.045, 1.0, slope.y * 0.045)), 0.0)).xyz);`;

// Gives the simple models real surfaces: grain, dirt near the ground and worn edges of colour.
export function propMaterial(M) {
  return M.worn(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.02 }), {
    color: `
      float grain = cloudy(vPlace.xz * 1.9 + vPlace.y * 1.3);
      diffuseColor.rgb = pow(diffuseColor.rgb, vec3(1.12)) * mix(0.72, 1.06, grain);
      float low = 1.0 - smoothstep(0.0, 0.9, vPlace.y + grain * 0.5 - 0.2);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.13, 0.1), low * 0.45);
      float streak_ = cloudy(vec2((vPlace.x + vPlace.z) * 4.0, vPlace.y * 0.4));
      diffuseColor.rgb *= 1.0 - smoothstep(0.55, 0.85, streak_) * 0.3;`,
    rough: 'roughnessFactor = clamp(roughnessFactor + (grain - 0.5) * 0.45, 0.2, 1.0);',
  });
}

/* ---------- Trees and grass ---------- */

let leafPicture;
function leaves() {
  leafPicture ??= drawn(256, 256, (c, w) => {
    for (let i = 0; i < 95; i++) {
      const a = rnd(i) * 6.28;
      const r = Math.sqrt(rnd(i + 200)) * w * 0.4;
      const g = 70 + rnd(i + 90) * 75;
      c.save();
      c.translate(w / 2 + Math.cos(a) * r, w / 2 + Math.sin(a) * r);
      c.rotate(a + rnd(i + 50) * 2);
      c.fillStyle = `rgb(${g * 0.55},${g},${g * 0.28})`;
      c.beginPath();
      c.ellipse(0, 0, 21, 9, 0, 0, 7);
      c.fill();
      c.strokeStyle = `rgb(${g * 0.8},${g * 1.2},${g * 0.5})`;
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(-19, 0);
      c.lineTo(19, 0);
      c.stroke();
      c.restore();
    }
  });
  return leafPicture;
}

// spots: [x, z, height, spread]
function makeTrees(g, M, spots) {
  const leaf = new THREE.MeshStandardMaterial({ map: leaves(), alphaTest: 0.35, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.65 });
  const cards = 120;
  const crowns = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.5, 1.5), leaf, spots.length * cards);
  // Normals point out of the crown, so the light rolls over it like over a real tree.
  const k = new Kit();
  const m = new THREE.Matrix4();
  const colour = new THREE.Color();
  spots.forEach(([x, z, h, spread], t) => {
    k.place.makeTranslation(x, 0, z);
    k.cyl(M.bark, 0.2, 0.42, h * 0.62, 0, h * 0.31, 0, 0, 0, 0, 12);
    for (let b = 0; b < 7; b++) {
      const a = b * 2.4 + t;
      const out = spread * (0.45 + rnd(b + t) * 0.3);
      k.tube(M.bark, [[0, h * (0.34 + b * 0.035), 0], [Math.cos(a) * out * 0.5, h * 0.62, Math.sin(a) * out * 0.5], [Math.cos(a) * out, h * 0.8, Math.sin(a) * out]], 0.085, 6);
    }
    for (let i = 0; i < cards; i++) {
      const up = 1 - (i / cards) * 1.5;
      const flat = Math.sqrt(Math.max(0, 1 - up * up));
      const a = i * 2.39996;
      const r = 0.72 + rnd(i + t * 50) * 0.34;
      const p = V(Math.cos(a) * flat * spread * r, h * 0.82 + up * spread * 0.62 * r, Math.sin(a) * flat * spread * r);
      const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(Math.cos(a) * flat, up + 0.35, Math.sin(a) * flat).normalize());
      q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(i) - 0.5, rnd(i + 7) - 0.5, rnd(i + 3) * 6.28)));
      crowns.setMatrixAt(t * cards + i, m.compose(p.add(V(x, 0, z)), q, V(1, 1, 1).multiplyScalar(spread * (0.42 + rnd(i + 11) * 0.22))));
      crowns.setColorAt(t * cards + i, colour.setScalar(0.62 + up * 0.28 + rnd(i + 5) * 0.25));
    }
  });
  k.build(g);
  crowns.castShadow = crowns.receiveShadow = true;
  g.add(crowns);
}

function lawns(g, M, areas) {
  const turf = M.worn(M.plain(0x49702c, 0.95, 0, { roughness: 0.95 }), {
    color: 'float g1 = cloudy(vPlace.xz * 0.7); float g2 = cloudy(vPlace.xz * 6.0); diffuseColor.rgb *= mix(0.55, 1.35, g1) * mix(0.75, 1.2, g2); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.14, 0.07), smoothstep(0.62, 0.8, g1) * 0.6);',
  });
  const k = new Kit();
  const each = 2600;
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([-0.035, 0, 0, 0.035, 0, 0, 0.03, 0.3, 0.07, -0.03, 0, 0.03, 0.03, 0, -0.03, -0.05, 0.24, -0.04], 3));
  blade.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  const grass = new THREE.InstancedMesh(blade, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), each * areas.length);
  const m = new THREE.Matrix4();
  const colour = new THREE.Color();
  areas.forEach(({ plot, w, d }, n) => {
    const [x, z] = [0, 0];
    k.place.makeRotationY(plot.turn).setPosition(plot.x, 0, plot.z);
    k.box(turf, w, 0.1, d, x, 0.05, z);
    for (const s of [-1, 1]) {
      k.box(M.concrete, w + 0.3, 0.2, 0.16, x, 0.1, z + s * (d / 2 + 0.05));
      k.box(M.concrete, 0.16, 0.2, d + 0.2, x + s * (w / 2 + 0.05), 0.1, z);
    }
    for (let i = 0; i < each; i++) {
      const s = i + n * each;
      m.compose(V(x + (rnd(s) - 0.5) * (w - 0.3), 0.09, z + (rnd(s + 0.37) - 0.5) * (d - 0.3)), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rnd(s + 0.71) * 6.28), V(1, 0.55 + rnd(s + 0.13) * 0.9, 1));
      grass.setMatrixAt(s, m.premultiply(k.place));
      grass.setColorAt(s, colour.setHSL(0.22 + rnd(s + 0.9) * 0.06, 0.5, 0.17 + rnd(s + 0.5) * 0.14));
    }
  });
  k.build(g);
  grass.receiveShadow = true;
  g.add(grass);
}

/* ---------- Signs ---------- */

function plate(k, M, own, english, local, w, h, x, y, z, back = '#14233f') {
  const picture = drawn(1024, Math.round((1024 * h) / w), (c, cw, ch) => {
    c.fillStyle = back;
    c.fillRect(0, 0, cw, ch);
    c.strokeStyle = '#e8c46a';
    c.lineWidth = 8;
    c.strokeRect(12, 12, cw - 24, ch - 24);
    c.textAlign = 'center';
    c.fillStyle = '#fff4d6';
    c.font = `900 ${ch * 0.42}px Georgia, serif`;
    c.fillText(english, cw / 2, ch * 0.52, cw - 70);
    c.fillStyle = '#f2c65a';
    c.font = `700 ${ch * 0.22}px "Nirmala UI", "Noto Sans Gujarati", system-ui, sans-serif`;
    c.fillText(local, cw / 2, ch * 0.82, cw - 90);
    grime(c, cw, ch, 0.08);
  });
  const sign = new THREE.MeshStandardMaterial({ map: picture, emissiveMap: picture, emissive: 0xffffff, roughness: 0.5 });
  own.signs.push(sign);
  k.box(M.iron, w + 0.2, h + 0.2, 0.14, x, y, z);
  k.geo(sign, new THREE.PlaneGeometry(w, h), x, y, z + 0.08);
}

/* ---------- Places ---------- */

function bench(k, M, x, z, turn = 0) {
  const keep = k.place.clone();
  k.place.multiply(new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z));
  for (let i = 0; i < 4; i++) k.round(M.wood, 2.1, 0.06, 0.13, 0.02, 0, 0.66, -0.22 + i * 0.15);
  for (let i = 0; i < 3; i++) k.round(M.wood, 2.1, 0.13, 0.05, 0.02, 0, 0.88 + i * 0.18, -0.34 - i * 0.05, -0.2);
  for (const s of [-0.85, 0.85]) {
    k.tube(M.iron, [[s, 0, 0.25], [s, 0.6, 0.22], [s, 0.62, -0.28], [s, 1.35, -0.46]], 0.035, 6);
    k.tube(M.iron, [[s, 0, -0.36], [s, 0.6, -0.26]], 0.035, 6);
  }
  k.place.copy(keep);
}

function gate(k, M, own, english, local, z) {
  const stone = M.wall(0xd9a878);
  for (const s of [-1, 1]) {
    k.box(stone, 0.7, 3.4, 0.7, s * 2.9, 1.7, z);
    k.box(M.wall(0xf0dcc0), 0.9, 0.2, 0.9, s * 2.9, 3.45, z);
    k.geo(stone, new THREE.SphereGeometry(0.34, 18, 12), s * 2.9, 3.85, z);
  }
  plate(k, M, own, english, local, 4.8, 0.95, 0, 3.9, z, '#1d4a2c');
}

function office(k, M, own) {
  const W = 11;
  k.box(own.curtain, W, 20, 5, 0, 10, -0.6);
  const edge = M.plain(0xc9ced3, 0.35, 0.8);
  for (const s of [-1, 1]) for (const d of [-3.1, 1.9]) k.box(edge, 0.3, 20.4, 0.3, s * (W / 2), 10.2, d);
  for (let y = 4; y <= 20; y += 4) k.box(edge, W + 0.3, 0.14, 5.3, 0, y, -0.6);
  k.box(edge, W + 0.6, 0.5, 5.6, 0, 20.4, -0.6);
  for (const x of [-3, 2]) { k.round(M.steel, 2, 1.1, 1.6, 0.06, x, 21.2, -0.8); k.cyl(M.black, 0.55, 0.55, 0.08, x, 21.8, -0.8); }
  k.cyl(M.steel, 0.04, 0.06, 4.5, 4.4, 22.8, -1.5);
  // Glass entrance under a steel canopy.
  k.box(M.black, 4.2, 3.2, 0.1, 0, 1.6, 1.93);
  for (const s of [-1, 1]) { k.box(M.glass, 1.9, 3, 0.06, s * 1, 1.55, 2); k.cyl(M.steel, 0.03, 0.03, 1.2, s * 0.16, 1.5, 2.12); }
  k.round(edge, 5.6, 0.2, 2, 0.05, 0, 3.5, 2.7);
  for (const s of [-1, 1]) k.cyl(M.steel, 0.07, 0.07, 3.4, s * 2.6, 1.7, 3.5);
  k.box(M.concrete, 5.6, 0.14, 2, 0, 0.07, 2.8);
  for (const x of [-4.4, 4.4]) k.box(M.concrete, 1.6, 0.6, 0.7, x, 0.3, 2.35);
  for (const s of [-1, 1]) k.box(own.pink, 0.07, 19, 0.07, s * (W / 2 + 0.05), 10, 2.1);
  plate(k, M, own, 'TECH OFFICE', 'ટેક ઓફિસ  •  Tower A', 5, 1.05, 0, 4.7, 2.15);
}

function station(k, M, own) {
  const brick = M.wall(0xb5553c);
  const cream = M.wall(0xf0dfbe);
  k.box(brick, 13, 4.6, 4, 0, 2.3, -1);
  k.box(cream, 13.2, 0.5, 4.2, 0, 0.25, -1);
  k.box(cream, 13.4, 0.3, 4.4, 0, 4.7, -1);
  k.box(brick, 4.2, 3, 3.6, 0, 6.3, -1);
  k.box(cream, 4.6, 0.3, 4, 0, 7.9, -1);
  k.geo(M.wall(0x9c3f2e), new THREE.ConeGeometry(2.9, 1.9, 4, 1).rotateY(Math.PI / 4).scale(1.05, 1, 0.9), 0, 8.95, -1);
  // Arched doors and windows cut out of dark glass, each with a cream surround.
  for (const x of [-5, -2.7, 0, 2.7, 5]) {
    const door = x === 0;
    const w = door ? 1.7 : 1.3;
    const low = door ? 0 : 0.9;
    k.box(M.glass, w, 2.5 - low, 0.06, x, low + (2.5 - low) / 2, 1.03);
    k.geo(M.glass, new THREE.CircleGeometry(w / 2, 20, 0, Math.PI), x, 2.5, 1.06);
    k.geo(cream, new THREE.TorusGeometry(w / 2 + 0.08, 0.1, 6, 20, Math.PI), x, 2.5, 1.06);
    for (const s of [-1, 1]) k.box(cream, 0.2, 2.5 - low, 0.16, x + s * (w / 2 + 0.08), low + (2.5 - low) / 2, 1.06);
    k.box(M.wood, 0.06, 2.4 - low, 0.08, x, low + (2.4 - low) / 2, 1.07);
  }
  // Clock.
  const face = new THREE.MeshStandardMaterial({ roughness: 0.4, map: drawn(256, 256, (c) => {
    c.fillStyle = '#f6efdc';
    c.fillRect(0, 0, 256, 256);
    c.fillStyle = c.strokeStyle = '#201a14';
    c.font = '700 34px Georgia, serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 1; i < 13; i++) c.fillText(i, 128 + Math.sin(i * 0.5236) * 98, 130 - Math.cos(i * 0.5236) * 98);
    c.lineWidth = 11;
    c.beginPath(); c.moveTo(128, 128); c.lineTo(80, 94); c.stroke();
    c.lineWidth = 7;
    c.beginPath(); c.moveTo(128, 128); c.lineTo(166, 58); c.stroke();
  }) });
  k.geo(face, new THREE.CircleGeometry(0.85, 32), 0, 6.5, 0.86);
  k.geo(M.iron, new THREE.TorusGeometry(0.88, 0.08, 8, 32), 0, 6.5, 0.86);
  // Platform roof on iron columns.
  const tin = new THREE.PlaneGeometry(13.6, 3, 90, 1);
  const p = tin.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 14) * 0.035);
  tin.computeVertexNormals();
  k.geo(own.tin, tin, 0, 4.1, 2.4, -Math.PI / 2 + 0.13);
  for (const x of [-6.2, -3.1, 3.1, 6.2]) {
    k.cyl(M.iron, 0.09, 0.12, 3.9, x, 1.95, 3.5, 0, 0, 0, 12);
    k.cyl(M.iron, 0.2, 0.2, 0.18, x, 0.09, 3.5, 0, 0, 0, 12);
    k.tube(M.iron, [[x, 3.1, 3.5], [x, 3.7, 3.1], [x, 3.95, 2.5]], 0.04, 6);
  }
  plate(k, M, own, 'BUS STAND', 'બસ સ્ટેન્ડ', 6.4, 1.05, 0, 5.25, 1.25, '#7a1b14');
}

/* ---------- Skyline ---------- */

const TOWER = [0xd9b79a, 0xb9c4c9, 0xd8cdb4, 0xa8b3a6, 0xc99b84, 0xcfc3bd, 0x9fb0c2, 0xdcc592];
function skyline(k, M, own, towers) {
  towers.forEach(({ x, z, turn, h }, i) => {
    k.place.makeRotationY(turn).setPosition(x, 0, z);
    const wall = { color: new THREE.Color(TOWER[(i * 5) % 8]), userData: { tile: 3.4, shared: own.tower } };
    const trim = { color: new THREE.Color(TOWER[(i * 5 + 2) % 8]).lerp(new THREE.Color(0xffffff), 0.4), userData: { tile: 3.4, shared: own.trimWall } };
    const w = 6.4 + rnd(i) * 0.9;
    k.box(wall, w, h, 6, 0, h / 2, 0);
    // A stair core breaks the outline, balconies give it depth.
    k.box(trim, 1.5, h + 2.4, 1.3, w / 2 - 1.2, (h + 2.4) / 2, 2.6);
    k.box(trim, w + 0.3, 0.7, 6.3, 0, h + 0.3, 0);
    for (let y = 3.2; y < h - 2; y += 3.2) {
      k.box(trim, 2.5, 0.16, 1.3, -w / 2 + 1.9, y, 3.5);
      k.box(trim, 2.5, 0.75, 0.08, -w / 2 + 1.9, y + 0.45, 4.1);
      for (const s of [-1, 1]) k.box(trim, 0.08, 0.75, 1.2, -w / 2 + 1.9 + s * 1.22, y + 0.45, 3.5);
    }
    k.cyl(M.black, 0.8, 0.85, 1.5, -1.4, h + 1.9, -0.6, 0, 0, 0, 16);
    k.box(M.concrete, 2.2, 0.2, 2, -1.4, h + 1.05, -0.6);
    if (i % 3 === 0) k.cyl(M.steel, 0.05, 0.09, 6, 1.2, h + 3.6, -1);
    if (i % 4 === 1) k.box(own.edges[i % 3], w + 0.34, 0.12, 0.12, 0, h + 0.62, 3.16);
  });
  k.place.identity();
}

// Curved iron lamp posts that lean over the road.
export function buildPosts(M) {
  const g = new THREE.Group();
  const k = new Kit();
  const bulb = M.lamp(0xffd9a0, 7, 0.9);
  for (const { x, z, turn } of LAMPS) {
    k.place.makeRotationY(turn).setPosition(x, 0, z);
    k.cyl(M.iron, 0.16, 0.2, 0.5, 0, 0.25, 0, 0, 0, 0, 14);
    k.cyl(M.iron, 0.06, 0.1, 4.2, 0, 2.4, 0, 0, 0, 0, 12);
    k.tube(M.iron, [[0, 4.4, 0], [0, 4.95, 0.25], [0, 5, 0.8], [0, 4.86, 1.1]], 0.045, 8);
    k.geo(M.iron, new THREE.SphereGeometry(0.3, 18, 8, 0, 6.3, 0, 1.5).scale(1, 0.62, 1), 0, 4.68, 1.1);
    k.geo(bulb, new THREE.SphereGeometry(0.15, 14, 10), 0, 4.62, 1.1);
  }
  k.build(g);
  return g;
}

export function buildPlaces(M, assets) {
  const g = new THREE.Group();
  const own = {
    signs: [],
    tower: windowed(M, { cell: [2.2, 3.2], pane: ['0.2', '0.26', '0.8', '0.8'], glass: 'vec3(0.035, 0.05, 0.065)', frame: 'vec3(0.62, 0.58, 0.52)', lit: 0.42 }),
    trimWall: M.worn(M.scan('plaster', 3.4, { vertexColors: true }), { color: 'float t1 = cloudy(vec2((vPlace.x + vPlace.z) * 0.6, vPlace.y * 0.1)); diffuseColor.rgb *= mix(0.7, 1.05, t1);' }),
    curtain: null, pink: M.lamp(0xff2f86, 4.5, 0.5),
    edges: [0x2fd6ff, 0xff4f93, 0xffc04a].map((c) => M.lamp(c, 3.5, 0.35)),
    tin: M.scan('shutter', 3.4, { metalness: 0.4, side: THREE.DoubleSide }),
    pond: M.worn(new THREE.MeshStandardMaterial({ color: 0x1d4a48, roughness: 0.06, metalness: 0.05 }), { uniforms: { clock: M.clock }, color: 'diffuseColor.rgb *= mix(0.7, 1.3, cloudy(vPlace.xz * 0.3));', normal: RIPPLE }),
  };
  const glass = windowed(M, { cell: [1.1, 2], pane: ['0.03', '0.05', '0.97', '0.95'], glass: 'vec3(0.05, 0.11, 0.15)', frame: 'vec3(0.5, 0.54, 0.58)', lit: 0.5, curtain: true });
  own.curtain = { color: new THREE.Color(0xb8c4cc), userData: { tile: 3.4, shared: glass } };

  // The houses in parts of the area, so the ones behind the camera are skipped.
  for (const part of Map.groupBy(HOUSES, (h) => Math.floor((Math.atan2(h.z, h.x) / Math.PI + 1) * 4) + (Math.hypot(h.x, h.z) > 52 ? 10 : 0)).values()) {
    const k = new Kit();
    skyline(k, M, own, part);
    k.build(g);
  }
  const k = new Kit();
  const plotOf = (kind) => PLACES.find((p) => p.kind === kind);
  const at = (name, build) => { const p = plotOf(name); k.place.makeRotationY(p.turn).setPosition(p.x, 0, p.z); build(); };
  at('office', () => office(k, M, own));
  at('station', () => station(k, M, own));
  at('park', () => {
    gate(k, M, own, 'BAPOD PARK', 'બાપોદ પાર્ક', -3.9);
    for (const x of [-4, 3.6]) bench(k, M, x, 0.2);
    k.cyl(M.concrete, 1.1, 1.2, 0.5, 3.4, 0.25, -2.2, 0, 0, 0, 28);
    k.cyl(own.pond, 0.95, 0.95, 0.04, 3.4, 0.5, -2.2, 0, 0, 0, 28);
    k.cyl(M.concrete, 0.12, 0.18, 1, 3.4, 0.9, -2.2);
    k.cyl(M.concrete, 0.55, 0.14, 0.2, 3.4, 1.45, -2.2, 0, 0, 0, 24);
  });
  at('garden', () => {
    gate(k, M, own, 'FLOWER GARDEN', 'ફૂલ બાગ', -3.9);
    bench(k, M, 4, 1.6, 0.2);
    const petals = [0xe8641a, 0xf2b81c, 0xc92a5e, 0xf4efe6, 0x8a4fc0].map((c) => M.plain(c, 0.75));
    const stem = M.plain(0x3a6b28, 0.8);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 34; i++) {
      const x = -5.2 + i * 0.31 + rnd(i + r * 60) * 0.14;
      const z = -3.1 + r * 0.95 + (rnd(i * 3 + r) - 0.5) * 0.42;
      const h = 0.34 + rnd(i + r * 9) * 0.22;
      const paint = petals[(r + Math.floor(i / 7)) % 5];
      k.cyl(stem, 0.012, 0.016, h, x, h / 2 + 0.08, z, 0, 0, 0, 4);
      k.geo(paint, new THREE.SphereGeometry(0.1, 8, 5).scale(1, 0.55, 1), x, h + 0.1, z, (rnd(i) - 0.5) * 0.7);
      k.geo(petals[1], new THREE.IcosahedronGeometry(0.035, 0), x, h + 0.16, z);
      k.geo(stem, new THREE.SphereGeometry(0.13, 6, 4).scale(1, 0.7, 1), x, 0.16, z);
    }
  });
  k.place.identity();

  // Strings of cloth flags across the road.
  const cloth = [0xd8285e, 0x1f9fc0, 0xe8a81c, 0x7d46b8, 0x2f9e62].map((c) => ({ color: new THREE.Color(c), userData: { tile: 1, shared: own.flag ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }) } }));
  for (const [a, b] of FLAGS) {
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    k.place.makeRotationY(-Math.atan2(b.z - a.z, b.x - a.x)).setPosition(a.x, 0, a.z);
    const sag = (t) => 7.3 - Math.sin(t * Math.PI) * 1.1;
    k.tube(M.black, [0, 0.25, 0.5, 0.75, 1].map((t) => [t * long, sag(t) + 0.02, 0]), 0.014, 4);
    for (let i = 0; i < 18; i++) {
      const t = (i + 0.5) / 18;
      const flag = new THREE.BufferGeometry();
      const bow = Math.sin(i * 1.7) * 0.16;
      flag.setAttribute('position', new THREE.Float32BufferAttribute([-0.26, 0, 0, 0, -0.62, bow, 0.26, 0, 0], 3));
      flag.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0.5, 1, 1, 0], 2));
      flag.computeVertexNormals();
      k.geo(cloth[i % 5], flag, t * long, sag(t), 0);
    }
  }
  k.place.identity();
  k.build(g);

  const [park, garden] = [plotOf('park'), plotOf('garden')];
  lawns(g, M, [{ plot: park, w: 12, d: 8 }, { plot: garden, w: 12, d: 8 }]);
  const banyan = markOf(SHOP_PLOTS.find((p) => p.shop.landmark === 'banyan tree'));
  const tree = (plot, dx, dz, h, spread) => { const p = from(plot, dx, dz); return [p.x, p.z, h, spread]; };
  makeTrees(g, M, [tree(park, -4.6, -2.4, 5.4, 2.1), tree(park, 0.3, -2.7, 6, 2.3), tree(park, 5, -0.6, 4.8, 1.8), tree(garden, 4.7, -1.8, 5, 1.9), [banyan.x, banyan.z, 5.4, 2.6]]);
  const chair = from(park, 1.6, 3.2);
  put(g, assets, 'plastic_monobloc_chair_01', METRE, chair.x, 0.05, chair.z, park.turn + 0.4);
  return { g, signs: own.signs, pond: own.pond };
}
