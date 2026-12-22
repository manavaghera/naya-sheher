// The bargaining conversation. It borrows the chat panel from the locals and adds a price bar.
import { NEEDS, MAX_TRIES, shopById, openDeal, haggle, isFirm, walkAway, leaveShop, readNumbers } from './game.js';
import { icon } from './icons.js';

const pick = (list) => list[Math.floor(Math.random() * list.length)];

// The first line is written here, so the shop answers at once. Every reply after it is the AI's.
function greeting(deal) {
  const { item, unit } = NEEDS[deal.need];
  const price = `₹${deal.price} per ${unit}`;
  if (deal.regular) return pick([`You really came back! For my regular customer, ${price}.`, `Aao aao! You kept your word. For you, ${price}.`]);
  if (deal.back) return pick([`Ah, you again! Same as last time, ${price}.`, `Welcome back. ${price}, like before.`]);
  return pick([`Welcome, welcome! For ${item}, ${price}.`, `Aaiye! New in the city? ${price} for ${item}.`, `Yes, tell me! ${item[0].toUpperCase() + item.slice(1)}, ${price}. Best in the city.`]);
}

// Ready-made lines. The numbers follow the price on the table.
function lines(deal) {
  if (isFirm(deal)) return [`Okay, ₹${deal.price} is fine.`, 'Please, a little less, bhaiya.', 'Can I check the quality first?'];
  const wish = Math.max(5, 5 * Math.round((deal.price * 0.8) / 5));
  const rival = deal.rival && deal.rival.price < deal.price ? `${shopById(deal.rival.shop).name} gives it for ₹${deal.rival.price}.` : null;
  return [
    deal.regular ? `I came back like I said. Make it ₹${wish}?` : `I'll come daily. Do it for ₹${wish}?`,
    rival,
    'I am new here and on a tight budget, please.',
    `₹${wish}, final. Okay?`,
    'Can I check the quality first?',
  ].filter(Boolean);
}

export function createBargain({ $, el, rupees, callAI, addMessage, speak, hushVoices, about, getGame, getWorld, setMood, onOpen, onBuy, onLeave }) {
  let deal = null;
  let moves = [];
  let busy = false;
  let warned = false;

  const info = () => NEEDS[deal.need];

  function draw() {
    const game = getGame();
    const { qty, unit } = info();
    const total = deal.price * qty;
    const off = deal.ask - deal.price;
    const ended = busy || deal.agreed;
    const firm = isFirm(deal);
    $('deal-price').replaceChildren(rupees(deal.price), el('small', { textContent: ` per ${unit}` }));
    $('deal-was').textContent = off > 0 ? rupees(deal.ask) : '';
    $('deal-total').textContent = `${qty} ${unit} for ${rupees(total)}${off > 0 ? `, you save ${rupees(off * qty)}` : ''}`;
    $('deal-tries').replaceChildren(...(deal.agreed ? ['You have a deal'] : firm ? ['Last price. He will not go lower.'] : [...Array.from({ length: MAX_TRIES }, (_, i) => el('i', { className: i < deal.tries ? 'on' : '' })), `${deal.tries} tries left`]));
    $('deal-take').textContent = `Buy for ${rupees(total)}`;
    $('deal-take').disabled = $('deal-walk').disabled = busy;
    $('deal-take').title = `Buying ends Day ${game.day}`;
    $('question').disabled = $('mic').disabled = $('send').disabled = ended;
    $('question').placeholder = deal.agreed ? 'You have a deal. Buy, or walk away.' : firm ? 'This is his last price. Buy, or walk away.' : 'Bargain in Hindi or English…';
    $('starters').replaceChildren(...(ended ? [] : lines(deal).map((text) => el('button', { type: 'button', textContent: text, onclick: () => say(text) }))));
  }

  function open(shopId) {
    const shop = shopById(shopId);
    deal = openDeal(getGame(), getWorld(), shopId);
    moves = [];
    warned = false;
    $('send').textContent = 'Say';
    onOpen();
    $('chat').classList.add('shop');
    $('chat-name').textContent = shop.keeper;
    $('chat').dataset.paint = shop.need;
    $('chat-job').replaceChildren(icon(NEEDS[shop.need].icon), shop.name);
    $('messages').replaceChildren();
    addMessage('note', `Buying ends Day ${getGame().day}. Looking and leaving is free.`);
    if (about(shopId)) addMessage('note', `Your notes: ${about(shopId)}.`);
    const hello = greeting(deal);
    addMessage('them', hello);
    $('chat').hidden = $('deal').hidden = false;
    setMood(shopId, 'friendly');
    speak(shopId, { reply: hello });
    draw();
    $('question').focus();
  }

  async function say(raw) {
    const text = raw.trim();
    if (!text || busy || !deal || deal.agreed) return;
    hushVoices();
    const game = getGame();
    const mine = deal;
    busy = true;
    $('question').value = '';
    addMessage('me', text);
    const waiting = addMessage('note', `${shopById(deal.shop).keeper} is thinking…`);
    draw();
    try {
      const { visits, paid, quotes, promises } = game;
      // Lines that pushed the price, plus the newest few. The server needs no more than that.
      const kept = moves.filter((m, i) => m.pushed || i >= moves.length - 6);
      const answer = await callAI({ type: 'bargain', shop: deal.shop, text, moves: kept.map(({ pushed, ...m }) => m), trade: { visits, paid, quotes, promises } });
      waiting.remove();
      const before = deal.price;
      const firmBefore = isFirm(deal);
      const result = haggle(deal, answer.tactic, readNumbers(text));
      moves.push({ tactic: answer.tactic, text, reply: answer.reply, pushed: !firmBefore && answer.tactic !== 'ask' });
      addMessage('them', answer.reply);
      setMood(deal.shop, answer.mood);
      speak(deal.shop, answer);
      if (result.agreed) addMessage('note good', `Deal at ${rupees(deal.price)}.`);
      else if (deal.price < before) addMessage('note good', `Down ${rupees(before - deal.price)}.`);
      else if (result.bluff) addMessage('note', 'He did not believe you. Get a real price from another shop first.');
      else if (answer.tactic === 'rude') addMessage('note', 'That was rude. It cost you two tries.');
      if (!result.agreed && !firmBefore && isFirm(deal)) addMessage('note', `${rupees(deal.price)} is his last price. Asking again will not change it.`);
      // Once per visit is enough.
      if (answer.scripted && !warned) addMessage('note', 'AI is unreachable, so these replies are scripted.');
      warned ||= Boolean(answer.scripted);
    } catch (error) {
      waiting.textContent = `${error.message || 'No reply'}. That try was not used up.`;
      $('question').value = text;
    }
    busy = false;
    if (deal !== mine) return;
    draw();
    $('question').focus();
  }

  function shut() {
    hushVoices();
    $('chat').hidden = $('deal').hidden = true;
    $('chat').classList.remove('shop');
    $('send').textContent = 'Ask';
    deal = null;
  }

  function buy() {
    if (!deal || busy) return;
    const done = deal;
    shut();
    onBuy(done);
  }

  function leave() {
    if (!deal || busy) return;
    // Walking off with room left on the price makes him call you back, once.
    if (moves.length && walkAway(deal)) {
      addMessage('me', '(You turn to leave.)');
      const call = pick([`Arre, wait, wait! Take it for ₹${deal.price}. Last price!`, `Suno, suno! Don't go. ₹${deal.price}, okay?`, `Okay, stop! ₹${deal.price}. I earn nothing now.`]);
      addMessage('them', call);
      setMood(deal.shop, 'nervous');
      speak(deal.shop, { reply: call });
      draw();
      return;
    }
    leaveShop(getGame(), deal);
    const { shop, price } = deal;
    shut();
    onLeave(shop, price);
  }

  $('deal-take').addEventListener('click', buy);
  $('deal-walk').addEventListener('click', leave);
  return { open, say, leave, close: shut, get active() { return Boolean(deal); } };
}
