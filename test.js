import assert from 'node:assert/strict';
import { NEEDS, SHOPS, LOCALS, PASSERS, PEOPLE, DAYS, QUESTIONS_PER_DAY, findReview, isSmallTalk, languageOf, makeWorld, newGame, useQuestion, visitShop, shopById, trustedShops, TACTICS, MAX_TRIES, openDeal, haggle, judge, isFirm, walkAway, leaveShop, canBargain, readNumbers, readVendor, VENDOR_KINDS } from './public/game.js';
import { toLatin } from './public/voice.js';
import { castOf, spellNumbers, VOICES } from './public/cast.js';
import { POST } from './api/ai.js';

for (let seed = 0; seed < 500; seed++) {
  const world = makeWorld(seed);
  assert.deepEqual(world, makeWorld(seed), 'same seed gives same world');

  for (const need of Object.keys(NEEDS)) {
    const claims = Object.keys(LOCALS).map((l) => world.claims[l][need]);
    assert.deepEqual(claims.map((c) => c.role).sort(), ['commission', 'commission', 'guess', 'guess', 'knows', 'knows']);
    assert.equal(new Set(claims.map((c) => c.shop)).size, 4, 'truth, one rumour and two pushed shops');
    const rumours = claims.filter((c) => c.role === 'guess');
    assert.equal(rumours[0].shop, rumours[1].shop);
    assert.notEqual(rumours[0].landmark, rumours[1].landmark, 'rumour spreaders contradict each other');
    for (const c of claims) {
      assert.equal(world.quality[c.shop] === 'good', c.role === 'knows');
      assert.equal(shopById(c.shop).landmark === c.landmark, c.role !== 'guess', 'only guessers misplace a shop');
    }
  }
  for (const l of Object.keys(LOCALS)) {
    assert.equal(new Set(Object.values(world.claims[l]).map((c) => c.role)).size, 3);
  }

  const good = SHOPS.filter((s) => world.quality[s.id] === 'good');
  const bad = SHOPS.filter((s) => world.quality[s.id] !== 'good');
  assert.equal(good.length, 3);

  // Reviews: the six locals back up their claims, honest people are right, and nobody recommends what they warn about.
  for (const id of Object.keys(PEOPLE)) {
    const list = world.reviews[id];
    assert.equal(list.length, LOCALS[id] ? 6 : 2);
    for (const r of list) {
      assert.equal(shopById(r.shop).need, r.need);
      assert.ok(r.up ? r.stars >= 4 : r.stars <= 2);
      if (r.been) assert.equal(world.quality[r.shop] === 'good', r.up, 'a real visit tells the truth');
      assert.equal(findReview(world, id, r.shop, !r.up), null);
      if (LOCALS[id] && r.up) assert.equal(r.shop, world.claims[id][r.need].shop);
    }
  }
  assert.equal(Object.keys(PASSERS).filter((id) => world.reviews[id][0].been).length, 5);

  for (const need of Object.keys(NEEDS)) {
    const of = (q) => SHOPS.filter((s) => s.need === need && world.quality[s.id] === q).map((s) => world.deals[s.id]);
    const [right] = of('good');
    assert.ok(of('guess').every((d) => d.floor < right.floor), 'a poor shop can always be the cheapest');
    assert.ok(of('commission').every((d) => d.floor > right.floor), 'a pushed shop never gets as cheap as the good one');
  }
  for (const { id } of SHOPS) {
    const { ask, floor, regular } = world.deals[id];
    assert.ok(ask > floor && floor > regular && regular > 0);
    // No mix of lines, offers or walking away gets under the secret lowest price.
    const deal = openDeal(newGame(seed), world, id);
    for (let i = 0; i < 10; i++) haggle(deal, TACTICS[(seed + i * 3) % TACTICS.length], { offer: 1 + ((seed * 7 + i) % ask), claim: 1 });
    walkAway(deal);
    assert.ok(deal.price >= floor && deal.price <= ask, 'price stays between floor and ask');
    assert.ok(deal.agreed || deal.tries === 0);

    // Real steps, and a last price that a hundred more tries cannot move.
    const stubborn = openDeal(newGame(seed), world, id);
    const steps = [stubborn.price];
    for (const t of ['polite', 'polite', 'loyal', 'plain']) { haggle(stubborn, t, { offer: null, claim: null }); steps.push(stubborn.price); }
    assert.ok(steps[0] - steps[1] >= 3, 'a good reason is worth more than a rupee or two');
    assert.equal(steps[1], steps[2], 'the same reason does not work twice');
    assert.ok(steps[3] < steps[2] && isFirm(stubborn));
    for (let i = 0; i < 100; i++) haggle(stubborn, TACTICS[i % 5], { offer: 1, claim: 1 });
    assert.equal(stubborn.price, steps[4], 'his last price stays');
    assert.equal(stubborn.agreed, false);
    assert.ok(stubborn.price >= floor);
  }

  // Any single mistake is still winnable, even without bargaining.
  for (const mistake of [null, ...bad]) {
    const game = newGame(seed);
    if (mistake) visitShop(game, world, mistake.id);
    for (const s of good) { visitShop(game, world, s.id); visitShop(game, world, s.id); }
    assert.equal(game.over, 'win');
    assert.ok(game.money >= 0);
  }

  // Two mistakes run out of days.
  const lost = newGame(seed);
  for (const s of [bad[0], bad[1], ...good, ...good]) visitShop(lost, world, s.id);
  assert.notEqual(lost.over, 'win');
  assert.ok(lost.day <= DAYS);
  assert.ok(trustedShops(lost, world).length < 3);
}

const game = newGame(1);
for (let i = 0; i < QUESTIONS_PER_DAY; i++) assert.ok(useQuestion(game));
assert.equal(useQuestion(game), false, 'no question over the limit');

for (const text of ['How are you?', 'hello', 'Namaste!', 'kaise ho bhai', 'नमस्ते, आप कैसे हैं?', 'good morning uncle', 'What is your name?']) assert.ok(isSmallTalk(text), text);
for (const text of ['Hi, which laundry is good?', 'How are you? Which place is bad?', 'नमस्ते, अच्छी दुकान कौन सी है?', 'namaste, sabzi kahan se lu', 'is the owner nice?']) assert.ok(!isSmallTalk(text), text);
assert.equal(languageOf('कौन सी दुकान अच्छी है?'), 'hindi');
for (const text of ['bhaiya thoda kam karo', 'kaunsi dukan acchi hai', 'main roz aaunga, 12 mein dedo']) assert.equal(languageOf(text), 'hinglish', text);
for (const text of ['I will come daily, do it for 12', 'Which place do you recommend?', 'please bhaiya, I am a student', 'I want to par boil the rice']) assert.equal(languageOf(text), 'english', text);
assert.equal(visitShop(game, makeWorld(1), 'nope'), null);

// Bargaining, line by line.
{
  const world = makeWorld(7);
  const g = newGame(7);
  const good = SHOPS.find((s) => s.need === 'laundry' && world.quality[s.id] === 'good').id;
  const other = SHOPS.find((s) => s.need === 'laundry' && world.quality[s.id] === 'guess').id;
  const { ask, floor } = world.deals[good];

  const none = { offer: null, claim: null };
  let deal = openDeal(g, world, good);
  assert.equal(deal.price, ask);
  assert.ok(judge(deal, 'loyal', none).price < judge(deal, 'plain', none).price, 'a good reason beats just asking');
  assert.equal(judge(deal, 'rude', none).price, ask);
  assert.equal(judge(deal, 'compare', { offer: 5, claim: 5 }).bluff, true, 'no real price from another shop');
  assert.equal(judge(deal, 'plain', { offer: 1, claim: 1 }).agreed, false, 'nobody sells for 1 rupee');
  assert.deepEqual(judge(deal, 'plain', { offer: ask, claim: ask }), { price: judge(deal, 'plain', none).price, agreed: false, bluff: false }, '"₹90 is too much" is not a yes');
  assert.deepEqual(judge(deal, 'accept', none), { price: ask, agreed: true, bluff: false });
  haggle(deal, 'rude', none);
  assert.equal(deal.tries, MAX_TRIES - 2, 'being rude costs two tries');
  assert.equal(walkAway(deal), false, 'and he does not call you back');

  // A real cheaper price works, an invented one does not.
  const cheap = openDeal(g, world, other);
  leaveShop(g, cheap);
  assert.equal(canBargain(g, other), false, 'not again today');
  deal = openDeal(g, world, good);
  assert.equal(deal.rival.price, cheap.price);
  assert.equal(judge(deal, 'compare', { offer: cheap.price, claim: cheap.price }).bluff, false);
  assert.equal(judge(deal, 'compare', { offer: 2, claim: 2 }).bluff, true);

  // Promise to come back, really come back, pay less.
  haggle(deal, 'loyal', none);
  const first = visitShop(g, world, good, deal);
  assert.equal(first.cost, deal.price * NEEDS.laundry.qty);
  assert.equal(g.saved, (ask - deal.price) * NEEDS.laundry.qty);
  const back = openDeal(g, world, good);
  assert.ok(back.regular && back.price < first.price && back.floor < floor);
  const noPromise = newGame(7);
  visitShop(noPromise, world, good);
  assert.equal(openDeal(noPromise, world, good).regular, false);

  // He calls you back once.
  deal = openDeal(newGame(7), world, good);
  assert.equal(walkAway(deal), true);
  assert.ok(deal.price < ask);
  assert.equal(walkAway(deal), false);
}
assert.deepEqual(readNumbers('I will come daily, you sell for 15, do it for 12'), { offer: 12, claim: 15 });
assert.deepEqual(readNumbers('give me 5 kg for ₹40, I come 7 days'), { offer: 40, claim: 40 });
assert.deepEqual(readNumbers('15rs is too much'), { offer: 15, claim: 15 });
assert.deepEqual(readNumbers('please bhaiya'), { offer: null, claim: null });
assert.deepEqual(readNumbers('मैं रोज़ आऊँगा, १५ का १२ में दे दो, 3 किलो'), { offer: 12, claim: 15 });

assert.equal(toLatin('नहीं, आज के अंगूर ₹७० किलो हैं।'), 'nahin, aaj ke angoor ₹70 kilo hain.');
assert.equal(toLatin('सड़क पर लड़का'), 'sarak par larka');
assert.equal(spellNumbers('Rice, 70 rupees per kg. 2,500 in all, 4.5 stars at 6:30, or 115.'), 'Rice, seventy rupees per kg. two thousand five hundred in all, four point five stars at six thirty, or one hundred fifteen.');
for (const id of Object.keys(PEOPLE)) {
  const woman = Boolean(PEOPLE[id].woman);
  assert.ok(VOICES[woman ? 'women' : 'men'].includes(castOf(id, woman).voice), `${id} has a voice of the other kind`);
}
assert.deepEqual(castOf('royal'), castOf('royal'));
assert.ok(new Set(SHOPS.map((s) => castOf(s.id).voice)).size >= 4, 'the shopkeepers sound alike');

let caller = 0;
const post = (body) => POST(new Request('http://localhost/api/ai', { method: 'POST', headers: { 'x-forwarded-for': String(caller++) }, body: typeof body === 'string' ? body : JSON.stringify(body) }));
assert.equal((await post('not json')).status, 400);
assert.equal((await post({ type: 'chat', seed: 1, local: '__proto__', question: 'hi' })).status, 400);
assert.equal((await post({ type: 'chat', seed: 1, local: 'chai', question: '' })).status, 400);
assert.equal((await post({ type: 'chat', seed: 1, local: 'chai', question: 'x'.repeat(301) })).status, 400);

const trade = { visits: {}, paid: {}, quotes: {}, promises: {} };
assert.equal((await post({ type: 'bargain', seed: 1, shop: '__proto__', text: 'hi', trade })).status, 400);
assert.equal((await post({ type: 'bargain', seed: 1, shop: 'raju', text: '', trade })).status, 400);
assert.equal((await post({ type: 'bargain', seed: 1, shop: 'raju', text: 'hi', trade, moves: [{ tactic: 'hack', text: 'a', reply: 'b' }] })).status, 400);
assert.equal((await post({ type: 'bargain', seed: 1, shop: 'raju', text: 'more?', trade, moves: Array.from({ length: 4 }, () => ({ tactic: 'plain', text: 'a', reply: 'b' })) })).status, 200, 'he keeps talking after his last price');
assert.equal((await post({ type: 'plan', city: '', needs: 'laundry' })).status, 400);
assert.equal((await post({ type: 'plan', city: 'x'.repeat(61), needs: 'laundry' })).status, 400);

// Groq: the next model takes over when one is out of free replies, and a wrong key falls back to scripted replies.
{
  const { fetch: realFetch } = globalThis;
  const { error: realError } = console;
  console.error = () => {};
  process.env.GROQ_API_KEY = ' test-key\n';
  const sent = [];
  const fake = (...answers) => {
    sent.length = 0;
    globalThis.fetch = async (url, options) => {
      sent.push({ url, auth: options.headers.authorization, body: JSON.parse(options.body) });
      const [status, out, finish_reason = 'stop'] = answers[Math.min(sent.length, answers.length) - 1];
      return Response.json(status === 200 ? { choices: [{ finish_reason, message: { content: JSON.stringify(out) } }] } : { error: { message: 'no' } }, { status });
    };
  };
  const ask = async () => (await post({ type: 'bargain', seed: 1, shop: 'raju', text: 'I will come daily', trade })).json();
  const good = { tactic: 'ask', reply: 'Take it for ₹1!', voice: '', mood: 'friendly' };

  fake([429], [200, good]);
  let answer = await ask();
  assert.equal(answer.scripted, undefined);
  assert.equal(sent.length, 2);
  assert.notEqual(sent[0].body.model, sent[1].body.model);
  assert.equal(sent[0].auth, 'Bearer test-key');
  assert.equal(sent[0].body.response_format.json_schema.strict, true);
  assert.match(answer.reply, new RegExp(`₹${makeWorld(1).deals.raju.ask}, final`), 'the game keeps the real price');

  fake([200, good, 'length'], [200, { ...good, tactic: 'hack' }], [200, good]);
  answer = await ask();
  assert.equal(answer.scripted, undefined);
  assert.equal(sent.length, 3, 'cut-off and invalid answers are skipped');

  fake([401]);
  answer = await ask();
  assert.equal(answer.scripted, true);
  assert.equal(sent.length, 1, 'a wrong key is not retried');

  fake([429]);
  assert.equal((await ask()).scripted, true);

  // A person can only pass on opinions they really have.
  const talk = async (local, question, extra) => (await post({ type: 'chat', seed: 1, local, question, ...extra })).json();
  const { reviews } = makeWorld(1);
  const [tip, warning] = reviews.priya;
  fake([200, { reply: 'Go there', voice: '', recommends: tip.shop, warns: tip.shop, mood: 'friendly' }]);
  answer = await talk('priya', 'Which place is good?');
  assert.deepEqual([answer.recommends, answer.warns], [tip.shop, 'none']);
  assert.match(sent[0].body.messages[0].content, /You play Priya/);
  assert.match(sent[0].body.messages[0].content, /They spoke English/);
  for (const [said, right] of [['4 में से 4', '5 में से 4'], ['2 mein se 5', '5 mein se 2'], ['5 में से 4', '5 में से 4'], ['3 में से 3 लोग', '3 में से 3 लोग']]) {
    fake([200, { reply: said, voice: '', recommends: 'none', warns: 'none', mood: 'friendly' }]);
    assert.equal((await talk('chai', 'कौन सी दुकान अच्छी है?')).reply, right);
  }
  fake([200, { reply: 'x', voice: '', recommends: 'none', warns: warning.shop, mood: 'friendly' }]);
  assert.equal((await talk('priya', 'कौन सी दुकान खराब है?')).warns, warning.shop);
  assert.match(sent[0].body.messages[0].content, /They spoke Hindi/);

  // Backup replies give ratings and warnings too.
  fake([401]);
  for (const id of Object.keys(PEOPLE)) {
    const bad = await talk(id, 'Which place is bad?');
    assert.ok(findReview(makeWorld(1), id, bad.warns, false), id);
    assert.match(bad.reply, /out of 5/);
    assert.equal((await talk(id, 'How are you?')).recommends, 'none');
    assert.ok(findReview(makeWorld(1), id, (await talk(id, 'What rating do you give? Which do you recommend?')).recommends, true), id);
  }

  // A vendor the player added: only the noted price may be said, and nothing about a real stall is made up.
  const stall = { id: 'vabc123', kind: 'fruit', name: ' Ramesh   Fruit ', woman: false, price: '₹60 per kg', note: 'Near the well', stars: 4, x: 3, z: 7.4 };
  assert.equal(readVendor(stall).name, 'Ramesh Fruit');
  assert.deepEqual(readVendor(JSON.parse(JSON.stringify(readVendor(stall)))), readVendor(stall));
  for (const wrong of [null, 'x', { ...stall, kind: 'toString' }, { ...stall, name: '  ' }, { ...stall, id: '../a' }, { ...stall, x: null }, { ...stall, z: 900 }]) assert.equal(readVendor(wrong), null);
  assert.equal(readVendor({ ...stall, stars: 9, price: 5, note: 'n'.repeat(99) }).stars, 0);
  const askStall = async (question, vendor = stall) => (await post({ type: 'vendor', vendor, question })).json();
  fake([200, { reply: 'It is ₹60 per kg, fresh today!', voice: '', mood: 'friendly' }]);
  assert.match((await askStall('What is the price?')).reply, /fresh today/);
  assert.match(sent[0].body.messages[0].content, /Name: Ramesh Fruit/);
  fake([200, { reply: 'Grapes are ₹90, sir!', voice: '', mood: 'friendly' }]);
  assert.match((await askStall('Price of grapes?')).reply, /₹60 per kg/);
  fake([200, { reply: 'Dukan 9 baje khulti hai!', voice: '', mood: 'friendly' }]);
  assert.doesNotMatch((await askStall('dukan kab khulti hai?')).reply, /9/);
  fake([200, { reply: 'अंगूर ₹90 किलो!', voice: '', mood: 'friendly' }]);
  assert.doesNotMatch((await askStall('अंगूर का भाव क्या है?', { ...stall, price: '' })).reply, /\d/);
  assert.equal((await post({ type: 'vendor', vendor: { ...stall, kind: 'nope' }, question: 'Hi' })).status, 400);
  assert.equal((await post({ type: 'vendor', vendor: stall, question: 'q'.repeat(301) })).status, 400);
  fake([401]);
  for (const kind of Object.keys(VENDOR_KINDS)) assert.equal((await askStall('What do you have?', { ...stall, kind })).scripted, true);

  // The mic: speech goes to Whisper, and Hindi heard as Urdu is asked for again as Hindi.
  const { POST: hear } = await import('./api/voice.js');
  const sendVoice = (type, size, lang = 'auto') => hear(new Request(`http://localhost/api/voice?lang=${lang}`, { method: 'POST', headers: { 'content-type': type, 'x-forwarded-for': String(caller++) }, body: new Uint8Array(size) }));
  const asked = [];
  globalThis.fetch = async (url, { body }) => {
    asked.push(body.get('language'));
    return Response.json(body.get('language') === 'hi' ? { text: ' भैया ', language: 'hindi', segments: [] } : { text: 'بھیا', language: 'urdu', segments: [] });
  };
  assert.deepEqual(await (await sendVoice('audio/webm;codecs=opus', 5000)).json(), { text: 'भैया' });
  assert.deepEqual(asked, [null, 'hi']);
  assert.equal((await sendVoice('text/html', 5000)).status, 415);
  assert.equal((await sendVoice('audio/webm', 20)).status, 400);
  globalThis.fetch = async () => Response.json({ text: 'Thank you.', language: 'english', segments: [{ no_speech_prob: 0.95 }] });
  assert.equal((await sendVoice('audio/webm', 5000)).status, 422);
  globalThis.fetch = async () => new Response('busy', { status: 503 });
  assert.equal((await sendVoice('audio/webm', 5000)).status, 502);
  delete process.env.GROQ_API_KEY;
  assert.equal((await sendVoice('audio/webm', 5000)).status, 503);

  // Deepgram: the mic asks it first, and spoken prices come back as digits.
  const { withDigits } = await import('./api/voice.js');
  assert.equal(withDigits('भैया पचास में दो, नब्बे नहीं'), 'भैया 50 में दो, 90 नहीं');
  assert.equal(withDigits('make it fifty five, not Seventy'), 'make it 55, not 70');
  process.env.DEEPGRAM_API_KEY = 'test';
  const heard = (transcript) => Response.json({ results: { channels: [{ alternatives: [{ transcript }] }] } });
  const calls = [];
  globalThis.fetch = async (url) => { calls.push(new URL(url)); return heard(calls.length === 1 ? 'بھیا پچاس' : 'भैया पचास'); };
  assert.deepEqual(await (await sendVoice('audio/webm', 5000)).json(), { text: 'भैया 50' });
  assert.deepEqual(calls.map((u) => u.searchParams.get('language')), ['multi', 'hi']);
  globalThis.fetch = async () => heard('');
  assert.equal((await sendVoice('audio/webm', 5000)).status, 422);
  // Without an answer from Deepgram, Groq takes over.
  process.env.GROQ_API_KEY = 'test';
  globalThis.fetch = async (url) => (String(url).includes('deepgram') ? new Response('{}', { status: 500 }) : Response.json({ text: 'fifty', language: 'english', segments: [] }));
  assert.deepEqual(await (await sendVoice('audio/webm', 5000)).json(), { text: '50' });
  delete process.env.GROQ_API_KEY;

  // The voice of the characters.
  const { POST: say } = await import('./api/speak.js');
  const speakLine = (body, headers) => say(new Request('http://localhost/api/speak', { method: 'POST', headers: { 'x-forwarded-for': String(caller++), ...headers }, body: JSON.stringify(body) }));
  const spoken = [];
  globalThis.fetch = async (url, { body }) => {
    spoken.push({ url: new URL(url), text: JSON.parse(body).text });
    return spoken.at(-1).url.searchParams.has('speed') ? new Response('{"err_code":"SPEED_NOT_SUPPORTED"}', { status: 400 }) : new Response('mp3');
  };
  const audio = await speakLine({ text: 'Namaste', voice: 'sunita', speed: '1.15' });
  assert.equal(audio.headers.get('content-type'), 'audio/mpeg');
  assert.equal(await audio.text(), 'mp3');
  assert.deepEqual(spoken.map((s) => [s.url.pathname, s.url.searchParams.get('model'), s.url.searchParams.get('speed'), s.text]), [['/v2/speak', 'flux-sunita-hi', '1.15', 'Namaste'], ['/v2/speak', 'flux-sunita-hi', null, 'Namaste']]);
  for (const wrong of [{ text: '', voice: 'sunita' }, { text: 'x'.repeat(701), voice: 'sunita' }, { text: 'hi', voice: 'nobody' }, { text: 'hi', voice: 'sunita', speed: '9' }]) assert.equal((await speakLine(wrong)).status, 400);
  assert.equal((await speakLine({ text: 'hi', voice: 'sunita' }, { 'sec-fetch-site': 'cross-site' })).status, 403);
  globalThis.fetch = async () => new Response('no', { status: 401 });
  assert.equal((await speakLine({ text: 'hi', voice: 'sunita' })).status, 503);
  globalThis.fetch = async () => new Response('no', { status: 500 });
  assert.equal((await speakLine({ text: 'hi', voice: 'sunita' })).status, 502);
  delete process.env.DEEPGRAM_API_KEY;
  assert.equal((await speakLine({ text: 'hi', voice: 'sunita' })).status, 503);
  globalThis.fetch = realFetch;
  console.error = realError;
}

// Walking: a foot on the ground never slides, at any speed.
{
  const { gait, footAt } = await import('./public/gait.js');
  for (const speed of [1.5, 3.3, 5.5, 8.6]) {
    const { rate } = gait(speed);
    let last = null;
    for (let t = 0; t < 2; t += 1 / 240) {
      const foot = footAt(t * rate, speed);
      assert.ok(Object.values(foot).every((v) => typeof v === 'boolean' || Number.isFinite(v)));
      // The point that touches the ground: the heel first, the ball of the foot at the end.
      const pivot = foot.tilt < 0 ? -0.1 : 0.216;
      const touch = { z: foot.z + pivot * Math.cos(foot.tilt) + 0.123 * -Math.sin(foot.tilt), y: foot.y - 0.123 * Math.cos(foot.tilt) - pivot * Math.sin(foot.tilt), pivot };
      if (foot.planted) assert.ok(Math.abs(touch.y) < 0.001, 'the foot floats');
      if (last?.planted && foot.planted && last.touch.pivot === pivot) assert.ok(Math.abs((touch.z - last.touch.z) * 240 + speed) < speed * 0.02, `the foot slides at speed ${speed}`);
      last = { ...foot, touch };
    }
  }
}

// Movement: speeding up, sliding along a turned wall, jumping, braking and crashing.
{
  const { createObstacles } = await import('./public/collide.js');
  const { createWalker, createDriver, WALK, KINDS } = await import('./public/mover.js');
  const world = createObstacles({ minX: -60, maxX: 60, minZ: -60, maxZ: 60 });
  world.add(0, 10, 5, 2, { turn: 0.5, top: 6 });
  const step = 1 / 60;
  const me = createWalker(world);
  const at = { x: 0, z: 0 };
  me.step(step, at, { x: 0, z: 1 }, WALK);
  assert.ok(me.speed < WALK / 2, 'nobody starts at full speed');
  for (let i = 0; i < 300; i++) {
    me.step(step, at, { x: 0, z: 1 }, WALK);
    assert.ok(!world.hit(at.x, at.z, 0.4), 'inside a wall');
  }
  assert.ok(Math.abs(at.x) > 1.5, 'slides along the wall');
  assert.ok(world.hides(0, 3, 10) && !world.hides(0, 7, 10));
  me.stop();
  assert.ok(me.jump() && !me.jump(), 'no second jump in the air');
  let top = 0;
  for (let i = 0; i < 60; i++) { me.step(step, at, { x: 0, z: 0 }, 0); top = Math.max(top, me.y); }
  assert.ok(top > 0.7 && top < 1.2 && me.y === 0);
  for (let i = 0; i < 2000; i++) me.step(step, at, { x: 1, z: 0 }, 8.6);
  assert.ok(at.x < 60);
  for (const kind of Object.keys(KINDS)) {
    const car = createDriver(world);
    const place = { x: -30, z: -50, turn: 0 };
    for (let i = 0; i < 180; i++) car.step(step, place, kind, 1, 0);
    assert.ok(car.speed > 9 && car.speed < KINDS[kind].top);
    let ticks = 0;
    while (car.speed > 0.1 && ticks < 200) { car.step(step, place, kind, -1, 0); ticks++; }
    assert.ok(ticks > 20 && ticks < 90, 'a vehicle needs time to stop');
    Object.assign(place, { x: 0, z: -12, turn: 0 });
    car.stop();
    let hit = 0;
    for (let i = 0; i < 240; i++) { car.step(step, place, kind, 1, 0); hit = Math.max(hit, car.hit); }
    assert.ok(hit > 3 && !world.hit(place.x, place.z, 0.3), 'vehicles do not drive through walls');
  }
}

// The area: every shop, person and vehicle has a place that can be reached from the start.
{
  const L = await import('./public/layout.js');
  const { createObstacles } = await import('./public/collide.js');
  assert.equal(L.SHOP_PLOTS.length, 18);
  assert.ok(L.CARTS.length >= 6 && L.COW && L.WALKS.length >= 8 && L.SIGNS.every((s) => s.at));
  const world = createObstacles(L.BOUNDS);
  const wall = (p, dx, dz, w, d) => { const o = L.from(p, dx, dz); world.add(o.x, o.z, w / 2, d / 2, { turn: p.turn }); };
  for (const p of L.SHOP_PLOTS) { wall(L.shopOf(p), 0, 0.3, 8, 5.6); wall(L.markOf(p), 0, 0, 2.2, 2.2); }
  for (const p of L.PLACES) wall(p, 0, 0, 11, 5);
  for (const h of L.HOUSES) wall(h, 0, 0, 8.8, 6.2);
  for (const p of [...L.TREES, ...L.LAMPS, ...L.POLES]) wall(p, 0, 0, 0.36, 0.36);
  for (const p of [...L.CARTS, ...Object.values(L.LOCAL_CARTS)]) wall(p, 0, 0, 3.1, 1.4);
  // Flood the streets from the start in half-unit steps.
  const key = (x, z) => `${Math.round(x * 2)},${Math.round(z * 2)}`;
  const seen = new Set([key(L.START.x, L.START.z)]);
  const todo = [[Math.round(L.START.x * 2) / 2, Math.round(L.START.z * 2) / 2]];
  while (todo.length) {
    const [x, z] = todo.pop();
    for (const [a, b] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) {
      const k = key(x + a, z + b);
      if (seen.has(k) || world.hit(x + a, z + b, 0.42) || L.fromWater(x + a, z + b) < 1) continue;
      seen.add(k);
      todo.push([x + a, z + b]);
    }
  }
  const reachable = ({ x, z }, room) => { for (let a = -room; a <= room; a += 0.5) for (let b = -room; b <= room; b += 0.5) if (Math.hypot(a, b) <= room && seen.has(key(x + a, z + b))) return true; return false; };
  for (const p of L.SHOP_PLOTS) assert.ok(reachable(L.from(L.shopOf(p), 0, 4), 1.2), `${p.shop.name} cannot be reached`);
  for (const [id, p] of Object.entries(L.LOCAL_SPOTS)) assert.ok(reachable(p, 2), `${id} cannot be reached`);
  for (const p of L.PARKED) assert.ok(reachable(p, 2.2));
  for (const p of [...L.SHOP_PLOTS, ...L.PLACES, ...L.HOUSES]) assert.ok(L.nearestRoad(p.x, p.z).far > 6 && L.fromWater(p.x, p.z) > 2, 'a building stands on a road or in the water');
}

console.log('All checks passed');
