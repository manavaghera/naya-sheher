// Every sound is made in code, so there is nothing to download and nobody to credit.
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function createSound() {
  let c = null;
  let master, city, action, screen, room, white, brown;
  let hum, water, crickets, passing, engine;
  const level = { volume: 0.8, city: 0.6, action: 0.7 };
  let quiet = 1;
  const LOUD = 3; // brings the soft sounds below to a comfortable level
  let step = null;
  let nextEvent = 3;

  const gain = (value, to) => { const g = c.createGain(); g.gain.value = value; g.connect(to); return g; };
  const filter = (type, frequency, q, to) => { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = q; f.connect(to); return f; };
  const pan = (value, to) => { const p = c.createStereoPanner(); p.pan.value = clamp(value, -1, 1); p.connect(to); return p; };
  const slide = (param, value, time = 0.12) => param.setTargetAtTime(value, c.currentTime, time);

  function noise(seconds, soft) {
    const buffer = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const v = Math.random() * 2 - 1;
      last = (last + 0.02 * v) / 1.02;
      data[i] = soft ? last * 3.5 : v;
    }
    return buffer;
  }
  function loop(buffer, to) {
    const s = c.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    s.connect(to);
    s.start(0, Math.random() * buffer.duration);
    return s;
  }
  function wave(type, frequency, to) {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = frequency;
    o.connect(to);
    o.start();
    return o;
  }

  function build() {
    c = new AudioContext();
    const limit = c.createDynamicsCompressor();
    limit.threshold.value = -12;
    limit.connect(c.destination);
    master = gain(level.volume * LOUD, limit);
    city = gain(level.city, master);
    action = gain(level.action, master);
    screen = gain(0.5, master);
    white = noise(2, false);
    brown = noise(4, true);
    // A short echo makes birds and horns sound far away.
    const echo = c.createConvolver();
    const tail = c.createBuffer(2, c.sampleRate * 1.3, c.sampleRate);
    for (const side of [0, 1]) {
      const data = tail.getChannelData(side);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3.2;
    }
    echo.buffer = tail;
    echo.connect(gain(0.35, city));
    room = gain(1, city);
    room.connect(echo);

    // Always there: a low city hum, crickets at night.
    hum = gain(0.1, city);
    loop(brown, filter('lowpass', 260, 0.4, hum));
    // Small waves at the edge of the lake.
    water = gain(0, city);
    const lap = gain(0.5, water);
    loop(white, filter('bandpass', 520, 0.7, lap));
    wave('sine', 0.43, gain(0.32, lap.gain));
    wave('sine', 0.27, gain(0.2, lap.gain));
    crickets = gain(0, city);
    const chirp = gain(0.5, crickets);
    wave('sine', 4300, chirp);
    wave('square', 17, gain(0.5, chirp.gain));

    // The nearest car or auto on the road.
    const side = pan(0, action);
    const near = gain(0, side);
    const tone = filter('lowpass', 420, 0.8, near);
    const beat = gain(1, tone);
    passing = { side, near, motor: wave('sawtooth', 62, beat), beat, putt: gain(0, beat.gain), tyres: gain(0.25, near) };
    wave('square', 13, passing.putt);
    loop(white, filter('bandpass', 700, 0.5, passing.tyres));

    // The vehicle being driven.
    const out = gain(0, action);
    const body = filter('lowpass', 500, 1.1, out);
    const pulse = gain(1, body);
    engine = { out, body, a: wave('sawtooth', 50, pulse), b: wave('square', 25, gain(0.4, pulse)), depth: gain(0, pulse.gain), wind: gain(0, action) };
    engine.rate = wave('sine', 12, engine.depth);
    loop(white, filter('bandpass', 520, 0.4, engine.wind));
  }

  // One note with a soft start and end. bend is where the pitch goes.
  function note(to, { type = 'sine', from, bend = from, at = 0, time, loud, rise = 0.01 }) {
    const t = c.currentTime + at;
    const g = c.createGain();
    g.connect(to);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(loud, t + rise);
    g.gain.exponentialRampToValueAtTime(0.0008, t + time);
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(bend, t + time * 0.8);
    o.connect(g);
    o.start(t);
    o.stop(t + time + 0.05);
  }
  function puff(to, { frequency, q = 0.8, at = 0, time, loud, type = 'bandpass' }) {
    const t = c.currentTime + at;
    const g = c.createGain();
    g.connect(to);
    g.gain.setValueAtTime(loud, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + time);
    const s = c.createBufferSource();
    s.buffer = white;
    s.connect(filter(type, frequency, q, g));
    s.start(t, Math.random() * 1.5, time + 0.05);
  }

  const spot = () => pan(rnd(-0.8, 0.8), room);
  const EVENTS = {
    sparrow() {
      const to = spot();
      const n = Math.floor(rnd(3, 8));
      for (let i = 0; i < n; i++) { const f = rnd(3600, 4800); note(to, { from: f, bend: f * rnd(0.7, 1.25), at: i * rnd(0.11, 0.17), time: rnd(0.05, 0.09), loud: 0.07 }); }
    },
    // The koel: the same rising call, a little higher each time.
    koel() {
      const to = spot();
      for (let i = 0; i < 4; i++) {
        const f = 780 + i * 45;
        note(to, { from: f, bend: f * 1.05, at: i * 0.95, time: 0.2, loud: 0.05, rise: 0.05 });
        note(to, { from: f * 1.1, bend: f * 1.65, at: i * 0.95 + 0.17, time: 0.5, loud: 0.085, rise: 0.08 });
      }
    },
    crow() {
      const to = filter('bandpass', 1300, 1.4, spot());
      for (let i = 0; i < 3; i++) {
        note(to, { type: 'sawtooth', from: 540, bend: 430, at: i * 0.48, time: 0.3, loud: 0.13, rise: 0.03 });
        puff(to, { frequency: 1500, at: i * 0.48, time: 0.26, loud: 0.1 });
      }
    },
    cycleBell() {
      const to = spot();
      for (const at of [0, 0.13, 0.62, 0.75]) for (const f of [2350, 3720]) note(to, { from: f, at, time: 0.5, loud: 0.03, rise: 0.003 });
    },
    horn() {
      const to = filter('lowpass', 1500, 0.7, spot());
      for (const at of rnd(0, 1) < 0.5 ? [0, 0.26] : [0]) for (const f of [415, 523]) note(to, { type: 'square', from: f, at, time: 0.21, loud: 0.028 });
    },
    templeBell() {
      const to = spot();
      for (const at of [0, 1.5]) for (const [k, loud] of [[1, 0.07], [2.01, 0.035], [2.74, 0.028], [4.1, 0.012]]) note(to, { from: 560 * k, at, time: 3.4 / k ** 0.6, loud, rise: 0.004 });
    },
    cooker() {
      const to = spot();
      note(to, { from: 2500, bend: 2850, time: 1.3, loud: 0.022, rise: 0.35 });
      puff(to, { frequency: 3200, q: 1.5, time: 1.3, loud: 0.035 });
    },
    glasses() {
      const to = spot();
      for (let i = 0; i < 3; i++) note(to, { from: rnd(2900, 3900), at: i * rnd(0.09, 0.2), time: 0.22, loud: 0.03, rise: 0.002 });
    },
  };
  const DAY = ['sparrow', 'sparrow', 'sparrow', 'koel', 'koel', 'crow', 'cycleBell', 'horn', 'horn', 'templeBell', 'cooker', 'glasses'];
  const NIGHT = ['horn', 'cycleBell', 'templeBell', 'cooker', 'glasses'];

  function footstep(running) {
    const loud = (running ? 0.3 : 0.17) * rnd(0.8, 1.1);
    puff(action, { frequency: rnd(1100, 1600), q: 0.9, time: 0.055, loud });
    puff(action, { frequency: 260, type: 'lowpass', time: 0.09, loud: loud * 1.3 });
  }

  const MOTOR = {
    scooter: { idle: 58, top: 150, bright: 900, depth: 0.45, beat: 14, loud: 0.07 },
    auto: { idle: 44, top: 96, bright: 620, depth: 0.85, beat: 11, loud: 0.11 },
    convertible: { idle: 38, top: 118, bright: 480, depth: 0.12, beat: 9, loud: 0.095 },
  };

  return {
    // Browsers only allow sound after the first click or key.
    wake() {
      if (!window.AudioContext) return;
      if (!c) build();
      if (c.state === 'suspended' && !document.hidden) c.resume();
    },
    sleep() { c?.suspend(); },
    set(name, value) {
      level[name] = value / 100;
      if (!c) return;
      slide({ volume: master, city, action }[name].gain, level[name] * ({ city: quiet, volume: LOUD }[name] ?? 1));
    },
    // The street gets quieter while somebody speaks.
    hush(on) {
      quiet = on ? 0.3 : 1;
      if (c) slide(city.gain, level.city * quiet, 0.2);
    },
    play(name, loud = 1) {
      if (!c) return;
      if (name === 'kick') { note(action, { from: 190, bend: 85, time: 0.12, loud: 0.35 * loud, rise: 0.003 }); puff(action, { frequency: 900, time: 0.05, loud: 0.3 * loud }); }
      if (name === 'land') { puff(action, { frequency: 190, type: 'lowpass', time: 0.14, loud: 0.6 * loud }); puff(action, { frequency: 1200, time: 0.05, loud: 0.2 * loud }); }
      if (name === 'crash') { puff(action, { frequency: 240, type: 'lowpass', time: 0.3, loud: 0.9 * loud }); puff(action, { frequency: 2300, q: 1.4, at: 0.01, time: 0.22, loud: 0.28 * loud }); }
      if (name === 'horn') EVENTS.horn();
      if (name === 'deal') [660, 880, 1320].forEach((f, i) => note(screen, { type: 'triangle', from: f, at: i * 0.08, time: 0.35, loud: 0.2, rise: 0.004 }));
      if (name === 'bad') [330, 247].forEach((f, i) => note(screen, { type: 'triangle', from: f, at: i * 0.16, time: 0.4, loud: 0.2 }));
      if (name === 'note') for (const at of [0, 0.07, 0.15]) puff(screen, { frequency: rnd(2600, 3600), q: 1.2, at, time: 0.06, loud: 0.16 });
    },
    // Called on every frame with what the player is doing.
    update(dt, s) {
      if (!c || c.state !== 'running') return;
      slide(water.gain, clamp(1 - s.water / 16, 0, 1) ** 1.6 * 0.12, 0.4);
      slide(crickets.gain, s.night > 0.75 ? 0.012 : 0, 1);

      const half = Math.floor(s.stride * 2);
      if (step !== null && half !== step && s.speed > 1 && !s.ride && !s.paused) footstep(s.speed > 5);
      step = half;

      const kind = MOTOR[s.ride];
      slide(engine.out.gain, kind ? kind.loud * (s.paused ? 0.35 : 0.65 + Math.min(0.5, Math.abs(s.speed) / 24)) : 0, 0.15);
      slide(engine.wind.gain, kind ? Math.min(0.12, Math.abs(s.speed) * 0.006) : 0, 0.2);
      if (kind) {
        // Two gears: the pitch climbs, drops back and climbs again.
        const share = clamp(Math.abs(s.speed) / 19, 0, 1);
        const gear = share < 0.45 ? share / 0.45 : 0.45 + (share - 0.45) * 1.1;
        slide(engine.a.frequency, kind.idle + (kind.top - kind.idle) * gear);
        slide(engine.b.frequency, (kind.idle + (kind.top - kind.idle) * gear) / 2);
        slide(engine.body.frequency, kind.bright * (0.6 + gear * 0.8));
        slide(engine.rate.frequency, kind.beat * (1 + gear * 1.3));
        slide(engine.depth.gain, kind.depth * (1 - gear * 0.55));
      }

      let best = null;
      for (const t of s.traffic) {
        const distance = Math.hypot(t.x - s.x, t.z - s.z);
        if (!best || distance < best.distance) best = { ...t, distance };
      }
      const loud = best ? clamp(1 - best.distance / 24, 0, 1) ** 2 : 0;
      slide(passing.near.gain, loud * 0.2);
      if (best && loud) {
        const angle = Math.atan2(best.x - s.x, best.z - s.z) - s.yaw;
        slide(passing.side.pan, -Math.sin(angle) * 0.8);
        slide(passing.putt.gain, best.auto ? 0.8 : 0.08);
        // Coming closer sounds a little higher, driving away a little lower.
        const coming = Math.sign((s.x - best.x) * best.vx + (s.z - best.z) * best.vz);
        slide(passing.motor.frequency, (best.auto ? 54 : 66) * (1 + coming * 0.05), 0.25);
      }

      nextEvent -= dt;
      if (nextEvent < 0) {
        nextEvent = rnd(5, 12);
        const list = s.night > 0.75 ? NIGHT : DAY;
        EVENTS[list[Math.floor(Math.random() * list.length)]]();
      }
    },
  };
}
