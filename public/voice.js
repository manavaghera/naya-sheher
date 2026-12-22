// Voice in (the mic button) and voice out (characters read their lines aloud).
import { castOf, spellNumbers } from './cast.js';

const MAX_TIME = 15_000; // one recording
const QUIET_END = 1500; // silence that ends it
const QUIET_START = 6000; // nobody spoke at all

// onText gets the words. onState gets 'idle', 'listening' or 'writing'.
export function createMic({ getLanguage, onText, onError, onState }) {
  let session = null;
  const kind = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) => window.MediaRecorder?.isTypeSupported(t));

  async function start() {
    if (!kind || !navigator.mediaDevices) return onError('This browser cannot record. Please type instead.');
    const mine = (session = { cancelled: false });
    onState('listening');
    try {
      mine.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (error) {
      if (session === mine) { session = null; onState('idle'); }
      return onError(error.name === 'NotAllowedError' ? 'The mic is blocked. Allow it in the address bar, then try again.' : 'No mic found. Please type instead.');
    }
    if (mine.cancelled) return mine.stream.getTracks().forEach((t) => t.stop());

    const recorder = (mine.recorder = new MediaRecorder(mine.stream, { mimeType: kind }));
    const parts = [];
    recorder.ondataavailable = (e) => parts.push(e.data);
    const context = new AudioContext();
    const meter = context.createAnalyser();
    meter.fftSize = 1024;
    context.createMediaStreamSource(mine.stream).connect(meter);
    const wave = new Float32Array(meter.fftSize);
    const began = performance.now();
    let floor = 0.01;
    let lastVoice = 0;
    let voiced = 0;
    const watch = setInterval(() => {
      meter.getFloatTimeDomainData(wave);
      const level = Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length);
      const now = performance.now();
      // The room's own noise sets the bar, so a fan does not count as speech.
      if (level < floor * 2) floor += (Math.max(level, 0.003) - floor) * 0.05;
      if (level > Math.max(0.012, floor * 2.5)) {
        voiced++;
        lastVoice = now;
      }
      if (now - began > MAX_TIME || (voiced > 3 ? now - lastVoice > QUIET_END : now - began > QUIET_START)) stop();
    }, 50);

    recorder.onstop = async () => {
      clearInterval(watch);
      context.close();
      mine.stream.getTracks().forEach((t) => t.stop());
      if (mine.cancelled) return;
      if (voiced <= 3) {
        session = null;
        onState('idle');
        return onError('I did not hear anything. Try again closer to the mic.');
      }
      onState('writing');
      try {
        const response = await fetch(`/api/voice?lang=${getLanguage()}`, {
          method: 'POST', headers: { 'content-type': kind.split(';')[0] }, body: new Blob(parts, { type: kind }), signal: AbortSignal.timeout(40_000),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        if (!mine.cancelled) onText(data.text);
      } catch (error) {
        if (!mine.cancelled) onError(`${error.message || 'The mic did not work'}.`);
      }
      if (session === mine) { session = null; onState('idle'); }
    };
    recorder.start();
  }

  function stop() {
    if (session?.recorder?.state === 'recording') session.recorder.stop();
  }
  return {
    toggle: () => (session ? stop() : start()),
    cancel() {
      if (!session) return;
      session.cancelled = true;
      stop();
      session = null;
      onState('idle');
    },
  };
}

const WOMEN = /female|heera|kalpana|swara|neerja|zira|hazel|susan|aria|jenny|samantha|veena|lekha|ananya|aashi|kavya|google हिन्दी|google us english/i;
const MEN = /\bmale|ravi|hemant|madhur|prabhat|david|mark|george|rishi|guy|aarav|kunal|rehaan/i;

const LETTERS = Object.fromEntries('क k,ख kh,ग g,घ gh,ङ n,च ch,छ chh,ज j,झ jh,ञ n,ट t,ठ th,ड d,ढ dh,ण n,त t,थ th,द d,ध dh,न n,प p,फ ph,ब b,भ bh,म m,य y,र r,ल l,ळ l,व v,श sh,ष sh,स s,ह h,क़ q,ख़ kh,ग़ g,ज़ z,ड़ r,ढ़ rh,फ़ f'.split(',').map((p) => p.normalize('NFD').split(' ')));
const VOWELS = Object.fromEntries('अ a,आ aa,इ i,ई ee,उ u,ऊ oo,ऋ ri,ए e,ऐ ai,ओ o,औ au,ऑ o,ऍ e,ा aa,ि i,ी ee,ु u,ू oo,ृ ri,े e,ै ai,ो o,ौ au,ॉ o,ॅ e,् -'.split(',').map((p) => p.split(' ')));
const SPOKEN = { men: 'mein', naheen: 'nahin', yah: 'ye', vah: 'vo', ki: 'kee' };
// Hindi script written in English letters, so a voice that cannot read Hindi script can still say it.
export function toLatin(text) {
  return text.normalize('NFD').replace(/[\u0966-\u096f]/g, (d) => d.charCodeAt(0) - 0x0966).replace(/[।॥]/g, '.').replace(/[\u0900-\u0963\u0970-\u097f]+/g, (word) => {
    const parts = [];
    for (let i = 0; i < word.length; i++) {
      const dotted = LETTERS[word.slice(i, i + 2)];
      const consonant = dotted || LETTERS[word[i]];
      if (consonant) {
        if (dotted) i++;
        parts.push({ c: consonant, v: null, n: '' });
      } else if (VOWELS[word[i]]) {
        const v = VOWELS[word[i]].replace('-', '');
        if (parts.length && parts.at(-1).v === null && /[\u093e-\u094d]/.test(word[i])) parts.at(-1).v = v;
        else parts.push({ c: '', v, n: '' });
      } else if (/[ंँ]/.test(word[i]) && parts.length) parts.at(-1).n = 'n';
    }
    // The silent a: dropped at the end of a word, and in the middle between two spoken vowels.
    for (let i = parts.length - 1; i >= 0; i--) {
      if (parts[i].v !== null) continue;
      const silent = i && !parts[i].n && (i === parts.length - 1 || (parts[i - 1].v !== '' && parts[i + 1].v !== '' && parts[i + 1].c));
      parts[i].v = silent ? '' : 'a';
    }
    const out = parts.map((p) => p.c + p.v + p.n).join('').replace(/(.{2})aa$/, '$1a');
    return SPOKEN[out] || out;
  });
}

// Plays sound while it is still arriving, so people answer at once. Browsers that cannot do that wait for all of it.
async function sourceOf(response) {
  if (!window.MediaSource?.isTypeSupported('audio/mpeg')) return URL.createObjectURL(await response.blob());
  const media = new MediaSource();
  media.addEventListener('sourceopen', async () => {
    try {
      const buffer = media.addSourceBuffer('audio/mpeg');
      const reader = response.body.getReader();
      for (let part = await reader.read(); !part.done; part = await reader.read()) {
        buffer.appendBuffer(part.value);
        await new Promise((done) => buffer.addEventListener('updateend', done, { once: true }));
      }
      media.endOfStream();
    } catch {
      // Stopped halfway: whatever arrived is played.
      if (media.readyState === 'open') media.endOfStream();
    }
  }, { once: true });
  return URL.createObjectURL(media);
}

// Deepgram reads the lines. If the server has no key or does not answer, the voices of the browser take over.
export function createSpeaker({ getSpeed, onTalking, onNoVoice }) {
  const synth = window.speechSynthesis;
  const chosen = new Map();
  const player = new Audio();
  let current = null;
  let online = true; // false once the server says it has no voice
  synth?.getVoices(); // starts loading the list

  // One voice for a person, whatever language they speak. A Hindi voice can read English too, so it comes first.
  function voiceFor(who, woman) {
    const list = synth?.getVoices() || [];
    const known = list.find((v) => v.voiceURI === chosen.get(who));
    if (known) return known;
    const score = (v) => ((woman ? WOMEN : MEN).test(v.name) ? 5 : 0) + (/^hi/i.test(v.lang) ? 4 : /^en[-_]in/i.test(v.lang) ? 3 : 0) + (/natural|online|google/i.test(v.name) ? 1 : 0);
    const [best] = list.filter((v) => /^(hi|en)/i.test(v.lang)).sort((a, b) => score(b) - score(a));
    if (best) chosen.set(who, best.voiceURI);
    return best || null;
  }

  function clean(text, hindi, script) {
    const rupees = script ? 'रुपये' : hindi ? 'rupaye' : 'rupees';
    return text.replace(/\p{Extended_Pictographic}/gu, '').replace(/₹\s?(\d+)/g, `$1 ${rupees}`)
      .replace(/(\d)\s?\/\s?5\b/g, script ? '5 में से $1' : hindi ? '5 mein se $1' : '$1 out of 5').replace(/\brs\.?\s?(\d+)/gi, `$1 ${rupees}`);
  }

  function stop() {
    current = null;
    synth?.cancel();
    player.pause();
    onTalking(false);
  }
  const isScript = (t) => /[\u0900-\u097f]/.test(t);

  // Returns false if Deepgram did not deliver.
  async function playOnline({ reply, voice: script = '' }, { who, woman }, mine) {
    const { voice, pitch } = castOf(who, woman);
    const line = script || reply;
    const text = isScript(line) ? clean(line, true, true) : spellNumbers(clean(line, false, false));
    let sound;
    for (let attempt = 0; attempt < 2 && !sound; attempt++) {
      try {
        const response = await fetch('/api/speak', {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, voice, speed: String(getSpeed()) }), signal: AbortSignal.timeout(20_000),
        });
        if (response.status === 503) online = false;
        if (response.ok) sound = await sourceOf(response);
        else if (response.status < 502) break;
      } catch { /* the network: one more try */ }
      if (current !== mine) return true; // the player went on
    }
    if (current !== mine) return true;
    if (!sound) return false;
    const url = sound;
    player.src = url;
    // Two people with the same voice still sound different.
    player.preservesPitch = false;
    player.playbackRate = player.defaultPlaybackRate = pitch;
    const over = () => {
      URL.revokeObjectURL(url);
      if (current === mine) { current = null; onTalking(false); }
    };
    player.onended = player.onerror = over;
    try {
      await player.play();
    } catch {
      if (current !== mine) return true;
      URL.revokeObjectURL(url);
      return false;
    }
    if (current === mine) onTalking(true);
    return true;
  }

  function playInBrowser({ reply, voice: script = '' }, { who, woman, tone }) {
    const voice = voiceFor(who, woman);
    if (!voice) return onNoVoice();
    const reads = /^hi/i.test(voice.lang);
    const line = reads && script ? script : reads || !isScript(reply) ? reply : toLatin(reply);
    stop();
    const words = (current = new SpeechSynthesisUtterance(clean(line, Boolean(script) || isScript(reply), isScript(line))));
    words.voice = voice;
    words.lang = voice.lang;
    words.rate = getSpeed();
    // Each person sounds a little different, and the same in every language.
    const borrowed = !(woman ? WOMEN : MEN).test(voice.name);
    words.pitch = 1 + tone * 0.12 + (borrowed ? (woman ? 0.35 : -0.3) : 0);
    words.onstart = () => { if (current === words) onTalking(true); };
    words.onend = words.onerror = () => { if (current === words) { current = null; onTalking(false); } };
    synth.speak(words);
  }

  return {
    stop,
    // reply is the line on screen. voice is the same line in Hindi script, if the reply is Hindi in English letters.
    async speak(line, { who = '', woman = false, tone = 0 } = {}) {
      stop();
      const person = { who, woman, tone };
      const mine = (current = {});
      if (online && (await playOnline(line, person, mine))) return;
      if (current === mine) playInBrowser(line, person);
    },
  };
}
