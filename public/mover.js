// How the player and the vehicles move: weight, grip, gravity and springs. Pure numbers, tested in Node.
// 1.69 units are one metre.
const GRAVITY = 9.81 * 1.69;
export const WALK = 3.3; // a brisk walk
export const RUN = 8.6;
export const BODY = 0.42; // a person seen from above
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

// Takes away the part of the speed that goes into a wall. bounce 0 slides along it.
function deflect(v, wall, bounce = 0) {
  const into = v.x * wall.x + v.z * wall.z;
  if (into >= 0) return 0;
  v.x -= wall.x * into * (1 + bounce);
  v.z -= wall.z * into * (1 + bounce);
  return -into;
}

export function createWalker(world) {
  const v = { x: 0, z: 0 };
  let up = 0;
  const me = {
    v, y: 0, air: false, landing: 0, speed: 0,
    stop() { v.x = v.z = up = me.y = me.landing = me.speed = 0; me.air = false; },
    jump() {
      if (me.air) return false;
      up = 5.7;
      return (me.air = true);
    },
    // want: the direction as a unit vector, or { x: 0, z: 0 }. pace: the speed to reach. Moves pos.
    step(dt, pos, want, pace, others = []) {
      const [tx, tz] = [want.x * pace, want.z * pace];
      const [dx, dz] = [tx - v.x, tz - v.z];
      const gap = Math.hypot(dx, dz);
      // Legs push hard, but nobody reaches full speed at once. In the air there is little to push against.
      const most = (me.air ? 4 : pace ? 17 : 21) * dt;
      const part = gap > most ? most / gap : 1;
      v.x += dx * part;
      v.z += dz * part;
      const [x, z] = [pos.x, pos.z];
      pos.x += v.x * dt;
      pos.z += v.z * dt;
      if (me.air) {
        up -= GRAVITY * dt;
        me.y += up * dt;
        if (me.y <= 0) {
          me.landing = clamp(-up / 7, 0, 1);
          me.y = up = 0;
          me.air = false;
        }
      } else me.landing = Math.max(0, me.landing - dt * 5);
      const wall = world.slide(pos, BODY, me.y, others);
      if (wall) deflect(v, wall);
      me.speed = Math.hypot(pos.x - x, pos.z - z) / Math.max(dt, 0.001);
      return me;
    },
  };
  return me;
}

// body: circles along the vehicle as [forward, radius]. base: distance between the wheels. lean: two-wheelers lean into a turn.
export const KINDS = {
  scooter: { top: 19, power: 12, base: 2, grip: 11, lean: true, body: [[-0.55, 0.42], [0.65, 0.42]] },
  auto: { top: 16, power: 8, base: 3.2, grip: 8, soft: 1.3, body: [[-0.95, 1.02], [1.05, 0.85]] },
  convertible: { top: 27, power: 13, base: 4, grip: 7, soft: 0.8, body: [[-1.7, 1.12], [0, 1.15], [1.7, 1.12]] },
};
// A weight on a spring: pulls towards the goal and swings a little past it.
export function spring(state, goal, dt, stiff = 95, damp = 9) {
  state.v += ((goal - state.at) * stiff - state.v * damp) * dt;
  state.at += state.v * dt;
  return state.at;
}
export const still = () => ({ at: 0, v: 0 });

export function createDriver(world) {
  const v = { x: 0, z: 0 };
  let wheel = 0;
  let pitch = still();
  let roll = still();
  let lift = still();
  let road = 0;
  const me = {
    speed: 0, wheel: 0, hit: 0,
    stop() { v.x = v.z = wheel = me.speed = me.wheel = me.hit = road = 0; [pitch, roll, lift] = [still(), still(), still()]; },
    // place: { x, z, turn }, moved in here. gas and steer go from -1 to 1. Returns how the body sits on its springs.
    step(dt, place, kind, gas, steer, others = []) {
      const k = KINDS[kind];
      const [sin, cos] = [Math.sin(place.turn), Math.cos(place.turn)];
      let ahead = v.x * sin + v.z * cos;
      let aside = v.x * cos - v.z * sin;
      const before = ahead;
      const braking = gas * ahead < 0 && Math.abs(ahead) > 0.3;
      if (braking) ahead -= Math.sign(ahead) * Math.min(Math.abs(ahead), 27 * dt);
      else if (gas) ahead += gas * k.power * Math.max(0, 1 - Math.abs(ahead) / (gas > 0 ? k.top : 6.5)) * 1.25 * dt;
      ahead -= Math.sign(ahead) * Math.min(Math.abs(ahead), (gas ? 0.4 : 4.5 + Math.abs(ahead) * 0.25) * dt);

      // The front wheels turn slowly and less at speed. The tyres can only hold so much.
      wheel += clamp(steer - wheel, -4.5 * dt, 4.5 * dt);
      const angle = wheel * 0.62 / (1 + Math.abs(ahead) * 0.06);
      let rate = (ahead / k.base) * Math.tan(angle);
      const hold = 15 / Math.max(3, Math.abs(ahead));
      rate = clamp(rate, -hold, hold);
      place.turn += rate * dt;
      // Weight keeps going the old way. Grip pulls it round, so fast turns drift a little.
      aside = (aside - rate * ahead * dt) * Math.exp(-k.grip * dt);
      const [s2, c2] = [Math.sin(place.turn), Math.cos(place.turn)];
      v.x = s2 * ahead + c2 * aside;
      v.z = c2 * ahead - s2 * aside;
      place.x += v.x * dt;
      place.z += v.z * dt;

      me.hit = 0;
      for (const [at, r] of k.body) {
        const p = { x: place.x + s2 * at, z: place.z + c2 * at };
        const [px, pz] = [p.x, p.z];
        const wall = world.slide(p, r, 0, others);
        if (!wall) continue;
        const [mx, mz] = [p.x - px, p.z - pz];
        place.x += mx;
        place.z += mz;
        // A hit at one end also turns the vehicle.
        place.turn += clamp((at * (mx * c2 - mz * s2)) / (k.base * 1.4), -0.06, 0.06);
        me.hit = Math.max(me.hit, deflect(v, wall, 0.18));
      }
      ahead = v.x * Math.sin(place.turn) + v.z * Math.cos(place.turn);
      if (Math.abs(ahead) < 0.05 && !gas) v.x = v.z = ahead = 0;
      if (me.hit > 2) { pitch.v += me.hit * 0.16; lift.v += me.hit * 0.12; }

      // The body on its springs: it dives when braking, squats when starting, rolls in turns and shakes on the road.
      road += Math.abs(ahead) * dt;
      const pull = clamp((ahead - before) / Math.max(dt, 0.001), -30, 30);
      const side = rate * ahead;
      const bump = (Math.sin(road * 1.7) + Math.sin(road * 4.3 + 1)) * 0.004 * Math.min(1, Math.abs(ahead) / 6);
      const soft = k.soft || 0.5;
      me.speed = ahead;
      me.wheel = wheel;
      return {
        pitch: spring(pitch, -pull * 0.0028 * soft + bump, dt),
        roll: k.lean ? spring(roll, -Math.atan(side / GRAVITY) * 0.85, dt, 60, 13) : spring(roll, side * 0.0042 * soft + bump * 0.6, dt),
        y: spring(lift, bump * 1.6, dt),
      };
    },
  };
  return me;
}
