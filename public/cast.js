// Who sounds like what. These are Deepgram's Hindi voices, and they read English too, so nobody changes voice when the language changes.
export const VOICES = {
  men: ['ajay', 'arjun', 'nikhil', 'rahul', 'rajesh', 'vikram'],
  women: ['anjali', 'divya', 'jyoti', 'pallavi', 'prachi', 'ritu', 'shreya', 'sunita'],
};
export const SPEEDS = ['0.85', '1', '1.15']; // the limits of the Hindi voices

// Picked by hand for the people you meet often. The number is how high the voice is, 1 is unchanged.
const PICKED = {
  aunty: ['sunita', 0.96], chai: ['vikram', 0.97], friend: ['rahul', 1], auto: ['nikhil', 0.96], flower: ['ritu', 1], juice: ['arjun', 1.03],
  rohan: ['rahul', 1.05], priya: ['anjali', 1], uncle: ['rajesh', 0.93], arjun: ['ajay', 1.02], sunita: ['divya', 0.95], imtiaz: ['arjun', 0.98], dev: ['vikram', 1.03], kavita: ['jyoti', 0.95],
};

// The same person always gets the same voice. Everybody else is spread over the list by their name.
export function castOf(who, woman = false) {
  if (PICKED[who]) return { voice: PICKED[who][0], pitch: PICKED[who][1] };
  let sum = 7;
  for (const letter of String(who)) sum = (sum * 31 + letter.charCodeAt(0)) >>> 0;
  const list = woman ? VOICES.women : VOICES.men;
  return { voice: list[sum % list.length], pitch: 0.94 + ((sum >>> 8) % 6) * 0.02 };
}

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = ', , twenty, thirty, forty, fifty, sixty, seventy, eighty, ninety'.split(', ');
function words(n) {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : '');
  const [size, name] = n < 1000 ? [100, 'hundred'] : [1000, 'thousand'];
  return `${words(Math.floor(n / size))} ${name}${n % size ? ` ${words(n % size)}` : ''}`;
}
// A Hindi voice would read "70" as "sattar" in the middle of an English line, so English lines get their numbers in words.
export const spellNumbers = (text) => text.replace(/(\d):(\d)/g, '$1 $2').replace(/\d[\d,]*(?:\.\d+)?/g, (found) => {
  const [whole, part] = found.replace(/,/g, '').split('.');
  if (Number(whole) > 999_999) return found;
  return words(Number(whole)) + (part ? ` point ${[...part].map((d) => ONES[d]).join(' ')}` : '') + (found.endsWith(',') ? ',' : '');
});
