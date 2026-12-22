// Text to speech for the characters, with Deepgram. The key stays on the server.
import { tooMany } from './_ask.js';
import { VOICES, SPEEDS } from '../public/cast.js';

const NAMES = [...VOICES.men, ...VOICES.women];
const MAX_TEXT = 700;
const fail = (error, status) => Response.json({ error }, { status });

async function synthesize(text, voice, speed) {
  const query = new URLSearchParams({ model: `flux-${voice}-hi`, encoding: 'mp3', ...(speed === '1' ? {} : { speed }) });
  const response = await fetch(`https://api.deepgram.com/v2/speak?${query}`, {
    method: 'POST',
    headers: { authorization: `Token ${process.env.DEEPGRAM_API_KEY.trim()}`, 'content-type': 'application/json' },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(15_000),
  });
  if (response.ok) return response;
  const problem = (await response.text()).slice(0, 300);
  // Not every voice can talk faster or slower.
  if (speed !== '1' && problem.includes('SPEED_NOT_SUPPORTED')) return synthesize(text, voice, '1');
  throw Object.assign(new Error(`${response.status} ${problem}`), { status: response.status });
}

export async function POST(request) {
  if (request.headers.get('sec-fetch-site') === 'cross-site') return fail('Only the game can use this voice', 403);
  if (tooMany(request)) return fail('Too many messages. Wait a minute.', 429);
  if (!process.env.DEEPGRAM_API_KEY?.trim()) return fail('The voice needs a Deepgram key on the server', 503);
  const { text, voice, speed = '1' } = (await request.json().catch(() => null)) || {};
  if (typeof text !== 'string' || !text.trim() || text.length > MAX_TEXT || !NAMES.includes(voice) || !SPEEDS.includes(speed)) return fail('Nothing to say', 400);
  try {
    const { body } = await synthesize(text.trim(), voice, speed);
    return new Response(body, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'no-store' } });
  } catch (error) {
    console.error('Deepgram voice failed:', error.message);
    // A wrong key or no credit left will not get better, so the game stops asking.
    return [401, 402, 403].includes(error.status) ? fail('Deepgram did not accept the key', 503) : fail('The voice service is not answering', 502);
  }
}
