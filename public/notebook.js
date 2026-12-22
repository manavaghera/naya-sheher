// What the player has been told: written in the notebook and on a board above each shop.
import { NEEDS, SHOPS, PEOPLE } from './game.js';
import { icon } from './icons.js';

const ON_BOARD = 3;

export function createNotebook({ $, el, rupees, showBoard }) {
  let told = {}; // shop -> Map(person -> review)

  const verdict = (r) => (r.trusted ? 'My regular shop' : r.good ? r.promised ? 'Good. I promised to come back' : 'Good. One more visit makes me a regular' : 'Bad experience');

  function drawBoard(shopId, result) {
    const all = [...(told[shopId] || [])].map(([id, r]) => ({ name: PEOPLE[id].name, stars: r.stars, text: r.text, up: r.up })).reverse();
    const own = result && { good: result.good, text: result.trusted ? 'You: my regular shop' : result.good ? 'You: good place' : 'You: bad experience' };
    showBoard(shopId, all.slice(0, ON_BOARD), own, Math.max(0, all.length - ON_BOARD));
  }

  return {
    clear() {
      told = {};
      for (const { id } of SHOPS) showBoard(id, [], null);
    },
    // Returns true if this is news.
    add(person, review, result) {
      const list = (told[review.shop] ??= new Map());
      const isNew = !list.has(person);
      list.set(person, review);
      drawBoard(review.shop, result);
      return isNew;
    },
    drawBoard,
    about: (shopId) => [...(told[shopId] || [])].map(([id, r]) => `${PEOPLE[id].name} ${r.stars}/5`).join(', '),
    draw({ quotes }, results, vendors) {
      $('notes').replaceChildren(...Object.entries(NEEDS).flatMap(([need, info]) => {
        const rows = SHOPS.filter((s) => s.need === need && (told[s.id]?.size || results[s.id] || quotes[s.id])).map((s) => {
          const row = el('li', {}, el('b', { textContent: s.name }));
          const r = results[s.id];
          if (r) row.append(el('div', { className: r.good ? 'good' : 'bad', textContent: verdict(r) }));
          if (quotes[s.id]) row.append(el('div', { textContent: `My best price: ${rupees(quotes[s.id])} per ${info.unit}` }));
          for (const [id, t] of told[s.id] || []) {
            row.append(el('div', { className: 'told' },
              el('span', { className: t.up ? 'stars' : 'stars low', textContent: `${'★'.repeat(t.stars)}${'☆'.repeat(5 - t.stars)}` }), ` ${t.stars}/5 ${PEOPLE[id].name}`,
              el('small', { textContent: t.text })));
          }
          return row;
        });
        return [el('h3', {}, icon(info.icon), info.label), rows.length ? el('ul', {}, ...rows) : el('p', { textContent: 'Nobody told you anything yet' })];
      }));
      if (vendors.length) {
        $('notes').append(el('h3', {}, icon('other'), 'Vendors I added'), el('ul', {}, ...vendors.map((v) => el('li', {}, el('b', { textContent: v.name }),
          v.price ? el('div', { textContent: v.price }) : '',
          v.stars ? el('div', { className: v.stars > 2 ? 'stars' : 'stars low', textContent: `${'★'.repeat(v.stars)}${'☆'.repeat(5 - v.stars)}` }) : '',
          v.note ? el('div', { className: 'told' }, el('small', { textContent: v.note })) : ''))));
      }
    },
  };
}
