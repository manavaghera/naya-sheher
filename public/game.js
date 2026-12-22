// Game rules shared by the browser and the AI server. No AI in here: code owns the truth.

export const DAYS = 7;
export const QUESTIONS_PER_DAY = 5;
export const START_MONEY = 2000;
export const DAILY_COST = 80;

export const NEEDS = {
  barber: { label: 'Barber', icon: '💈', first: 120, regular: 100, bad: 180 },
  kirana: { label: 'Kirana', icon: '🛒', first: 280, regular: 230, bad: 300 },
  sabzi: { label: 'Vegetables', icon: '🥬', first: 150, regular: 120, bad: 180 },
};

export const SHOPS = [
  { id: 'royal', need: 'barber', name: 'Royal Salon', landmark: 'blue temple' },
  { id: 'kaka', need: 'sabzi', name: 'Kaka Sabzi', landmark: 'banyan tree' },
  { id: 'shree', need: 'kirana', name: 'Shree Kirana', landmark: 'water tank' },
  { id: 'handsome', need: 'barber', name: 'Handsome Cuts', landmark: 'fountain' },
  { id: 'daily', need: 'kirana', name: 'Daily Needs Mart', landmark: 'bus stop' },
  { id: 'raju', need: 'barber', name: 'Raju Hair Cutting', landmark: 'red post box' },
  { id: 'taaza', need: 'sabzi', name: 'Taaza Corner', landmark: 'clock tower' },
  { id: 'gupta', need: 'kirana', name: 'Gupta General Store', landmark: 'stone arch' },
  { id: 'farm', need: 'sabzi', name: 'Farm to Ghar', landmark: 'palm trees' },
  { id: 'green', need: 'sabzi', name: 'Green Basket', landmark: 'old well' },
  { id: 'apna', need: 'kirana', name: 'Apna Store', landmark: 'mobile tower' },
  { id: 'style', need: 'barber', name: 'Style King', landmark: 'elephant statue' },
  { id: 'maa', need: 'kirana', name: 'Maa Provision', landmark: 'hand pump' },
  { id: 'lucky', need: 'barber', name: 'Lucky Hair Point', landmark: 'giant kite' },
  { id: 'haryali', need: 'sabzi', name: 'Haryali Sabzi', landmark: 'phone booth' },
  { id: 'bachat', need: 'kirana', name: 'Bachat Bazaar', landmark: 'cinema poster' },
  { id: 'modern', need: 'barber', name: 'Modern Gents Parlour', landmark: 'school bus' },
  { id: 'roz', need: 'sabzi', name: 'Roz Fresh', landmark: 'cricket pitch' },
];

export const LOCALS = {
  aunty: { name: 'Meena Aunty', job: 'PG owner', tie: 'the owner is my nephew' },
  chai: { name: 'Bharat Bhai', job: 'Chaiwala', tie: "the owner is my wife's brother" },
  friend: { name: 'Kabir', job: 'Office friend', tie: 'I get a referral coupon for every customer I send' },
  auto: { name: 'Salim Bhai', job: 'Auto driver', tie: 'the owner pays me for every passenger I bring' },
  flower: { name: 'Lata Didi', job: 'Flower seller', tie: 'the owner lets me keep my cart there for free' },
  juice: { name: 'Ravi', job: 'Juice vendor', tie: 'the owner lent me money and I still owe him' },
};

export const ROLE_LABEL = {
  knows: 'Really knew',
  guess: 'Was only guessing',
  commission: 'Had a hidden reason',
};

const GOOD_DETAIL = {
  barber: 'he asks what length you want first and opens a fresh blade in front of you',
  kirana: 'he gives a proper bill and takes back anything that is expired',
  sabzi: 'fresh stock comes at 6 in the morning and he lets you pick every piece yourself',
};

const OUTCOME = {
  barber: {
    good: 'He asked what length you wanted and opened a fresh blade. You look sharp for work.',
    regular: '"Same as last time, boss?" He remembers you. You have a barber now.',
    guess: 'He watched cricket the whole time. One side is shorter. Your first video call is tomorrow.',
    commission: 'An "imported head massage" you never asked for got added to the bill.',
  },
  kirana: {
    good: 'Proper bill, and he swapped a packet that was near expiry without being asked.',
    regular: '"Your usual doodh and bread are kept aside." You have a kirana now.',
    guess: 'Half the shelf was empty. The biscuits you got expired in August.',
    commission: 'Everything was above MRP. "Cooling charge," he said.',
  },
  sabzi: {
    good: 'You picked every tomato yourself, and he threw in free dhaniya.',
    regular: '"I saved the good bhindi for you." You have a sabziwala now.',
    guess: 'The top layer was perfect. Under it, everything was soft.',
    commission: 'The scale said 1 kg. Your bag feels like 700 grams.',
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

  Object.keys(NEEDS).forEach((need, n) => {
    const shops = shuffle(SHOPS.filter((s) => s.need === need), rand);
    const [good, rumour, ...pushed] = shops;
    for (const s of shops) quality[s.id] = 'guess';
    quality[good.id] = 'good';
    quality[pushed[0].id] = quality[pushed[1].id] = 'commission';
    const wrongPlaces = shuffle(SHOPS.filter((s) => s.need !== need), rand).map((s) => s.landmark);
    let pushers = 0;

    Object.keys(LOCALS).forEach((local, l) => {
      const role = roles[(l * step + n + offset) % 3];
      const shop = role === 'knows' ? good : role === 'guess' ? rumour : pushed[pushers++];
      claims[local][need] = {
        role,
        shop: shop.id,
        // A guesser places the shop beside the wrong landmark. The player can walk there and check.
        landmark: role === 'guess' ? wrongPlaces.pop() : shop.landmark,
        detail: role === 'knows' ? GOOD_DETAIL[need] : null,
      };
    });
  });
  return { quality, claims };
}

export function newGame(seed) {
  return { seed, day: 1, questions: QUESTIONS_PER_DAY, money: START_MONEY, visits: {}, over: null };
}

export function useQuestion(game) {
  if (game.over || game.questions < 1) return false;
  game.questions--;
  return true;
}

export function trustedShops(game, world) {
  return SHOPS.filter((s) => world.quality[s.id] === 'good' && game.visits[s.id] >= 2);
}

// One visit ends the day. Returns what happened, or null if the visit is not allowed.
export function visitShop(game, world, shopId) {
  const shop = shopById(shopId);
  if (!shop || game.over || game.visits[shopId] >= 2) return null;

  const quality = world.quality[shopId];
  const again = Boolean(game.visits[shopId]);
  const good = quality === 'good';
  const need = NEEDS[shop.need];
  const cost = good ? (again ? need.regular : need.first) : need.bad;
  const text = OUTCOME[shop.need][good && again ? 'regular' : quality];

  game.visits[shopId] = (game.visits[shopId] || 0) + 1;
  game.money -= cost + DAILY_COST;
  const result = { shop, good, trusted: good && again, cost, text, day: game.day };

  if (trustedShops(game, world).length === 3 && game.money >= 0) game.over = 'win';
  else if (game.money < 0) game.over = 'broke';
  else if (game.day >= DAYS) game.over = 'time';
  else {
    game.day++;
    game.questions = QUESTIONS_PER_DAY;
  }
  return result;
}
