import { createStreet } from './street.js';
import { createCityMap } from './citymap.js';
import { createVendors } from './vendors.js';
import {
  DAYS, QUESTIONS_PER_DAY, NEEDS, SHOPS, LOCALS, PASSERS, PEOPLE, ROLE_LABEL,
  makeWorld, newGame, useQuestion, visitShop, trustedShops, shopById, canBargain, findReview, isSmallTalk,
} from './game.js';
import { createBargain } from './shop.js';
import { createPlan } from './plan.js';
import { createNotebook } from './notebook.js';
import { createMic, createSpeaker } from './voice.js';
import { createSound } from './sound.js';
import { createSettings } from './settings.js';
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const STARTERS = {
  local: ['How are you?', 'Which laundry should I go to?', 'Where do you buy vegetables?', 'Which kirana shop is good?', 'Which place is bad?', 'When did you last go there yourself?', 'What is a fair price there?'],
  passer: ['How are you?', 'Which place do you recommend?', 'What rating do you give it?', 'Which place is bad?', 'Have you been there yourself?'],
  vendor: ['How are you?', 'What do you have today?', 'What is the price?', 'I will come daily. Any discount?'],
};

let game, world, log, results, talking, near, street, reviewed;
let busy = false;
const vendorLog = []; // talks with the player's own vendors. They are not part of the puzzle.
const personOf = (id) => PEOPLE[id] || vendors.person(id);

// All text goes in through textContent, so AI replies can never inject HTML.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
for (const node of document.querySelectorAll('[data-icon]')) node.prepend(icon(node.dataset.icon));
// "Talk to Kabir (E)" gets a drawn key.
function keyed(button, text) {
  const [, words, key] = text.match(/^(.*?)(?: \((\w+)\))?$/);
  button.replaceChildren(words, ...(key ? [el('kbd', { textContent: key })] : []));
}
const rupees = (n) => `${n < 0 ? '-' : ''}₹${Math.abs(n).toLocaleString('en-IN')}`;

async function callAI(body) {
  const response = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ seed: game?.seed ?? 0, ...body }),
    signal: AbortSignal.timeout(60_000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

function showCard(wide, ...children) {
  $('card').className = wide ? 'wide' : '';
  $('card').replaceChildren(...children);
  cityMap.shut();
  $('overlay').hidden = false;
  $('card').focus();
  street?.setPaused(true);
}
function hideCard() {
  $('overlay').hidden = true;
  street?.setPaused(!$('home').hidden);
}

function drawHud() {
  $('day').textContent = `${game.day} of ${DAYS}`;
  // The conductor punches one hole a day.
  $('punches').replaceChildren(...Array.from({ length: DAYS }, (_, i) => el('i', { className: i < game.day ? 'on' : '' })));
  $('money').textContent = rupees(game.money);
  $('questions').textContent = game.questions;
  $('saved').textContent = rupees(game.saved);
  $('trusted').textContent = `${trustedShops(game, world).length} of 3`;
  street.setTime(1 - game.questions / QUESTIONS_PER_DAY);

  notebook.draw(game, results, vendors.list);
}

function onNear(target) {
  near = target;
  const button = $('prompt');
  button.hidden = !target || Boolean(talking) || bargain.active;
  if (!target) return;
  if (target.type !== 'shop') {
    keyed(button, `Talk to ${personOf(target.id).name} (E)`);
    return;
  }
  const shop = shopById(target.id);
  const mine = game && trustedShops(game, world).some((s) => s.id === shop.id);
  keyed(button, mine ? `${shop.name} is already yours` : game?.visits[shop.id] >= 2 ? `${shop.name}: bad twice, try another`
    : game?.closed[shop.id] === game?.day ? `${shop.name}: come back tomorrow` : `Go into ${shop.name} (E)`);
}

function onRide(text) {
  $('ride').hidden = !text;
  if (text) keyed($('ride'), text);
}

function interact(target) {
  if (!target || busy || talking || bargain.active) return;
  $('hint').hidden = true;
  if (target.type !== 'shop') openChat(target.id);
  else if (canBargain(game, target.id)) bargain.open(target.id);
}

function addMessage(kind, text) {
  const node = el('p', { className: `msg ${kind}`, textContent: text });
  $('messages').append(node);
  $('messages').scrollTop = $('messages').scrollHeight;
  return node;
}

// The box shrinks when the price board or the ready-made lines appear. The newest line stays in view.
new ResizeObserver(() => { $('messages').scrollTop = $('messages').scrollHeight; }).observe($('messages'));

function openChat(id) {
  cityMap.shut();
  $('map-toggle').hidden = true;
  talking = id;
  street?.setPaused(true, true);
  $('prompt').hidden = true;
  const { name, job, vendor } = personOf(id);
  $('chat').dataset.paint = vendor ? 'vendor' : PASSERS[id] ? 'passer' : 'local';
  $('chat-name').textContent = name;
  $('chat-job').textContent = PASSERS[id] ? `${job}, passing by` : job;
  $('messages').replaceChildren();
  const past = (vendor ? vendorLog : log).filter((t) => t.local === id);
  if (!past.length) addMessage('note', vendor ? 'You added this vendor, so talking is free. Ask in Hindi or English.' : `${name} ${PASSERS[id] ? 'stops for you' : 'looks up'}. Ask in Hindi or English. Small talk is free.`);
  for (const t of past) {
    addMessage('me', t.q);
    addMessage('them', t.a);
  }
  $('chat').hidden = false;
  drawAsk();
  $('question').focus();
}

function closeChat() {
  if (busy) return;
  hushVoices();
  $('chat').hidden = true;
  $('map-toggle').hidden = false;
  talking = null;
  street?.setPaused(false);
  onNear(near);
  document.activeElement?.blur();
}

function drawAsk() {
  const vendor = !PEOPLE[talking];
  const none = game.questions < 1 && !vendor;
  $('question').disabled = $('mic').disabled = $('send').disabled = busy;
  $('question').placeholder = none ? 'No questions left today, only small talk' : 'Ask in Hindi or English…';
  $('starters').replaceChildren(...(busy ? [] : STARTERS[vendor ? 'vendor' : PASSERS[talking] ? 'passer' : 'local'].slice(0, none ? 1 : 9).map((text) => el('button', { type: 'button', textContent: text, onclick: () => ask(text) }))));
}

async function ask(text) {
  const question = text.trim();
  if (!question || busy || !talking) return;
  const local = talking;
  const { name, vendor } = personOf(local);
  const talks = vendor ? vendorLog : log;
  const free = Boolean(vendor) || isSmallTalk(question);
  if (!free && !useQuestion(game)) return void addMessage('note', 'No questions left today. Buy at a shop to end the day. Small talk is still free.');
  hushVoices();
  busy = true;
  $('question').value = '';
  addMessage('me', question);
  const waiting = addMessage('note', `${name} is thinking…`);
  drawAsk();
  drawHud();
  try {
    const answer = await callAI({
      ...(vendor ? { type: 'vendor', vendor } : { type: 'chat', local, visited: Object.keys(game.visits) }), question,
      log: talks.filter((t) => t.local === local).slice(-12),
    });
    waiting.remove();
    addMessage('them', answer.reply);
    if (answer.scripted && !$('messages').textContent.includes('AI is unreachable')) addMessage('note', 'AI is unreachable, so these replies are scripted.');
    talks.push({ local, q: question, a: answer.reply });
    street.setMood(local, answer.mood);
    speak(local, answer);
    if (answer.mood === 'nervous') addMessage('note', `${name} looks nervous.`);
    for (const [shop, up] of [[answer.recommends, true], [answer.warns, false]]) {
      const review = findReview(world, local, shop, up);
      if (!review || !notebook.add(local, review, results[shop])) continue;
      addMessage(up ? 'note good' : 'note bad', `Noted: ${shopById(shop).name} ${review.stars}/5. ${review.text}.`);
      sound.play('note');
    }
  } catch (error) {
    if (!free) game.questions++;
    waiting.textContent = `${error.message || 'No reply'}. Your question was not used up.`;
    $('question').value = question;
  }
  busy = false;
  drawAsk();
  drawHud();
  $('question').focus();
}

function visit(deal) {
  const id = deal.shop;
  const result = visitShop(game, world, id, deal);
  if (!result) return hideCard();
  $('map-toggle').hidden = false;
  results[id] = result;
  notebook.drawBoard(id, result);
  sound.play(result.good ? 'deal' : 'bad');
  street.setBadge(id, result.trusted ? 'star' : result.good ? 'up' : 'down');
  drawHud();
  const { unit } = NEEDS[result.shop.need];
  const title = result.trusted ? 'You are a regular now' : result.good ? 'This place is good' : 'That went badly';
  const cheap = !result.good && result.saved > 0 ? 'A low price does not help when the work is bad.' : '';
  showCard(false,
    el('h1', { className: result.good ? 'good' : 'bad', textContent: title }),
    el('p', { textContent: result.text }),
    el('p', {}, `Paid ${rupees(result.cost)} (${rupees(result.price)} per ${unit}), plus ₹80 for food and travel. `,
      result.saved ? el('b', { className: 'good', textContent: `Bargaining saved you ${rupees(result.saved)}. ` }) : 'You paid the first price he said. ', `${rupees(game.money)} left.`),
    cheap ? el('p', { textContent: cheap }) : '',
    result.good && !result.trusted ? el('p', { textContent: result.promised ? 'You promised to come daily. Keep your word and he will give you a regular price.' : 'Come back once more to become a regular.' }) : '',
    el('div', { className: 'actions' }, el('button', {
      textContent: game.over ? 'See the truth' : `Start Day ${game.day}`,
      onclick: game.over ? ending : () => { street.resetPlayer(); hideCard(); onNear(near); },
    })));
}

function leftShop(id, price) {
  $('map-toggle').hidden = false;
  street?.setPaused(false);
  drawHud();
  onNear(near);
  document.activeElement?.blur();
  toast(`Noted: ${shopById(id).name} said ${rupees(price)}. Use it to bargain elsewhere.`);
}

let toastTimer;
function toast(text) {
  $('hint').textContent = text;
  $('hint').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('hint').hidden = true; }, 5000);
}

function ending() {
  const won = game.over === 'win';
  const count = trustedShops(game, world).length;
  const titles = { win: 'This city feels like home', time: 'The week is over', broke: 'You ran out of money' };
  const review = el('div', {}, el('p', { textContent: log.length ? 'Reviewing your questions…' : 'You did not question anybody. Next time, ask before you walk in.' }));

  const head = el('tr', {}, el('th', { textContent: 'Local' }), ...Object.values(NEEDS).map((n) => el('th', {}, icon(n.icon), n.label)));
  const met = Object.keys(PASSERS).filter((id) => log.some((t) => t.local === id));
  const rows = Object.entries(LOCALS).map(([id, local]) => el('tr', {}, el('th', { textContent: local.name }),
    ...Object.keys(NEEDS).map((need) => {
      const claim = world.claims[id][need];
      const reason = { knows: 'Goes there every week.', guess: 'Has never been there.', commission: `Because ${local.tie}.` }[claim.role];
      return el('td', {}, el('b', { textContent: shopById(claim.shop).name }),
        el('span', { className: claim.role === 'knows' ? 'good' : 'bad', textContent: `${ROLE_LABEL[claim.role]}. ` }), reason);
    })));

  showCard(true,
    el('h1', { className: won ? 'good' : 'bad', textContent: titles[game.over] }),
    el('p', { textContent: `You found ${count} of 3 trusted places with ${rupees(game.money)} left after ${game.day} days.` }),
    el('p', { className: 'saved' }, 'Bargaining saved you ', el('b', { textContent: rupees(game.saved) }), game.saved ? '. In a real month, that adds up.' : '. Next time, never take the first price.'),
    el('h2', { textContent: 'Who really knew?' }),
    el('div', { className: 'table' }, el('table', {}, el('thead', {}, head), el('tbody', {}, ...rows))),
    met.length ? el('p', {}, el('b', { textContent: 'Passing by: ' }), met.map((id) => `${PASSERS[id].name} ${world.reviews[id][0].been ? 'had really been there' : 'only repeated what others say'}`).join(', '), '.') : '',
    el('h2', { textContent: 'Your questioning' }), review,
    el('div', { className: 'actions' },
      el('button', { textContent: 'Take it to your real city', onclick: () => plan.form(ending) }),
      el('button', { className: 'quiet', textContent: 'Play again in a new city', onclick: start })));

  if (!log.length) return;
  // Coming back from the plan shows the same review instead of asking the AI again.
  if (reviewed) return showReview(review, reviewed);
  const played = game;
  callAI({ type: 'debrief', log }).then((d) => {
    if (played === game) reviewed = d;
    showReview(review, d);
  }).catch(() => {
    review.replaceChildren(el('p', { textContent: 'The AI review is unavailable. Compare the table with your notebook to see who fooled you.' }));
  });
}

function showReview(box, d) {
  box.replaceChildren(
    d.best_question ? el('p', {}, el('b', { textContent: 'Sharpest question: ' }), `“${d.best_question}”`) : '',
    el('p', { textContent: d.why }),
    el('p', {}, el('b', { textContent: 'In real life: ' }), d.tip));
}

function start() {
  reviewed = null;
  game = newGame(Math.floor(Math.random() * 1e9));
  world = makeWorld(game.seed);
  log = [];
  results = {};
  talking = null;
  notebook.clear();
  for (const s of SHOPS) street.setBadge(s.id, null);
  for (const l of Object.keys(PEOPLE)) street.setMood(l, 'friendly');
  street.resetPlayer();
  sound.wake();
  $('hud').hidden = $('map-toggle').hidden = $('notebook').hidden = $('hint').hidden = $('gear').hidden = false;
  $('home').hidden = true;
  $('notebook').open = innerWidth > 760;
  drawHud();
  hideCard();
}

/* ---------- Voice, sound and settings ---------- */

const sound = createSound();
const settings = createSettings({
  $, el, onChange: applySetting, canRestart: () => Boolean(game),
  onOpen() { hushVoices(); cityMap.shut(); street?.setPaused(true); },
  onClose() { street?.setPaused(Boolean(talking) || bargain.active || !$('overlay').hidden || !$('home').hidden); },
  onRestart() {
    if (bargain.active) bargain.close();
    if (talking) closeChat();
    start();
  },
});
const vendors = createVendors({
  $, el,
  onChange(list) {
    street.setVendors(list);
    if (game) drawHud();
  },
});
const cityMap = createCityMap({
  $, el, vendors, getStreet: () => street, getResults: () => results,
  canOpen: () => Boolean(game) && !talking && !bargain.active && $('overlay').hidden,
  onAdded: () => sound.play('note'),
});
const notebook = createNotebook({ $, el, rupees, showBoard: (...args) => street.setNotes(...args) });

let speaking = null;
let warnedVoice = false;
const speaker = createSpeaker({
  getSpeed: () => Number(settings.values.voiceSpeed),
  onTalking(on) {
    sound.hush(on);
    if (speaking) street.say(speaking.id, on ? speaking.seconds : 0);
  },
  onNoVoice() {
    if (warnedVoice) return;
    warnedVoice = true;
    addMessage('note', 'No voice is available right now. The replies stay in writing.');
  },
});
// Reads a reply aloud if the player turned that on. Shopkeepers are known by their shop.
function speak(id, { reply, voice }) {
  if (!settings.values.aiVoice) return;
  const people = [...Object.keys(PEOPLE), ...SHOPS.map((s) => s.id)];
  const woman = Boolean(personOf(id)?.woman);
  speaking = { id, seconds: reply.length / 12 };
  speaker.speak({ reply, voice }, { who: id, woman, tone: ((people.indexOf(id) * 7) % 5) / 2 - 1 });
}
function hushVoices() {
  speaker.stop();
  mic.cancel();
}

const mic = createMic({
  getLanguage: () => settings.values.micLanguage,
  onText(text) {
    const box = $('question');
    box.value = `${box.value} ${text}`.trim().slice(0, box.maxLength);
    if (!box.disabled) box.focus();
  },
  onError: (text) => addMessage('note', text),
  onState(state) {
    $('mic').className = state;
    $('mic').setAttribute('aria-label', state === 'listening' ? 'Stop listening' : 'Speak instead of typing');
    $('question').placeholder = { listening: 'Listening… speak now', writing: 'Writing what you said…' }[state] || 'Type, or press the mic';
    if (state === 'listening') speaker.stop();
    sound.hush(state === 'listening');
  },
});
$('mic').addEventListener('click', () => mic.toggle());

function applySetting(key, value) {
  if (key === 'graphics') street.setQuality(value, true);
  else if (key === 'look') street.setLookSpeed(value / 100);
  else if (key === 'reviews') street.showNotes(value);
  else if (key === 'aiVoice') {
    if (!value) speaker.stop();
    else if (settings.isOpen) speaker.speak({ reply: 'Hello beta! I will read the replies to you.' }, { who: 'aunty', woman: true });
  } else if (['volume', 'city', 'action'].includes(key)) sound.set(key, value);
}
$('gear').addEventListener('click', () => settings.open());
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => sound.wake());
document.addEventListener('visibilitychange', () => (document.hidden ? sound.sleep() : sound.wake()));

const plan = createPlan({ el, callAI, showCard });
const bargain = createBargain({
  $, el, rupees, callAI, addMessage, speak, hushVoices, about: (id) => notebook.about(id), getGame: () => game, getWorld: () => world,
  setMood: (id, mood) => street.setMood(id, mood),
  onOpen() {
    cityMap.shut();
    $('map-toggle').hidden = $('prompt').hidden = $('hint').hidden = true;
    street?.setPaused(true, true);
  },
  onBuy: visit, onLeave: leftShop,
});

$('ask').addEventListener('submit', (e) => { e.preventDefault(); (bargain.active ? bargain.say : ask)($('question').value); });
$('chat-close').addEventListener('click', () => (bargain.active ? bargain.leave() : closeChat()));
$('prompt').addEventListener('click', () => interact(near));
$('ride').addEventListener('click', () => {
  street.toggleRide();
  $('ride').blur();
});
addEventListener('keydown', (e) => { 
  if (settings.isOpen || vendors.isOpen) return;
  if (e.key === 'Escape') bargain.active ? bargain.leave() : talking ? closeChat() : cityMap.isBig ? cityMap.back() : settings.open();
  if (e.key.toLowerCase() === 'm' && !e.repeat && !e.ctrlKey && e.target.tagName !== 'INPUT') cityMap.toggle();
});
setInterval(() => { if (game && !$('map-toggle').hidden) cityMap.draw(); }, 120);

/* ---------- Home screen ---------- */

// The stub is torn off the ticket, then the game starts.
function board() {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  $('home').classList.add('leaving');
  sound.wake();
  setTimeout(() => {
    start();
    $('home').classList.remove('leaving');
  }, calm ? 0 : 380);
}

function howToPlay() {
  const step = (name, fade, title, text) => el('li', {}, el('span', { className: 'tile', style: `--fade: var(--${fade})` }, icon(name)), el('b', { textContent: title }), el('span', { textContent: text }));
  const key = (k, what) => el('span', {}, el('kbd', { textContent: k }), ` ${what}`);
  showCard(true,
    el('h1', { textContent: 'How to play' }),
    el('ul', { className: 'steps' },
      step('ask', 'peacock', 'Ask around', `Talk to anybody, by typing or by mic, in Hindi or English. Some know, some repeat a rumour, some earn from sending you. You get ${QUESTIONS_PER_DAY} questions a day.`),
      step('look', 'river', 'Check what they say', 'Ratings go into your notebook and above the shops. Do not only count stars. Ask who really went there.'),
      step('tag', 'sunset', 'Bargain', 'Talk the price down in your own words. Every shopkeeper has a last price. Buying ends the day.'),
      step('back', 'leaf', 'Come back', 'Go to a good shop twice and it becomes your shop. Find three to win.'),
      step('other', 'sunset', 'Add your own vendor', 'Know a good street vendor? Open the map and put them in the city.')),
    el('h2', { textContent: 'Keys' }),
    el('p', { className: 'keys' }, key('WASD', 'move'), key('Shift', 'run'), key('Space', 'jump'), key('E', 'talk or enter'), key('F', 'ride'), key('M', 'map'), key('Esc', 'settings')),
    el('div', { className: 'actions' }, el('button', { textContent: 'Get off the bus', onclick() { hideCard(); board(); } }), el('button', { className: 'quiet', textContent: 'Back', onclick: hideCard })));
}

function ready() {
  if (!$('ticket').disabled) return;
  $('ticket').disabled = false;
  $('ticket-word').textContent = 'Get off the bus';
}
$('ticket').addEventListener('click', board);
$('home-how').addEventListener('click', howToPlay);
$('home-plan').addEventListener('click', () => plan.form(hideCard));
$('home-settings').addEventListener('click', () => settings.open());

try {
  // The signs in the street are painted with these typefaces, so they come first. A slow network does not hold the game back.
  await Promise.race([Promise.all(['40px Shrikhand', '700 40px "Hind Vadodara"', '700 40px Kalam', '400 40px Kalam'].map((font) => document.fonts.load(font, 'Naya ₹ નવું'))).catch(() => {}), new Promise((done) => setTimeout(done, 2500))]);
  street = createStreet($('street'), {
    onNear, onInteract: interact, onRide, onBump: (name, loud) => sound.play(name, loud),
    onLoad(done) {
      $('loaded').value = done;
      $('loading').hidden = done >= 1;
      document.querySelector('.track').style.setProperty('--done', done);
      if (done >= 1) ready();
    },
  });
  settings.apply();
  street.setVendors(vendors.list.filter((v) => vendors.fits(v)));
  vendors.settle(() => street.freeCells());
  let before = performance.now();
  (function listen(now) {
    requestAnimationFrame(listen);
    if (now) sound.update(Math.min(0.1, (now - before) / 1000), street.getScene());
    before = now || before;
  })();
  street?.setPaused(true);
  setTimeout(ready, 12_000); // the simple city is enough to start with
} catch (error) {
  console.error(error);
  $('home').hidden = true;
  $('overlay').hidden = false;
  $('card').replaceChildren(el('h1', { textContent: '3D is not available' }), el('p', { textContent: 'This game needs WebGL. Try a recent version of Chrome, Edge or Firefox with hardware acceleration on.' }));
}
