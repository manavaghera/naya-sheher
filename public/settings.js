// The settings menu. Choices are kept in this browser.
const CHOICES = {
  graphics: { type: 'pick', values: ['auto', 'high', 'medium', 'low'], start: 'auto' },
  volume: { type: 'range', min: 0, max: 100, start: 80 },
  city: { type: 'range', min: 0, max: 100, start: 60 },
  action: { type: 'range', min: 0, max: 100, start: 70 },
  aiVoice: { type: 'switch', start: true },
  voiceSpeed: { type: 'pick', values: ['0.85', '1', '1.15'], start: '1' },
  micLanguage: { type: 'pick', values: ['auto', 'en', 'hi'], start: 'auto' },
  look: { type: 'range', min: 30, max: 250, start: 100 },
  reviews: { type: 'switch', start: true },
};
const valid = ({ type, values, min, max }, v) => (type === 'pick' ? values.includes(v) : type === 'switch' ? typeof v === 'boolean' : Number.isFinite(v) && v >= min && v <= max);

export function createSettings({ $, el, onChange, onOpen, onClose, onRestart, canRestart }) {
  const values = Object.fromEntries(Object.entries(CHOICES).map(([k, c]) => [k, c.start]));
  try {
    const saved = JSON.parse(localStorage.getItem('settings') || '{}');
    for (const [k, c] of Object.entries(CHOICES)) if (valid(c, saved[k])) values[k] = saved[k];
  } catch { /* private mode or broken data: the usual settings */ }

  function set(key, value) {
    values[key] = value;
    try { localStorage.setItem('settings', JSON.stringify(values)); } catch { /* private mode: lasts for this visit */ }
    onChange(key, value);
  }

  const row = (text, control, help) => el('label', { className: 'set' }, el('span', {}, text, help ? el('small', { textContent: help }) : ''), control);
  function control(key, names) {
    const { type, min, max, values: list } = CHOICES[key];
    if (type === 'range') return el('input', { type: 'range', min, max, value: values[key], oninput: (e) => set(key, Number(e.target.value)) });
    if (type === 'switch') return el('input', { type: 'checkbox', checked: values[key], onchange: (e) => set(key, e.target.checked) });
    const pick = el('select', { onchange: (e) => set(key, e.target.value) }, ...list.map((v, i) => el('option', { value: v, textContent: names[i] })));
    pick.value = values[key];
    return pick;
  }

  const box = $('settings');
  function open() {
    if (box.open) return;
    let sure = false;
    const again = el('button', { type: 'button', className: 'quiet', textContent: 'Start a new game', hidden: !canRestart(), onclick() {
      if (!sure) {
        sure = true;
        again.textContent = 'Lose this game? Click again';
        return;
      }
      box.close();
      onRestart();
    } });
    box.replaceChildren(
      el('h1', { textContent: 'Settings' }),
      el('h2', { textContent: 'Sound' }),
      row('Volume', control('volume')),
      row('City and birds', control('city')),
      row('Steps and vehicles', control('action')),
      el('h2', { textContent: 'Voice' }),
      row('AI speaks', control('aiVoice'), 'People read their replies aloud'),
      row('Speaking speed', control('voiceSpeed', ['Slow', 'Normal', 'Fast'])),
      row('Mic language', control('micLanguage', ['Hindi and English', 'English only', 'Hindi only'])),
      el('h2', { textContent: 'Picture' }),
      row('Graphics', control('graphics', ['Automatic', 'High', 'Medium', 'Low'])),
      row('My notes above shops', control('reviews')),
      el('h2', { textContent: 'Controls' }),
      row('Look speed', control('look')),
      el('p', { className: 'keys' }, ...[['WASD', 'move'], ['Shift', 'run'], ['Space', 'jump'], ['E', 'talk or enter'], ['F', 'take a vehicle'], ['M', 'map'], ['Esc', 'settings'], ['Drag', 'look around'], ['Click', 'walk there']]
        .map(([key, what]) => el('span', {}, el('kbd', { textContent: key }), ` ${what}`))),
      el('div', { className: 'actions' }, el('button', { type: 'button', textContent: 'Done', onclick: () => box.close() }), again));
    onOpen();
    box.showModal();
  }
  box.addEventListener('close', onClose);
  // A click on the dark area around the box closes it.
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); });

  return { values, open, apply() { for (const [k, v] of Object.entries(values)) onChange(k, v); }, get isOpen() { return box.open; } };
}
