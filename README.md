# Naya Sheher: Your First 7 Days

A 3D browser game about settling into a new city. It plays in a real part of Vadodara: Waghodia Road, New VIP Ring Road, Ajwa Road and Mahavir Road around Bapod Talav, built from OpenStreetMap data.

**The problem:** when students and workers move to a new city, they struggle to find a good and fairly priced laundry, grocery shop and vegetable seller, and don't know whose advice to trust.

**The game:** you have 7 days and ₹2,500. Walk the city, question AI locals and people passing by in your own words (typed or spoken, Hindi or English), test what they tell you, bargain with AI shopkeepers, and turn three good shops into *your* shops.

## How it plays

- Every local sounds sure. For each kind of shop, two people really know, two repeat the same false rumour, and two push a shop for personal gain.
- Counting votes does not work. Asking for first-hand details, checking landmarks on foot and asking about the owner does.
- Ask anyone what they recommend, what rating they give and which place is bad. It goes into your notebook, and a board that only you see appears above that shop.
- You get 8 questions a day (small talk is free), and buying ends the day. A good shop visited twice becomes trusted.
- Bargain by typing or picking a line. A good reason brings the price down in real steps, the same reason works only once, and every shopkeeper has a last price that never moves, however often you ask. Promise to come daily, really come back, and you get a regular price. An invented price from another shop is called out, a real one works.
- The cheapest shop can be the worst one.
- The ending shows who knew, who guessed and who had a hidden reason, and AI reviews your questioning. It also shows the money you saved.
- Know a good street vendor? Open the map (M), press "Add a vendor", tap a green place and write the name, price and your rating. A stall with that name appears in the city, and you can visit and talk to the seller. Vendors are saved in your browser.
- "Take it to your real city" turns it into a 7-day plan for the place you are really moving to.

Controls: WASD or arrow keys to move, Shift to run, Space to jump, F to take or leave a vehicle, drag to look around, click to walk or drive there, E to interact, M for the map, Esc for settings (sound, AI voice, mic language, graphics).

## How AI is used

| Part | Job |
|---|---|
| Six locals (AI) | Each gets a personality, private facts and a private motive. They answer any question, dodge, get nervous, and confess when pressed. |
| Eight people passing by (AI) | Each has one place they recommend and one they warn against. Some were really there, some only repeat what others say. |
| Vendors you add (AI) | Talk about their stall using only what you wrote. A price you did not write is never made up. |
| Shopkeepers (AI) | Each has a temper and bargains in their own words. The AI decides what kind of argument you made. The code decides the price, so nobody can talk the AI below the secret lowest price. |
| Real city plan (AI) | Writes 7 days of steps, questions for locals and warning signs. It never names a real shop, because it cannot check one. |
| Voice | Deepgram reads every reply aloud with real Hindi voices, one fixed voice per person, and turns your speech into text (Nova-3, Hindi and English mixed). Without a Deepgram key the browser voices speak and Whisper on Groq listens. |
| Structured output | Each reply returns the spoken line, the shop recommended or warned against and a mood. The mood changes the character in 3D. |
| Review (AI) | Reads the whole conversation against the truth and picks your sharpest question. |
| Game code | Owns shop quality, prices, days and winning. The AI cannot change the truth. |

If the AI cannot be reached, a short scripted reply keeps the game playable and is labelled on screen.

## Run it

Needs Node 22.9 or newer.

```
npm install
```

Copy `.env.example` to `.env`, add your `GROQ_API_KEY` (or `ANTHROPIC_API_KEY` to use Claude) and your `DEEPGRAM_API_KEY` for the voices and the mic, then:

```
npm start
```

Open http://localhost:4321. Run the rules check with `npm test`.

## Deploy

Import the repository on Vercel with the "Other" preset and set `GROQ_API_KEY` (or `ANTHROPIC_API_KEY`) and `DEEPGRAM_API_KEY` as environment variables. `public/` is served as the site and `api/ai.js`, `api/speak.js` and `api/voice.js` as functions. The mic needs the Groq key. `CLAUDE_MODEL` is optional and defaults to `claude-opus-5-6`.

## Built with

Three.js, the Groq API (or the Claude API), the Deepgram API and plain JavaScript. Most of the city and every sound is generated in code; downloaded materials, people and props are credited in [ASSETS.md](ASSETS.md). Built with help from Claude Code.
