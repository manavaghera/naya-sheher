// The AI providers and the rate limit, shared by the text and voice routes.
import Anthropic from '@anthropic-ai/sdk';

const MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-6';
// Each Groq model has its own free limit, so the next one takes over when one runs out.
const GROQ_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];
let client;

// Groq when its key is set, otherwise Claude.
export const askAI = (system, content, schema, long = false) => (process.env.GROQ_API_KEY?.trim() ? askGroq : askClaude)(system, content, schema, long);

async function askGroq(system, content, schema, long) {
  let problem;
  for (const model of GROQ_MODELS) {
    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { authorization: `Bearer ${process.env.GROQ_API_KEY.trim()}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: [{ role: 'system', content: system }, { role: 'user', content }],
          max_completion_tokens: long ? 3000 : 1500,
          reasoning_effort: long ? 'medium' : 'low',
          include_reasoning: false,
          response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema } },
        }),
        signal: AbortSignal.timeout(12_000),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        problem = new Error('Groq did not accept the API key. Check GROQ_API_KEY.');
        break;
      }
      if (!response.ok) throw new Error(`${response.status} ${data.error?.message || ''}`);
      const [choice] = data.choices;
      if (choice.finish_reason !== 'stop') throw new Error(`no usable output: ${choice.finish_reason}`);
      const answer = JSON.parse(choice.message.content);
      const wrong = schema.required.find((key) => answer[key] === undefined || (schema.properties[key].enum && !schema.properties[key].enum.includes(answer[key])));
      if (wrong) throw new Error(`bad "${wrong}" in the answer`);
      return answer;
    } catch (error) {
      problem = new Error(`${model}: ${error.message}`);
      console.error('Groq model failed,', problem.message);
    }
  }
  throw problem;
}

async function askClaude(system, content, schema) {
  client ??= new Anthropic({ timeout: 25_000, maxRetries: 1 });
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 4000,
    system,
    output_config: { effort: 'low', format: { type: 'json_schema', schema } },
    messages: [{ role: 'user', content }],
  });
  if (response.stop_reason !== 'end_turn') throw new Error(`no usable output: ${response.stop_reason}`);
  return JSON.parse(response.content.find((b) => b.type === 'text').text);
}

// shortcut: counts per server instance only, move to a shared store if the link gets abused.
const hits = new Map();
export function tooMany(request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0] || 'local';
  const minute = Math.floor(Date.now() / 60_000);
  if (hits.size > 5000) hits.clear();
  const entry = hits.get(ip);
  if (entry?.minute !== minute) {
    hits.set(ip, { minute, count: 1 });
    return false;
  }
  return ++entry.count > 30;
}
