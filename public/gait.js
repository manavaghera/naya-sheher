// How a person walks and runs, as plain numbers. Based on measured human steps: heel first, roll over the foot, push off with the toes.
// 1.69 units are one metre. A phase of 0 is the moment the left heel lands.
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const ANKLE = 0.123; // height of the ankle over the sole
const HEEL = -0.1; // heel and ball of the foot, seen from the ankle
const BALL = 0.216;
const TOE = 0.36;

// Steps get longer and quicker with speed. Above a brisk walk people start to run and both feet leave the ground.
export function gait(speed) {
  const run = smooth(3.8, 5.4, speed);
  const rate = mix(0.55 + 0.17 * speed, 1.25 + 0.024 * speed, run);
  const plant = mix(0.66 - 0.025 * speed, 0.42 - 0.014 * speed, run);
  return { run, rate, plant, travel: (speed * plant) / rate };
}

// The foot on the ground. It turns around the heel, then around the ball, and the ground under it moves back exactly as fast as the body goes forward.
function stance(t, { run, travel }, power) {
  const land = mix(-0.34, -0.08, run) * power;
  const push = mix(0.92, 1.05, run) * power;
  const lift = mix(0.56, 0.42, run);
  const tilt = t < 0.16 ? land * (1 - smooth(0, 0.16, t)) : t > lift ? push * ((t - lift) / (1 - lift)) ** 2 : 0;
  const pivot = tilt < 0 ? HEEL : BALL;
  const spot = travel * (0.45 - t);
  return { z: spot + pivot + ANKLE * Math.sin(tilt) - pivot * Math.cos(tilt), y: ANKLE * Math.cos(tilt) + pivot * Math.sin(tilt), tilt };
}

const curve = (a, b, va, vb, t) => (1 + 2 * t) * (1 - t) ** 2 * a + t * (1 - t) ** 2 * va + t * t * (3 - 2 * t) * b + t * t * (t - 1) * vb;

// Where the ankle is, seen from the hip, and how the foot is tilted. A positive tilt has the heel up.
export function footAt(phase, speed) {
  const g = gait(speed);
  const power = Math.min(1, speed / 2.1);
  const p = phase - Math.floor(phase);
  if (p < g.plant) return { ...stance(p / g.plant, g, power), toes: 0, planted: true };
  const t = (p - g.plant) / (1 - g.plant);
  const [last, before, first, next] = [1, 0.98, 0, 0.02].map((s) => stance(s, g, power));
  const pace = (1 - g.plant) / g.plant / 0.02;
  const z = curve(last.z, first.z, (last.z - before.z) * pace, (next.z - first.z) * pace, t);
  const tilt = curve(last.tilt, first.tilt, (last.tilt - before.tilt) * pace * 0.3, 0, t);
  const high = mix(0.03 + 0.02 * speed, 0.42 + 0.03 * speed, g.run) * power;
  let y = curve(last.y, first.y, (last.y - before.y) * pace * 0.5, (next.y - first.y) * pace, t) + high * Math.sin(Math.PI * t ** mix(1, 0.75, g.run)) ** 1.5;
  // Toes and heel never touch the ground on the way forward.
  const lowest = ANKLE * Math.cos(tilt) + Math.max(HEEL * Math.sin(tilt), mix(BALL, TOE, smooth(0, 0.4, t)) * Math.sin(tilt));
  y = Math.max(y, lowest + 0.035 * power * Math.sin(Math.PI * t));
  return { z, y, tilt, toes: tilt * smooth(0, 0.4, t), planted: false };
}

// How the hips move: up and down, over the standing leg, and turning with the step.
export function hipsAt(phase, speed) {
  const { run, plant } = gait(speed);
  const power = Math.min(1, speed / 2.1);
  const turn = phase * Math.PI * 2;
  const walkDip = -0.05 - 0.03 * Math.cos(2 * (turn - Math.PI * (plant - 0.5)));
  const runDip = -0.13 - 0.075 * Math.cos(2 * (turn - Math.PI * plant));
  return {
    y: mix(walkDip, runDip, run) * power,
    x: mix(0.04, 0.015, run) * Math.sin(turn + 0.2) * power, // left is positive
    roll: mix(0.065, 0.05, run) * Math.sin(turn + 0.35) * power,
    yaw: -mix(0.09, 0.13, run) * Math.cos(turn) * power,
  };
}
