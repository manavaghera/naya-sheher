// The list of vendors the player added, and the form to add or change one. It is kept in this browser.
import { VENDOR_KINDS, MAX_VENDORS, readVendor } from './game.js';
import { nearestRoad } from './layout.js';
import { icon } from './icons.js';

const BESIDE = [4.5, 5.4]; // a cart stands this far from the middle of its road

export function createVendors({ $, el, onChange }) {
  let list = [];
  try {
    const saved = JSON.parse(localStorage.getItem('vendors') || '[]');
    if (Array.isArray(saved)) list = saved.map(readVendor).filter(Boolean).slice(0, MAX_VENDORS);
  } catch { /* private mode or broken data: an empty list */ }

  function store() {
    try { localStorage.setItem('vendors', JSON.stringify(list)); } catch { /* private mode: lasts for this visit */ }
    onChange(list);
  }

  const box = $('vendor');
  // vendor: an existing one, or only { x, z } for a new one. done gets the saved vendor, or null after a removal.
  function form(vendor, done) {
    const isNew = !vendor.id;
    let stars = vendor.stars || 0;
    const input = (props) => el('input', { autocomplete: 'off', ...props });
    const name = input({ maxLength: 32, required: true, value: vendor.name || '', placeholder: 'Ramesh Fruit Shop' });
    const price = input({ maxLength: 24, value: vendor.price || '', placeholder: '₹60 per kg' });
    const note = input({ maxLength: 48, value: vendor.note || '', placeholder: 'Sweet mangoes, opens at 5 pm' });
    const seller = el('select', {}, el('option', { value: 'man', textContent: 'Man' }), el('option', { value: 'woman', textContent: 'Woman' }));
    seller.value = vendor.woman ? 'woman' : 'man';
    const kinds = Object.entries(VENDOR_KINDS).map(([id, k], i) => el('label', {},
      el('input', { type: 'radio', name: 'kind', value: id, checked: vendor.kind ? vendor.kind === id : i === 0 }), icon(k.icon), k.label));
    const rate = [1, 2, 3, 4, 5].map((n) => el('button', { type: 'button', ariaLabel: `${n} out of 5`, onclick() { stars = stars === n ? 0 : n; paint(); } }, icon('star')));
    const paint = () => rate.forEach((b, i) => { b.className = i < stars ? 'on' : ''; b.ariaPressed = String(i + 1 === stars); });
    paint();

    let sure = false;
    const bin = el('button', { type: 'button', className: 'quiet', textContent: 'Remove', hidden: isNew, onclick() {
      if (!sure) {
        sure = true;
        bin.textContent = 'Remove for good?';
        return;
      }
      list = list.filter((v) => v.id !== vendor.id);
      store();
      box.close();
      done(null);
    } });
    const field = (text, control, optional) => el('label', { className: 'field' }, el('span', {}, text, optional ? el('small', { textContent: ' if you know it' }) : ''), control);
    box.replaceChildren(el('form', { onsubmit(e) {
      e.preventDefault();
      const saved = readVendor({
        id: vendor.id || `v${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36).padStart(2, '0')}`,
        kind: box.querySelector('[name=kind]:checked').value, name: name.value, price: price.value, note: note.value, stars, woman: seller.value === 'woman', x: vendor.x, z: vendor.z,
      });
      if (!saved) {
        name.value = '';
        name.reportValidity();
        return;
      }
      list = isNew ? [...list, saved] : list.map((v) => (v.id === saved.id ? saved : v));
      store();
      box.close();
      done(saved);
    } },
    el('h1', { textContent: isNew ? 'Add a vendor' : 'Change this vendor' }),
    el('fieldset', {}, el('legend', { textContent: 'What do they sell?' }), ...kinds),
    field('Name of the shop', name), field('Price', price, true), field('Note', note, true),
    el('div', { className: 'pair' },
      el('div', { className: 'field' }, el('span', { textContent: 'My rating' }), el('div', { className: 'rate' }, ...rate)), field('Seller', seller)),
    el('div', { className: 'actions' }, el('button', { type: 'submit', textContent: isNew ? 'Add to my city' : 'Save' }), el('button', { type: 'button', className: 'quiet', textContent: 'Cancel', onclick: () => box.close() }), bin)));
    box.showModal();
    if (isNew) name.focus();
  }
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); });

  // A vendor saved on an older map moves to the nearest free place beside a road.
  const fits = ({ x, z }) => { const { far } = nearestRoad(x, z); return far > BESIDE[0] && far < BESIDE[1]; };
  function settle(freeCells) {
    if (list.every(fits)) return;
    list = list.flatMap((v) => {
      if (fits(v)) return [v];
      const [x, z] = freeCells().filter(([a, b]) => list.every((o) => o === v || Math.hypot(o.x - a, o.z - b) > 5)).reduce((best, p) => (Math.hypot(p[0] - v.x, p[1] - v.z) < Math.hypot(best[0] - v.x, best[1] - v.z) ? p : best), [Infinity, 0]);
      return Number.isFinite(x) ? [{ ...v, x, z }] : [];
    });
    store();
  }

  return {
    form, fits, settle,
    get list() { return list; },
    get isFull() { return list.length >= MAX_VENDORS; },
    get isOpen() { return box.open; },
    // How a vendor looks to the chat, like the people in game.js.
    person(id) {
      const vendor = list.find((v) => v.id === id);
      return vendor && { name: vendor.name, job: `${VENDOR_KINDS[vendor.kind].label}, added by you`, woman: vendor.woman, vendor };
    },
  };
}
