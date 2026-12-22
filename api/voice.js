// Speech to text for the mic button: Deepgram, or Groq when there is no Deepgram key. The recording is sent on and never stored here.
import { tooMany } from './_ask.js';
import { SHOPS, PEOPLE } from '../public/game.js';

const MODELS = ['whisper-large-v3', 'whisper-large-v3-turbo'];
const TYPES = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'mp4', 'audio/wav': 'wav', 'audio/mpeg': 'mp3' };
const MAX_BYTES = 3_000_000;
// Real names help it spell them right.
const HINT = 'Naya Sheher. Laundry, dhobi, kirana, sabzi, rupees per kg. Bhaiya, thoda kam karo.';

// Words Deepgram should expect.
const TERMS = [...SHOPS.map((s) => s.name), ...new Set([...SHOPS.map((s) => s.keeper), ...Object.values(PEOPLE).map((p) => p.name)]), 'kirana', 'sabzi', 'dhobi', 'bhaiya', 'rupees', 'per kg'];

async function askDeepgram(bytes, type, language) {
  const query = new URLSearchParams({ model: 'nova-3', smart_format: 'true', mip_opt_out: 'true', language: { hi: 'hi', en: 'en-IN' }[language] || 'multi' });
  if (query.get('language') === 'multi') for (const hint of ['hi', 'en']) query.append('language_hint', hint);
  for (const term of TERMS) query.append('keyterm', term);
  const response = await fetch(`https://api.deepgram.com/v1/listen?${query}`, {
    method: 'POST',
    headers: { authorization: `Token ${process.env.DEEPGRAM_API_KEY.trim()}`, 'content-type': type },
    body: bytes,
    signal: AbortSignal.timeout(15_000),
  });
  const data = await response.json().catch(() => ({}));
  const text = data.results?.channels?.[0]?.alternatives?.[0]?.transcript;
  if (!response.ok || typeof text !== 'string') throw new Error(`${response.status} ${data.err_msg || data.message || ''}`);
  return text.trim();
}
// The mixed model tells the languages apart, the Hindi model hears Hindi better. Both listen at once, and the language decides.
async function hearDeepgram(bytes, type, language) {
  if (language) return askDeepgram(bytes, type, language);
  const [mixed, hindi] = await Promise.all([askDeepgram(bytes, type, null), askDeepgram(bytes, type, 'hi').catch(() => '')]);
  const other = mixed.match(/[\u0600-\u06ff\u0900-\u097f]/g)?.length || 0; // Urdu letters are Hindi speech too
  const latin = mixed.match(/[a-z]/gi)?.length || 0;
  return hindi && other > latin / 2 ? hindi : mixed;
}

// Spoken prices often come back as words. The bargaining reads digits. Below ten they stay words, because "दो" also means "give".
const plain = (word) => word.normalize('NFD').replace(/[\u093c]/g, '').replace(/\u0901/g, '\u0902');
const HINDI = new Map('दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे सौ'.split(' ').map((word, i) => [plain(word), i + 10]));
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const ONES = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
export const withDigits = (text) => text
  .replace(/[\u0900-\u0963\u0970-\u097f]+/g, (word) => HINDI.get(plain(word)) ?? word)
  .replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[\s-]+(one|two|three|four|five|six|seven|eight|nine))?\b/gi, (_, ten, one) => TENS[ten.toLowerCase()] + (one ? ONES[one.toLowerCase()] : 0));

const fail = (error, status) => Response.json({ error }, { status });

async function transcribe(audio, name, language) {
  let problem;
  for (const model of MODELS) {
    try {
      const form = new FormData();
      form.append('file', audio, name);
      form.append('model', model);
      form.append('response_format', 'verbose_json');
      form.append('temperature', '0');
      form.append('prompt', HINT);
      if (language) form.append('language', language);
      const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { authorization: `Bearer ${process.env.GROQ_API_KEY.trim()}` },
        body: form,
        signal: AbortSignal.timeout(15_000),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.text !== 'string') throw new Error(`${response.status} ${data.error?.message || ''}`);
      return data;
    } catch (error) {
      problem = new Error(`${model}: ${error.message}`);
      console.error('Voice model failed,', problem.message);
    }
  }
  throw problem;
}

export async function POST(request) {
  if (tooMany(request)) return fail('Too many messages. Wait a minute.', 429);
  const [deepgram, groq] = [process.env.DEEPGRAM_API_KEY, process.env.GROQ_API_KEY].map((key) => Boolean(key?.trim()));
  if (!deepgram && !groq) return fail('The mic needs a Deepgram key on the server', 503);
  const type = (request.headers.get('content-type') || '').split(';')[0].trim();
  const wanted = new URL(request.url).searchParams.get('lang');
  if (!TYPES[type]) return fail('This kind of recording is not supported', 415);
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength < 200 || bytes.byteLength > MAX_BYTES) return fail('The recording is too short or too long', 400);

  const fixed = wanted === 'hi' || wanted === 'en' ? wanted : null;
  const answer = (text) => (text ? Response.json({ text: withDigits(text).slice(0, 300) }) : fail('I did not hear anything. Try again closer to the mic', 422));
  if (deepgram) {
    try {
      return answer(await hearDeepgram(bytes, type, fixed));
    } catch (error) {
      console.error('Deepgram mic failed:', error.message);
      if (!groq) return fail('The mic service is not answering. Please type instead', 502);
    }
  }
  try {
    const audio = new Blob([bytes], { type });
    const name = `speech.${TYPES[type]}`;
    let heard = await transcribe(audio, name, fixed);
    // Spoken Hindi is sometimes taken for Urdu or another neighbour. The game knows two languages.
    if (!fixed && !/^(en|english|hi|hindi)$/i.test(heard.language || 'english')) heard = await transcribe(audio, name, 'hi');
    const silent = heard.segments?.length && heard.segments.every((s) => s.no_speech_prob > 0.7);
    return answer(silent ? '' : heard.text.trim());
  } catch {
    return fail('The mic service is not answering. Please type instead', 502);
  }
}
