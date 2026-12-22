// Turns OpenStreetMap data into public/area.js, the real part of Vadodara the game is set in.
// Run: node scripts/make-area.mjs   (downloads about 6 MB, map data © OpenStreetMap contributors, ODbL)
import { writeFileSync, existsSync, readFileSync } from 'node:fs';

const CENTRE = [22.30019, 73.23842]; // Vrundavan char rasta
const SCALE = 12; // real metres in one game unit
const SHIFT = [24, 40]; // moves the area to the middle of the game world
const EDGE = { west: -1010, east: 560, north: -1200, south: 300 }; // metres from the centre

// The main roads in order, as rough points in metres. Each point is pulled onto the real road.
const ROADS = [
  { name: 'Waghodia Road', local: 'વાઘોડિયા રોડ', line: [[-1010, -76], [-860, -70], [-640, -60], [-270, -40], [-60, -10], [2, 0], [150, 27], [300, 56], [560, 104]] },
  { name: 'New VIP Ring Road', local: 'ન્યૂ VIP રિંગ રોડ', line: [[-292, -1200], [-200, -1070], [-70, -880], [4, -730], [40, -610], [60, -400], [60, -260], [2, 0], [-34, 150], [-50, 300]] },
  { name: 'Ajwa Road', local: 'આજવા રોડ', line: [[-1010, -470], [-970, -496], [-600, -780], [-200, -1070], [-20, -1200]] },
  { name: 'Uma – Mahavir Road', local: 'ઉમા – મહાવીર રોડ', line: [[-1010, -575], [-970, -496], [-910, -370], [-862, -230], [-860, -70], [-870, 140], [-884, 300]] },
  { name: 'Bapod Road', local: 'બાપોદ રોડ', line: [[40, -630], [170, -680], [450, -766], [560, -845]] },
];
const PLACES = { vrundavan: [2, 0], ajwa: [-200, -1070], uma: [-860, -70], mahavir: [-970, -496] };

const kx = Math.cos((CENTRE[0] * Math.PI) / 180) * 111_320;
const ky = 110_750;
const nodes = new Map();
const ways = new Map();
const cache = process.argv[2]; // a folder with tiles downloaded before
let n = 0;
for (const lon of [73.212, 73.226, 73.24]) for (const lat of [22.29, 22.304]) {
  const file = cache && `${cache}/tile${++n}.json`;
  const text = file && existsSync(file) ? readFileSync(file, 'utf8')
    : await (await fetch(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${lon},${lat},${(lon + 0.014).toFixed(3)},${(lat + 0.014).toFixed(3)}`)).text();
  for (const e of JSON.parse(text).elements) (e.type === 'node' ? nodes : e.type === 'way' ? ways : new Map()).set(e.id, e);
}
const metres = (id) => { const p = nodes.get(id); return p && [(p.lon - CENTRE[1]) * kx, -(p.lat - CENTRE[0]) * ky]; };
const game = ([x, y]) => [+(x / SCALE + SHIFT[0]).toFixed(2), +(y / SCALE + SHIFT[1]).toFixed(2)];
const lineOf = (w) => w.nodes.map(metres).filter(Boolean);

// The closest point of each carriageway, averaged, is the middle of the road.
const main = [...ways.values()].filter((w) => /^(primary|secondary|tertiary)$/.test(w.tags?.highway)).map((w) => ({ w, line: lineOf(w) }));
function onRoad([x, y], heading) {
  const near = [];
  for (const { line } of main) for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    const long = Math.hypot(bx - ax, by - ay) || 1;
    if (Math.abs(((bx - ax) * heading[0] + (by - ay) * heading[1]) / long) < 0.8) continue;
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long ** 2));
    const p = [ax + (bx - ax) * t, ay + (by - ay) * t];
    const d = Math.hypot(p[0] - x, p[1] - y);
    if (d < 32) near.push({ p, d, side: Math.sign((p[0] - x) * -heading[1] + (p[1] - y) * heading[0]) });
  }
  near.sort((a, b) => a.d - b.d);
  const first = near[0];
  if (!first) return [x, y];
  const second = near.find((o) => Math.hypot(o.p[0] - first.p[0], o.p[1] - first.p[1]) > 6);
  return second ? [(first.p[0] + second.p[0]) / 2, (first.p[1] + second.p[1]) / 2] : first.p;
}
const crossings = Object.values(PLACES);
const roads = ROADS.map(({ name, local, line }) => {
  const out = [];
  for (let i = 0; i < line.length; i++) {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const fixed = crossings.some((c) => c[0] === line[i][0] && c[1] === line[i][1]) || (name === 'Bapod Road' && !i);
    out.push(fixed ? line[i] : onRoad(line[i], [(b[0] - a[0]) / long, (b[1] - a[1]) / long]));
  }
  return { name, local, line: out.map(game) };
});

const inside = ([x, y]) => x > EDGE.west - 60 && x < EDGE.east + 60 && y > EDGE.north - 60 && y < EDGE.south + 60;
// Small lanes are only drawn on the map. Points closer than 10 m are dropped.
const lanes = [];
for (const w of ways.values()) {
  if (!/^(residential|unclassified|living_street)$/.test(w.tags?.highway)) continue;
  const line = lineOf(w);
  if (!line.some(inside)) continue;
  const kept = line.filter((p, i) => !i || i === line.length - 1 || Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) > 10);
  if (kept.length > 1) lanes.push(kept.map((p) => game(p).map((v) => +v.toFixed(1))));
}
const water = [...ways.values()].filter((w) => w.tags?.natural === 'water').map((w) => ({ name: w.tags.name, line: lineOf(w) })).filter((w) => w.line.every(inside));
const talav = water.find((w) => /bapod/i.test(w.name));
const pond = water.find((w) => w !== talav && w.line[0][0] > 0);

writeFileSync(new URL('../public/area.js', import.meta.url), `// Made by scripts/make-area.mjs. Map data © OpenStreetMap contributors (ODbL), openstreetmap.org/copyright
// One unit is ${SCALE} real metres. x goes east, z goes south.
export const AREA = {
  roads: ${JSON.stringify(roads)},
  crossings: ${JSON.stringify([['Vrundavan Char Rasta', 'વૃંદાવન ચાર રસ્તા', PLACES.vrundavan], ['Ajwa Char Rasta', 'આજવા ચાર રસ્તા', PLACES.ajwa], ['Uma Char Rasta', 'ઉમા ચાર રસ્તા', PLACES.uma], ['Mahavir Char Rasta', 'મહાવીર ચાર રસ્તા', PLACES.mahavir]].map(([name, local, p]) => ({ name, local, at: game(p) })))},
  talav: ${JSON.stringify(talav.line.slice(0, -1).map(game))},
  pond: ${JSON.stringify(pond.line.slice(0, -1).map(game))},
  lanes: ${JSON.stringify(lanes)},
};
`);
console.log({ roads: roads.length, lanes: lanes.length, talav: talav.line.length, pond: pond.line.length });
for (const r of roads) console.log(r.name, JSON.stringify(r.line));
