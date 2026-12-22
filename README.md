<p align="center">
  <a href="https://nayasheher.vercel.app/"><img src="docs/banner.webp" width="100%" alt="The words Naya Sheher being painted over a busy street in Vadodara"></a>
</p>

<p align="center">
  <b>You just moved to a new city. Everything is expensive and you know nobody.</b><br>
  Naya Sheher is a 3D browser game about finding cheap, good shops you can trust, before you spend real money.
</p>

<p align="center">
  <a href="https://nayasheher.vercel.app/"><img src="docs/play.svg" width="300" alt="Play the game"></a><br>
  <a href="https://nayasheher.vercel.app/"><b>nayasheher.vercel.app</b></a>
</p>

<p align="center">
  <img src="docs/ticket.svg" width="760" alt="Bus ticket from home to Waghodia Road: 7 days, 2,500 rupees to spend, 6 locals who all sound sure">
</p>

## Watch the 1-minute demo

<a href="https://cdn.jsdelivr.net/gh/manavaghera/naya-sheher@main/demo/naya-sheher-demo-720p.mp4"><img src="docs/video.jpg" width="100%" alt="Play the demo video"></a>

Click the picture to play it, or [download it in full quality](https://github.com/manavaghera/naya-sheher/raw/main/demo/naya-sheher-demo.mp4) (1080p, 23 MB).

## The problem

Students and workers who move to a new city need a laundry, a grocery shop and a vegetable seller in the first week. They don't know the fair price, and they don't know whose advice to trust. One wrong shop costs them money every week.

## The game

You have 7 days and ₹2,500. Turn three good shops into *your* shops.

<table>
<tr>
<td width="55%"><img src="docs/ask-locals.webp" alt="Asking Meena Aunty which kirana shop is good. She answers and the shop goes into the notebook"></td>
<td>
<h3>Ask the locals</h3>
Type or talk, in Hindi or English. AI answers live, and Hindi voices read it aloud. Everybody sounds sure, but for each kind of shop two people really know, two repeat a rumour, and two get something for sending you there.
</td>
</tr>
<tr>
<td><img src="docs/bargain.webp" alt="Bargaining for rice. The price falls from 60 to 55 rupees per kg"></td>
<td>
<h3>Bargain in your own words</h3>
A good reason brings the price down. The same reason works only once, and every shopkeeper has a secret last price. The cheapest shop can also be the worst one.
</td>
</tr>
<tr>
<td><img src="docs/real-map.webp" alt="The real roads are drawn on a map, then the map turns into the 3D city"></td>
<td>
<h3>Walk a real area</h3>
Waghodia Road, New VIP Ring Road, Ajwa Road and Bapod Talav in Vadodara, built from OpenStreetMap. The shop names are invented, so no real business looks bad.
</td>
</tr>
</table>

More to find:

- **Notebook:** what people told you is written down, and appears on a board above the shop that only you see.
- **Your own vendors:** know a good street seller? Press M, add them to the map with a price and a rating, then visit them in the city.
- **The truth:** the last screen shows who knew, who guessed and who had a hidden reason. AI reviews your questions.
- **Your real move:** get a 7-day plan for the city you are really moving to.

| Key | Action | Key | Action |
|---|---|---|---|
| <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> | Move | <kbd>E</kbd> | Talk or enter |
| <kbd>Shift</kbd> | Run | <kbd>F</kbd> | Take a vehicle |
| <kbd>Space</kbd> | Jump | <kbd>M</kbd> | Map |
| Drag | Look around | <kbd>Esc</kbd> | Settings |

## How the AI works

The AI talks. The game code decides. Nobody can sweet-talk the AI into a price below the secret limit or change which shops are good.

```mermaid
flowchart LR
  You([You type or speak]) -->|voice| STT[Deepgram Nova-3<br>speech to text]
  STT --> AI
  You -->|text| AI[Groq or Claude<br>plays the person]
  AI -->|line, mood, shop or argument| Code[Game code<br>price, quality, days]
  Code --> City[3D city<br>and notebook]
  AI -->|reply| TTS[Deepgram Flux<br>Hindi voices]
  TTS --> City
```

| Who | What the AI does |
|---|---|
| Six locals | Each has a personality, private facts and a motive. They dodge, get nervous, and confess when pressed. |
| Eight people passing by | Each recommends one place and warns against another. Some were there, some only heard about it. |
| Shopkeepers | Each has a temper. The AI judges your argument, the code sets the price. |
| Vendors you add | Use only what you wrote. They never make up a price. |
| Final review and city plan | Picks your sharpest question, and writes 7 days of steps without naming real shops. |

If the AI cannot be reached, short scripted replies keep the game playable, and the screen says so.

## Run it

You need Node 22.9 or newer.

```bash
git clone https://github.com/manavaghera/naya-sheher.git
cd naya-sheher
npm install
cp .env.example .env
npm start
```

Put your keys in `.env` before `npm start`, then open http://localhost:4321.

| Key | Used for |
|---|---|
| `GROQ_API_KEY` | The people and shopkeepers. `ANTHROPIC_API_KEY` works too, with Claude. |
| `DEEPGRAM_API_KEY` | The voices and the mic. Without it, the browser speaks and Whisper on Groq listens. |

`npm test` checks the game rules.

**Deploy your own on Vercel:** import this repository with the "Other" preset, add the same keys under Environment Variables, and deploy.

## What's next

- Any area, not only Vadodara
- Shops, prices and reviews added by people who live there, shared with everybody

## Built with

Three.js, Rapier physics, Groq or Claude, Deepgram and plain JavaScript, with no build step. Built in about 4 hours for a hackathon, with help from Claude Code.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Models, materials, typefaces and other credits are in [ASSETS.md](ASSETS.md).
