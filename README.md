# Naya Sheher: Your First 7 Days

A 3D browser game about settling into a new city, set in a neon beach town with an Indian street heart.

**The problem:** when students and workers move to a new city, they struggle to find a good barber, grocery shop and vegetable seller, and don't know whose advice to trust.

**The game:** you have 7 days and ₹2,000. Walk the city, question six AI locals in your own words, test what they tell you, and turn three good shops into *your* shops.

## How it plays

- Every local sounds sure. For each kind of shop, two people really know, two repeat the same false rumour, and two push a shop for personal gain.
- Counting votes does not work. Asking for first-hand details, checking landmarks on foot and asking about the owner does.
- You get 5 questions and 1 shop visit a day. A good shop visited twice becomes trusted.
- The ending shows who knew, who guessed and who had a hidden reason, and AI reviews your questioning.

Controls: WASD or arrow keys to move, Shift to run, F to take or leave a vehicle, drag to look around, click to walk or drive there, E to interact, M for the map.

## How AI is used

| Part | Job |
|---|---|
| Six locals (Claude) | Each gets a personality, private facts and a private motive. They answer any question, dodge, get nervous, and confess when pressed. |
| Structured output | Each reply returns the spoken line, the shop recommended and a mood. The mood changes the character in 3D. |
| Review (Claude) | Reads the whole conversation against the truth and picks your sharpest question. |
| Game code | Owns shop quality, prices, days and winning. The AI cannot change the truth. |

If the AI cannot be reached, a short scripted reply keeps the game playable and is labelled on screen.

## Run it

Needs Node 22.9 or newer.

```
npm install
```

Copy `.env.example` to `.env`, add your `ANTHROPIC_API_KEY`, then:

```
npm start
```

Open http://localhost:4321. Run the rules check with `npm test`.

## Deploy

Import the repository on Vercel with the "Other" preset and set `ANTHROPIC_API_KEY` as an environment variable. `public/` is served as the site and `api/ai.js` as the function. `CLAUDE_MODEL` is optional and defaults to `claude-opus-5-6`.

## Built with

Three.js, the Claude API and plain JavaScript. Most of the city is generated in code; downloaded materials, people and props are credited in [ASSETS.md](ASSETS.md). Built with help from Claude Code.
