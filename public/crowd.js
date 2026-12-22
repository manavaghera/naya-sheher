// Turns the two scanned people into a whole street of different ones, and keeps them cheap to draw.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { makePerson } from './people.js';

// Drops small triangles by snapping corners to a grid. Bones keep working, because the corners stay the same. Faces only move up close.
function thin(geometry, cell) {
  const { position, uv } = geometry.attributes;
  const index = geometry.index;
  const first = new Map();
  const keep = new Uint32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const key = `${Math.round(position.getX(i) / cell)},${Math.round(position.getY(i) / cell)},${Math.round(position.getZ(i) / cell)},${uv ? `${Math.round(uv.getX(i) * 12)},${Math.round(uv.getY(i) * 12)}` : ''}`;
    if (!first.has(key)) first.set(key, i);
    keep[i] = first.get(key);
  }
  const out = [];
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [keep[index.getX(i)], keep[index.getX(i + 1)], keep[index.getX(i + 2)]];
    if (a !== b && b !== c && a !== c) out.push(a, b, c);
  }
  const low = new THREE.BufferGeometry();
  for (const [name, value] of Object.entries(geometry.attributes)) low.setAttribute(name, value);
  low.setIndex(out);
  low.boundingSphere = geometry.boundingSphere;
  return low;
}

// Keeps the folds of the cloth but swaps its colour. Warm parts of the picture become top, cool parts become bottom.
const DYE = `
  float shade_ = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
  float warm = smoothstep(-0.01, 0.03, diffuseColor.r - diffuseColor.b);
  vec3 dyed = mix(bottom * (0.35 + shade_ * 5.0), top * (0.35 + shade_ * 3.4), warm);
  diffuseColor.rgb = mix(diffuseColor.rgb, dyed, 0.92);`;

function dye(material, look) {
  const m = material.clone();
  m.userData.dye = { top: { value: new THREE.Color(look.top) }, bottom: { value: new THREE.Color(look.bottom) } };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, m.userData.dye);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 top; uniform vec3 bottom;')
      .replace('#include <map_fragment>', `#include <map_fragment>\n${DYE}`);
  };
  m.customProgramCacheKey = () => 'dyed';
  return m;
}

const thinned = new Map();
const lowOf = (geometry) => {
  if (!thinned.has(geometry)) thinned.set(geometry, thin(geometry, 0.022));
  return thinned.get(geometry);
};

// Parts that shared one set of bones share one again, so the bones are worked out once per body.
export function copyBody(source) {
  const model = clone(source);
  const parts = (root) => { const list = []; root.traverse((o) => { if (o.isSkinnedMesh) list.push(o); }); return list; };
  const shared = new Map();
  const originals = parts(source);
  parts(model).forEach((o, i) => {
    const key = originals[i].skeleton;
    if (!shared.has(key)) shared.set(key, o.skeleton);
    o.skeleton = shared.get(key);
  });
  return model;
}

// Measures where the eyes are in the model at rest, so the glasses sit right on every face.
function wearGlasses(head, eyes) {
  const at = eyes.geometry.attributes.position;
  const point = new THREE.Vector3();
  const all = new THREE.Box3();
  const points = Array.from({ length: at.count }, (_, i) => { all.expandByPoint(point.fromBufferAttribute(at, i).applyMatrix4(eyes.bindMatrix)); return point.clone(); });
  const middle = (all.min.x + all.max.x) / 2;
  const [left, right] = [-1, 1].map((s) => new THREE.Box3().setFromPoints(points.filter((p) => (p.x - middle) * s > 0)).getCenter(new THREE.Vector3()));
  const gap = right.x - left.x;
  const frame = new THREE.MeshStandardMaterial({ color: 0x15120f, roughness: 0.4 });
  const g = new THREE.Group();
  // From the model at rest into the space of the head bone.
  g.matrixAutoUpdate = false;
  g.matrix.copy(eyes.skeleton.boneInverses[eyes.skeleton.bones.indexOf(head)]);
  const add = (geometry, x, z) => { const m = new THREE.Mesh(geometry, frame); m.position.set(x, left.y - gap * 0.04, z); g.add(m); };
  const front = all.max.z + gap * 0.2;
  const r = gap * 0.37;
  for (const [eye, s] of [[left, -1], [right, 1]]) {
    add(new THREE.TorusGeometry(r, gap * 0.035, 6, 24), eye.x, front);
    add(new THREE.BoxGeometry(gap * 0.05, gap * 0.05, gap * 1.5), eye.x + s * (r + gap * 0.03), front - gap * 0.75);
  }
  add(new THREE.BoxGeometry(gap - r * 2, gap * 0.05, gap * 0.05), middle, front);
  head.add(g);
}

// look: { woman, top, bottom, hair, skin, size, wide, glasses, apron }
export function makeExtra(assets, look) {
  const source = assets.model[look.woman ? 'aunty' : 'player'];
  if (!source) return null;
  const model = copyBody(source);
  const levels = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    const name = o.material.name;
    if (look.plain) o.material = o.material.clone();
    else if (['clothes', 'kurta', 'dupatta'].includes(name)) o.material = dye(o.material, name === 'dupatta' ? { top: look.bottom, bottom: look.bottom } : look);
    else {
      o.material = o.material.clone();
      if (name === 'salwar') o.material.color.set(look.bottom);
      if (name === 'skin') o.material.color.setScalar(look.skin ?? 1);
      if ((name === 'hair' || name === 'brows') && look.hair) { o.material.emissive.set(look.hair); o.material.emissiveIntensity = 0.35; o.material.emissiveMap = o.material.map; }
    }
    if (o.material.alphaTest) o.material.alphaToCoverage = true;
    levels.push({ o, full: o.geometry, low: lowOf(o.geometry), small: ['lashes', 'brows', 'eyes'].includes(name) });
  });
  const body = makePerson(model);
  const size = look.size ?? 1;
  body.g.scale.set(size * (look.wide ?? 1), size, size * (look.wide ?? 1));
  const head = body.bones.head;
  const eyes = levels.find(({ o }) => o.material.name === 'eyes')?.o;
  if (look.glasses && head && eyes) wearGlasses(head, eyes);
  let near = null;
  let waited = 0;
  return {
    ...body,
    // Far people lose detail, shadow and some movement. Very far ones are not drawn.
    update(dt, distance, motion, seen = true) {
      body.g.visible = seen && distance < 46;
      if (!body.g.visible) return;
      const close = distance < 9;
      if (close !== near) {
        near = close;
        for (const { o, full, low, small } of levels) {
          o.geometry = close ? full : low;
          if (small) o.visible = close;
        }
      }
      const shadow = distance < 20;
      if (levels[0].o.castShadow !== shadow) for (const { o } of levels) o.castShadow = shadow;
      waited += dt;
      if (distance > 30 ? waited < 0.066 : distance > 15 && waited < 0.033) return;
      body.pose(waited, motion);
      waited = 0;
    },
    dress(next) {
      for (const { o } of levels) {
        const d = o.material.userData.dye;
        if (!d) continue;
        d.top.value.set(next.top);
        d.bottom.value.set(next.bottom);
      }
      const s = next.size ?? 1;
      body.g.scale.set(s * (next.wide ?? 1), s, s * (next.wide ?? 1));
    },
  };
}

export const LOOKS = {
  aunty: { woman: true, plain: true },
  chai: { top: 0xd9d2c0, bottom: 0x6f675a, hair: 0x8f8a84, skin: 0.82, size: 0.97, wide: 1.08 },
  friend: { top: 0x1f8f86, bottom: 0x2a3140, skin: 1.02, size: 1.01, glasses: true },
  auto: { top: 0xa58a4e, bottom: 0x7d6a3e, hair: 0x5a544e, skin: 0.74, size: 0.98, wide: 1.05 },
  flower: { woman: true, top: 0x6a3fa8, bottom: 0xe0b040, skin: 0.86, size: 0.98 },
  juice: { top: 0xe0761a, bottom: 0x2f4460, skin: 0.9, size: 1 },
};
const TOPS = [0x3d6ea8, 0xb0413c, 0xd8cdb2, 0x3f7d4c, 0xc9902c, 0x74508f, 0x9aa7b3, 0x2f7f88, 0xb8663a];
const BOTTOMS = [0x2c3442, 0x5b4c3a, 0x7a7468, 0x39424a, 0x23262c];
export const someLook = (i) => ({
  woman: i % 3 === 1, top: TOPS[(i * 4) % TOPS.length], bottom: BOTTOMS[(i * 3) % BOTTOMS.length],
  hair: i % 5 === 2 ? 0x8f8a84 : null, skin: 0.76 + ((i * 7) % 5) * 0.07, size: 0.94 + ((i * 3) % 5) * 0.025, wide: 0.96 + ((i * 5) % 4) * 0.045, glasses: i % 6 === 3,
});
export const keeperLook = (i) => ({ ...someLook(i + 2), woman: false });
