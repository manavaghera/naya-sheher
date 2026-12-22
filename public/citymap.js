// The map of the real area: small in the corner, big with M. On the big one the player adds the vendors they found.
import { AREA } from './area.js';
import { ROADS, ROAD_HALF, CROSSINGS, TALAV, TALAV_AT, POND, SHOP_PLOTS, PLACES, LOCAL_SPOTS, along, toWorld } from './layout.js';
import { NEEDS, LOCALS, VENDOR_KINDS, MAX_VENDORS } from './game.js';
import { drawIcon, PAINT } from './icons.js';

const FONT = '"Hind Vadodara", Hind, "Nirmala UI", sans-serif';
const PLACE_NAME = { pg: 'Your PG', park: 'Bapod Park', office: 'Tech Office', station: 'Bus Stand', garden: 'Flower Garden' };
const VIEW = { x: -79, z: -60, w: 160.5, h: 122 }; // the part of the world on the map
const TOO_FAR = 9; // a tap further than this from any free place is not guessed

export function createCityMap({ $, el, getStreet, getResults, canOpen, vendors, onAdded }) {
  const button = $('map-toggle');
  const canvas = $('map');
  const tools = $('map-tools');
  let cells = null; // the free places, while the player picks one
  let hover = null;
  let added = null;
  let paper = null; // the parts that never change, drawn once

  const X = (x) => ((x - VIEW.x) / VIEW.w) * canvas.width;
  const Y = (z) => ((z - VIEW.z) / VIEW.h) * canvas.height;
  const unit = canvas.width / VIEW.w;
  const isBig = () => button.classList.contains('big');

  function drawPaper() {
    paper = document.createElement('canvas');
    [paper.width, paper.height] = [canvas.width, canvas.height];
    const c = paper.getContext('2d');
    c.lineCap = c.lineJoin = 'round';
    const trace = (points) => { c.beginPath(); points.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo'](X(x), Y(z))); };
    c.fillStyle = '#e2f1ea';
    c.fillRect(0, 0, paper.width, paper.height);
    c.strokeStyle = '#fff';
    c.lineWidth = 2.6;
    for (const lane of AREA.lanes) { trace(lane); c.stroke(); }
    for (const line of [TALAV, POND]) {
      trace(line);
      c.closePath();
      c.fillStyle = '#6cc3dc';
      c.fill();
    }
    for (const [colour, wide] of [['#e0912a', 1.5], ['#ffd766', 0]]) for (const r of ROADS) {
      trace(r.path.map((p) => [p.x, p.z]));
      c.strokeStyle = colour;
      c.lineWidth = (ROAD_HALF * 2 + wide) * unit;
      c.stroke();
    }
    return paper;
  }
  // Names lie along their road, readable from left to right.
  const NAME_AT = [0.4, 0.5, 0.5, 0.75, 0.55];
  function roadNames(c) {
    ROADS.forEach((r, i) => {
      const p = along(r, r.length * NAME_AT[i]);
      let turn = Math.PI / 2 - p.turn;
      if (Math.cos(turn) < 0) turn += Math.PI;
      c.save();
      c.translate(X(p.x), Y(p.z));
      c.rotate(turn);
      c.font = `600 17px ${FONT}`;
      c.fillStyle = '#5a3300';
      c.fillText(i === 1 || i === 0 ? `${r.name}   ${r.local}` : r.name, 0, 2);
      c.restore();
    });
  }
  // A building plot, turned like it stands beside its road.
  function plot(c, p, color) {
    c.fillStyle = color;
    c.beginPath();
    [[-6.6, -4], [6.6, -4], [6.6, 3.6], [-6.6, 3.6]].forEach(([a, b], i) => { const [x, z] = toWorld(p, a, b); c[i ? 'lineTo' : 'moveTo'](X(x), Y(z)); });
    c.closePath();
    c.fill();
  }

  function draw() {
    const c = canvas.getContext('2d');
    const big = isBig();
    const results = getResults();
    const text = (value, x, y, color, size, room = 110) => {
      c.fillStyle = color;
      c.font = `600 ${size}px ${FONT}`;
      c.fillText(value, x, y, room);
    };
    const dot = (x, y, r, color) => {
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.fill();
    };
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.drawImage(paper || drawPaper(), 0, 0);
    const outlined = (value, x, y, size, color = '#0b2e30', room = 140) => {
      c.lineWidth = 4;
      c.lineJoin = 'round';
      c.strokeStyle = '#fbfefb';
      c.font = `600 ${size}px ${FONT}`;
      c.strokeText(value, x, y, room);
      text(value, x, y, color, size, room);
    };
    for (const p of PLACES) plot(c, p, { park: '#8fc232', garden: '#8fc232', pg: '#ff9e1b' }[p.kind] || '#9db8b4');
    for (const p of SHOP_PLOTS) {
      plot(c, p, PAINT[p.shop.need][p.shop.need === 'sabzi' ? 0 : 1]);
      drawIcon(c, NEEDS[p.shop.need].icon, X(p.x), Y(p.z) - (big ? 6 : 0), big ? 24 : 40, '#fff');
      const r = results[p.shop.id];
      if (r) {
        const at = [X(p.x) + 30, Y(p.z) - 22];
        dot(...at, big ? 16 : 28, r.trusted ? '#ffc01f' : r.good ? '#0b6b3f' : '#b81d18');
        drawIcon(c, r.trusted ? 'star' : r.good ? 'up' : 'down', ...at, big ? 20 : 34, r.trusted ? '#0b2e30' : '#fff');
      }
    }
    if (big) {
      roadNames(c);
      if (!cells) {
        for (const p of SHOP_PLOTS) outlined(p.shop.name, X(p.x), Y(p.z) + 17, 15);
        for (const p of PLACES) outlined(PLACE_NAME[p.kind], X(p.x), Y(p.z), 15);
      }
      outlined('Bapod Talav', X(TALAV_AT[0]) - 8, Y(TALAV_AT[1]), 16, '#00508a');
      for (const j of CROSSINGS) {
        dot(X(j.x), Y(j.z), 5, '#b81d18');
        outlined(j.name, X(j.x), Y(j.z) - 15, 15, '#b81d18', 170);
      }
      c.textAlign = 'right';
      text('© OpenStreetMap contributors', canvas.width - 8, canvas.height - 11, '#49666a', 13, 220);
      c.textAlign = 'center';
    }
    for (const [id, { x, z }] of Object.entries(LOCAL_SPOTS)) {
      dot(X(x), Y(z), big ? 7 : 13, '#fff');
      dot(X(x), Y(z), big ? 5 : 10, '#00737c');
      if (big && !cells) outlined(LOCALS[id].name, X(x), Y(z) + 16, 14, '#005b6e');
    }
    if (cells) {
      c.fillStyle = '#1c9a4ecc';
      c.beginPath();
      for (const [x, z] of cells) {
        c.moveTo(X(x) + 7, Y(z));
        c.arc(X(x), Y(z), 7, 0, 7);
      }
      c.fill();
    }
    for (const v of vendors.list) {
      dot(X(v.x), Y(v.z), big ? 17 : 24, '#fff');
      drawIcon(c, VENDOR_KINDS[v.kind].icon, X(v.x), Y(v.z), big ? 22 : 32, '#b81d18');
      if (big && !cells) {
        outlined(v.name, X(v.x), Y(v.z) + 28, 16, '#b81d18');
      }
    }
    if (cells && hover) {
      dot(X(hover[0]), Y(hover[1]), 19, '#e8501b');
      text('+', X(hover[0]), Y(hover[1]), '#fff', 28);
    }
    for (const [x, z] of getStreet().getVehicles()) {
      dot(X(x), Y(z), big ? 11 : 15, '#0b2e30');
      drawIcon(c, 'bus', X(x), Y(z), big ? 14 : 19, '#ffd34a');
    }
    const p = getStreet().getPlayer();
    c.save();
    c.translate(X(p.x), Y(p.z));
    c.rotate(Math.PI - p.angle);
    c.fillStyle = '#e02a1c';
    c.strokeStyle = '#fff';
    c.lineWidth = 5;
    c.beginPath();
    const s = big ? 1 : 1.7;
    c.moveTo(0, -20 * s);
    c.lineTo(14 * s, 14 * s);
    c.lineTo(-14 * s, 14 * s);
    c.closePath();
    c.stroke();
    c.fill();
    c.restore();
  }

  /* ---------- The row of buttons under the big map ---------- */

  const action = (textContent, onclick, className = '') => el('button', { type: 'button', textContent, onclick, className });
  function show(message, ...buttons) {
    tools.replaceChildren(el('p', { textContent: message, role: 'status' }), ...buttons);
    tools.hidden = !isBig();
    draw();
  }
  const close = () => toggle(false);
  function look() {
    cells = hover = null;
    if (added) return show(`${added.name} is in your city now.`, action('Take me there', visit), action('Add another', pick, 'quiet'), action('Close', close, 'quiet'));
    show(vendors.list.length ? 'Tap one of your vendors to change it.' : 'Seen a new vendor? Put them on the map.', action('Add a vendor', pick), action('Close', close, 'quiet'));
  }
  function pick() {
    if (vendors.isFull) return show(`Your map is full with ${MAX_VENDORS} vendors. Remove one first.`, action('Back', look));
    added = null;
    cells = getStreet().freeCells();
    show('Tap a green place where the vendor stands.', action('Put it near me', () => { const p = getStreet().getPlayer(); place(p.x, p.z, Infinity); }), action('Cancel', look, 'quiet'));
  }
  function visit() {
    const { id } = added;
    toggle(false);
    getStreet().goTo(id);
  }

  const nearest = (x, z) => {
    let best = null;
    let far = Infinity;
    for (const cell of cells) {
      const d = Math.hypot(cell[0] - x, cell[1] - z);
      if (d < far) [best, far] = [cell, d];
    }
    return { best, far };
  };
  function place(x, z, limit) {
    const { best, far } = nearest(x, z);
    if (!best || far > limit) {
      tools.querySelector('p').textContent = 'No room there. Tap closer to a green place.';
      return;
    }
    hover = best;
    draw();
    vendors.form({ x: best[0], z: best[1] }, (v) => { added = v; look(); onAdded(v); });
  }
  const where = (e) => {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * VIEW.w + VIEW.x, ((e.clientY - r.top) / r.height) * VIEW.h + VIEW.z];
  };

  function shut() {
    button.classList.remove('big');
    cells = hover = added = null;
    tools.hidden = true;
  }
  function toggle(open = !isBig()) {
    if (!canOpen()) return;
    shut();
    button.classList.toggle('big', open);
    getStreet().setPaused(open);
    if (open) look();
    draw();
  }

  button.addEventListener('click', (e) => {
    button.blur();
    // Enter or Space on the map opens and closes it. A tap on the big map means a place.
    if (!isBig() || e.detail === 0) return toggle();
    const [x, z] = where(e);
    if (cells) return place(x, z, TOO_FAR);
    const mine = vendors.list.find((v) => Math.hypot(v.x - x, v.z - z) < 2.6);
    if (mine) vendors.form(mine, (v) => { added = v; look(); if (v) onAdded(v); });
  });
  button.addEventListener('pointermove', (e) => {
    if (!cells || e.pointerType === 'touch') return;
    const { best, far } = nearest(...where(e));
    hover = far <= TOO_FAR ? best : null;
    draw();
  });

  return {
    draw, toggle, shut,
    get isBig() { return isBig(); },
    // Esc: first out of adding, then out of the map.
    back() { cells ? look() : toggle(false); },
  };
}
