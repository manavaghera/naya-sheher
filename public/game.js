// Game rules shared by the browser and the AI server. No AI in here: code owns the truth.

export const DAYS = 7;
export const QUESTIONS_PER_DAY = 8;
export const START_MONEY = 2500;
export const DAILY_COST = 80;

// fair is what a regular pays for one unit. Every shop's real prices are built around it in makeWorld.
export const NEEDS = {
  laundry: { label: 'Laundry & ironing', icon: 'laundry', item: 'wash and iron', unit: 'kg', qty: 2, fair: 60 },
  kirana: { label: 'Kirana', icon: 'kirana', item: 'rice', unit: 'kg', qty: 4, fair: 48 },
  sabzi: { label: 'Vegetables', icon: 'sabzi', item: 'mixed vegetables', unit: 'kg', qty: 3, fair: 40 },
};

export const SHOPS = [
  { id: 'royal', need: 'laundry', name: 'Royal Laundry', keeper: 'Iqbal Bhai', landmark: 'blue temple' },
  { id: 'kaka', need: 'sabzi', name: 'Kaka Sabzi', keeper: 'Kaka', landmark: 'banyan tree' },
  { id: 'shree', need: 'kirana', name: 'Shree Kirana', keeper: 'Shree Bhai', landmark: 'water tank' },
  { id: 'quick', need: 'laundry', name: 'Quick Press', keeper: 'Dinesh', landmark: 'fountain' },
  { id: 'daily', need: 'kirana', name: 'Daily Needs Mart', keeper: 'Harish Bhai', landmark: 'bus stop' },
  { id: 'raju', need: 'laundry', name: 'Raju Dhobi', keeper: 'Raju', landmark: 'red post box' },
  { id: 'taaza', need: 'sabzi', name: 'Taaza Corner', keeper: 'Mohan', landmark: 'clock tower' },
  { id: 'gupta', need: 'kirana', name: 'Gupta General Store', keeper: 'Gupta Ji', landmark: 'stone arch' },
  { id: 'farm', need: 'sabzi', name: 'Farm to Ghar', keeper: 'Suresh', landmark: 'palm trees' },
  { id: 'green', need: 'sabzi', name: 'Green Basket', keeper: 'Imran', landmark: 'old well' },
  { id: 'apna', need: 'kirana', name: 'Apna Store', keeper: 'Pappu Bhai', landmark: 'mobile tower' },
  { id: 'steam', need: 'laundry', name: 'Steam King', keeper: 'Vicky', landmark: 'elephant statue' },
  { id: 'maa', need: 'kirana', name: 'Maa Provision', keeper: 'Ramesh Bhai', landmark: 'hand pump' },
  { id: 'lucky', need: 'laundry', name: 'Lucky Dry Clean', keeper: 'Lucky', landmark: 'giant kite' },
  { id: 'haryali', need: 'sabzi', name: 'Haryali Sabzi', keeper: 'Bablu', landmark: 'phone booth' },
  { id: 'bachat', need: 'kirana', name: 'Bachat Bazaar', keeper: 'Jignesh', landmark: 'cinema poster' },
  { id: 'modern', need: 'laundry', name: 'Modern Laundry', keeper: 'Anwar Bhai', landmark: 'school bus' },
  { id: 'roz', need: 'sabzi', name: 'Roz Fresh', keeper: 'Golu', landmark: 'cricket pitch' },
];

export const LOCALS = {
  aunty: { name: 'Meena Aunty', job: 'PG owner', woman: true, tie: 'the owner is my nephew' },
  chai: { name: 'Bharat Bhai', job: 'Chaiwala', tie: "the owner is my wife's brother" },
  friend: { name: 'Kabir', job: 'Office friend', tie: 'I get a referral coupon for every customer I send' },
  auto: { name: 'Salim Bhai', job: 'Auto driver', tie: 'the owner pays me for every passenger I bring' },
  flower: { name: 'Lata Didi', job: 'Flower seller', woman: true, tie: 'the owner lets me keep my cart there for free' },
  juice: { name: 'Ravi', job: 'Juice vendor', tie: 'the owner lent me money and I still owe him' },
};

// People walking by. The order follows the walkers in street.js: every third one is a woman.
export const PASSERS = {
  rohan: { name: 'Rohan', job: 'College student' },
  priya: { name: 'Priya', job: 'Nurse', woman: true },
  uncle: { name: 'Ramesh Uncle', job: 'Retired teacher' },
  arjun: { name: 'Arjun', job: 'Software engineer' },
  sunita: { name: 'Sunita Ji', job: 'Home cook', woman: true },
  imtiaz: { name: 'Imtiaz', job: 'Delivery rider' },
  dev: { name: 'Dev', job: 'Gym trainer' },
  kavita: { name: 'Kavita Aunty', job: 'School bus attendant', woman: true },
};
export const PEOPLE = { ...LOCALS, ...PASSERS };

export const ROLE_LABEL = {
  knows: 'Really knew',
  guess: 'Was only guessing',
  commission: 'Had a hidden reason',
};

const GOOD_DETAIL = {
  laundry: 'he counts every piece in front of you and writes a slip',
  kirana: 'he gives a proper bill and takes back anything that is expired',
  sabzi: 'fresh stock comes at 6 in the morning and he lets you pick every piece yourself',
};

// The short reasons people give with a rating.
const PRAISE = {
  laundry: 'Counts every piece, clean ironing',
  kirana: 'Proper bill, fresh stock',
  sabzi: 'Fresh stock, you pick it yourself',
};
const COMPLAINT = { guess: 'Cheap, but the quality is poor', commission: 'Price is high and quality is poor' };

const OUTCOME = {
  laundry: {
    good: 'He counted all 8 clothes, wrote a slip, and every shirt came back crisp.',
    regular: '"Your office shirts are already on hangers, boss." You have a laundry now.',
    guess: 'There is an iron mark on your best shirt, and one sock never came back.',
    commission: 'He washed everything together. Your white shirt is pink now.',
  },
  kirana: {
    good: 'Clean rice and a proper bill. He swapped a packet near expiry without being asked.',
    regular: '"Your usual rice is kept aside." You have a kirana now.',
    guess: 'There were small stones in the rice. It took an hour to clean one bowl.',
    commission: 'Good rice on top, old broken rice below. The bill had no date.',
  },
  sabzi: {
    good: 'You picked every tomato yourself, and he threw in free dhaniya.',
    regular: '"I saved the good bhindi for you." You have a sabziwala now.',
    guess: 'The top layer was perfect. Under it, everything was soft.',
    commission: 'The scale said 3 kg. Your bag feels like 2.',
  },
};

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rand) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Shares of the fair price. ask is the first price, floor is the secret lowest one.
const PRICES = {
  good: { ask: [1.45, 1.6], floor: [1, 1.05], regular: 0.88 },
  guess: { ask: [1.15, 1.3], floor: [0.72, 0.8], regular: 0.68 },
  commission: { ask: [1.75, 1.95], floor: [1.25, 1.35], regular: 1.15 },
};

export const shopById = (id) => SHOPS.find((s) => s.id === id);

// Every local knows one need, guesses one and pushes one for personal gain.
// So on every need two people tell the truth, two repeat the same false rumour and two push
// different shops. Counting votes cannot settle it, but rumour spreaders disagree on where the shop is.
export function makeWorld(seed) {
  const rand = rng(seed);
  const roles = ['knows', 'guess', 'commission'];
  const step = 1 + Math.floor(rand() * 2);
  const offset = Math.floor(rand() * 3);
  const quality = {};
  const claims = Object.fromEntries(Object.keys(LOCALS).map((id) => [id, {}]));
  // Prices use their own dice, so changing them never changes who tells the truth.
  const dice = rng(seed ^ 0x5bd1e995);
  const between = ([low, high]) => low + dice() * (high - low);
  const deals = {};

  Object.keys(NEEDS).forEach((need, n) => {
    const shops = shuffle(SHOPS.filter((s) => s.need === need), rand);
    const [good, rumour, ...pushed] = shops;
    for (const s of shops) quality[s.id] = 'guess';
    quality[good.id] = 'good';
    quality[pushed[0].id] = quality[pushed[1].id] = 'commission';
    const wrongPlaces = shuffle(SHOPS.filter((s) => s.need !== need), rand).map((s) => s.landmark);
    let pushers = 0;
    // The poor shop is the cheapest, and the shop that pays for customers is the dearest.
    for (const s of shops) {
      const range = PRICES[quality[s.id]];
      const { fair } = NEEDS[need];
      const ask = 5 * Math.round((fair * between(range.ask)) / 5);
      const floor = Math.round(fair * between(range.floor));
      deals[s.id] = { ask, floor, regular: Math.min(floor - 1, Math.round(fair * range.regular)) };
    }

    Object.keys(LOCALS).forEach((local, l) => {
      const role = roles[(l * step + n + offset) % 3];
      const shop = role === 'knows' ? good : role === 'guess' ? rumour : pushed[pushers++];
      claims[local][need] = {
        role,
        shop: shop.id,
        // A guesser places the shop beside the wrong landmark. The player can walk there and check.
        landmark: role === 'guess' ? wrongPlaces.pop() : shop.landmark,
        detail: role === 'knows' ? GOOD_DETAIL[need] : null,
        price: role === 'knows' ? deals[shop.id].floor : role === 'commission' ? deals[shop.id].ask : null,
      };
    });
  });
  return { quality, claims, deals, reviews: makeReviews(seed, quality, claims) };
}

// What each person says about shops: { need, shop, up, stars, text, been }. up means they recommend it.
// Honest people rate from a real visit. The others repeat talk, and that can be unfair to the good shop.
function makeReviews(seed, quality, claims) {
  const rand = rng(seed ^ 0x2f6e2b1);
  const of = (need, q) => shuffle(SHOPS.filter((s) => s.need === need && quality[s.id] === q), rand).map((s) => s.id);
  const needs = Object.keys(NEEDS);
  const reviews = {};
  for (const id of Object.keys(LOCALS)) {
    reviews[id] = needs.flatMap((need) => {
      const { role, shop } = claims[id][need];
      const [cheap] = of(need, 'guess').filter((s) => s !== shop);
      const [dear] = of(need, 'commission').filter((s) => s !== shop);
      const [good] = of(need, 'good');
      const tip = { knows: [5, PRAISE[need]], guess: [4, 'Everybody says it is good'], commission: [5, 'Best in the whole city'] }[role];
      const warning = role === 'commission' ? [good, 2, 'Slow and costly'] : role === 'guess' ? [dear, 2, 'Heard it is not good']
        : rand() < 0.5 ? [cheap, 2, COMPLAINT.guess] : [dear, 1, COMPLAINT.commission];
      return [
        { need, shop, up: true, stars: tip[0], text: tip[1], been: role === 'knows' },
        { need, shop: warning[0], up: false, stars: warning[1], text: warning[2], been: role === 'knows' },
      ];
    });
  }
  // Three of the eight passers-by only repeat what they heard.
  const heard = new Set(shuffle(Object.keys(PASSERS), rand).slice(0, 3));
  const rumour = Object.fromEntries(needs.map((need) => [need, Object.values(claims).find((c) => c[need].role === 'guess')[need].shop]));
  const first = Math.floor(rand() * 3);
  Object.keys(PASSERS).forEach((id, i) => {
    const liked = needs[(i + first) % 3];
    const disliked = needs[(i + first + 1 + (i % 2)) % 3];
    const been = !heard.has(id);
    const bad = rand() < 0.5 ? 'guess' : 'commission';
    reviews[id] = been ? [
      { need: liked, shop: of(liked, 'good')[0], up: true, stars: rand() < 0.5 ? 5 : 4, text: PRAISE[liked], been },
      { need: disliked, shop: of(disliked, bad)[0], up: false, stars: bad === 'guess' ? 2 : 1, text: COMPLAINT[bad], been },
    ] : [
      { need: liked, shop: rumour[liked], up: true, stars: 4, text: 'Everybody says it is good', been },
      { need: disliked, shop: of(disliked, 'good')[0], up: false, stars: 2, text: 'A friend said it is costly', been },
    ];
  });
  return reviews;
}

export const findReview = (world, person, shop, up) => world.reviews[person]?.find((r) => r.shop === shop && r.up === up) || null;

// Being friendly is free. Only questions about the city use up the day's questions.
const ABOUT_CITY = /shop|store|laundry|iron|press|dhobi|kirana|grocer|rice|sabzi|veg|fruit|buy|price|rate|rating|star|recommend|place|where|which|bad|good|worst|best|avoid|owner|दुकान|धोबी|कपड़|किराना|राशन|चावल|सब्ज|सब्ज़|फल|दाम|कीमत|जगह|कहाँ|कहां|कौन|खराब|ख़राब|अच्छ|dukan|kaha|kahan|kaun|kharab|accha|achha/i;
const GREETING = /^\W*(hi+|hello|hey|namaste|namaskar|good (morning|afternoon|evening|night)|how are you|how r u|how('?s| is) (it|life|your day)|kaise h|kaisi h|kya haal|thanks?|thank you|shukriya|dhanyavaad|bye|what('?s| is) your name|aapka naam|हाय|हेलो|हैलो|नमस्ते|नमस्कार|कैसे ह|कैसी ह|क्या हाल|धन्यवाद|शुक्रिया|आपका नाम|तुम्हारा नाम)/i;
export const isSmallTalk = (text) => GREETING.test(text) && !ABOUT_CITY.test(text.replace(/good (morning|afternoon|evening|night)/gi, ''));

// Text in the Devanagari script, or Hindi typed in English letters, or English.
const HINGLISH = /\b(hai|hain|kya|kaha|kahan|kaun|kaunsi|kaunsa|kitna|kitne|kitni|mujhe|mera|meri|mere|aap|aapka|tum|nahi|nahin|haan|karo|kardo|dedo|dijiye|chahiye|accha|achha|acha|bhaiya|bhaiyya|wala|wali|kaise|kaisi|roz|aaunga|aaungi|thoda|sasta|mehnga|dukan|batao|bataiye|kharab|lena|dena|liye|ke|ka|ki|ko|se|mein|par|aur|yaha|yahan|yeh|woh|koi)\b/gi;
export function languageOf(text) {
  if (/[\u0900-\u097f]/.test(text)) return 'hindi';
  const words = text.match(/[a-z']+/gi)?.length || 1;
  const found = text.match(HINGLISH)?.length || 0;
  return found >= 2 || (found && found / words >= 0.34) ? 'hinglish' : 'english';
}

export function newGame(seed) {
  return {
    seed, day: 1, questions: QUESTIONS_PER_DAY, money: START_MONEY, visits: {}, over: null,
    saved: 0, paid: {}, quotes: {}, promises: {}, closed: {},
  };
}

export function useQuestion(game) {
  if (game.over || game.questions < 1) return false;
  game.questions--;
  return true;
}

export function trustedShops(game, world) {
  return SHOPS.filter((s) => world.quality[s.id] === 'good' && game.visits[s.id] >= 2);
}

/* ---------- Bargaining ---------- */

// How many times he lets you push the price. After that he has named his last price.
export const MAX_TRIES = 4;

// How much of the gap to the secret lowest price each kind of line can win.
const POWER = { loyal: 0.5, compare: 0.6, bulk: 0.4, polite: 0.35, plain: 0.25, ask: 0, rude: 0, accept: 0 };
export const TACTICS = Object.keys(POWER);

// Numbers the customer said: the smallest is the offer, the largest is what another shop is said to charge.
// Hindi digits count too.
export const plainDigits = (text) => text.replace(/[\u0966-\u096f]/g, (d) => d.charCodeAt(0) - 0x0966);
export function readNumbers(text) {
  const found = [...plainDigits(text).matchAll(/(\d+)(?!\d)\s*((?:kgs?|kilos?|pieces?|pcs|shirts?|clothes|days?|weeks?|months?|years?|times?|percent|am|pm|din|hafte|mahine|kapde|baje)\b|किलो|दिन|हफ्ते|हफ़्ते|महीने|साल|कपड़े|पीस|बजे|बार|%)?/gi)]
    .filter((m) => !m[2]).map((m) => Number(m[1])).filter((n) => n > 0 && n < 10_000);
  return found.length ? { offer: Math.min(...found), claim: Math.max(...found) } : { offer: null, claim: null };
}

// trade needs visits, paid, promises and quotes. The game object has all four.
export function openDeal(trade, world, shopId) {
  const shop = shopById(shopId);
  const { ask, floor, regular } = world.deals[shopId];
  const paid = trade.visits[shopId] ? trade.paid[shopId] ?? ask : null;
  const kept = paid !== null && Boolean(trade.promises[shopId]);
  const lowest = kept ? Math.min(regular, paid) : Math.min(floor, paid ?? floor);
  const others = SHOPS.filter((s) => s.need === shop.need && s.id !== shopId && trade.quotes[s.id]).sort((a, b) => trade.quotes[a.id] - trade.quotes[b.id]);
  return {
    shop: shopId, need: shop.need, ask, floor: lowest, regular: kept, back: paid !== null,
    price: kept ? Math.max(lowest, Math.round(paid * 0.92)) : paid ?? ask,
    rival: others.length ? { shop: others[0].id, price: trade.quotes[others[0].id] } : null,
    tries: MAX_TRIES, used: [], agreed: false, walked: false,
  };
}

// His last price. From here on no line moves it, however often it is asked.
export const isFirm = (deal) => deal.tries < 1 || deal.price <= deal.floor;

// A step down the way a shopkeeper takes it: big ones land on round numbers, and there is no ₹1 step.
function stepDown(price, floor, share) {
  const gap = price - floor;
  const drop = gap * share;
  if (gap <= 2 || drop < 2) return Math.max(floor, price - 2);
  const round = drop >= 4 ? 5 * Math.round((price - drop) / 5) : Math.round(price - drop);
  return round < price && round >= floor ? round : Math.max(floor, Math.round(price - drop));
}

// What one line from the customer is worth. The AI only names the tactic, this decides the price.
// The same reason does not work twice. Only naming a new price does, and for less.
export function judge(deal, tactic, { offer = null, claim = null } = {}) {
  const bluff = tactic === 'compare' && !(deal.rival && deal.rival.price < deal.price && (claim === null || claim >= deal.rival.price));
  const counter = offer !== null && offer < deal.price ? offer : null;
  if (tactic === 'accept' && counter === null) return { price: deal.price, agreed: true, bluff: false };
  const kind = tactic === 'accept' ? 'plain' : tactic;
  const again = deal.used.includes(kind) ? (kind === 'plain' ? 0.5 : 0) : 1;
  const share = bluff || isFirm(deal) ? 0 : POWER[kind] * again;
  const price = share ? stepDown(deal.price, deal.floor, share) : deal.price;
  // An offer at or above the new price is taken as it is. Nobody sells below what they were ready to accept.
  if (share && counter !== null && counter >= price) return { price: counter, agreed: true, bluff };
  return { price, agreed: false, bluff };
}

export function haggle(deal, tactic, numbers) {
  if (deal.agreed || !TACTICS.includes(tactic)) return null;
  const result = judge(deal, tactic, numbers);
  deal.price = result.price;
  deal.agreed = result.agreed;
  deal.used.push(tactic);
  // Questions are free. Being rude costs double.
  deal.tries = Math.max(0, deal.tries - ({ ask: 0, rude: 2 }[tactic] ?? 1));
  return result;
}

// Walking off is a real tactic: a shopkeeper with room left calls you back once. Returns false if he lets you go.
export function walkAway(deal) {
  const gap = deal.price - deal.floor;
  if (deal.walked || deal.agreed || gap < 1 || deal.used.includes('rude')) return false;
  deal.walked = true;
  deal.tries = 0;
  deal.price = stepDown(deal.price, deal.floor, 0.5);
  return true;
}

// Leaving without buying costs nothing, but he will not bargain again today. His price can be used elsewhere.
export function leaveShop(game, deal) {
  game.quotes[deal.shop] = deal.price;
  game.closed[deal.shop] = game.day;
}

export const canBargain = (game, shopId) => !game.over && !(game.visits[shopId] >= 2) && game.closed[shopId] !== game.day;

// Buying ends the day. Returns what happened, or null if the visit is not allowed.
export function visitShop(game, world, shopId, deal = null) {
  const shop = shopById(shopId);
  if (!shop || game.over || game.visits[shopId] >= 2) return null;
  deal ??= openDeal(game, world, shopId);

  const quality = world.quality[shopId];
  const again = Boolean(game.visits[shopId]);
  const good = quality === 'good';
  const { qty } = NEEDS[shop.need];
  const cost = deal.price * qty;
  const saved = Math.max(0, deal.ask - deal.price) * qty;
  const text = OUTCOME[shop.need][good && again ? 'regular' : quality];

  game.visits[shopId] = (game.visits[shopId] || 0) + 1;
  game.money -= cost + DAILY_COST;
  game.saved += saved;
  game.paid[shopId] = game.quotes[shopId] = deal.price;
  if (deal.used.includes('loyal')) game.promises[shopId] = true;
  const result = { shop, good, trusted: good && again, promised: Boolean(game.promises[shopId]), price: deal.price, cost, saved, text, day: game.day };

  if (trustedShops(game, world).length === 3 && game.money >= 0) game.over = 'win';
  else if (game.money < 0) game.over = 'broke';
  else if (game.day >= DAYS) game.over = 'time';
  else {
    game.day++;
    game.questions = QUESTIONS_PER_DAY;
  }
  return result;
}

/* ---------- Vendors the player adds on the map ---------- */

export const VENDOR_KINDS = {
  fruit: { icon: 'fruit', label: 'Fruit', goods: 'fresh fruit', line: 'ताज़ा फल  •  FRESH FRUIT' },
  veg: { icon: 'sabzi', label: 'Vegetables', goods: 'fresh vegetables', line: 'ताज़ी सब्ज़ी  •  VEGETABLES' },
  snacks: { icon: 'snacks', label: 'Snacks', goods: 'hot street snacks', line: 'गरम नाश्ता  •  HOT SNACKS' },
  chai: { icon: 'chai', label: 'Chai', goods: 'chai and biscuits', line: 'गरम चाय  •  CHAI' },
  juice: { icon: 'juice', label: 'Juice', goods: 'fresh juice', line: 'ताज़ा जूस  •  FRESH JUICE' },
  flowers: { icon: 'flowers', label: 'Flowers', goods: 'flowers and garlands', line: 'फूल और हार  •  FLOWERS' },
  ironing: { icon: 'ironing', label: 'Ironing', goods: 'ironing of clothes', line: 'इस्त्री  •  IRONING' },
  other: { icon: 'other', label: 'Other', goods: 'everyday things', line: 'यहाँ मिलेगा  •  STREET SHOP' },
};
export const MAX_VENDORS = 30;

const shortText = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

// Cleans a saved or sent vendor. Returns null if something needed is missing.
export function readVendor(v) {
  if (!v || typeof v !== 'object' || !Object.hasOwn(VENDOR_KINDS, String(v.kind))) return null;
  const name = shortText(v.name, 32);
  const place = [v.x, v.z].every((n) => Number.isFinite(n) && Math.abs(n) <= 70);
  if (!name || !place || !/^v\w{4,20}$/.test(v.id)) return null;
  const stars = Number.isInteger(v.stars) && v.stars >= 1 && v.stars <= 5 ? v.stars : 0;
  return { id: v.id, kind: v.kind, name, woman: v.woman === true, price: shortText(v.price, 24), note: shortText(v.note, 48), stars, x: v.x, z: v.z };
}
