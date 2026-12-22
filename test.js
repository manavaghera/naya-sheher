import assert from 'node:assert/strict';
import { NEEDS, SHOPS, LOCALS, DAYS, makeWorld, newGame, useQuestion, visitShop, shopById, trustedShops } from './public/game.js';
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

  // Any single mistake is still winnable.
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
for (let i = 0; i < 5; i++) assert.ok(useQuestion(game));
assert.equal(useQuestion(game), false, 'sixth question refused');
assert.equal(visitShop(game, makeWorld(1), 'nope'), null);

const post = (body) => POST(new Request('http://localhost/api/ai', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }));
assert.equal((await post('not json')).status, 400);
assert.equal((await post({ type: 'chat', seed: 1, local: '__proto__', question: 'hi' })).status, 400);
assert.equal((await post({ type: 'chat', seed: 1, local: 'chai', question: '' })).status, 400);
assert.equal((await post({ type: 'chat', seed: 1, local: 'chai', question: 'x'.repeat(301) })).status, 400);

console.log('All checks passed');
