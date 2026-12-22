import { createStreet, MAP } from './street.js';
import {
  DAYS, QUESTIONS_PER_DAY, START_MONEY, NEEDS, SHOPS, LOCALS, ROLE_LABEL,
  makeWorld, newGame, useQuestion, visitShop, trustedShops, shopById,
} from './game.js';

const $ = (id) => document.getElementById(id);
const STARTERS = ['Which barber should I go to?', 'Where do you buy vegetables?', 'Which kirana shop is good?', 'When did you last go there yourself?'];

let game, world, log, pins, results, talking, near, street;
let busy = false;

// All text goes in through textContent, so AI replies can never inject HTML.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
const rupees = (n) => `${n < 0 ? '-' : ''}₹${Math.abs(n).toLocaleString('en-IN')}`;

async function callAI(body) {
  const response = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ seed: game.seed, ...body }),
    signal: AbortSignal.timeout(60_000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

function showCard(wide, ...children) {
  $('card').className = wide ? 'wide' : '';
  $('card').replaceChildren(...children);
  $('map-toggle').classList.remove('big');
  $('overlay').hidden = false;
  $('card').focus();
  street.setPaused(true);
}
function hideCard() {
  $('overlay').hidden = true;
  street.setPaused(false);
}

function drawHud() {
  $('day').textContent = `${game.day} / ${DAYS}`;
  $('money').textContent = rupees(game.money);
  $('questions').textContent = `${game.questions} left`;
  $('trusted').textContent = `${trustedShops(game, world).length} / 3`;
  street.setTime(1 - game.questions / QUESTIONS_PER_DAY);

  $('notes').replaceChildren(...Object.entries(NEEDS).flatMap(([need, info]) => {
    const rows = SHOPS.filter((s) => s.need === need && (pins[s.id]?.size || results[s.id])).map((s) => {
      const who = [...(pins[s.id] || [])].map((l) => LOCALS[l].name).join(', ');
      const r = results[s.id];
      const row = el('li', {}, el('b', { textContent: s.name }));
      if (who) row.append(el('div', { textContent: `Recommended by ${who}` }));
      if (r) row.append(el('div', { className: r.good ? 'good' : 'bad', textContent: r.trusted ? '★ Trusted' : r.good ? '✓ Good. Visit once more to become a regular' : '✗ Bad experience' }));
      return row;
    });
    return [el('h3', { textContent: `${info.icon} ${info.label}` }), rows.length ? el('ul', {}, ...rows) : el('p', { textContent: 'No leads yet' })];
  }));
}

const MAP_COLOR = { barber: '#1583a8', kirana: '#c9651f', sabzi: '#1f8a58' };
const PLACE_NAME = { pg: 'Your PG', park: 'Gandhi Park', office: 'Tech Office', station: 'Station', garden: 'Flower Garden', lake: 'Sursagar Lake' };

function drawMap() {
  const canvas = $('map');
  const c = canvas.getContext('2d');
  const big = $('map-toggle').classList.contains('big');
  const X = (x) => ((x + 52) / 104) * canvas.width;
  const Y = (z) => ((z + 35) / 92) * canvas.height;
  const text = (value, x, y, color, size) => {
    c.fillStyle = color;
    c.font = `700 ${size}px system-ui, sans-serif`;
    c.fillText(value, x, y, 110);
  };
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#2b1b4d';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = '#ffd9a0';
  c.fillRect(0, Y(40), canvas.width, canvas.height);
  c.fillStyle = '#22b8d8';
  c.fillRect(0, Y(54), canvas.width, canvas.height);
  c.fillStyle = '#6a5a94';
  for (const z of MAP.roadsZ) c.fillRect(0, Y(z) - 20, canvas.width, 40);
  for (const x of MAP.roadsX) c.fillRect(X(x) - 13, 0, 26, Y(37));

  for (const { kind, x, z } of MAP.places) {
    c.fillStyle = kind === 'lake' ? '#6bb8d9' : kind === 'park' || kind === 'garden' ? '#9cc46f' : '#c9a79a';
    c.fillRect(X(x) - 58, Y(z) - 38, 116, 62);
    if (big) text(PLACE_NAME[kind], X(x), Y(z) - 12, '#2a1a12', 16);
  }
  for (const { shop, x, z } of MAP.shops) {
    c.fillStyle = MAP_COLOR[shop.need];
    c.fillRect(X(x) - 58, Y(z) - 38, 116, 62);
    text(NEEDS[shop.need].icon, X(x), Y(z) - (big ? 18 : 6), '#fff', big ? 24 : 46);
    if (big) text(shop.name, X(x), Y(z) + 10, '#fff', 15);
    const r = results[shop.id];
    if (r) text(r.trusted ? '⭐' : r.good ? '👍' : '👎', X(x) + 48, Y(z) - 34, '#000', big ? 28 : 48);
  }
  for (const [id, [x, z]] of Object.entries(MAP.locals)) {
    c.fillStyle = '#ffd23f';
    c.beginPath();
    c.arc(X(x), Y(z), big ? 9 : 15, 0, 7);
    c.fill();
    if (big) text(LOCALS[id].name, X(x), Y(z) + 20, '#ffe9a8', 15);
  }
  c.fillStyle = '#22e6ff';
  for (const [x, z] of street.getVehicles()) c.fillRect(X(x) - 7, Y(z) - 7, 14, 14);
  const p = street.getPlayer();
  c.save();
  c.translate(X(p.x), Y(p.z));
  c.rotate(Math.PI - p.angle);
  c.fillStyle = '#ff2e88';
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

function toggleMap(open = !$('map-toggle').classList.contains('big')) {
  if (!game || talking || !$('overlay').hidden) return;
  $('map-toggle').classList.toggle('big', open);
  street.setPaused(open);
  drawMap();
}

function onNear(target) {
  near = target;
  const button = $('prompt');
  button.hidden = !target || Boolean(talking);
  if (!target) return;
  if (target.type === 'local') {
    button.textContent = `Talk to ${LOCALS[target.id].name} (E)`;
    return;
  }
  const shop = shopById(target.id);
  button.textContent = game?.visits[shop.id] >= 2 ? `${shop.name} is already yours` : `Look at ${shop.name} (E)`;
}

function onRide(text) {
  $('ride').hidden = !text;
  if (text) $('ride').textContent = text;
}

function interact(target) {
  if (!target || busy || talking) return;
  $('hint').hidden = true;
  if (target.type === 'local') openChat(target.id);
  else if (!(game.visits[target.id] >= 2)) confirmVisit(target.id);
}

function addMessage(kind, text) {
  const node = el('p', { className: `msg ${kind}`, textContent: text });
  $('messages').append(node);
  $('messages').scrollTop = $('messages').scrollHeight;
  return node;
}

function openChat(id) {
  $('map-toggle').classList.remove('big');
  $('map-toggle').hidden = true;
  talking = id;
  street.setPaused(true);
  $('prompt').hidden = true;
  $('chat-name').textContent = LOCALS[id].name;
  $('chat-job').textContent = LOCALS[id].job;
  $('messages').replaceChildren();
  const past = log.filter((t) => t.local === id);
  if (!past.length) addMessage('note', `${LOCALS[id].name} looks up. Ask in your own words.`);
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
  $('chat').hidden = true;
  $('map-toggle').hidden = false;
  talking = null;
  street.setPaused(false);
  onNear(near);
  document.activeElement?.blur();
}

function drawAsk() {
  const none = game.questions < 1;
  $('question').disabled = busy || none;
  $('ask').querySelector('button').disabled = busy || none;
  $('question').placeholder = none ? 'No questions left today. Visit a shop to end the day.' : 'Ask anything in your own words…';
  $('starters').replaceChildren(...(none || busy ? [] : STARTERS.map((text) => el('button', { type: 'button', textContent: text, onclick: () => ask(text) }))));
}

async function ask(text) {
  const question = text.trim();
  if (!question || busy || !useQuestion(game)) return;
  const local = talking;
  busy = true;
  $('question').value = '';
  addMessage('me', question);
  const waiting = addMessage('note', `${LOCALS[local].name} is thinking…`);
  drawAsk();
  drawHud();
  try {
    const answer = await callAI({
      type: 'chat', local, question,
      visited: Object.keys(game.visits),
      log: log.filter((t) => t.local === local).slice(-12),
    });
    waiting.remove();
    addMessage('them', answer.reply);
    if (answer.scripted) addMessage('note', 'AI is unreachable, so this reply was scripted.');
    log.push({ local, q: question, a: answer.reply });
    street.setMood(local, answer.mood);
    if (answer.mood === 'nervous') addMessage('note', `${LOCALS[local].name} looks nervous.`);
    if (answer.recommends !== 'none') (pins[answer.recommends] ??= new Set()).add(local);
  } catch (error) {
    game.questions++;
    waiting.textContent = `${error.message || 'No reply'}. Your question was not used up.`;
    $('question').value = question;
  }
  busy = false;
  drawAsk();
  drawHud();
  $('question').focus();
}

function confirmVisit(id) {
  const shop = shopById(id);
  const back = game.visits[id];
  showCard(false,
    el('h1', { textContent: `${NEEDS[shop.need].icon} ${shop.name}` }),
    el('p', { textContent: `Next to the ${shop.landmark}.` }),
    el('p', { textContent: back ? 'You have been here before.' : 'You have never been here. From outside, every shop looks fine.' }),
    el('p', {}, 'Going in spends money and ', el('b', { textContent: `ends Day ${game.day}` }), game.questions ? `. You still have ${game.questions} questions today.` : '.'),
    el('div', { className: 'actions' },
      el('button', { textContent: 'Go in', onclick: () => visit(id) }),
      el('button', { className: 'quiet', textContent: 'Keep looking', onclick: hideCard })));
}

function visit(id) {
  const result = visitShop(game, world, id);
  if (!result) return hideCard();
  results[id] = result;
  street.setBadge(id, result.trusted ? '⭐' : result.good ? '👍' : '👎');
  drawHud();
  const title = result.trusted ? 'You are a regular now' : result.good ? 'This place is good' : 'That went badly';
  showCard(false,
    el('h1', { className: result.good ? 'good' : 'bad', textContent: title }),
    el('p', { textContent: result.text }),
    el('p', { textContent: `Paid ${rupees(result.cost)}, plus ₹80 for food and travel. ${rupees(game.money)} left.` }),
    result.good && !result.trusted ? el('p', { textContent: 'Come back once more to become a regular.' }) : '',
    el('div', { className: 'actions' }, el('button', {
      textContent: game.over ? 'See the truth' : `Start Day ${game.day}`,
      onclick: game.over ? ending : () => { street.resetPlayer(); hideCard(); },
    })));
}

function ending() {
  const won = game.over === 'win';
  const count = trustedShops(game, world).length;
  const titles = { win: 'This city feels like home', time: 'The week is over', broke: 'You ran out of money' };
  const review = el('div', {}, el('p', { textContent: log.length ? 'Reviewing your questions…' : 'You did not question anybody. Next time, ask before you walk in.' }));

  const head = el('tr', {}, el('th', { textContent: 'Local' }), ...Object.values(NEEDS).map((n) => el('th', { textContent: `${n.icon} ${n.label}` })));
  const rows = Object.entries(LOCALS).map(([id, local]) => el('tr', {}, el('th', { textContent: local.name }),
    ...Object.keys(NEEDS).map((need) => {
      const claim = world.claims[id][need];
      const reason = { knows: 'Goes there every week.', guess: 'Has never been there.', commission: `Because ${local.tie}.` }[claim.role];
      return el('td', {}, el('b', { textContent: shopById(claim.shop).name }),
        el('span', { className: claim.role === 'knows' ? 'good' : 'bad', textContent: `${claim.role === 'knows' ? '✓' : '✗'} ${ROLE_LABEL[claim.role]}. ` }), reason);
    })));

  showCard(true,
    el('h1', { className: won ? 'good' : 'bad', textContent: titles[game.over] }),
    el('p', { textContent: `You found ${count} of 3 trusted places with ${rupees(game.money)} left after ${game.day} days.` }),
    el('h2', { textContent: 'Who really knew?' }),
    el('div', { className: 'table' }, el('table', {}, el('thead', {}, head), el('tbody', {}, ...rows))),
    el('h2', { textContent: 'Your questioning' }), review,
    el('div', { className: 'actions' }, el('button', { textContent: 'Move to another city', onclick: start })));

  if (!log.length) return;
  callAI({ type: 'debrief', log }).then((d) => {
    review.replaceChildren(
      d.best_question ? el('p', {}, el('b', { textContent: 'Sharpest question: ' }), `“${d.best_question}”`) : '',
      el('p', { textContent: d.why }),
      el('p', {}, el('b', { textContent: 'In real life: ' }), d.tip));
  }).catch(() => {
    review.replaceChildren(el('p', { textContent: 'The AI review is unavailable. Compare the table with your notebook to see who fooled you.' }));
  });
}

function start() {
  game = newGame(Math.floor(Math.random() * 1e9));
  world = makeWorld(game.seed);
  log = [];
  pins = {};
  results = {};
  talking = null;
  for (const s of SHOPS) street.setBadge(s.id, null);
  for (const l of Object.keys(LOCALS)) street.setMood(l, 'friendly');
  street.resetPlayer();
  $('hud').hidden = $('map-toggle').hidden = $('notebook').hidden = $('hint').hidden = false;
  $('notebook').open = innerWidth > 760;
  drawHud();
  hideCard();
}

$('ask').addEventListener('submit', (e) => { e.preventDefault(); ask($('question').value); });
$('chat-close').addEventListener('click', closeChat);
$('prompt').addEventListener('click', () => interact(near));
$('ride').addEventListener('click', () => {
  street.toggleRide();
  $('ride').blur();
});
addEventListener('keydown', (e) => { 
  if (e.key === 'Escape') talking ? closeChat() : toggleMap(false);
  if (e.key.toLowerCase() === 'm' && !e.repeat && !e.ctrlKey && e.target.tagName !== 'INPUT') toggleMap();
});
$('map-toggle').addEventListener('click', () => {
  toggleMap();
  $('map-toggle').blur();
});
setInterval(() => { if (game && !$('map-toggle').hidden) drawMap(); }, 120);

try {
  const picker = $('quality').querySelector('select');
  street = createStreet($('street'), {
    onNear, onInteract: interact, onRide,
    onLoad(done) {
      $('loaded').value = done;
      $('loading').hidden = done >= 1;
    },
    onQuality(level) { picker.value = level === 'lowest' ? 'low' : level; },
  });
  picker.addEventListener('change', () => {
    street.setQuality(picker.value, true);
    try { localStorage.setItem('quality', picker.value); } catch { /* private mode: the choice lasts for this visit */ }
    picker.blur();
  });
  try {
    const saved = localStorage.getItem('quality');
    if (saved) street.setQuality(saved, true);
  } catch { /* private mode */ }
  showCard(false,
    el('h1', { className: 'title', textContent: 'Naya Sheher' }),
    el('p', { textContent: `You just moved to a new city. You have ${DAYS} days and ${rupees(START_MONEY)} to find a barber, a kirana shop and a vegetable seller you can trust.` }),
    el('p', { textContent: 'Six locals across the city will help, and all of them sound sure. Each one truly knows only one kind of shop, repeats a rumour about another, and has a hidden reason for the third.' }),
    el('ul', {},
      el('li', { textContent: `Ask up to ${QUESTIONS_PER_DAY} questions a day, in your own words.` }),
      el('li', { textContent: 'Do not just count votes: two people can repeat the same rumour. Press for details and check the landmark they mention with your own eyes.' }),
      el('li', { textContent: 'Visit one shop a day. Go to a good shop twice and it becomes yours.' })),
    el('div', { className: 'actions' }, el('button', { textContent: 'Get off the bus', onclick: start })));
} catch (error) {
  console.error(error);
  $('card').replaceChildren(el('h1', { textContent: '3D is not available' }), el('p', { textContent: 'This game needs WebGL. Try a recent version of Chrome, Edge or Firefox with hardware acceleration on.' }));
}
