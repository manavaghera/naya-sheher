// Solid things seen from above. People and vehicles are circles that slide along them. Pure numbers, tested in Node.
const CELL = 8;

export function createObstacles(bounds) {
  const cells = new Map();
  const list = new Set();
  const span = (o, visit) => {
    const far = Math.hypot(o.w, o.d) + 1.5;
    for (let i = Math.floor((o.x - far) / CELL); i <= Math.floor((o.x + far) / CELL); i++)
      for (let j = Math.floor((o.z - far) / CELL); j <= Math.floor((o.z + far) / CELL); j++) visit(`${i},${j}`);
  };
  const around = (x, z) => cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) || [];

  // From the obstacle to the point: how deep a circle is inside it, and the way out.
  function push(o, x, z, r) {
    const cos = Math.cos(o.turn);
    const sin = Math.sin(o.turn);
    const lx = (x - o.x) * cos - (z - o.z) * sin;
    const lz = (x - o.x) * sin + (z - o.z) * cos;
    const ox = lx - Math.max(-o.w, Math.min(o.w, lx));
    const oz = lz - Math.max(-o.d, Math.min(o.d, lz));
    const far = Math.hypot(ox, oz);
    if (far >= r) return null;
    let nx = 0;
    let nz = 0;
    let deep;
    if (far > 1e-6) [nx, nz, deep] = [ox / far, oz / far, r - far];
    else {
      // The middle is inside, so it leaves through the nearest side.
      const [sx, sz] = [o.w - Math.abs(lx), o.d - Math.abs(lz)];
      if (sx < sz) [nx, deep] = [Math.sign(lx) || 1, sx + r];
      else [nz, deep] = [Math.sign(lz) || 1, sz + r];
    }
    return { x: nx * cos + nz * sin, z: -nx * sin + nz * cos, deep };
  }

  return {
    list,
    version: 0, // grows with every change
    // w and d are half sizes. low to top is what the camera cannot see through: 0 lets it pass. A jump goes over things that are not high.
    add(x, z, w = 0, d = 0, { turn = 0, top = 0, low = 0, high = 9 } = {}) {
      const o = { x, z, w, d, turn, top, low, high };
      list.add(o);
      this.version++;
      span(o, (key) => { if (!cells.has(key)) cells.set(key, []); cells.get(key).push(o); });
      return o;
    },
    // A roof on posts: people walk below it, but the camera must not end up inside.
    roof(x, z, w, d, turn, low, top) { return this.add(x, z, w, d, { turn, low, top, high: -1 }); },
    remove(o) {
      list.delete(o);
      this.version++;
      span(o, (key) => { const cell = cells.get(key); if (cell) cell.splice(cell.indexOf(o), 1); });
    },
    outside: (x, z, r = 0) => x < bounds.minX + r || x > bounds.maxX - r || z < bounds.minZ + r || z > bounds.maxZ - r,
    hit(x, z, r, y = 0) {
      return this.outside(x, z, r) || around(x, z).some((o) => y < o.high && push(o, x, z, r));
    },
    // Moves a circle out of everything it touches. Returns the way it was pushed, or null. others: [{ x, z, r }] that move.
    slide(p, r, y = 0, others = []) {
      let nx = 0;
      let nz = 0;
      for (let round = 0; round < 4; round++) {
        let worst = null;
        for (const o of around(p.x, p.z)) {
          const hit = y < o.high && push(o, p.x, p.z, r);
          if (hit && (!worst || hit.deep > worst.deep)) worst = hit;
        }
        for (const o of others) {
          const far = Math.hypot(p.x - o.x, p.z - o.z);
          const deep = r + o.r - far;
          if (deep > 0 && (!worst || deep > worst.deep)) worst = { x: far ? (p.x - o.x) / far : 1, z: far ? (p.z - o.z) / far : 0, deep };
        }
        if (!worst || worst.deep < 1e-4) break;
        p.x += worst.x * worst.deep;
        p.z += worst.z * worst.deep;
        nx += worst.x * worst.deep;
        nz += worst.z * worst.deep;
      }
      const [x, z] = [p.x, p.z];
      p.x = Math.max(bounds.minX + r, Math.min(bounds.maxX - r, x));
      p.z = Math.max(bounds.minZ + r, Math.min(bounds.maxZ - r, z));
      nx += p.x - x;
      nz += p.z - z;
      const long = Math.hypot(nx, nz);
      return long > 1e-5 ? { x: nx / long, z: nz / long } : null;
    },
    // For the camera: is this point inside something tall? near also counts thin things beside it.
    hides(x, y, z, near = 0) {
      return around(x, z).some((o) => y < o.top && y > o.low && (near ? o.w <= 0.5 : true) && push(o, x, z, near || 0.32));
    },
  };
}
