// Realistic look: photo skies, scanned materials, post effects, and the finished models.
// Asset credits are in ASSETS.md.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TEXTURES = ['asphalt', 'pavers', 'plaster', 'sand', 'shutter', 'bark', 'concrete'];
const MODELS = ['player', 'aunty', 'exterior_aircon_unit', 'utility_box_01', 'potted_plant_04', 'plastic_crate_01', 'cardboard_box_01', 'plastic_monobloc_chair_01'];

// Resolves with whatever arrived. A missing file leaves a gap, never a broken game.
export async function loadAssets(onProgress) {
  const out = { tex: {}, model: {}, hdr: [], sky: [], failed: [] };
  const jobs = [];
  const want = (promise, keep, name) => jobs.push(promise.then(keep).catch(() => out.failed.push(name)));
  const images = new THREE.TextureLoader();
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const hdr = new HDRLoader();
  for (const name of TEXTURES) {
    out.tex[name] = {};
    for (const kind of ['diff', 'nor', 'arm']) {
      want(images.loadAsync(`assets/${name}_${kind}.webp`), (t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
        if (kind === 'diff') t.colorSpace = THREE.SRGBColorSpace;
        out.tex[name][kind] = t;
      }, `${name}_${kind}`);
    }
  }
  for (const name of MODELS) want(gltf.loadAsync(`assets/${name}.glb`), (m) => { out.model[name] = m.scene; }, name);
  ['day', 'sunset', 'dusk'].forEach((name, i) => {
    want(hdr.loadAsync(`assets/${name}.hdr`), (t) => { out.hdr[i] = t; }, `${name}.hdr`);
    want(images.loadAsync(`assets/${name}.webp`), (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      out.sky[i] = t;
    }, `${name}.webp`);
  });
  let done = 0;
  for (const job of jobs) job.then(() => onProgress(++done / jobs.length));
  await Promise.all(jobs);
  return out;
}

/* ---------- Sky ---------- */

const SUN_U = 0.6; // where the sun sits in the sky pictures
const MIX = 'float a = clamp(time * 2.0, 0.0, 1.0); float b = clamp(time * 2.0 - 1.0, 0.0, 1.0);';
const DIRECTION = 'varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const AZIMUTH = (toSun) => `float u = atan(dir.z, dir.x) / 6.2831853 + ${(SUN_U - toSun / (Math.PI * 2)).toFixed(4)};`;

export function makeSky(renderer, scene, assets, sunAzimuth) {
  const time = { value: 0.2 };
  const pictures = Object.fromEntries(assets.sky.map((t, i) => [`s${i}`, { value: t }]));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { time, ...pictures },
    vertexShader: DIRECTION,
    fragmentShader: `varying vec3 dir; uniform float time; uniform sampler2D s0, s1, s2;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
      float fbm(vec2 p) { float s = 0.0, k = 0.5; for (int i = 0; i < 5; i++) { s += k * noise(p); p = p * 2.03 + 7.1; k *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(dir); ${AZIMUTH(sunAzimuth)} ${MIX}
        vec2 uv = vec2(u, clamp(asin(clamp(d.y, 0.0, 1.0)) / 1.5707963, 0.004, 0.99));
        // The seam of atan would pick a tiny mip level, so the level is fixed.
        vec3 day = textureLod(s0, uv, 0.0).rgb * vec3(1.0, 1.0, 1.06);
        vec3 sunset = textureLod(s1, uv, 0.0).rgb * vec3(1.25, 0.86, 0.72);
        vec3 dusk = textureLod(s2, uv, 0.0).rgb * vec3(0.34, 0.2, 0.42);
        vec3 c = mix(mix(day, sunset, a), dusk, b);
        // Thin high clouds, lit from the sun side.
        vec2 p = d.xz / (d.y + 0.16) * 1.1;
        float cloud = smoothstep(0.5, 0.82, fbm(p + vec2(3.0, 1.0)) + 0.12 * fbm(p * 3.7)) * smoothstep(0.02, 0.25, d.y);
        float near = pow(max(0.0, dot(normalize(d.xz + 1e-5), vec2(${Math.cos(sunAzimuth).toFixed(4)}, ${Math.sin(sunAzimuth).toFixed(4)}))), 2.0);
        vec3 lit = mix(mix(vec3(1.0, 0.95, 0.9), vec3(1.35, 0.62, 0.42), a), vec3(0.5, 0.17, 0.32), b);
        c = mix(c, lit * (0.75 + 0.5 * near), cloud * mix(0.55, 0.7, a));
        gl_FragColor = vec4(c * 1.15, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  scene.add(dome);

  // The same three skies as light. Rebuilt only when the time of day has moved enough to see.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const lightScene = new THREE.Scene();
  const lightTime = { value: 0 };
  lightScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { time: lightTime, h0: { value: assets.hdr[0] }, h1: { value: assets.hdr[1] }, h2: { value: assets.hdr[2] } },
    vertexShader: DIRECTION,
    fragmentShader: `varying vec3 dir; uniform float time; uniform sampler2D h0, h1, h2;
      void main() {
        vec3 d = normalize(dir); ${AZIMUTH(sunAzimuth)} ${MIX}
        vec2 uv = vec2(fract(u), asin(clamp(d.y, -1.0, 1.0)) / 3.1415927 + 0.5);
        vec3 c = mix(mix(texture2D(h0, uv).rgb, texture2D(h1, uv).rgb * vec3(1.15, 0.85, 0.72), a), texture2D(h2, uv).rgb * vec3(0.36, 0.24, 0.46), b);
        vec3 floor_ = mix(mix(vec3(0.42, 0.36, 0.3), vec3(0.4, 0.25, 0.2), a), vec3(0.1, 0.06, 0.1), b);
        gl_FragColor = vec4(mix(floor_, min(c, vec3(9.0)), smoothstep(-0.03, 0.03, d.y)), 1.0);
      }`,
  })));
  let target = null;
  let litFor = -1;
  return {
    dome,
    update(t) {
      time.value = t;
      if (Math.abs(t - litFor) < 0.035) return;
      litFor = lightTime.value = t;
      const next = pmrem.fromScene(lightScene, 0, 0.1, 50);
      scene.environment = next.texture;
      target?.dispose();
      target = next;
    },
  };
}

/* ---------- Post effects ---------- */

// Soft darkening in corners and under things, worked out from the depth picture at half size.
class ContactShade extends Pass {
  constructor(camera) {
    super();
    this.camera = camera;
    this.half = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType });
    const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    this.shade = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { depth: { value: null }, unproject: { value: new THREE.Matrix4() }, scale: { value: 1 }, size: { value: new THREE.Vector2() } },
      vertexShader,
      fragmentShader: `varying vec2 vUv; uniform sampler2D depth; uniform mat4 unproject; uniform float scale; uniform vec2 size;
        vec3 at(vec2 uv) { vec4 p = unproject * vec4(vec3(uv, textureLod(depth, uv, 0.0).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
        void main() {
          vec3 p = at(vUv);
          if (p.z < -90.0) { gl_FragColor = vec4(1.0); return; }
          vec2 e = 1.0 / size;
          vec3 l = p - at(vUv - vec2(e.x, 0)), r = at(vUv + vec2(e.x, 0)) - p, d = p - at(vUv - vec2(0, e.y)), u = at(vUv + vec2(0, e.y)) - p;
          vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
          float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
          float shade = 0.0;
          for (int i = 0; i < 12; i++) {
            float k = (float(i) + 0.5) / 12.0; float a = turn + float(i) * 2.399963;
            vec2 o = vec2(cos(a), sin(a) * size.x / size.y) * sqrt(k) * min(0.12, 0.75 * scale / -p.z);
            vec3 v = at(vUv + o) - p; float len = length(v);
            shade += max(0.0, dot(n, v) / (len + 1e-4) - 0.12) * smoothstep(1.7, 0.3, len);
          }
          gl_FragColor = vec4(vec3(clamp(1.0 - shade / 12.0 * 2.1, 0.0, 1.0)), 1.0);
        }`,
    }));
    this.blend = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { picture: { value: null }, shade: { value: null }, size: { value: new THREE.Vector2() } },
      vertexShader,
      fragmentShader: `varying vec2 vUv; uniform sampler2D picture, shade; uniform vec2 size;
        void main() {
          float s = 0.0;
          for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) s += texture2D(shade, vUv + (vec2(x, y) + 0.5) / size).r;
          vec4 c = texture2D(picture, vUv);
          // Bright surfaces keep their light.
          gl_FragColor = vec4(c.rgb * mix(s / 16.0, 1.0, smoothstep(0.9, 2.5, max(c.r, max(c.g, c.b)))), c.a);
        }`,
    }));
  }

  setSize(w, h) {
    this.half.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    this.shade.material.uniforms.size.value.set(w / 2, h / 2);
    this.blend.material.uniforms.size.value.set(w / 2, h / 2);
  }

  render(renderer, writeBuffer, readBuffer) {
    const u = this.shade.material.uniforms;
    u.depth.value = readBuffer.depthTexture;
    u.unproject.value = this.camera.projectionMatrixInverse;
    u.scale.value = this.camera.projectionMatrix.elements[5] * 0.5;
    renderer.setRenderTarget(this.half);
    this.shade.render(renderer);
    this.blend.material.uniforms.picture.value = readBuffer.texture;
    this.blend.material.uniforms.shade.value = this.half.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.blend.render(renderer);
  }

  dispose() {
    this.half.dispose();
    this.shade.material.dispose();
    this.blend.material.dispose();
  }
}

export function makeEffects(renderer, scene, camera) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const buffer = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(size.x, size.y) });
  const composer = new EffectComposer(renderer, buffer);
  composer.addPass(new RenderPass(scene, camera));
  const shade = new ContactShade(camera);
  composer.addPass(shade);
  // Only light sources are brighter than the threshold, so walls and skin never glow.
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.3, 0.55, 1.6);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  return { composer, shade, bloom };
}

/* ---------- Materials ---------- */

const NOISE = `
  varying vec3 vPlace;
  float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + 1.0), f.x), f.y); }
  float cloudy(vec2 p) { return soft(p) * 0.55 + soft(p * 2.7 + 3.1) * 0.3 + soft(p * 6.1 + 9.2) * 0.15; }`;

// Adds world-space wear to a material. color runs after the colour map, rough after the roughness map.
function worn(material, { uniforms = {}, color = '', rough = '', normal = '', glow = '', light = '' }) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    const names = Object.keys(uniforms).map((k) => `uniform float ${k};`).join('');
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vPlace = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${names}${NOISE}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${color}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${glow}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${light}`);
  };
  material.customProgramCacheKey = () => color + rough + normal + glow + light;
  return material;
}

export function makeMaterials(assets) {
  const night = { value: 0 };
  const clock = { value: 0 };
  // Tile is the size in metres of the scanned square, in world units.
  const scan = (name, tile, extra = {}) => {
    const { diff, nor, arm } = assets.tex[name];
    const m = new THREE.MeshStandardMaterial({ map: diff, normalMap: nor, roughnessMap: arm, aoMap: arm, metalness: 0, ...extra });
    m.userData.tile = tile;
    return m;
  };
  const WALL = `
    float stain = cloudy(vec2((vPlace.x + vPlace.z) * 0.35, vPlace.y * 0.3));
    float streak = cloudy(vec2((vPlace.x + vPlace.z) * 2.6, vPlace.y * 0.16));
    diffuseColor.rgb *= mix(0.72, 1.06, stain);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.52, 0.48), smoothstep(0.52, 0.8, streak) * 0.55);
    float damp = 1.0 - smoothstep(0.1, 1.7, vPlace.y + stain * 1.2 - 0.5);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.17, 0.14), damp * 0.55);`;
  // Every wall colour is a tint of one plaster, so a whole street of walls is one draw.
  const plaster = worn(scan('plaster', 3.4, { vertexColors: true, normalScale: new THREE.Vector2(1.5, 1.5) }), { color: WALL });
  const wall = (color) => ({ color: new THREE.Color(color), userData: { tile: 3.4, shared: plaster } });
  const plain = (color, roughness = 0.7, metalness = 0, extra) => Object.assign(new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }), { userData: { tile: 1, paint: !extra } });

  const road = worn(scan('asphalt', 5, { normalScale: new THREE.Vector2(1.2, 1.2), color: 0xffffff }), {
    color: `
      float patchy = cloudy(vPlace.xz * 0.22);
      diffuseColor.rgb *= mix(0.85, 1.45, patchy);
      vec2 cell = floor(vPlace.xz / vec2(7.0, 1.9)); vec2 inside = fract(vPlace.xz / vec2(7.0, 1.9));
      float fix_ = step(0.84, hash2(cell)) * step(0.12, inside.x) * step(inside.x, 0.62) * step(0.1, inside.y) * step(inside.y, 0.8);
      diffuseColor.rgb *= 1.0 - fix_ * 0.4;
      float puddle = smoothstep(0.56, 0.7, cloudy(vPlace.xz * vec2(0.23, 0.5) + 17.0));
      diffuseColor.rgb *= 1.0 - puddle * 0.45;
      // Worn paint: a broken centre line and faint edge lines on the long roads.
      float lane = abs(mod(vPlace.z + 9.0, 18.0) - 9.0);
      float onRoad = step(-20.5, vPlace.z) * step(vPlace.z, 38.7);
      float crossing = min(abs(mod(vPlace.x + 8.0, 16.0) - 8.0) + step(40.0, abs(vPlace.x)) * 9.0, 9.0);
      float paint = (step(lane, 0.09) * step(fract(vPlace.x / 4.0), 0.45) + step(abs(lane - 2.72), 0.055)) * onRoad * step(2.0, crossing);
      paint *= smoothstep(0.34, 0.6, cloudy(vPlace.xz * 2.4) + 0.1);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.69, 0.6), paint * 0.85);`,
    rough: 'roughnessFactor = mix(mix(0.42, 0.85, patchy) * roughnessFactor * 1.15, 0.12, puddle);',
    normal: 'normal = normalize(mix(normal, nonPerturbedNormal, puddle * 0.92));',
    // Lamp reflections stay below the bloom threshold.
    light: 'reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(0.8, 0.7, 0.55));',
  });
  const path = worn(scan('pavers', 3.4, { color: 0xd8cfc6 }), {
    color: `float dirt = cloudy(vPlace.xz * 0.4); diffuseColor.rgb *= mix(0.55, 1.05, dirt);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25, 0.2, 0.16), smoothstep(0.55, 0.85, cloudy(vPlace.xz * 1.3 + 5.0)) * 0.5);`,
  });
  const kerb = worn(scan('concrete', 3.4, { color: 0xffffff }), {
    color: `float stripe = step(0.5, fract(vPlace.x / 3.0));
      vec3 coat = mix(vec3(0.045), vec3(0.72, 0.5, 0.08), stripe);
      diffuseColor.rgb = mix(coat, diffuseColor.rgb * 1.5, smoothstep(0.5, 0.75, cloudy(vPlace.xz * 2.0 + vPlace.y * 3.0)));`,
  });
  const sand = worn(scan('sand', 9, { color: 0xffe6c4, normalScale: new THREE.Vector2(1.3, 1.3) }), {
    uniforms: { clock },
    color: `float wet = smoothstep(51.2, 53.2, vPlace.z + cloudy(vPlace.xz * 0.2) * 1.4 + sin(clock * 0.7) * 0.35);
      diffuseColor.rgb = diffuseColor.rgb * mix(1.55, 0.6, wet) * mix(0.85, 1.1, cloudy(vPlace.xz * 0.15));`,
    rough: 'roughnessFactor = mix(roughnessFactor, 0.16, wet);',
    // Wind ripples run along the beach.
    normal: 'normal = normalize(normal + viewMatrix[2].xyz * cos((vPlace.z + cloudy(vPlace.xz * 0.5) * 1.6) * 9.0) * 0.16 * (1.0 - wet));',
  });
  const water = worn(new THREE.MeshStandardMaterial({ color: 0x2a6f78, roughness: 0.12, metalness: 0.05, transparent: true }), {
    uniforms: { clock },
    color: `
      float off = vPlace.z - 53.2;
      float edge = off - sin(clock * 0.7) * 0.9 - soft(vec2(vPlace.x * 0.22, clock * 0.15)) * 1.9;
      float broken = cloudy(vPlace.xz * vec2(0.9, 1.6) + vec2(clock * 0.1, -clock * 0.22));
      float foam = smoothstep(0.7, 0.0, abs(edge - 0.35)) * smoothstep(0.28, 0.5, broken + 0.12);
      float roll = fract(off * 0.095 + clock * 0.055 + soft(vec2(vPlace.x * 0.06, 2.0)) * 0.5);
      foam += smoothstep(0.86, 0.97, roll) * smoothstep(0.42, 0.62, broken) * smoothstep(26.0, 4.0, off) * step(1.0, edge) * 0.9;
      diffuseColor.rgb = mix(vec3(0.16, 0.33, 0.31), vec3(0.018, 0.085, 0.12), smoothstep(0.0, 26.0, off));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85), clamp(foam, 0.0, 1.0));
      diffuseColor.a = smoothstep(-0.05, 0.5, edge) * mix(0.72, 1.0, smoothstep(0.0, 7.0, off));`,
    rough: 'roughnessFactor = mix(roughnessFactor, 0.8, clamp(foam, 0.0, 1.0));',
    normal: `
      vec2 w = vPlace.xz; float far = 1.0 / (1.0 + length(vViewPosition) * 0.03);
      vec2 slope = vec2(cos(w.x * 0.9 + w.y * 0.5 + clock * 1.1) * 0.5 + cos(w.x * 2.3 - w.y * 1.7 - clock * 1.9) * 0.35, cos(w.y * 1.1 + clock * 1.3 + w.x * 0.15) + cos(w.y * 2.9 - w.x * 1.1 + clock * 2.2) * 0.5);
      slope += (vec2(soft(w * 3.0 + clock), soft(w * 3.0 - clock + 7.0)) - 0.5) * 2.2;
      normal = normalize((viewMatrix * vec4(normalize(vec3(slope.x * 0.09 * far, 1.0, slope.y * 0.09 * far)), 0.0)).xyz);`,
  });

  // Window glass: dark by day, some rooms lit after sunset.
  const glass = worn(plain(0x10161c, 0.06, 0.0, { emissive: 0xffffff }), {
    uniforms: { night },
    glow: `vec2 room = floor(vec2(vPlace.x / 2.9 + vPlace.z / 2.9, vPlace.y / 4.7)); float who = hash2(room + 4.0);
      float curtain = 0.55 + 0.45 * sin(vPlace.x * 22.0 + sin(vPlace.y * 2.0));
      totalEmissiveRadiance = mix(vec3(1.0, 0.62, 0.28), vec3(0.75, 0.9, 1.0), step(0.75, fract(who * 7.0))) * curtain * step(0.42, who) * night * 0.7;`,
  });

  return {
    night, clock, road, path, kerb, sand, water, glass, wall, plain, scan, worn,
    concrete: worn(scan('concrete', 3.4, { color: 0xffffff }), { color: `diffuseColor.rgb = pow(diffuseColor.rgb, vec3(0.72)) * mix(0.8, 1.2, cloudy(vPlace.xz * 0.5 + vPlace.y));` }),
    shutter: scan('shutter', 3.4, { metalness: 0.45 }),
    bark: scan('bark', 2.2),
    steel: plain(0x9a9ea3, 0.38, 0.85),
    iron: plain(0x23262b, 0.55, 0.6),
    black: plain(0x101114, 0.6),
    white: plain(0xe7e2d8, 0.6),
    wood: plain(0x5b3820, 0.55),
    pipe: plain(0x8d8a82, 0.6),
    // Lamps, tubes and neon. Brightness follows the time of day.
    lamps: [],
    lamp(color, power, dayPower = 0.6) {
      const m = Object.assign(new THREE.MeshBasicMaterial({ color }), { userData: { tile: 1 } });
      this.lamps.push({ m, base: new THREE.Color(color), power, dayPower });
      return m;
    },
    update(t, now) {
      night.value = THREE.MathUtils.smoothstep(t, 0.35, 0.8);
      clock.value = now / 1000;
      for (const { m, base, power, dayPower } of this.lamps) m.color.copy(base).multiplyScalar(THREE.MathUtils.lerp(dayPower, power, night.value));
    },
  };
}

/* ---------- Geometry kit: one mesh per material ---------- */

const paints = {};
function sharedPaint({ roughness, metalness }) {
  const key = metalness > 0.8 && roughness < 0.2 ? 'chrome' : metalness > 0.4 ? 'metal' : roughness < 0.5 ? 'gloss' : 'matt';
  const [rough, metal] = { chrome: [0.12, 1], metal: [0.45, 0.75], gloss: [0.36, 0], matt: [0.75, 0] }[key];
  return (paints[key] ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal }));
}

export class Kit {
  constructor() { this.parts = new Map(); this.place = new THREE.Matrix4(); }

  geo(material, geometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    let g = geometry.index ? geometry.toNonIndexed() : geometry;
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)).premultiply(this.place));
    if (!this.parts.has(material)) this.parts.set(material, []);
    this.parts.get(material).push(g);
    return g;
  }

  // A box whose texture keeps its real size on every side.
  box(material, w, h, d, x, y, z, rx, ry, rz) {
    const g = new THREE.BoxGeometry(w, h, d);
    const { uv, normal } = g.attributes;
    const tile = material.userData.tile || 1;
    for (let i = 0; i < uv.count; i++) {
      const nx = Math.abs(normal.getX(i)) > 0.5;
      const ny = Math.abs(normal.getY(i)) > 0.5;
      uv.setXY(i, ((uv.getX(i) - 0.5) * (nx ? d : w) + x * 0.7 + z * 0.3) / tile, ((uv.getY(i) - 0.5) * (ny ? d : h) + y) / tile);
    }
    return this.geo(material, g, x, y, z, rx, ry, rz);
  }

  cyl(material, r1, r2, h, x, y, z, rx, ry, rz, sides = 20) { return this.geo(material, new THREE.CylinderGeometry(r1, r2, h, sides), x, y, z, rx, ry, rz); }

  tube(material, points, r, sides = 6) { return this.geo(material, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => V(...p))), points.length * 7, r, sides)); }

  round(material, w, h, d, r, x, y, z, rx, ry, rz) { return this.geo(material, new RoundedBoxGeometry(w, h, d, 3, r), x, y, z, rx, ry, rz); }

  build(parent) {
    // Plain colours move into the vertices, so dozens of paints share a few draws.
    for (const [material, list] of [...this.parts]) {
      if (!material.userData.paint && !material.userData.shared) continue;
      const { r, g, b } = material.color;
      const shared = material.userData.shared || sharedPaint(material);
      if (!this.parts.has(shared)) this.parts.set(shared, []);
      for (const geometry of list) {
        const colors = new Float32Array(geometry.attributes.position.count * 3);
        for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
        geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        this.parts.get(shared).push(geometry);
      }
      this.parts.delete(material);
    }
    for (const [material, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), material);
      mesh.castShadow = mesh.receiveShadow = !material.isMeshBasicMaterial;
      if (material.transparent) mesh.castShadow = false;
      parent.add(mesh);
    }
  }
}

function drawn(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function grime(c, w, h, amount) {
  for (let i = 0; i < 260; i++) {
    c.fillStyle = `rgba(${i % 3 ? '30,22,14' : '230,220,200'},${Math.random() * amount})`;
    c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 2 + Math.random() * h * 0.25);
  }
}

/* ---------- Palms ---------- */

export function makePalms(scene, M, spots) {
  const frondPicture = drawn(256, 1024, (c, w, h) => {
    c.lineCap = 'round';
    for (let i = 0; i < 74; i++) {
      const y = h - 30 - (i / 74) * (h - 60);
      const reach = Math.sin(Math.PI * Math.min(1, 0.16 + (i / 74) * 0.86)) ** 0.7 * w * 0.47;
      for (const side of [-1, 1]) {
        const g = 86 + Math.random() * 46;
        c.strokeStyle = `rgb(${g * 0.62 + Math.random() * 26},${g},${g * 0.36})`;
        c.lineWidth = 8 + Math.random() * 3;
        c.beginPath();
        c.moveTo(w / 2, y);
        c.quadraticCurveTo(w / 2 + side * reach * 0.6, y - 24, w / 2 + side * reach, y - 8 - Math.random() * 26);
        c.stroke();
      }
    }
    c.strokeStyle = '#8f8a45';
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(w / 2, h);
    c.lineTo(w / 2, 26);
    c.stroke();
  });
  const leaf = new THREE.MeshStandardMaterial({ map: frondPicture, alphaTest: 0.25, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.55 });
  const crown = [];
  for (let i = 0; i < 19; i++) {
    const g = new THREE.PlaneGeometry(1.15, 3.5, 4, 9).translate(0, 1.75, 0);
    const p = g.attributes.position;
    const old = i > 13;
    const rise = old ? -0.5 : 0.95 - (i % 7) * 0.13;
    for (let k = 0; k < p.count; k++) {
      const along = p.getY(k);
      const bendy = along / 3.5;
      const angle = rise - bendy * (old ? 0.7 : 0.95);
      p.setXYZ(k, p.getX(k), Math.sin(angle) * along * 0.92 - Math.abs(p.getX(k)) * 0.5 * (0.4 + bendy), Math.cos(angle) * along);
    }
    g.computeVertexNormals();
    crown.push(g.rotateY(i * 2.399));
  }
  const trunk = new THREE.CylinderGeometry(0.13, 0.25, 1, 10, 14).translate(0, 0.5, 0);
  const t = trunk.attributes.position;
  for (let k = 0; k < t.count; k++) {
    const y = t.getY(k);
    const flare = 1 + Math.max(0, 0.12 - y) * 4 + (Math.round(y * 14) % 2) * 0.05;
    t.setXYZ(k, t.getX(k) * flare + y * y * 0.5, y, t.getZ(k) * flare);
  }
  trunk.computeVertexNormals();
  const uv = trunk.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) * 3);
  const trunks = new THREE.InstancedMesh(trunk, M.bark, spots.length);
  const crowns = new THREE.InstancedMesh(mergeGeometries(crown), leaf, spots.length);
  spots.forEach(([x, z, h], i) => {
    const turn = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), x * 1.7 + z);
    const tall = h * 1.35;
    trunks.setMatrixAt(i, new THREE.Matrix4().compose(V(x, 0, z), turn, V(1, tall, 1)));
    crowns.setMatrixAt(i, new THREE.Matrix4().compose(V(0.5, tall, 0).applyQuaternion(turn).add(V(x, 0, z)), turn, V(1, 1, 1).multiplyScalar(0.92 + (i % 4) * 0.07)));
  });
  for (const mesh of [trunks, crowns]) {
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
}

/* ---------- Street details near the start ---------- */

function put(parent, assets, name, scale, x, y, z, turn = 0) {
  const source = assets.model[name];
  if (!source) return;
  const m = source.clone();
  m.position.set(x, y, z);
  m.rotation.y = turn;
  m.scale.multiplyScalar(scale);
  m.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  parent.add(m);
}
const METRE = 1.69;

const BRANDS = [
  ['सूरज', 'SURAJ ATTA', '#c4291c', '#f7c62f'], ['', 'CHAI SAATHI', '#0f6b3a', '#ffe08a'], ['', 'NAMKEEN GHAR', '#e0780f', '#fff3d0'], ['', 'NEELI SOAP', '#1550a0', '#ffffff'],
  ['', 'MASALA MELA', '#8f1238', '#ffc24a'], ['', 'KURKURI BITES', '#d6b10e', '#7a1010'], ['', 'DOODH DAILY', '#e9eef2', '#1c5fa8'], ['', 'GUD BISCUIT', '#6b2f86', '#ffd9f0'],
];
let packetPicture;
function packets() {
  packetPicture ??= drawn(1024, 512, (c, w, h) => {
    BRANDS.forEach(([hindi, name, back, front], i) => {
      const x = (i % 4) * 256;
      const y = Math.floor(i / 4) * 256;
      const g = c.createLinearGradient(x, y, x + 256, y + 256);
      g.addColorStop(0, back);
      g.addColorStop(0.5, back);
      g.addColorStop(1, '#0006');
      c.fillStyle = back;
      c.fillRect(x, y, 256, 256);
      c.fillStyle = g;
      c.fillRect(x, y, 256, 256);
      c.fillStyle = front;
      c.beginPath();
      c.ellipse(x + 128, y + 108, 104, 56, -0.08, 0, 7);
      c.fill();
      c.fillStyle = back === '#e9eef2' ? '#fff' : back;
      c.textAlign = 'center';
      const [a, b] = name.split(' ');
      c.font = '900 50px system-ui, sans-serif';
      c.fillText(a, x + 128, y + 108, 190);
      c.font = '800 34px system-ui, sans-serif';
      c.fillText(b || hindi, x + 128, y + 142, 160);
      c.fillStyle = front;
      c.fillRect(x + 20, y + 186, 216, 10);
      c.font = '700 24px system-ui, sans-serif';
      c.fillText(`₹${10 + i * 5}   NET ${100 + i * 50}g`, x + 128, y + 226, 210);
      c.fillStyle = '#ffffff30';
      c.fillRect(x + 26, y, 16, 256);
    });
  });
  return packetPicture;
}
function brandUV(g, i) {
  const { uv } = g.attributes;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, ((i % 4) + uv.getX(k)) / 4, (1 - Math.floor(i / 4) % 2 + uv.getY(k)) / 2);
  return g;
}

function facade(k, M, { wall, trim, width, z, base, floors, tall, seed, laundry }) {
  for (let f = 0; f < floors; f++) {
    const y = base + f * tall;
    k.box(trim, width + 0.2, 0.22, 0.3, 0, y + 0.02, z + 0.06);
    const bays = Math.round(width / 2.9);
    for (let i = 0; i < bays; i++) {
      const x = (i - (bays - 1) / 2) * (width / bays);
      const door = (i + f + seed) % bays === 1;
      const w = door ? 1.35 : 1.6;
      const h = door ? 3.5 : 2.1;
      const cy = y + (door ? 0.15 + h / 2 : 1.45 + h / 2);
      k.box(M.glass, w, h, 0.05, x, cy, z + 0.02);
      // Frame, mullions, sill and shade stand out from the wall.
      for (const s of [-1, 1]) k.box(M.wood, 0.1, h + 0.2, 0.2, x + s * (w / 2 + 0.03), cy, z + 0.08);
      for (const s of [-1, 1]) k.box(M.wood, w + 0.2, 0.1, 0.2, x, cy + s * (h / 2 + 0.03), z + 0.08);
      k.box(M.wood, 0.07, h, 0.1, x, cy, z + 0.07);
      k.box(trim, w + 0.7, 0.12, 0.85, x, cy + h / 2 + 0.32, z + 0.4);
      if (door) {
        // Balcony with an iron rail.
        k.box(trim, 2.8, 0.2, 1.35, x, y + 0.08, z + 0.66);
        for (let r = 0; r <= 14; r++) k.cyl(M.iron, 0.022, 0.022, 1.45, x - 1.35 + r * (2.7 / 14), y + 0.9, z + 1.28, 0, 0, 0, 5);
        for (const s of [-1, 1]) for (let r = 0; r < 5; r++) k.cyl(M.iron, 0.022, 0.022, 1.45, x + s * 1.35, y + 0.9, z + 0.1 + r * 0.28, 0, 0, 0, 5);
        for (const h2 of [0.22, 1.62]) k.box(M.iron, 2.76, 0.055, 0.055, x, y + h2, z + 1.28);
        for (const s of [-1, 1]) k.box(M.iron, 0.055, 0.055, 1.25, x + s * 1.35, y + 1.62, z + 0.66);
        if (laundry) {
          k.tube(M.white, [[x - 1.3, y + 3, z + 1.2], [x, y + 2.85, z + 1.25], [x + 1.3, y + 3, z + 1.2]], 0.012, 4);
          laundry.forEach((cloth, n) => {
            const g = new THREE.PlaneGeometry(0.62, 1.05 + (n % 2) * 0.25, 6, 4);
            const p = g.attributes.position;
            for (let v = 0; v < p.count; v++) p.setZ(v, Math.sin(p.getX(v) * 11 + n) * 0.05 * (0.6 - p.getY(v)));
            g.computeVertexNormals();
            k.geo(cloth, g, x - 0.9 + n * 0.68, y + 2.35, z + 1.24);
          });
        }
      } else {
        // Security grille.
        for (let r = 0; r < 7; r++) k.cyl(M.iron, 0.016, 0.016, h, x - w / 2 + 0.13 + r * ((w - 0.26) / 6), cy, z + 0.17, 0, 0, 0, 5);
        for (const s of [-0.3, 0.3]) k.box(M.iron, w, 0.04, 0.03, x, cy + s * h, z + 0.17);
      }
    }
  }
}

function rooftop(k, M, { width, depth, y, z, trim }) {
  k.box(trim, width + 0.3, 0.3, depth + 0.3, 0, y, z);
  for (const s of [-1, 1]) {
    k.box(trim, width, 1.1, 0.2, 0, y + 0.6, z + s * (depth / 2 - 0.05));
    k.box(trim, 0.2, 1.1, depth, s * (width / 2 - 0.05), y + 0.6, z);
  }
  // Black water tank on a stand, a dish and a loose pole.
  const tx = -width / 4;
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(M.iron, 0.1, 1.2, 0.1, tx + a * 0.75, y + 0.7, z + b * 0.6);
  k.box(M.concrete, 1.9, 0.12, 1.6, tx, y + 1.35, z);
  k.cyl(M.black, 0.85, 0.9, 1.7, tx, y + 2.25, z);
  for (let i = 0; i < 4; i++) k.geo(M.black, new THREE.TorusGeometry(0.89, 0.04, 6, 24), tx, y + 1.65 + i * 0.38, z, Math.PI / 2);
  k.cyl(M.black, 0.3, 0.86, 0.35, tx, y + 3.27, z);
  k.geo(M.steel, new THREE.SphereGeometry(0.62, 18, 8, 0, 6.3, 0, 0.75), width / 4, y + 1.6, z + depth / 4, 1.2, 0.5);
  k.cyl(M.steel, 0.03, 0.03, 1.2, width / 4, y + 0.8, z + depth / 4);
  k.cyl(M.steel, 0.025, 0.025, 3, width / 2 - 0.6, y + 1.6, z - depth / 4);
}

export function buildPG(M, assets) {
  const g = new THREE.Group();
  const k = new Kit();
  const wall = M.wall(0xf0b8a2);
  const trim = M.wall(0xf0dcc0);
  const low = M.wall(0x9a4c3c);
  const W = 10.6;
  const front = 1.9;
  k.box(wall, W, 15.2, 5, 0, 7.6, front - 2.5);
  k.box(low, W + 0.14, 1.1, 5.14, 0, 0.55, front - 2.5);
  facade(k, M, { wall, trim, width: W, z: front, base: 5, floors: 2, tall: 5, seed: 0, laundry: [0x3f6f9c, 0xd8cfb8, 0xa8383c].map((c) => M.plain(c, 0.9, 0, { side: THREE.DoubleSide })) });
  for (const s of [-1, 1]) k.box(trim, 0.35, 15.2, 0.35, s * (W / 2 - 0.1), 7.6, front - 0.02);

  // Entrance: steps, double door, porch slab, bell and letter box.
  k.box(M.concrete, 3.4, 0.16, 1.3, 0.2, 0.08, front + 0.6);
  k.box(M.concrete, 2.8, 0.32, 0.8, 0.2, 0.16, front + 0.36);
  k.box(trim, 3.2, 0.2, 1.7, 0.2, 4.35, front + 0.8);
  for (const s of [-1, 1]) k.box(trim, 0.28, 4.3, 0.28, 0.2 + s * 1.35, 2.15, front + 0.14);
  const teak = M.plain(0x4c2412, 0.42);
  k.box(M.black, 2.3, 3.75, 0.1, 0.2, 2.15, front);
  for (const s of [-1, 1]) {
    k.box(teak, 1.06, 3.55, 0.12, 0.2 + s * 0.55, 2.1, front + 0.06);
    for (const [y, h] of [[0.95, 0.9], [2.1, 1], [3.2, 0.85]]) k.round(teak, 0.76, h, 0.1, 0.04, 0.2 + s * 0.55, y, front + 0.12);
    k.cyl(M.steel, 0.03, 0.03, 0.5, 0.2 + s * 0.13, 2.05, front + 0.2);
  }
  // Ground-floor windows with grilles.
  for (const x of [-3.5, 3.6]) {
    k.box(M.glass, 2.1, 1.9, 0.05, x, 2.55, front + 0.02);
    for (const s of [-1, 1]) k.box(M.wood, 0.11, 2.1, 0.2, x + s * 1.09, 2.55, front + 0.08);
    for (const s of [-1, 1]) k.box(M.wood, 2.3, 0.11, 0.2, x, 2.55 + s * 1, front + 0.08);
    k.box(M.wood, 0.08, 1.9, 0.12, x, 2.55, front + 0.07);
    k.box(trim, 2.8, 0.13, 0.9, x, 3.85, front + 0.42);
    k.box(trim, 2.5, 0.12, 0.4, x, 1.42, front + 0.16);
    for (let r = 0; r < 9; r++) k.cyl(M.iron, 0.018, 0.018, 1.9, x - 0.92 + r * 0.23, 2.55, front + 0.2, 0, 0, 0, 5);
    for (let r = 0; r < 4; r++) k.geo(M.iron, new THREE.TorusGeometry(0.2, 0.016, 5, 18), x - 0.69 + r * 0.46, 2.55, front + 0.2);
  }
  // Pipes, cables and meters.
  for (const x of [-W / 2 + 0.5, W / 2 - 0.55]) {
    k.cyl(M.pipe, 0.08, 0.08, 14.6, x, 7.4, front + 0.14, 0, 0, 0, 10);
    for (let y = 1; y < 15; y += 2.4) k.cyl(M.pipe, 0.11, 0.11, 0.16, x, y, front + 0.14, 0, 0, 0, 10);
  }
  k.tube(M.black, [[-W / 2, 4.75, front + 0.1], [-2, 4.62, front + 0.12], [1.5, 4.7, front + 0.12], [W / 2, 4.6, front + 0.1]], 0.025, 5);
  k.tube(M.black, [[1.9, 4.6, front + 0.12], [2.05, 3.5, front + 0.12], [2.1, 2.7, front + 0.14]], 0.02, 5);
  k.round(M.steel, 0.42, 0.55, 0.2, 0.04, 2.1, 2.45, front + 0.12);
  k.round(M.plain(0xa62a22, 0.45), 0.5, 0.42, 0.24, 0.05, -1.6, 2.3, front + 0.14);
  rooftop(k, M, { width: W, depth: 5, y: 15.3, z: front - 2.5, trim });

  // Name board with its own lamps.
  const board = drawn(1024, 224, (c, w, h) => {
    c.fillStyle = '#14233f';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#e8c46a';
    c.lineWidth = 9;
    c.strokeRect(12, 12, w - 24, h - 24);
    c.fillStyle = '#fff4d6';
    c.textAlign = 'center';
    c.font = '900 104px Georgia, serif';
    c.fillText('PG HOUSE', w / 2, 116);
    c.fillStyle = '#f2c65a';
    c.font = '600 40px system-ui, sans-serif';
    c.fillText('पीजी हाउस  •  Rooms for students & professionals', w / 2, 178, w - 80);
    grime(c, w, h, 0.1);
  });
  const sign = new THREE.MeshStandardMaterial({ map: board, emissiveMap: board, emissive: 0xffffff, roughness: 0.5 });
  k.box(M.iron, 5.5, 1.36, 0.16, 0.2, 5.55, front + 1.62);
  k.geo(sign, new THREE.PlaneGeometry(5.3, 1.16), 0.2, 5.55, front + 1.71);
  const tube = M.lamp(0xfff0cf, 5, 0.9);
  for (const x of [-1.6, 0.2, 2]) {
    k.tube(M.iron, [[x, 6.2, front + 1.6], [x, 6.6, front + 1.75], [x, 6.6, front + 2.1]], 0.025, 5);
    k.cyl(M.iron, 0.05, 0.17, 0.18, x, 6.52, front + 2.12);
    k.geo(tube, new THREE.SphereGeometry(0.075, 10, 8), x, 6.42, front + 2.12);
  }
  k.geo(tube, new THREE.SphereGeometry(0.13, 12, 10), 0.2, 4.12, front + 0.9);
  // One neon line keeps the coastal night look.
  const pink = M.lamp(0xff2f86, 4.5, 0.5);
  k.box(pink, W + 0.3, 0.07, 0.07, 0, 15, front + 0.2);

  const garland = M.plain(0xe07a14, 0.8);
  for (let i = 0; i < 26; i++) k.geo(garland, new THREE.IcosahedronGeometry(0.075, 0), 0.2 - 1.2 + i * 0.096, 4.02 - Math.sin((i / 25) * Math.PI * 3) ** 2 * 0.28, front + 0.3);
  k.build(g);

  put(g, assets, 'exterior_aircon_unit', METRE * 0.95, 3.6, 7.0, front + 0.42);
  put(g, assets, 'exterior_aircon_unit', METRE * 0.95, -3.7, 11.9, front + 0.42);
  put(g, assets, 'utility_box_01', METRE, 4.75, 0, front + 0.35);
  put(g, assets, 'potted_plant_04', METRE * 1.5, 2.15, 0.02, front + 0.55);
  put(g, assets, 'potted_plant_04', METRE * 1.3, -4.6, 0.02, front + 0.5, 1);
  put(g, assets, 'plastic_monobloc_chair_01', METRE, -3.4, 0, front + 0.85, 0.25);
  return { g, sign };
}

export function buildKirana(M, assets, name) {
  const g = new THREE.Group();
  const k = new Kit();
  const wall = M.wall(0x8fb3a4);
  const trim = M.wall(0xe9dfc8);
  const inside = M.wall(0xcfc6ae);
  const front = 1.5;
  const back = -2.3;
  // The shop is a real room, open to the street.
  k.box(inside, 7.9, 4.4, 0.2, 0, 2.2, back - 0.1);
  for (const s of [-1, 1]) k.box(wall, 0.35, 4.6, front - back, s * 3.83, 2.3, (front + back) / 2);
  k.box(M.concrete, 7.4, 0.14, front - back + 0.4, 0, 0.07, (front + back) / 2);
  k.box(inside, 7.6, 0.15, front - back, 0, 4.2, (front + back) / 2);
  k.box(wall, 8, 10.2, 4, 0, 9.4, -0.5);
  k.box(wall, 8, 4.3, 0.2, 0, 2.15, back - 0.3);
  facade(k, M, { wall, trim, width: 8, z: front, base: 6.3, floors: 1, tall: 5, seed: 1, laundry: [0xc9a02c, 0x476a3c].map((c) => M.plain(c, 0.9, 0, { side: THREE.DoubleSide })) });
  // Upper row of plain windows.
  for (const x of [-2.6, 0, 2.6]) {
    k.box(M.glass, 1.6, 1.7, 0.05, x, 12.7, front + 0.02);
    for (const s of [-1, 1]) k.box(M.wood, 0.1, 1.9, 0.2, x + s * 0.83, 12.7, front + 0.08);
    for (const s of [-1, 1]) k.box(M.wood, 1.8, 0.1, 0.2, x, 12.7 + s * 0.88, front + 0.08);
    k.box(M.wood, 0.07, 1.7, 0.1, x, 12.7, front + 0.07);
    k.box(trim, 2.3, 0.12, 0.8, x, 13.9, front + 0.4);
  }
  rooftop(k, M, { width: 8, depth: 4, y: 14.6, z: -0.5, trim });
  // Rolled-up shutter in its box, with side rails.
  k.box(M.shutter, 7.3, 0.55, 0.5, 0, 4.05, front - 0.2);
  k.box(M.shutter, 7.3, 0.35, 0.06, 0, 3.7, front - 0.1);
  for (const s of [-1, 1]) k.box(M.steel, 0.12, 4.1, 0.14, s * 3.6, 2.05, front - 0.05);
  // Sun-faded awning.
  const cloth = new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide,
    roughness: 0.9,
    map: drawn(512, 128, (c, w, h) => {
      for (let i = 0; i < 16; i++) {
        c.fillStyle = i % 2 ? '#d9cfb8' : '#a8431d';
        c.fillRect((i * w) / 16, 0, w / 16 + 1, h);
      }
      grime(c, w, h, 0.16);
    }),
  });
  const shade = new THREE.PlaneGeometry(7.9, 1.75, 32, 6);
  const sp = shade.attributes.position;
  for (let i = 0; i < sp.count; i++) sp.setZ(i, Math.abs(Math.sin(sp.getX(i) * 1.2)) * -0.05 * (1 + sp.getY(i)));
  shade.computeVertexNormals();
  k.geo(cloth, shade, 0, 3.75, front + 0.82, -1.18);
  const skirt = new THREE.PlaneGeometry(7.9, 0.34, 32, 1);
  k.geo(cloth, skirt, 0, 3.26, front + 1.63);
  for (const s of [-1, 1]) k.tube(M.iron, [[s * 3.8, 4.05, front], [s * 3.8, 3.72, front + 0.8], [s * 3.8, 3.42, front + 1.6]], 0.03, 5);

  // Shelves of packets.
  const goods = new THREE.MeshStandardMaterial({ map: packets(), roughness: 0.38 });
  goods.userData.tile = 1;
  for (let r = 0; r < 5; r++) {
    const y = 0.75 + r * 0.72;
    k.box(M.wood, 7.2, 0.06, 0.62, 0, y, back + 0.36);
    for (let i = 0; i < 25; i++) {
      const brand = (Math.floor(i / 3) * 3 + r * 5) % 8;
      const h = 0.4 + ((i * 7 + r) % 3) * 0.07;
      k.geo(goods, brandUV(new THREE.BoxGeometry(0.25, h, 0.2), brand), -3.42 + i * 0.285, y + 0.03 + h / 2, back + 0.52, 0, ((i * 13 + r * 5) % 7) * 0.03 - 0.09, 0);
    }
  }
  for (const s of [-3.6, -1.2, 1.2, 3.6]) k.box(M.wood, 0.07, 4, 0.62, s, 2.05, back + 0.36);
  // Side shelf, seen from an angle.
  for (let r = 0; r < 4; r++) {
    k.box(M.wood, 0.5, 0.06, 2.4, -3.4, 1 + r * 0.72, -0.5);
    for (let i = 0; i < 8; i++) k.geo(goods, brandUV(new THREE.BoxGeometry(0.2, 0.42, 0.24), (i + r * 3) % 8), -3.33, 1.24 + r * 0.72, -1.5 + i * 0.29, 0, Math.PI / 2);
  }
  // Counter with jars, a scale and a till.
  const counter = M.plain(0x7d4a26, 0.4);
  k.round(counter, 4.7, 1.55, 0.75, 0.05, 1.05, 0.9, front - 0.55);
  k.box(M.white, 4.8, 0.07, 0.85, 1.05, 1.7, front - 0.55);
  k.geo(goods, brandUV(new THREE.PlaneGeometry(1.4, 0.95), 0), -0.35, 0.95, front - 0.165);
  k.geo(goods, brandUV(new THREE.PlaneGeometry(1.4, 0.95), 1), 1.1, 0.95, front - 0.165);
  k.geo(goods, brandUV(new THREE.PlaneGeometry(1.4, 0.95), 4), 2.55, 0.95, front - 0.165);
  const jar = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false });
  const lid = M.plain(0xb3231b, 0.4);
  [0xc98a3a, 0x7a3b1d, 0xe7c46a, 0xc03a3a, 0x4d7a35, 0xe08a2c].forEach((c, i) => {
    const x = -1 + i * 0.44;
    const sweet = M.plain(c, 0.6);
    k.cyl(jar, 0.18, 0.18, 0.48, x, 1.98, front - 0.45);
    k.cyl(lid, 0.17, 0.17, 0.09, x, 2.26, front - 0.45);
    for (let n = 0; n < 26; n++) k.geo(sweet, new THREE.IcosahedronGeometry(0.05, 0), x + Math.sin(n * 2.4) * 0.1, 1.79 + n * 0.011, front - 0.45 + Math.cos(n * 2.4) * 0.1, n, n);
  });
  k.round(M.steel, 0.62, 0.2, 0.46, 0.04, 2.45, 1.84, front - 0.5);
  k.cyl(M.steel, 0.27, 0.27, 0.03, 2.45, 1.97, front - 0.5);
  k.round(M.black, 0.4, 0.34, 0.36, 0.04, 3.1, 1.9, front - 0.55);

  // Sachet strips hanging from the shutter box.
  for (let i = 0; i < 13; i++) {
    const x = -3.3 + i * 0.55;
    if (i % 5 === 4) continue;
    for (let n = 0; n < 4 + (i % 3); n++) k.geo(goods, brandUV(new THREE.BoxGeometry(0.25, 0.22, 0.02), (i * 3) % 8), x + Math.sin(i + n) * 0.012, 3.42 - n * 0.23, front + 0.03, 0, Math.sin(i * 2) * 0.35, 0);
  }

  // Open sacks of rice, dal and chillies.
  const jute = M.plain(0xa98a5c, 0.95);
  [[-3.1, 0xe8dcc0], [-2.2, 0xd39a34], [-1.35, 0x8d1f14]].forEach(([x, c], i) => {
    const z = front + 0.55 + (i % 2) * 0.15;
    const profile = [[0.02, 0], [0.38, 0], [0.45, 0.2], [0.44, 0.55], [0.4, 0.82], [0.46, 0.92], [0.43, 0.98], [0.36, 0.86]].map(([r, y]) => new THREE.Vector2(r, y));
    const sack = new THREE.LatheGeometry(profile, 22);
    const p = sack.attributes.position;
    for (let v = 0; v < p.count; v++) {
      const a = Math.atan2(p.getZ(v), p.getX(v));
      const f = 1 + Math.sin(a * 5 + i) * 0.035 + Math.sin(a * 11 + p.getY(v) * 9) * 0.015;
      p.setXYZ(v, p.getX(v) * f, p.getY(v), p.getZ(v) * f);
    }
    sack.computeVertexNormals();
    k.geo(jute, sack, x, 0.02, z);
    const grain = M.plain(c, 0.85);
    k.geo(grain, new THREE.SphereGeometry(0.4, 18, 8, 0, 6.3, 0, 0.95).scale(1, 0.62, 1), x, 0.63, z);
    for (let n = 0; n < 60; n++) {
      const r = Math.sqrt(n / 60) * 0.32;
      k.geo(grain, new THREE.IcosahedronGeometry(0.028, 0), x + Math.cos(n * 2.4) * r, 0.885 - r * r * 0.9, z + Math.sin(n * 2.4) * r, n, n);
    }
  });
  // Cold-drink cooler.
  const red = M.plain(0xa81c1c, 0.35);
  const drinks = [red, M.plain(0xd9861a, 0.3), M.plain(0x2d7a38, 0.3)];
  k.round(red, 1.1, 2.9, 0.85, 0.06, 3.05, 1.47, front + 0.42);
  k.box(M.glass, 0.86, 1.9, 0.03, 3.05, 1.7, front + 0.855);
  for (let r = 0; r < 4; r++) for (let i = 0; i < 5; i++) k.cyl(drinks[(r + i) % 3], 0.055, 0.065, 0.32, 2.74 + i * 0.155, 0.98 + r * 0.44, front + 0.9, 0, 0, 0, 10);
  k.box(M.lamp(0xe8f6ff, 3.2, 1.1), 0.86, 0.28, 0.03, 3.05, 2.78, front + 0.86);

  // Board. The shop name stays large and lit.
  const board = drawn(1024, 208, (c, w, h) => {
    const s = c.createLinearGradient(0, 0, 0, h);
    s.addColorStop(0, '#c8371a');
    s.addColorStop(1, '#8f1a12');
    c.fillStyle = s;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffd34d';
    c.fillRect(0, h - 48, w, 48);
    c.fillStyle = '#fff8e2';
    c.textAlign = 'center';
    c.font = '900 108px Georgia, serif';
    c.fillText(name, w / 2, 114, w - 60);
    c.fillStyle = '#5d1008';
    c.font = '800 32px system-ui, sans-serif';
    c.fillText('श्री किराना  •  GENERAL STORE  •  आटा दाल चावल मसाले', w / 2, h - 14, w - 50);
    grime(c, w, h, 0.09);
  });
  const sign = new THREE.MeshStandardMaterial({ map: board, emissiveMap: board, emissive: 0xffffff, roughness: 0.45 });
  k.box(M.iron, 7.8, 1.72, 0.22, 0, 5.2, front + 0.22);
  k.geo(sign, new THREE.PlaneGeometry(7.6, 1.54), 0, 5.2, front + 0.34);
  const amber = M.lamp(0xffa02e, 4.5, 0.6);
  for (const s of [-1, 1]) k.box(amber, 7.8, 0.055, 0.055, 0, 5.2 + s * 0.85, front + 0.36);
  for (const s of [-1, 1]) k.box(amber, 0.055, 1.7, 0.055, s * 3.88, 5.2, front + 0.36);
  // Shop tube lights.
  const tube = M.lamp(0xf4fbff, 4, 1.6);
  for (const x of [-2, 1.4]) k.cyl(tube, 0.04, 0.04, 2, x, 4.05, 0.3, 0, 0, Math.PI / 2, 8);
  k.cyl(M.pipe, 0.07, 0.07, 14, 3.8, 7.2, front + 0.12, 0, 0, 0, 10);
  k.build(g);

  put(g, assets, 'exterior_aircon_unit', METRE * 0.95, -2.7, 7.35, front + 0.42);
  put(g, assets, 'plastic_crate_01', METRE * 1.25, -0.35, 0, front + 0.55, 0.1);
  put(g, assets, 'cardboard_box_01', METRE * 1.1, 0.75, 0, front + 0.5, -0.2);
  put(g, assets, 'cardboard_box_01', METRE * 0.9, 0.72, 0.62, front + 0.48, 0.25);
  return { g, sign };
}

// Things around the two buildings: wires, poles, drain covers, posters, leaves.
export function dressStreet(M, assets) {
  const g = new THREE.Group();
  const k = new Kit();
  for (const x of [-15, -2.35, 14.6]) {
    k.cyl(M.concrete, 0.13, 0.2, 10.5, x, 5.25, 32.1, 0, 0, 0, 12);
    for (const y of [9.6, 9]) {
      k.box(M.iron, 1.7, 0.09, 0.09, x, y, 32.1);
      for (const s of [-0.7, 0, 0.7]) k.cyl(M.white, 0.04, 0.06, 0.16, x + s, y + 0.11, 32.1, 0, 0, 0, 8);
    }
  }
  const spans = [[-15, -2.35], [-2.35, 14.6]];
  for (const [a, b] of spans) {
    for (const s of [-0.7, 0, 0.7]) k.tube(M.black, [[a + s, 9.75, 32.1], [(a + b) / 2, 9.05 - s * 0.2, 32.1], [b + s, 9.75, 32.1]], 0.018, 4);
    k.tube(M.black, [[a, 8.1, 32.1], [(a + b) / 2, 7.1, 32.15], [b, 8.2, 32.1]], 0.035, 5);
    k.tube(M.black, [[a, 8.0, 32.1], [(a + b) / 2, 6.75, 32.05], [b, 8.0, 32.1]], 0.022, 4);
  }
  k.tube(M.black, [[-2.35, 8.8, 32.1], [-2.7, 7.9, 30.5], [-3.2, 9.6, 28.95]], 0.02, 4);
  k.tube(M.black, [[-2.35, 8.8, 32.1], [0.4, 7.4, 30.4], [3.4, 8.2, 28.6]], 0.02, 4);
  k.geo(M.black, new THREE.TorusGeometry(0.33, 0.045, 6, 22), -2.35, 7.6, 32.32);
  k.geo(M.black, new THREE.TorusGeometry(0.29, 0.03, 6, 22), -2.32, 7.62, 32.38, 0.1);

  // Drain covers and a manhole.
  for (const x of [-11, -4.2, 4.6, 11.2]) {
    k.box(M.black, 1.5, 0.012, 0.55, x, 0.012, 32.45);
    for (let i = 0; i < 9; i++) k.box(M.steel, 0.07, 0.03, 0.55, x - 0.64 + i * 0.16, 0.016, 32.45);
  }
  k.cyl(M.iron, 0.62, 0.62, 0.02, 4.7, 0.05, 35.1, 0, 0, 0, 28);
  k.geo(M.concrete, new THREE.RingGeometry(0.6, 0.76, 28), 4.7, 0.056, 35.1, -Math.PI / 2);
  for (let i = 0; i < 5; i++) k.box(M.black, 0.9, 0.012, 0.05, 4.7, 0.062, 34.8 + i * 0.15);

  // Invented posters on the pole and the side wall.
  const poster = (lines, back, ink) => new THREE.MeshStandardMaterial({
    roughness: 0.9,
    map: drawn(256, 340, (c, w, h) => {
      c.fillStyle = back;
      c.fillRect(0, 0, w, h);
      c.fillStyle = ink;
      c.textAlign = 'center';
      lines.forEach((t, i) => { c.font = `900 ${i ? 30 : 46}px system-ui, sans-serif`; c.fillText(t, w / 2, 80 + i * 62, w - 24); });
      grime(c, w, h, 0.22);
    }),
  });
  k.geo(poster(['ROOM', 'TO LET', 'No brokers', 'Ask Aunty'], '#e8dfae', '#8c1c14'), new THREE.PlaneGeometry(0.62, 0.82), -2.62, 2.2, 28.95);
  k.geo(poster(['TUITION', 'Maths, Science', 'Class 6 to 12', 'Lane 4'], '#b9d6e6', '#17305e'), new THREE.PlaneGeometry(0.62, 0.82), -6.35, 2.5, 28.95);
  k.geo(poster(['MELA', 'Beach ground', 'Sunday 5 pm', 'All welcome'], '#e39a3c', '#51104a'), new THREE.PlaneGeometry(0.62, 0.82), -6.38, 1.62, 28.95);
  k.build(g);

  // Dry leaves and paper scraps.
  const scrap = new THREE.InstancedMesh(new THREE.CircleGeometry(0.07, 5).scale(1, 0.55, 1), new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), 150);
  const colour = new THREE.Color();
  for (let i = 0; i < 150; i++) {
    const rnd = (n) => { const s = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return s - Math.floor(s); };
    const atKerb = rnd(1) < 0.6;
    scrap.setMatrixAt(i, new THREE.Matrix4().compose(V(-16 + rnd(2) * 32, 0.075, atKerb ? 32.9 + rnd(3) * 0.5 : 29.5 + rnd(3) * 10), new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.45 + rnd(4) * 0.3, 0, rnd(5) * 6)), V(1, 1, 1).multiplyScalar(0.6 + rnd(6))));
    scrap.setColorAt(i, colour.set([0x7a5a26, 0x5c4a20, 0x8d6a35, 0xcfc8b8][i % 4]));
  }
  scrap.receiveShadow = true;
  g.add(scrap);
  return g;
}

export const POLES = [[-15, 32.1], [-2.35, 32.1], [14.6, 32.1]];

export function buildTank(M) {
  const g = new THREE.Group();
  const k = new Kit();
  for (const [x, z] of [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]]) k.box(M.concrete, 0.26, 3.2, 0.26, x, 1.6, z);
  k.box(M.concrete, 2.4, 0.22, 2.4, 0, 3.25, 0);
  k.cyl(M.black, 1.05, 1.1, 1.9, 0, 4.3, 0, 0, 0, 0, 28);
  for (let i = 0; i < 5; i++) k.geo(M.black, new THREE.TorusGeometry(1.09, 0.045, 6, 30), 0, 3.6 + i * 0.36, 0, Math.PI / 2);
  k.cyl(M.black, 0.35, 1.06, 0.4, 0, 5.45, 0, 0, 0, 0, 28);
  k.cyl(M.black, 0.36, 0.36, 0.12, 0, 5.7, 0);
  k.tube(M.pipe, [[0.7, 3.4, 1.1], [0.7, 2.2, 1.15], [0.7, 0.9, 1.15], [0.7, 0.8, 1.35]], 0.05, 8);
  k.build(g);
  return g;
}

/* ---------- Scooter ---------- */

// Skins a row of rounded slices, for bodywork.
function loft(slices, sides = 24) {
  const position = [];
  const index = [];
  for (const { y, z, w, h, e = 2.6 } of slices) {
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      position.push(Math.sign(c) * Math.abs(c) ** (2 / e) * w, y + Math.sign(s) * Math.abs(s) ** (2 / e) * h, z);
    }
  }
  const row = sides + 1;
  for (let r = 0; r < slices.length - 1; r++) for (let i = 0; i < sides; i++) index.push(r * row + i, r * row + i + 1, (r + 1) * row + i, r * row + i + 1, (r + 1) * row + i + 1, (r + 1) * row + i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  return g;
}
function smooth(slices, steps = 5) {
  const out = [];
  const keys = ['y', 'z', 'w', 'h'];
  for (let i = 0; i < slices.length - 1; i++) {
    const [p0, p1, p2, p3] = [slices[Math.max(0, i - 1)], slices[i], slices[i + 1], slices[Math.min(slices.length - 1, i + 2)]];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      out.push(Object.fromEntries(keys.map((key) => [key, Math.max(key === 'w' || key === 'h' ? 0.001 : -9, 0.5 * (2 * p1[key] + (p2[key] - p0[key]) * t + (2 * p0[key] - 5 * p1[key] + 4 * p2[key] - p3[key]) * t * t + (3 * p1[key] - p0[key] - 3 * p2[key] + p3[key]) * t * t * t))])));
    }
  }
  out.push(slices.at(-1));
  return out;
}

export const SCOOTER_SEAT = { hips: [1.62, -0.42], feet: [0.2, 0.66, 0.42], hands: [0.5, 1.93, 0.52] };

export function buildScooter(M, color) {
  const g = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.06 });
  const seat = M.plain(0x17120f, 0.55);
  const rubber = M.plain(0x131313, 0.85);
  const chrome = M.plain(0xd6d8da, 0.12, 1);
  const lampGlass = M.lamp(0xfff1cf, 6, 1.3);
  const tail = M.lamp(0xff2418, 3.5, 0.7);
  const R = 0.4;
  const rear = -0.92;
  const frontZ = 1.05;

  const k = new Kit();
  // Tail body, floor and seat.
  k.geo(paint, loft(smooth([{ y: 0.98, z: -1.5, w: 0.03, h: 0.04 }, { y: 0.98, z: -1.42, w: 0.2, h: 0.18 }, { y: 0.92, z: -1.1, w: 0.33, h: 0.32 }, { y: 0.88, z: -0.7, w: 0.35, h: 0.36 }, { y: 0.84, z: -0.3, w: 0.27, h: 0.36 }, { y: 0.74, z: -0.02, w: 0.19, h: 0.3 }, { y: 0.55, z: 0.1, w: 0.18, h: 0.09 }])));
  k.geo(paint, loft(smooth([{ y: 0.47, z: -0.15, w: 0.26, h: 0.09 }, { y: 0.46, z: 0.2, w: 0.31, h: 0.07 }, { y: 0.48, z: 0.55, w: 0.31, h: 0.08 }, { y: 0.56, z: 0.72, w: 0.27, h: 0.1 }])));
  k.box(rubber, 0.46, 0.02, 0.55, 0, 0.55, 0.3);
  for (let i = 0; i < 5; i++) k.box(chrome, 0.018, 0.02, 0.5, -0.16 + i * 0.08, 0.566, 0.3);
  k.geo(seat, loft(smooth([{ y: 1.31, z: -1.32, w: 0.04, h: 0.03 }, { y: 1.32, z: -1.2, w: 0.22, h: 0.09 }, { y: 1.33, z: -0.85, w: 0.26, h: 0.1 }, { y: 1.27, z: -0.5, w: 0.25, h: 0.1 }, { y: 1.26, z: -0.2, w: 0.17, h: 0.09 }, { y: 1.22, z: -0.06, w: 0.05, h: 0.05 }])));
  // Leg shield: a curved plate leaning back.
  const shield = new THREE.PlaneGeometry(1, 1, 16, 16);
  const p = shield.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2;
    const v = p.getY(i) + 0.5;
    const half = 0.31 * (1 - 0.42 * v ** 3) * (1 - 0.16 * (1 - v) ** 3);
    p.setXYZ(i, u * half, 0.5 + v * 1.12, 0.9 - v * 0.26 - u * u * 0.13);
  }
  shield.computeVertexNormals();
  k.geo(Object.assign(paint.clone(), { side: THREE.DoubleSide }), shield);
  const rim = [];
  for (let i = 0; i <= 10; i++) rim.push([0.31 * (1 - 0.42 * (i / 10) ** 3) * (1 - 0.16 * (1 - i / 10) ** 3), 0.5 + (i / 10) * 1.12, 0.74 - (i / 10) * 0.26]);
  k.tube(chrome, [...rim, ...rim.slice().reverse().map(([x, y, z]) => [-x, y, z])], 0.019, 6);
  // Rack, exhaust, stand, number plate, lamp.
  k.tube(chrome, [[-0.2, 1.25, -1.25], [-0.2, 1.4, -1.5], [0, 1.43, -1.6], [0.2, 1.4, -1.5], [0.2, 1.25, -1.25]], 0.022, 6);
  k.cyl(M.steel, 0.075, 0.09, 0.75, 0.36, 0.42, -0.95, Math.PI / 2 - 0.1, 0, 0, 14);
  k.box(M.iron, 0.3, 0.2, 0.55, 0, 0.44, -0.65);
  k.round(tail, 0.24, 0.1, 0.05, 0.02, 0, 1.08, -1.48);
  k.box(M.white, 0.42, 0.24, 0.02, 0, 0.74, -1.5, 0.2);
  k.geo(paint, loft(smooth([{ y: 0.6, z: -1.42, w: 0.09, h: 0.03 }, { y: 0.78, z: -1.25, w: 0.12, h: 0.05 }, { y: 0.84, z: rear, w: 0.13, h: 0.05 }])));
  k.build(g);

  // Front end turns with the bars.
  const steer = new THREE.Group();
  steer.position.set(0, 0, 0.75);
  const f = new Kit();
  f.place.makeTranslation(0, 0, -0.75);
  f.geo(paint, loft(smooth([{ y: 0.5, z: 0.66, w: 0.09, h: 0.03 }, { y: 0.8, z: 0.8, w: 0.14, h: 0.07 }, { y: 0.9, z: frontZ, w: 0.15, h: 0.08 }, { y: 0.8, z: 1.32, w: 0.12, h: 0.06 }, { y: 0.66, z: 1.44, w: 0.04, h: 0.03 }])));
  f.cyl(paint, 0.075, 0.09, 1.1, 0, 1.2, 0.79, -0.24, 0, 0, 14);
  for (const s of [-1, 1]) f.tube(chrome, [[s * 0.1, 0.86, 0.95], [s * 0.12, 0.62, 1.0], [s * 0.12, R, frontZ]], 0.03, 7);
  f.geo(paint, loft(smooth([{ y: 1.8, z: 0.45, w: 0.05, h: 0.04 }, { y: 1.81, z: 0.55, w: 0.17, h: 0.12 }, { y: 1.8, z: 0.72, w: 0.17, h: 0.14 }, { y: 1.78, z: 0.84, w: 0.13, h: 0.12 }])));
  f.cyl(chrome, 0.125, 0.125, 0.04, 0, 1.78, 0.85, Math.PI / 2, 0, 0, 22);
  f.geo(lampGlass, new THREE.SphereGeometry(0.11, 18, 10, 0, 6.3, 0, 1.2).scale(1, 0.45, 1), 0, 1.78, 0.85, Math.PI / 2);
  f.tube(M.iron, [[-0.5, 1.9, 0.52], [-0.25, 1.88, 0.6], [0, 1.85, 0.62], [0.25, 1.88, 0.6], [0.5, 1.9, 0.52]], 0.026, 7);
  for (const s of [-1, 1]) {
    f.cyl(rubber, 0.04, 0.04, 0.22, s * 0.46, 1.898, 0.535, 0, s * 0.3, Math.PI / 2, 10);
    f.tube(chrome, [[s * 0.33, 1.88, 0.62], [s * 0.42, 1.87, 0.68], [s * 0.54, 1.87, 0.63]], 0.012, 5);
    f.tube(chrome, [[s * 0.3, 1.9, 0.58], [s * 0.4, 2.12, 0.6], [s * 0.45, 2.24, 0.58]], 0.012, 5);
    f.cyl(paint, 0.11, 0.1, 0.05, s * 0.46, 2.3, 0.58, Math.PI / 2, 0, 0, 18);
    f.cyl(chrome, 0.095, 0.095, 0.01, s * 0.46, 2.3, 0.55, Math.PI / 2, 0, 0, 18);
  }
  f.build(steer);
  g.add(steer);

  const wheel = () => {
    const w = new THREE.Group();
    const q = new Kit();
    q.geo(rubber, new THREE.TorusGeometry(R - 0.095, 0.095, 12, 32), 0, 0, 0, 0, Math.PI / 2);
    q.cyl(M.steel, R - 0.16, R - 0.16, 0.06, 0, 0, 0, 0, 0, Math.PI / 2, 24);
    for (let i = 0; i < 5; i++) q.box(M.iron, 0.075, 0.1, 0.04, 0, Math.cos(i * 1.257) * 0.14, Math.sin(i * 1.257) * 0.14, -i * 1.257);
    q.cyl(chrome, 0.06, 0.06, 0.16, 0, 0, 0, 0, 0, Math.PI / 2, 14);
    q.build(w);
    return w;
  };
  const back = wheel();
  back.position.set(0, R, rear);
  const front = wheel();
  front.position.set(0, R, frontZ - 0.75);
  g.add(back);
  steer.add(front);
  g.userData.roll = (distance, turn) => {
    back.rotation.x = front.rotation.x += distance / R;
    steer.rotation.y += (turn * 0.4 - steer.rotation.y) * 0.2;
  };
  return g;
}
