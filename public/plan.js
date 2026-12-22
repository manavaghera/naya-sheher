// "Take it to your real city": the AI turns what the game taught into a 7-day plan for a real place.
const NEEDS_LIST = ['Laundry', 'Ironing', 'Fruit', 'Vegetables', 'Grocery', 'Clothes', 'Tailor', 'Barber'];

export function createPlan({ el, callAI, showCard }) {
  const chosen = new Set(['Laundry', 'Vegetables', 'Grocery']);
  let city = '';

  function form(back) {
    const place = el('input', { id: 'plan-city', maxLength: 60, value: city, placeholder: 'City and area, for example: Pune, Kothrud', autocomplete: 'off', required: true });
    const picks = NEEDS_LIST.map((name) => {
      const box = el('input', { type: 'checkbox', checked: chosen.has(name), onchange: () => (box.checked ? chosen.add(name) : chosen.delete(name)) });
      return el('label', {}, box, name);
    });
    const other = el('input', { maxLength: 60, placeholder: 'Anything else? (optional)', autocomplete: 'off' });
    const note = el('p', { className: 'bad', role: 'alert' });
    const send = el('button', { type: 'submit', textContent: 'Make my 7-day plan' });
    const ask = el('form', { className: 'plan-form' },
      el('label', { htmlFor: 'plan-city', textContent: 'Where are you moving?' }), place,
      el('fieldset', {}, el('legend', { textContent: 'What do you need to find?' }), ...picks), other, note,
      el('div', { className: 'actions' }, send, el('button', { type: 'button', className: 'quiet', textContent: 'Back', onclick: back })));
    ask.addEventListener('submit', async (e) => {
      e.preventDefault();
      city = place.value.trim();
      const needs = [...chosen, other.value.trim()].filter(Boolean).join(', ').toLowerCase();
      note.textContent = !city ? 'Type your city first.' : !needs ? 'Pick at least one thing.' : '';
      if (note.textContent) return;
      send.disabled = true;
      send.textContent = 'Writing your plan…';
      try {
        result(await callAI({ type: 'plan', city, needs }), back);
      } catch (error) {
        note.textContent = error.message || 'The plan did not arrive. Try again.';
        send.disabled = false;
        send.textContent = 'Make my 7-day plan';
      }
    });
    showCard(false,
      el('h1', { textContent: 'Take it to your real city' }),
      el('p', { textContent: 'You practised who to trust and how to bargain. Now get a plan for the place you are really moving to.' }), ask);
    place.focus();
  }

  function result(plan, back) {
    const text = [
      `My first 7 days in ${city}`, '',
      ...plan.days.map((d, i) => `Day ${i + 1}: ${d.title}. ${d.task}`), '',
      'Ask locals:', ...plan.questions.map((q) => `- ${q}`), '',
      'Warning signs:', ...plan.warnings.map((w) => `- ${w}`), '',
      `To bargain: "${plan.bargain}"`,
    ].join('\n');
    const copy = el('button', { textContent: 'Copy my plan', onclick: async () => {
      try {
        await navigator.clipboard.writeText(text);
        copy.textContent = 'Copied';
      } catch {
        copy.textContent = 'Could not copy';
      }
    } });
    showCard(true,
      el('h1', { textContent: `Your first 7 days in ${city}` }),
      plan.scripted ? el('p', { className: 'soft', textContent: 'AI is unreachable, so this is the general plan.' }) : '',
      el('ol', { className: 'plan-days' }, ...plan.days.map((d) => el('li', {}, el('b', { textContent: d.title }), el('span', { textContent: d.task })))),
      el('div', { className: 'plan-lists' },
        el('div', {}, el('h2', { textContent: 'Ask locals' }), el('ul', {}, ...plan.questions.map((q) => el('li', { textContent: q })))),
        el('div', {}, el('h2', { textContent: 'Warning signs' }), el('ul', {}, ...plan.warnings.map((w) => el('li', { textContent: w }))))),
      el('p', {}, el('b', { textContent: 'To bargain, say: ' }), `“${plan.bargain}”`),
      el('p', { className: 'soft', textContent: 'The AI does not know your street, so it names no shops. Check prices yourself.' }),
      el('div', { className: 'actions' }, copy, el('button', { className: 'quiet', textContent: 'Back', onclick: back })));
  }

  return { form };
}
