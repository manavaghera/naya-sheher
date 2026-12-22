// The 3D neighbourhood: renderer, player, camera and light. A simple version is built from code at once, then finish() replaces it.
import * as THREE from 'three';
import { makePerson } from './people.js';
import { loadAssets, makeSky, makeEffects, makeMaterials, makePalms, buildPG, buildKirana, buildTank, buildScooter, dressStreet, Kit, SCOOTER_SEAT } from './real.js';
import { buildShops, KEEPER_AT } from './shops.js';
import { buildPlaces, buildPosts, propMaterial } from './places.js';
import { layRoads, fillLakes, putSigns, putBarricades } from './roads.js';
import { buildCar, buildAuto, buildCow } from './cars.js';
import { makeExtra, copyBody, someLook, keeperLook, LOOKS } from './crowd.js';
import { createStalls } from './stalls.js';
import { createObstacles } from './collide.js';
import { createWalker, createDriver, WALK, RUN, BODY } from './mover.js';
import { createToys } from './toys.js';
import { createCity, palmHeight } from './city.js';
import { createLife, turnTo, circlesOf } from './life.js';
import { textTexture, notesTexture, label, person, add, cart, scooter, convertible, auto, bake } from './draft.js';
import { SHOPS } from './game.js';
import { PAINT } from './icons.js';
import { BOUNDS, ROADS, HOME, START, PARKED, TREES, SHOP_PLOTS, along, from, shopOf, markOf, placeAt, fromWater, nearestRoad, toWorld } from './layout.js';

const REACH = 3.4;
// This shop has its own model in real.js. The others come from shops.js.
const FINISHED_SHOP = 'Shree Kirana';
// The car and auto are modelled small and scaled up to the people.
const CAR_SIZE = 1.3;
const AUTO_SIZE = 1.45;
const CAR_SEAT = { hips: [1.8, -0.28], feet: [0.17, 0.82, 0.75], hands: [0.2, 1.84, 0.5] };
const AUTO_SEAT = { hips: [1.72, 0.08], feet: [0.2, 0.98, 0.78], hands: [0.46, 1.78, 0.68] };
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const HOME_AT = nearestRoad(HOME.x, HOME.z).s; // the house, along Waghodia Road

// onBump(name, loud): something was kicked, hit or landed on.
export function createStreet(canvas, { onNear, onInteract, onRide, onBump = () => {}, onLoad = () => {}, onQuality = () => {} }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xffffff, 45, 190);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
  const hemi = new THREE.HemisphereLight(0xffe3f0, 0xb58aa8, 1.5);
  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, far: 120 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  scene.add(hemi, sun, sun.target);

  // Sky dome, from horizon colour up to zenith colour.
  const skyColors = { top: { value: new THREE.Color() }, low: { value: new THREE.Color() } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyColors,
    vertexShader: 'varying float h; void main() { h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 low; varying float h; void main() { gl_FragColor = vec4(mix(low, top, smoothstep(0.0, 0.55, h)), 1.0); \n#include <colorspace_fragment>\n }',
  }));
  scene.add(dome);

  // The big sun in the south.
  const sunCanvas = document.createElement('canvas');
  sunCanvas.width = sunCanvas.height = 256;
  const sc = sunCanvas.getContext('2d');
  const gradient = sc.createLinearGradient(0, 20, 0, 236);
  gradient.addColorStop(0, '#fff0a0');
  gradient.addColorStop(0.5, '#ff9a5a');
  gradient.addColorStop(1, '#ff3d8b');
  sc.fillStyle = gradient;
  sc.beginPath();
  sc.arc(128, 128, 108, 0, 7);
  sc.fill();
  const sunTexture = new THREE.CanvasTexture(sunCanvas);
  sunTexture.colorSpace = THREE.SRGBColorSpace;
  const bigSun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTexture, fog: false, transparent: true, depthWrite: false }));
  bigSun.scale.setScalar(90);
  scene.add(bigSun);

  // Everything in here disappears once its finished version has loaded.
  const draft = new THREE.Group();
  // The small landmarks stay. They only get better materials.
  const props = new THREE.Group();
  scene.add(draft, props);

  const ground = add(scene, new THREE.PlaneGeometry(500, 500), 0xd9c3c4);
  ground.rotation.x = -Math.PI / 2;
  ground.castShadow = false;

  const world = createObstacles(BOUNDS);
  const { targets, tags, carts, locals, lampSpots, layDraft } = createCity({ scene, draft, props, world });
  const poolCanvas = document.createElement('canvas');
  poolCanvas.width = poolCanvas.height = 64;
  const pc = poolCanvas.getContext('2d');
  const fade = pc.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgba(255,205,140,.75)');
  fade.addColorStop(1, 'rgba(255,120,180,0)');
  pc.fillStyle = fade;
  pc.fillRect(0, 0, 64, 64);
  const poolMaterial = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(poolCanvas), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2), poolMaterial, lampSpots.length);
  lampSpots.forEach(({ x, z }, i) => pools.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0.12, z)));
  scene.add(pools);

  const life = createLife({ scene, world, targets, onHorn: () => onBump('horn', 1) });
  const { walkers, traffic, gai } = life;

  const player = person({ shirt: 0xff7ab0, trousers: 0xf4efe4, bag: 0x22b8d8 });
  player.rotation.order = 'YXZ';
  scene.add(player);

  const SIMPLE = { scooter: [scooter, 0.4], convertible: [convertible, 0.05], auto: [auto, 0.1] };
  const vehicles = PARKED.map(({ name, ...home }, i) => {
    const [make, seat] = SIMPLE[name];
    const g = make([0xff2e88, 0xff2e88, 0, 0x22e6ff, 0xffd23f][i]);
    g.rotation.order = 'YXZ';
    bake(g, new Set());
    scene.add(g);
    return { id: `ride${i}`, name, g, home, seat, body: null, long: { scooter: 1.05, convertible: 2.7, auto: 2 }[name] };
  });
  const placeOf = (v) => ({ x: v.g.position.x, z: v.g.position.z, turn: v.g.rotation.y });

  const ring = add(scene, new THREE.RingGeometry(1.1, 1.35, 32), new THREE.MeshBasicMaterial({ color: 0xffb01c, transparent: true, opacity: 0.95 }), 0, 0.14, 0);
  ring.rotation.x = -Math.PI / 2;
  ring.castShadow = false;
  ring.visible = false;

  const glow = bake(draft, new Set());
  layDraft();
  bake(props, new Set());
  bake(gai, new Set());

  const badges = {};
  function setBadge(shopId, text) {
    badges[shopId]?.removeFromParent();
    delete badges[shopId];
    if (!text) return;
    const badge = label('', { width: 128, height: 128, bg: { star: ['#ffd84a', '#ff9420'], up: PAINT.sabzi, down: ['#b81d18', '#e8501b'] }[text], fg: text === 'star' ? '#0b2e30' : '#fff', line: '#ffffffb0', icon: text }, 1.5);
    // On the corner of the shop's board, so the name stays readable.
    const at = targets.find((t) => t.id === shopId);
    badge.position.set(...(at.cornerAt || at.badgeAt));
    scene.add(badge);
    badges[shopId] = badge;
  }

  // Boards with what people told the player, above the shop front.
  const boards = {};
  let showBoards = true;
  function setNotes(shopId, rows, own, more = 0, title) {
    const old = boards[shopId];
    old?.material.map.dispose();
    old?.material.dispose();
    old?.removeFromParent();
    delete boards[shopId];
    if (!rows.length && !own) return;
    const { texture, ratio } = notesTexture(rows, own, more, title);
    const board = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, toneMapped: false }));
    const { badgeAt: [x, , z], boardAt = 6.5 } = targets.find((t) => t.id === shopId);
    const width = 4.6;
    board.scale.set(width, width * ratio, 1);
    board.position.set(x, boardAt + (width * ratio) / 2, z);
    scene.add(board);
    boards[shopId] = board;
  }

  // Afternoon, sunset, neon night.
  const palette = (...hex) => hex.map((h) => new THREE.Color(h));
  const TOP = palette(0x4fa8e8, 0x6b3fa8, 0x120a35);
  const LOW = palette(0xffc9c2, 0xff7a7a, 0x7a2a86);
  const SUN = palette(0xffe6c4, 0xff8a5c, 0x8f7dff);
  const mix = (out, list, t) => (t < 0.5 ? out.lerpColors(list[0], list[1], t * 2) : out.lerpColors(list[1], list[2], t * 2 - 1));
  let time = 0.2;
  let wantedTime = 0.2;
  function paintSky() {
    mix(skyColors.top.value, TOP, time);
    mix(skyColors.low.value, LOW, time);
    scene.fog.color.copy(skyColors.low.value);
    mix(sun.color, SUN, time);
    sun.intensity = 2.7 - time * 1.6;
    hemi.intensity = 1.6 - time * 0.55;
    glow.color.setScalar(0.72 + time * 0.55);
    poolMaterial.opacity = Math.max(0, time - 0.3) * 1.3;
    bigSun.position.set(-40, 62 - time * 95, 330);
    if (real) paintReal();
  }

  /* The finished look. */
  const SUN_AT = Math.atan2(26, -14);
  const WARM = palette(0xffdcb0, 0xff9a58, 0x8a7bd8);
  const HAZE = palette(0xd9cdbd, 0xd99a78, 0x2b1a35);
  let real = null;
  let hero = null;
  let heroSpeed = 0;
  // A few lights follow the player from place to place, so the whole city can be lit at a fixed cost.
  const lights = [];
  const spotsOf = (place, x, y, z, more) => { const p = from(place, x, z); return { x: p.x, y, z: p.z, ...more }; };
  const lightSpots = {
    inside: SHOP_PLOTS.map((plot) => spotsOf(shopOf(plot), 0, 3.5, 0.4, { color: 0xf2f8ff, power: 42, reach: 13, day: 0.3 })),
    sign: SHOP_PLOTS.map((plot) => spotsOf(shopOf(plot), 0, 4.8, 5, { color: { laundry: 0x4fb8ff, kirana: 0xff9a3a, sabzi: 0x6fe08a }[plot.shop.need], power: 20, reach: 17, day: 0 })),
    lamp: [...lampSpots.map(({ x, z }) => ({ x, y: 4.3, z, color: 0xffbe78, power: 60, reach: 20, day: 0 })), spotsOf(HOME, 1.2 - 8, 4.3, 5.8, { color: 0xffd9a0, power: 34, reach: 16, day: 0 })],
  };
  const away = (p) => (p.x - player.position.x) ** 2 + (p.z - player.position.z) ** 2;
  const closest = (list, n) => [...list].sort((a, b) => away(a) - away(b)).slice(0, n);
  function followLights(dt) {
    for (const [kind, count] of [['inside', 2], ['sign', 1], ['lamp', 2]]) {
      const pool = lights.filter((l) => l.kind === kind);
      const wanted = closest(lightSpots[kind], count);
      const free = wanted.filter((spot) => !pool.some((l) => l.spot === spot));
      for (const l of pool) {
        const keep = wanted.includes(l.spot);
        l.level = THREE.MathUtils.clamp(l.level + (keep ? dt : -dt) * 3, 0, 1);
        // A light only jumps to its next place while it is dark.
        if (!keep && l.level === 0 && free.length) {
          l.spot = free.pop();
          l.light.position.set(l.spot.x, l.spot.y, l.spot.z);
          l.light.color.set(l.spot.color);
          l.light.distance = l.spot.reach;
        }
        l.light.intensity = l.spot ? l.level * l.spot.power * (l.spot.day + (1 - l.spot.day) * real.M.night.value) : 0;
      }
    }
  }

  // Everyone except the player. Shopkeepers are a small team that stands in the nearest shops.
  const people = [];
  const keepers = [];
  const addPerson = (g, look, motion = {}) => {
    const body = makeExtra(assetsReady, look);
    if (!body) return null;
    g.clear();
    g.add(body.g);
    people.push({ g, body, motion });
    return body;
  };
  let assetsReady = null;
  const vendors = createStalls({
    scene, world, targets, simple: { cart, person }, setNotes,
    addPerson, dropPerson(g) { const i = people.findIndex((p) => p.g === g); if (i >= 0) people.splice(i, 1); },
    turnTo,
    // Things without an obstacle of their own: [x, z, room around it]
    busyWith: () => [...vehicles.flatMap((v) => [[v.home.x, v.home.z, 3.9], [v.g.position.x, v.g.position.z, 3.9]]), [player.position.x, player.position.z, 2.8]],
  });
  function placeKeepers() {
    const wanted = closest(targets.filter((t) => t.type === 'shop'), keepers.length);
    const free = keepers.filter((k) => !wanted.some((t) => t.id === k.id));
    for (const t of wanted) {
      if (keepers.some((k) => k.id === t.id)) continue;
      const k = free.pop();
      k.id = t.id;
      k.body.dress(keeperLook(SHOPS.findIndex((s) => s.id === t.id)));
      k.body.setMood('friendly');
      k.home = t.store.turn;
      const [x, z] = toWorld(t.store, ...KEEPER_AT);
      k.g.position.set(x, 0.14, z);
      k.g.rotation.y = k.home;
    }
  }
  const keeperOf = (shopId) => keepers.find((k) => k.id === shopId);
  function paintReal() {
    mix(sun.color, WARM, time);
    sun.intensity = time < 0.5 ? 4.6 - time * 3 : THREE.MathUtils.lerp(3.1, 0.35, time * 2 - 1);
    hemi.intensity = 0;
    scene.environmentIntensity = 1 - time * 0.38;
    mix(scene.fog.color, HAZE, time);
    real.sky.update(time);
    real.M.update(time, performance.now());
    real.signs.forEach((m) => { m.emissiveIntensity = 0.08 + real.M.night.value * 0.42; });
  }

  async function finish(assets) {
    const has = (kind, ...names) => names.every((n) => kind[n]);
    // Lighting and surfaces come as one set. Without it the simple version stays.
    if (assets.hdr.filter(Boolean).length < 3 || assets.sky.filter(Boolean).length < 3 || Object.values(assets.tex).some((t) => !has(t, 'diff', 'nor', 'arm'))) return;
    assetsReady = assets;
    // The picture stands still behind the loading bar while the finished city is put together.
    building = true;
    const M = makeMaterials(assets);
    const sky = makeSky(renderer, scene, assets, SUN_AT);
    draft.visible = dome.visible = bigSun.visible = false;
    scene.fog.near = 30;
    scene.fog.far = 210;

    const signs = [];
    const land = new Kit();
    layRoads(land, M);
    const surfaces = new THREE.Group();
    land.build(surfaces);
    surfaces.children.forEach((m) => { m.castShadow = false; });
    const things = new Kit();
    putSigns(things, M, signs);
    putBarricades(things, M);
    things.build(scene);
    scene.add(surfaces);
    const uv = ground.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * 500) / 3.4, (uv.getY(i) * 500) / 3.4);
    uv.needsUpdate = true;
    ground.material = M.path;

    const stand = (g, { x, z, turn }) => { g.position.set(x, 0, z); g.rotation.y = turn; return g; };
    const markBy = (name) => markOf(SHOP_PLOTS.find((o) => o.shop.landmark === name));
    const [tall, small] = [from(markBy('palm trees'), -0.7, 0), from(markBy('palm trees'), 0.8, -0.4)];
    makePalms(scene, M, [...TREES.map((t, i) => [t.x, t.z, palmHeight(i)]), [tall.x, tall.z, 4.6], [small.x, small.z, 3.6]]);
    const shop = SHOP_PLOTS.find((p) => p.shop.name === FINISHED_SHOP);
    const house = buildPG(M, assets);
    const store = buildKirana(M, assets, FINISHED_SHOP);
    scene.add(stand(house.g, placeAt('pg')), stand(store.g, shopOf(shop)), stand(buildTank(M), markOf(shop)), dressStreet(M), buildPosts(M));
    const shops = await buildShops(M, assets, SHOP_PLOTS, [FINISHED_SHOP], carts);
    const places = buildPlaces(M, assets);
    scene.add(shops.g, places.g);
    const lakes = new Kit();
    fillLakes(lakes, M, places.pond);
    lakes.build(scene);
    const surface = propMaterial(M);
    props.traverse((m) => { if (m.isMesh && m.material.isMeshStandardMaterial) m.material = surface; });
    gai.clear();
    gai.add(buildCow(M));

    for (const [kind, count] of [['inside', 2], ['sign', 1], ['lamp', 2]]) for (let i = 0; i < count; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 15, 1.6);
      scene.add(light);
      lights.push({ kind, light, spot: null, level: 0 });
    }

    // The extras are copies, so they are made before the originals start to move.
    for (const [id, { g, mood }] of Object.entries(locals)) {
      g.position.y = 0;
      mood.visible = false;
      locals[id].body = addPerson(g, LOOKS[id], locals[id].motion);
    }
    walkers.forEach((w, i) => {
      w.body = addPerson(w.g, someLook(i), w.motion);
    });
    carts.filter((c) => c.seller).forEach(({ seller }, i) => {
      const g = stand(new THREE.Group(), seller);
      scene.add(g);
      addPerson(g, someLook(i + 9));
    });
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      scene.add(g);
      const motion = {};
      const body = addPerson(g, keeperLook(i), motion);
      if (body) keepers.push({ g, body, motion, id: null, home: 0 });
    }
    placeKeepers();
    signs.push(house.sign, store.sign, shops.sign, ...places.signs);
    vendors.finish({ M, own: shops.own, signs });
    // Cars and autos.
    const cars = [() => buildCar(M, 0xd9a01c, { taxi: true }), () => buildAuto(M), () => buildCar(M, 0x8f1f24), () => buildAuto(M)];
    traffic.forEach((t, i) => {
      const model = cars[i]();
      const size = t.kind === 'auto' ? AUTO_SIZE : CAR_SIZE;
      model.scale.setScalar(size);
      t.g.clear();
      t.g.add(model);
      t.roll = (d, turn) => model.userData.roll(d / size, turn);
      t.body = model.userData.body;
      if (t.kind === 'auto') {
        const g = new THREE.Group();
        t.g.add(g);
        const body = makeExtra(assets, LOOKS.auto);
        if (body) { g.add(body.g); people.push({ g: t.g, body, motion: { sit: AUTO_SEAT } }); }
      }
    });
    for (const v of vehicles) {
      if (v.name === 'scooter') continue;
      const auto_ = v.name === 'auto';
      const model = auto_ ? buildAuto(M) : buildCar(M, 0xb0123f, { open: true });
      const size = auto_ ? AUTO_SIZE : CAR_SIZE;
      model.scale.setScalar(size);
      v.g.clear();
      v.g.add(model);
      Object.assign(v, { roll: (d, turn) => model.userData.roll(d / size, turn), sit: auto_ ? AUTO_SEAT : CAR_SEAT, seat: 0, side: auto_ ? 0 : -0.52, body: model.userData.body });
    }
    for (const v of vehicles.filter((v) => v.name === 'scooter')) {
      const model = buildScooter(M, [0xb01e3c, 0x1f7f86, 0xd29a1c][vehicles.filter((o) => o.name === 'scooter').indexOf(v)]);
      v.g.clear();
      v.g.add(model);
      Object.assign(v, { roll: model.userData.roll, sit: SCOOTER_SEAT, seat: 0 });
    }
    if (assets.model.player) {
      // Vendors can still be added later, so a copy that never moves is kept for their sellers.
      assetsReady = { ...assets, model: { ...assets.model, player: copyBody(assets.model.player) } };
      hero = makePerson(assets.model.player, { bag: 0x1e5f66 });
      player.clear();
      player.add(hero.g);
    }
    // The physics engine comes from the network. The game does not wait long for it, and works without it.
    const loose = createToys({ scene, world, M, assets, onHit: (loud) => onBump('kick', loud) }).then((made) => { toys = made; }).catch((error) => console.warn('Loose things are not available', error));
    await Promise.race([loose, new Promise((done) => { setTimeout(done, 5000); })]);
    effects = makeEffects(renderer, scene, camera);
    real = { M, sky, signs };
    setQuality(quality);
    paintReal();
    // Prepare every material now, near and far versions, so nothing stutters later.
    renderer.setRenderTarget(effects.composer.renderTarget2);
    for (const distance of [40, 1]) {
      for (const { body } of people) body.update(0.016, distance, {});
      await renderer.compileAsync(scene, camera);
    }
    renderer.setRenderTarget(null);
    building = false;
  }

  // Quality steps. The last one is only reached automatically. All of them use the same materials, so a change is quick.
  const LEVELS = ['high', 'medium', 'low', 'lowest'];
  const LOOK = {
    high: { ratio: 1.5, samples: 4, shade: true, bloom: true },
    medium: { ratio: 1, samples: 4, shade: false, bloom: true },
    low: { ratio: 0.75, samples: 2, shade: false, bloom: true },
    lowest: { ratio: 0.6, samples: 0, shade: false, bloom: false },
  };
  let quality = 'high';
  let effects = null;
  let building = false;
  let chosen = false;
  // A level picked by the player stays. Otherwise a slow machine steps down by itself.
  function setQuality(level, byPlayer = false) {
    if (byPlayer) chosen = level !== 'auto';
    measuredFrom = 0;
    quality = LEVELS.includes(level) ? level : 'high';
    renderer.setPixelRatio(Math.min(devicePixelRatio, LOOK[quality].ratio));
    sun.castShadow = quality !== 'lowest';
    effects?.set(LOOK[quality]);
    resize();
    onQuality(quality);
  }

  const keys = new Set();
  const moves = { arrowup: [1, 0], w: [1, 0], arrowdown: [-1, 0], s: [-1, 0], arrowleft: [0, -1], a: [0, -1], arrowright: [0, 1], d: [0, 1] };
  let paused = true;
  let side = null; // where the camera stands during a talk
  let focused = false; // the camera is close to the person the player talks to
  let lookSpeed = 1;
  let touring = true;
  let walkTo = null;
  let near = null;
  let ride = null;
  let toys = null;
  let rideNear = null;
  let yaw = Math.PI;
  let pitch = 0.3;

  const walker = createWalker(world);
  const driver = createDriver(world);
  // Things that move or can be moved, as circles. mine is left out.
  const others = (mine) => [...life.circles(), ...vehicles.flatMap((v) => (v === mine ? [] : circlesOf(v.name, placeOf(v))))];
  const blocked = (x, z) => world.hit(x, z, BODY) || others().some((o) => Math.hypot(o.x - x, o.z - z) < o.r + BODY);

  function toggleRide() {
    if (paused) return;
    if (ride) {
      const { x, z } = ride.g.position;
      const a = ride.g.rotation.y;
      const spots = [Math.PI / 2, -Math.PI / 2, Math.PI, 0].map((side) => [x + Math.sin(a + side) * 2, z + Math.cos(a + side) * 2]);
      const free = spots.find(([sx, sz]) => !blocked(sx, sz)) || [x, z];
      player.position.set(free[0], 0, free[1]);
      ride.g.position.y = 0;
      ride.g.rotation.set(0, a, 0);
      ride.body?.rotation.set(0, 0, 0);
      player.rotation.set(0, a, 0);
      ride = null;
    } else if (rideNear) ride = rideNear;
    walker.stop();
    driver.stop();
    walkTo = null;
    showRide();
  }
  let rideText = null;
  function showRide() {
    const text = ride ? 'Get off (F)' : rideNear ? `Take the ${rideNear.name} (F)` : null;
    if (text !== rideText) onRide((rideText = text));
  }

  const typing = (e) => /INPUT|TEXTAREA|BUTTON|SUMMARY/.test(e.target.tagName);
  addEventListener('keydown', (e) => {
    if (paused || typing(e) || e.ctrlKey || e.metaKey) return;
    const key = e.key.toLowerCase();
    if (key === 'shift') keys.add(key);
    else if (moves[key]) {
      keys.add(key);
      walkTo = null;
      e.preventDefault();
    } else if (key === ' ') {
      e.preventDefault();
      if (!ride && !e.repeat) walker.jump();
    } else if (key === 'f' && !e.repeat) toggleRide();
    else if ((key === 'e' || key === 'enter') && near && !e.repeat) {
      e.preventDefault();
      onInteract(near);
    }
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());

  // Drag looks around, a short click or tap walks or drives there.
  const ray = new THREE.Raycaster();
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (paused) return;
    document.activeElement?.blur();
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, moved: 0 };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag = { x: e.clientX, y: e.clientY, moved: drag.moved + Math.abs(dx) + Math.abs(dy) };
    if (drag.moved < 8) return;
    yaw -= dx * 0.006 * lookSpeed;
    pitch = THREE.MathUtils.clamp(pitch + dy * 0.004 * lookSpeed, 0.08, 1.1);
  });
  canvas.addEventListener('pointerup', (e) => {
    const click = drag && drag.moved < 8;
    drag = null;
    if (!click || paused) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
    const hit = ray.intersectObject(ground)[0];
    if (hit) walkTo = { x: hit.point.x, z: hit.point.z, run: hit.point.distanceTo(player.position) > 12, stuck: 0 };
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });

  function parkAll() {
    for (const v of vehicles) {
      v.g.position.set(v.home.x, 0, v.home.z);
      v.g.rotation.set(0, v.home.turn, 0);
      v.body?.rotation.set(0, 0, 0);
    }
  }
  function resetPlayer() {
    ride = null;
    walker.stop();
    driver.stop();
    parkAll();
    toys?.reset();
    player.position.set(START.x, 0, START.z);
    player.rotation.set(0, START.turn, 0);
    yaw = START.turn;
    pitch = 0.3;
    walkTo = null;
    touring = false;
    showRide();
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    renderer.setSize(w, h, false);
    effects?.composer.setPixelRatio(renderer.getPixelRatio());
    effects?.composer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w < h ? 72 : 60;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  parkAll();
  player.position.set(START.x, 0, START.z);
  player.rotation.y = START.turn;
  function walk(dt) {
    let dx = 0;
    let dz = 0;
    let pace = keys.has('shift') ? RUN : WALK;
    if (paused) pace = 0;
    else if (walkTo) {
      dx = walkTo.x - player.position.x;
      dz = walkTo.z - player.position.z;
      const left = Math.hypot(dx, dz);
      // Slow down before the goal, and give up in front of a wall.
      pace = Math.min(walkTo.run ? RUN : pace, 0.8 + left * 3);
      walkTo.stuck = walker.speed < 0.5 ? walkTo.stuck + dt : 0;
      if (left < 0.25 || walkTo.stuck > 0.7) {
        walkTo = null;
        dx = dz = 0;
      }
    } else {
      for (const k of keys) {
        if (!moves[k]) continue;
        const [forward, right] = moves[k];
        dx += Math.sin(yaw) * forward - Math.cos(yaw) * right;
        dz += Math.cos(yaw) * forward + Math.sin(yaw) * right;
      }
    }
    const length = Math.hypot(dx, dz);
    const pressed = length > 0.001;
    const flew = walker.air;
    walker.step(dt, player.position, pressed ? { x: dx / length, z: dz / length } : { x: 0, z: 0 }, pressed ? pace : 0, others());
    player.position.y = walker.y;
    if (flew && !walker.air) onBump('land', 0.4 + walker.landing * 0.6);

    // The body turns to where it really goes, as fast as a person can turn.
    const { v } = walker;
    const going = Math.hypot(v.x, v.z) > 0.6;
    let facing = going ? Math.atan2(v.x, v.z) : pressed ? Math.atan2(dx, dz) : null;
    if (focused && near) facing = Math.atan2(near.x - player.position.x, near.z - player.position.z);
    const rate = facing === null ? 0 : THREE.MathUtils.clamp(turnTo(player.rotation.y, facing) * 11, -10, 10);
    player.rotation.y += rate * dt;
    turning = rate;
    // The camera swings behind the player, but not while walking straight at it.
    if (!drag && going && pressed) yaw += Math.sin(turnTo(yaw, facing)) * dt * 1.5;
    if (hero) return;
    phase += dt * walker.speed * 1.6;
    player.userData.walk(phase, Math.min(0.95, walker.speed * 0.2));
  }

  function drive(dt) {
    let gas = 0;
    let steer = 0;
    for (const k of keys) {
      if (!moves[k]) continue;
      gas += moves[k][0];
      steer -= moves[k][1];
    }
    const { g } = ride;
    const place = placeOf(ride);
    if (walkTo) {
      const dx = walkTo.x - place.x;
      const dz = walkTo.z - place.z;
      const off = turnTo(place.turn, Math.atan2(dx, dz));
      if (Math.hypot(dx, dz) < 2.8) walkTo = null;
      else {
        steer = THREE.MathUtils.clamp(off * 2, -1, 1);
        gas = driver.speed < (Math.abs(off) > 0.6 ? 5 : 12) ? 1 : 0;
      }
    }
    const body = driver.step(dt, place, ride.name, paused ? 0 : gas, paused ? 0 : steer, others(ride));
    if (driver.hit > 2.5) {
      walkTo = null;
      if (performance.now() - lastHit > 300) onBump('crash', Math.min(1, driver.hit / 12));
      lastHit = performance.now();
    }
    g.position.set(place.x, body.y, place.z);
    // A two-wheeler leans as a whole. Cars and autos only move their body above the wheels.
    if (ride.body) {
      g.rotation.set(0, place.turn, 0);
      ride.body.rotation.set(body.pitch, 0, body.roll);
    } else g.rotation.set(body.pitch, place.turn, body.roll);
    player.position.set(place.x, ride.seat + body.y, place.z);
    player.rotation.set(body.pitch, place.turn, body.roll);
    turning = driver.wheel;
    ride.roll?.(driver.speed * dt, driver.wheel);
    if (!drag) yaw += turnTo(yaw, place.turn) * Math.min(1, dt * 2.6);
  }

  const look = new THREE.Vector3();
  const goal = new THREE.Vector3();
  let last = performance.now();
  let phase = 0;
  let turning = 0;
  let lastHit = 0;
  let view = 60;
  let boom = 7;
  let close = 0;
  const face = new THREE.Vector3();
  const lens = new THREE.Vector3();
  const TOY_SEAT = { hips: [1.2, -0.35], feet: [0.2, 0.7, 0.4], hands: [0.3, 1.5, 0.35] };
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const beam = new THREE.Vector3();

  // On slow machines give up effects first, then resolution, then shadows.
  let frames = 0;
  let measuredFrom = last;
  let before = 0;
  let slow = 0;
  function checkSpeed(now, gap) {
    // A long gap means a hidden tab or a one-off stall, not a slow machine.
    if (gap > 500 || !measuredFrom) {
      frames = 0;
      measuredFrom = now;
      return;
    }
    frames++;
    const passed = now - measuredFrom;
    if (chosen || passed < 2000) return;
    const fps = (frames * 1000) / passed;
    frames = 0;
    measuredFrom = now;
    const level = LEVELS.indexOf(quality);
    if (before && fps < before * 1.1) {
      // The last step down did not help, so something else is the limit. Take the better picture back.
      setQuality(LEVELS[level - 1]);
      chosen = true;
    } else if (fps < 56 && level < LEVELS.length - 1) {
      // One slow moment is not a slow machine.
      if (++slow < 2) return;
      slow = 0;
      before = fps;
      setQuality(LEVELS[level + 1]);
    } else before = slow = 0;
  }

  const frustum = new THREE.Frustum();
  const sight = new THREE.Matrix4();
  const space = new THREE.Sphere(new THREE.Vector3(), 2.6);
  let tick = 0;
  function movePeople(dt) {
    frustum.setFromProjectionMatrix(sight.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const { g, body, motion } of people) {
      space.center.set(g.position.x, 1.5, g.position.z);
      const distance = space.center.distanceTo(camera.position);
      body.update(dt, distance, motion, distance < 7 || frustum.intersectsSphere(space));
    }
  }

  // Where somebody looks, seen from their own body. null means nothing special.
  const lookAt = (g, x, z, reach, wide = 1.7) => {
    const [px, pz] = [x - g.position.x, z - g.position.z];
    const seen = turnTo(g.rotation.y, Math.atan2(px, pz));
    return Math.hypot(px, pz) < reach && Math.abs(seen) < wide ? seen : null;
  };
  // Loose things feel everybody who moves near them.
  function moveToys(dt) {
    const movers = vehicles.map((v) => ({ id: v.id, ...placeOf(v), long: v.long }));
    movers.push({ id: 'me', x: player.position.x, z: player.position.z, y: ride ? -60 : player.position.y, turn: player.rotation.y });
    for (const w of walkers) movers.push({ id: w.id, x: w.g.position.x, z: w.g.position.z, turn: w.g.rotation.y });
    traffic.forEach((t, i) => movers.push({ id: `car${i}`, x: t.x, z: t.z, turn: t.turn, long: t.long }));
    toys.update(dt, movers, ride || paused ? null : { x: player.position.x, z: player.position.z, y: player.position.y, vx: walker.v.x, vz: walker.v.z });
  }

  renderer.setAnimationLoop((now) => {
    const gap = now - last;
    const dt = Math.min(gap / 1000, 0.05);
    last = now;
    if (building) return;
    tick++;
    if (real) checkSpeed(now, gap);
    if (!touring) (ride ? drive : walk)(dt);
    life.update(dt, {
      player: player.position, onFoot: !ride && !touring, talkingTo: focused ? near?.id : null,
      others: touring ? [] : ride ? circlesOf(ride.name, placeOf(ride)) : [{ x: player.position.x, z: player.position.z, r: BODY }],
    });
    if (toys && !touring) moveToys(dt);
    if (hero) {
      // The legs follow the distance really covered, so walking into a wall stops them.
      heroSpeed = ride ? 0 : Math.min(walker.speed, 12);
      hero.pose(dt, {
        speed: heroSpeed, turn: ride ? 0 : turning, air: !ride && walker.air ? 1 : 0, landing: ride ? 0 : walker.landing,
        look: !ride && near ? lookAt(player, near.x, near.z, 5, 1.5) : null, sit: ride && (ride.sit || TOY_SEAT), steer: ride ? turning : 0,
      });
      hero.g.position.x = (ride && ride.side) || 0;
    }

    let best = null;
    let bestDistance = ride ? REACH + 2 : REACH;
    for (const t of targets) {
      // A shop or a local wins over somebody who just walks past.
      const d = Math.hypot(t.x - player.position.x, t.z - player.position.z) + (t.passing ? 0.9 : 0);
      if (d < bestDistance) {
        best = t;
        bestDistance = d;
      }
    }
    // During a talk the person stays the same, whoever walks past.
    if (best !== near && !paused) {
      near = best;
      ring.visible = Boolean(best);
      onNear(near);
    }
    if (near) ring.position.set(near.x, 0.14, near.z);
    rideNear = ride ? null : vehicles.find((v) => v.g.position.distanceTo(player.position) < 2.8 + (v.long || 0) * 0.4) || null;
    showRide();

    for (const [id, { g, mood, body, home, motion }] of Object.entries(locals)) {
      const px = player.position.x - g.position.x;
      const pz = player.position.z - g.position.z;
      const facing = Math.hypot(px, pz) < 8 ? Math.atan2(px, pz) : home;
      if (body) {
        // First the eyes and the head turn, then the body follows.
        g.rotation.y += THREE.MathUtils.clamp(turnTo(g.rotation.y, facing) * 3, -2.4, 2.4) * dt;
        motion.look = lookAt(g, player.position.x, player.position.z, 8);
        continue;
      }
      g.rotation.y = facing;
      g.position.y = Math.abs(Math.sin(now / 600 + id.length)) * 0.05;
      if (mood.visible) mood.position.y = 3 + Math.sin(now / 200) * 0.12;
    }
    vendors.turn(dt, player.position);
    for (const k of keepers) {
      const px = player.position.x - k.g.position.x;
      const pz = player.position.z - k.g.position.z;
      const facing = k.home + (Math.hypot(px, pz) < 10 ? THREE.MathUtils.clamp(turnTo(k.home, Math.atan2(px, pz)), -0.8, 0.8) : 0);
      k.g.rotation.y += turnTo(k.g.rotation.y, facing) * Math.min(1, dt * 4);
      k.motion.look = lookAt(k.g, player.position.x, player.position.z, 10);
    }
    if (!real) for (const w of walkers) w.g.userData.walk(now / 180, w.v ? 0.5 : 0);

    time += (wantedTime - time) * Math.min(1, dt * 1.5);
    paintSky();
    if (real) {
      if (tick % 12 === 0) placeKeepers();
      followLights(dt);
      movePeople(dt);
    }
    // The shadow picture moves in whole pixels, so edges do not crawl while walking.
    beam.set(-13, 46 - time * 32, 24);
    up.copy(beam).normalize();
    right.set(0, 1, 0).cross(up).normalize();
    const tall = goal.copy(up).cross(right);
    const pixel = 76 / 2048;
    const a1 = player.position.dot(right);
    const a2 = player.position.dot(tall);
    sun.target.position.copy(player.position).addScaledVector(right, Math.round(a1 / pixel) * pixel - a1).addScaledVector(tall, Math.round(a2 / pixel) * pixel - a2);
    sun.position.copy(sun.target.position).addScaledVector(beam, 1.4);
    // Every second frame is enough for shadows, and it frees a lot of time.
    renderer.shadowMap.autoUpdate = false;
    if (tick % 2 === 0 || !real) renderer.shadowMap.needsUpdate = true;

    if (touring) {
      // A slow flight over Waghodia Road behind the title card.
      const a = calm.matches ? 0 : now / 11000;
      const [eye, goalAt] = [along(ROADS[0], HOME_AT - 30 + Math.sin(a) * 9, Math.cos(a * 0.8) * 1.5), along(ROADS[0], HOME_AT + 14, 0)];
      camera.position.set(eye.x, 9.5, eye.z);
      camera.lookAt(goalAt.x, 4.5, goalAt.z);
    } else {
      const reach = ride ? 9.5 : 7;
      const shoulder = hero && !ride ? 0.55 : 0;
      goal.set(player.position.x - Math.cos(yaw) * shoulder, 2.55 + (ride ? 0 : player.position.y * 0.6), player.position.z + Math.sin(yaw) * shoulder);
      const flat = Math.cos(pitch);
      let distance = 1.2;
      let clear = reach;
      for (let d = distance; d <= reach; d += 0.35) {
        const cx = goal.x - Math.sin(yaw) * flat * d;
        const cz = goal.z - Math.cos(yaw) * flat * d;
        const cy = goal.y + Math.sin(pitch) * d;
        if (world.hides(cx, cy, cz)) break;
        distance = d;
        // A trunk or a pole beside the view would fill it, so the camera slides in front of it.
        if (clear === reach && world.hides(cx, cy, cz, 0.95)) clear = Math.max(1.8, d - 0.9);
      }
      const wish = Math.min(distance, clear);
      boom = distance = Math.min(distance, boom + (wish - boom) * Math.min(1, dt * (wish < boom ? 10 : 4)));
      camera.position.set(goal.x - Math.sin(yaw) * flat * distance, goal.y + Math.sin(pitch) * distance, goal.z - Math.cos(yaw) * flat * distance);
      look.set(goal.x + Math.sin(yaw) * 4, goal.y + 0.5, goal.z + Math.cos(yaw) * 4);
      // While talking, the camera moves in on the other person's face, which sits above the chat panel.
      const speaker = !focused || !near ? null : near.type === 'shop' ? keeperOf(near.id)?.g.position : near.type === 'vendor' ? vendors.get(near.id)?.seller.position : (locals[near.id] || life.passer(near.id))?.body && near;
      if (speaker) {
        let angle = Math.atan2(player.position.x - speaker.x, player.position.z - speaker.z);
        // Into a shop the view stays between the side walls.
        if (near.type === 'shop') angle = near.store.turn + THREE.MathUtils.clamp(turnTo(near.store.turn, angle), -0.5, 0.1);
        face.set(speaker.x, 1.75, speaker.z);
        // The first side with no trunk, pole or wall between the camera and the face. It is chosen once per talk.
        if (side === null) {
          side = near.type === 'shop' ? 0.25 : [0.25, -0.25, 0.7, -0.7, 1.15, -1.15, 1.6, -1.6].find((turn) => [0.25, 0.4, 0.55, 0.7, 0.85, 1, 1.12].every((part) => {
            const x = speaker.x + Math.sin(angle + turn) * 3.1 * part;
            const z = speaker.z + Math.cos(angle + turn) * 3.1 * part;
            return !world.hides(x, 1.5, z);
          })) ?? 0.25;
        }
        lens.set(speaker.x + Math.sin(angle + side) * 3.1, 2.55, speaker.z + Math.cos(angle + side) * 3.1);
      }
      else side = null;
      close = calm.matches ? Number(Boolean(speaker)) : THREE.MathUtils.clamp(close + (speaker ? dt : -dt) * 2.5, 0, 1);
      const eased = close * close * (3 - 2 * close);
      camera.position.lerp(lens, eased);
      look.lerp(face, eased);
      player.visible = close < 0.35;
      camera.lookAt(look);
    }
    // A car between the camera and the player would fill the whole picture.
    for (const t of traffic) t.g.visible = camera.position.y > 5 || Math.hypot(camera.position.x - t.x, camera.position.z - t.z) > t.long + 1;
    dome.position.copy(camera.position);
    real?.sky.dome.position.copy(camera.position);
    // Far labels are too small to read, so they are not drawn.
    for (const tag of tags) tag.visible = tag.position.distanceToSquared(camera.position) < 1600;
    for (const board of Object.values(boards)) board.visible = showBoards && !focused && !touring && board.position.distanceToSquared(camera.position) < 900;
    const wide = (camera.aspect < 1 ? 72 : 60) + (ride && !calm.matches ? Math.min(9, Math.abs(driver.speed) * 0.45) : 0);
    if (Math.abs(wide - view) > 0.05) {
      view += (wide - view) * Math.min(1, dt * 3);
      camera.fov = view;
      camera.updateProjectionMatrix();
    }
    renderer.info.reset();
    if (effects) effects.render();
    else renderer.render(scene, camera);
  });

  loadAssets(onLoad).then(finish).catch((error) => { building = false; console.error('Finished graphics are unavailable', error); }).finally(() => onLoad(1));

  return {
    setQuality,
    // talk: the camera moves to the person. It stays there until the game goes on.
    setPaused(value, talk = false) {
      paused = value;
      focused = value && (focused || talk);
      keys.clear();
      walkTo = null;
      drag = null;
      if (value) driver.stop();
    },
    setTime(value) { wantedTime = value; },
    setMood(id, mood) {
      const { mood: sprite, body } = locals[id] || keeperOf(id) || life.passer(id) || vendors.get(id) || {};
      if (!sprite && !body) return;
      if (body) {
        body.setMood(mood);
        if (paused) body.say(4);
        return;
      }
      sprite.visible = mood !== 'friendly';
      if (!sprite.visible) return;
      sprite.material.map.dispose();
      sprite.material.map = textTexture('', { width: 128, height: 128, icon: mood === 'nervous' ? 'drop' : 'angry', fg: mood === 'nervous' ? '#4cc3d9' : '#e02a1c' });
    },
    // Moves the mouth and hands while a voice reads the line.
    say(id, seconds) { (locals[id] || keeperOf(id) || life.passer(id) || vendors.get(id))?.body?.say(seconds); },
    setVendors: (list) => vendors.set(list),
    freeCells: () => vendors.freeCells(),
    // Puts the player in front of an added vendor, on foot and looking at them.
    goTo(id) {
      const { v: { x, z }, home } = vendors.get(id);
      ride = null;
      walker.stop();
      driver.stop();
      showRide();
      const spot = { x, z, turn: home };
      const [px, pz] = [[0, 2.9], [0, -2.9], [3.4, 0], [-3.4, 0]].map(([a, b]) => toWorld(spot, a, b)).find(([a, b]) => !blocked(a, b)) || toWorld(spot, 0, 2.9);
      player.position.set(px, 0, pz);
      player.rotation.set(0, Math.atan2(x - px, z - pz), 0);
      yaw = player.rotation.y;
      pitch = 0.2;
      walkTo = null;
    },
    setNotes,
    showNotes(value) { showBoards = value; },
    setLookSpeed(value) { lookSpeed = value; },
    // What the sounds need to know.
    getScene: () => ({
      x: player.position.x, z: player.position.z, yaw, paused: paused || touring, night: time,
      ride: ride?.name || null, speed: ride ? driver.speed : heroSpeed, water: fromWater(player.position.x, player.position.z), stride: hero ? hero.stride() : phase / (Math.PI * 2),
      traffic: traffic.map((t) => ({ x: t.x, z: t.z, vx: Math.sin(t.turn) * t.v, vz: Math.cos(t.turn) * t.v, auto: t.kind === 'auto' })),
    }),
    getPlayer: () => ({ x: player.position.x, z: player.position.z, angle: player.rotation.y }),
    getVehicles: () => vehicles.map((v) => [v.g.position.x, v.g.position.z]),
    getLoose: () => toys?.where() || [],
    toggleRide,
    setBadge,
    resetPlayer,
  };
}
