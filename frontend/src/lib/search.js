// ---------------------------------------------------------------------------
// Velora discovery engine — DEMO IMPLEMENTATION
//
// This preserves the product's dual-thread architecture in the browser:
//   Thread A  language + constraint interpretation (structured intent).
//   Thread B  independent visual analysis of the reference image (palette,
//             tone and detail signals computed on-device with a canvas).
// The two are reconciled with deterministic merge logic: explicit text wins
// over conflicting image-derived attributes, exclusions stay hard exclusions,
// and hard catalogue filters run before any relevance ranking.
//
// No model API is called. Ranking is a local, deterministic approximation, and
// the UI says so. A production build would replace threadA/threadB with model
// service calls while keeping the merge and retrieval contracts below.
// ---------------------------------------------------------------------------

const GARMENT_MAP = {
  kurta: { category: "Ethnic Wear", subcategory: "Kurta Sets" },
  kurtas: { category: "Ethnic Wear", subcategory: "Kurta Sets" },
  kurti: { category: "Ethnic Wear", subcategory: "Kurta Sets" },
  kurtis: { category: "Ethnic Wear", subcategory: "Kurta Sets" },
  saree: { category: "Ethnic Wear", subcategory: "Sarees" },
  sarees: { category: "Ethnic Wear", subcategory: "Sarees" },
  sari: { category: "Ethnic Wear", subcategory: "Sarees" },
  saris: { category: "Ethnic Wear", subcategory: "Sarees" },
  lehenga: { category: "Ethnic Wear", subcategory: "Lehengas" },
  lehengas: { category: "Ethnic Wear", subcategory: "Lehengas" },
  anarkali: { category: "Ethnic Wear", subcategory: "Anarkalis" },
  anarkalis: { category: "Ethnic Wear", subcategory: "Anarkalis" },
  sharara: { category: "Ethnic Wear", subcategory: "Kurta Sets" },
  shararas: { category: "Ethnic Wear", subcategory: "Kurta Sets" },
  dupatta: { category: "Accessories", subcategory: "Dupattas" },
  dupattas: { category: "Accessories", subcategory: "Dupattas" },
  dress: { category: "Western Wear", subcategory: "Dresses" },
  dresses: { category: "Western Wear", subcategory: "Dresses" },
  gown: { category: "Western Wear", subcategory: "Dresses" },
  gowns: { category: "Western Wear", subcategory: "Dresses" },
  shirt: { category: "Western Wear", subcategory: "Shirts" },
  shirts: { category: "Western Wear", subcategory: "Shirts" },
  "t-shirt": { category: "Western Wear", subcategory: "Tops & Shirts" },
  "t-shirts": { category: "Western Wear", subcategory: "Tops & Shirts" },
  tee: { category: "Western Wear", subcategory: "Tops & Shirts" },
  tees: { category: "Western Wear", subcategory: "Tops & Shirts" },
  top: { category: "Western Wear", subcategory: "Tops & Shirts" },
  tops: { category: "Western Wear", subcategory: "Tops & Shirts" },
  blouse: { category: "Western Wear", subcategory: "Tops & Shirts" },
  blouses: { category: "Western Wear", subcategory: "Tops & Shirts" },
  trouser: { category: "Western Wear", subcategory: "Trousers" },
  trousers: { category: "Western Wear", subcategory: "Trousers" },
  pant: { category: "Western Wear", subcategory: "Trousers" },
  pants: { category: "Western Wear", subcategory: "Trousers" },
  chino: { category: "Western Wear", subcategory: "Trousers" },
  chinos: { category: "Western Wear", subcategory: "Trousers" },
  jean: { category: "Western Wear", subcategory: "Denim" },
  jeans: { category: "Western Wear", subcategory: "Denim" },
  denim: { category: "Western Wear", subcategory: "Denim" },
  blazer: { category: "Western Wear", subcategory: "Outerwear" },
  jacket: { category: "Western Wear", subcategory: "Outerwear" },
  coat: { category: "Western Wear", subcategory: "Outerwear" },
  overcoat: { category: "Western Wear", subcategory: "Outerwear" },
  cardigan: { category: "Western Wear", subcategory: "Knitwear" },
  sweater: { category: "Western Wear", subcategory: "Knitwear" },
  knit: { category: "Western Wear", subcategory: "Knitwear" },
  hoodie: { category: "Western Wear", subcategory: "Knitwear" },
  "co-ord": { category: "Western Wear", subcategory: "Co-ords" },
  coord: { category: "Western Wear", subcategory: "Co-ords" },
  loafers: { category: "Footwear", subcategory: "Loafers" },
  loafer: { category: "Footwear", subcategory: "Loafers" },
  shoe: { category: "Footwear" },
  boot: { category: "Footwear" },
  boots: { category: "Footwear" },
  sandal: { category: "Footwear" },
  sandals: { category: "Footwear" },
  heel: { category: "Footwear" },
  heels: { category: "Footwear" },
  slipper: { category: "Footwear" },
  slippers: { category: "Footwear" },
  mule: { category: "Footwear" },
  mules: { category: "Footwear" },
  oxford: { category: "Footwear" },
  oxfords: { category: "Footwear" },
  jutti: { category: "Footwear" },
  juttis: { category: "Footwear" },
  mojari: { category: "Footwear" },
  mojaris: { category: "Footwear" },
  earring: { category: "Accessories", subcategory: "Jewellery" },
  derby: { category: "Footwear", subcategory: "Derbies" },
  shoes: { category: "Footwear" },
  sneakers: { category: "Footwear", subcategory: "Sneakers" },
  sneaker: { category: "Footwear", subcategory: "Sneakers" },
  footwear: { category: "Footwear" },
  watch: { category: "Accessories", subcategory: "Watches" },
  watches: { category: "Accessories", subcategory: "Watches" },
  bag: { category: "Accessories", subcategory: "Bags" },
  bags: { category: "Accessories", subcategory: "Bags" },
  tote: { category: "Accessories", subcategory: "Bags" },
  totes: { category: "Accessories", subcategory: "Bags" },
  earrings: { category: "Accessories", subcategory: "Jewellery" },
  jewellery: { category: "Accessories", subcategory: "Jewellery" },
  jewelry: { category: "Accessories", subcategory: "Jewellery" },
  cap: { category: "Accessories", subcategory: "Caps & Scarves" },
  caps: { category: "Accessories", subcategory: "Caps & Scarves" },
  scarf: { category: "Accessories", subcategory: "Caps & Scarves" },
  scarves: { category: "Accessories", subcategory: "Caps & Scarves" },
  muffler: { category: "Accessories", subcategory: "Caps & Scarves" },
  mufflers: { category: "Accessories", subcategory: "Caps & Scarves" },
  blazers: { category: "Western Wear", subcategory: "Outerwear" },
  jackets: { category: "Western Wear", subcategory: "Outerwear" },
  coats: { category: "Western Wear", subcategory: "Outerwear" },
  sweaters: { category: "Western Wear", subcategory: "Knitwear" },
  hoodies: { category: "Western Wear", subcategory: "Knitwear" },
  "co-ords": { category: "Western Wear", subcategory: "Co-ords" },
  coords: { category: "Western Wear", subcategory: "Co-ords" },
  loafers: { category: "Footwear", subcategory: "Loafers" },
  derbies: { category: "Footwear", subcategory: "Derbies" },
};

const COLOURS = [
  ["marigold", "Yellow"], ["mustard", "Yellow"], ["yellow", "Yellow"], ["haldi", "Yellow"],
  ["sage", "Green"], ["olive", "Green"], ["green", "Green"], ["emerald", "Green"],
  ["ivory", "Ivory"], ["cream", "Ivory"], ["ecru", "Ivory"], ["off-white", "Ivory"], ["white", "White"],
  ["indigo", "Blue"], ["navy", "Blue"], ["blue", "Blue"], ["firozi", "Blue"], ["cobalt", "Blue"], ["teal", "Blue"],
  ["rani", "Pink"], ["pink", "Pink"], ["rose", "Pink"], ["fuchsia", "Pink"], ["magenta", "Pink"],
  ["terracotta", "Rust"], ["rust", "Rust"], ["burnt", "Rust"], ["orange", "Rust"], ["coral", "Rust"],
  ["black", "Black"], ["noir", "Black"],
  ["grey", "Grey"], ["gray", "Grey"], ["charcoal", "Grey"],
  ["beige", "Beige"], ["sand", "Beige"], ["camel", "Beige"], ["tan", "Brown"], ["brown", "Brown"], ["espresso", "Brown"],
  ["gold", "Gold"], ["champagne", "Gold"], ["silver", "Silver"],
];

const OCCASIONS = [
  ["wedding", "Wedding"], ["shaadi", "Wedding"], ["reception", "Wedding"], ["sangeet", "Wedding"],
  ["haldi", "Haldi"], ["mehendi", "Mehendi"], ["mehndi", "Mehendi"],
  ["festive", "Festive"], ["diwali", "Festive"], ["puja", "Festive"], ["eid", "Festive"],
  ["party", "Party"], ["cocktail", "Party"], ["evening", "Party"],
  ["work", "Workwear"], ["office", "Workwear"], ["workwear", "Workwear"], ["formal", "Workwear"],
  ["everyday", "Everyday"], ["casual", "Everyday"], ["daily", "Everyday"], ["college", "Everyday"],
  ["travel", "Travel"], ["vacation", "Travel"], ["resort", "Travel"],
];

const FABRICS = [
  ["cotton", "cotton"], ["linen", "linen"], ["silk", "silk"], ["chanderi", "chanderi"],
  ["organza", "organza"], ["georgette", "georgette"], ["wool", "wool"], ["merino", "merino"],
  ["denim", "denim"], ["chikankari", "chikankari"], ["khadi", "khadi"], ["handloom", "handloom"],
  ["rayon", "rayon"], ["satin", "satin"], ["crepe", "crepe"],
];

const FITS = [
  ["relaxed", "Relaxed"], ["loose", "Relaxed"], ["oversized", "Oversized"],
  ["slim", "Slim"], ["fitted", "Slim"], ["straight", "Straight"],
  ["flared", "Flared"], ["a-line", "Flared"], ["regular", "Regular"],
];

const STOP = new Set([
  "a", "an", "the", "for", "with", "and", "or", "in", "on", "to", "of", "my", "me",
  "i", "want", "looking", "look", "find", "something", "some", "please", "that",
  "this", "is", "under", "below", "less", "than", "upto", "up", "about", "around",
  "occasion", "wear", "wearing", "outfit", "outfits", "piece", "pieces", "style",
  "similar", "like", "picture", "image", "photo", "reference", "relaxed-looking",
]);

// Price phrases need their digits and ₹ intact ("under ₹2,000"), so they get their own cleanup.
const priceText = (s) => s.toLowerCase().replace(/(\d),(?=\d)/g, "$1").replace(/₹/g, " ₹ ").replace(/\s+/g, " ").trim();
const normalise = (s) => s.toLowerCase().replace(/[₹,]/g, " ").replace(/\s+/g, " ").trim();

// Longest key first so "t-shirt" is read as a tee rather than a shirt, and
// "co-ord" before "coord" — both are real catalogue subcategories.
const GARMENT_KEYS = Object.keys(GARMENT_MAP).sort((a, b) => b.length - a.length);
const escapeKey = (k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ---------------------------------------------------------------------------
// Hindi and Hinglish vocabulary. Shoppers type and say "kaala kurta" or
// "काला कुर्ता" as readily as English, while the catalogue is in English, so the
// query is rewritten into the catalogue's own words before interpretation.
// Deterministic on purpose: no model call, no latency, no network.
// ---------------------------------------------------------------------------
const HINDI_ALIASES = {
  // garments
  "कुर्ता": "kurta", "कुर्ते": "kurta", "कुर्ती": "kurti", "कुर्तियां": "kurti",
  "साड़ी": "saree", "साड़ियां": "saree", "सारी": "saree",
  "लहंगा": "lehenga", "लहँगा": "lehenga", "लहंगे": "lehenga",
  "दुपट्टा": "dupatta", "दुपट्टे": "dupatta", "दुप्पटा": "dupatta",
  "अनारकली": "anarkali", "शरारा": "sharara",
  "ड्रेस": "dress", "गाउन": "gown", "शर्ट": "shirt", "टॉप": "top",
  "जींस": "jeans", "जीन्स": "jeans", "पैंट": "pants", "पतलून": "trousers", "ट्राउज़र": "trousers",
  "जैकेट": "jacket", "स्वेटर": "sweater", "ब्लेज़र": "blazer",
  "जूते": "shoes", "जूता": "shoes", "चप्पल": "footwear", "सैंडल": "footwear",
  "बैग": "bag", "थैला": "bag", "घड़ी": "watch", "झुमके": "earrings", "बाली": "earrings",
  "टोपी": "cap", "कपड़ा": "clothing", "कपड़े": "clothing", "पोशाक": "outfit",
  "लिबास": "outfit", "जोड़ा": "outfit", "वस्त्र": "clothing",
  kapda: "clothing", kapada: "clothing", kapde: "clothing", kapdey: "clothing", kapra: "clothing",
  joota: "shoes", joote: "shoes", jutey: "shoes", chappal: "footwear",
  topi: "cap", thaila: "bag", ghadi: "watch", jhumke: "earrings", jhumka: "earrings",
  // colours — the catalogue's families are Yellow, Green, Ivory, White, Blue,
  // Pink, Rust, Black, Grey, Beige, Brown, Gold and Silver.
  "काला": "black", "काली": "black", "काले": "black",
  "सफ़ेद": "white", "सफेद": "white",
  "लाल": "red", "नीला": "blue", "नीली": "blue", "हरा": "green", "हरी": "green",
  "पीला": "yellow", "पीली": "yellow", "गुलाबी": "pink", "नारंगी": "orange",
  "भूरा": "brown", "भूरी": "brown", "सुनहरा": "gold", "सुनहरी": "gold",
  "चांदी": "silver", "चाँदी": "silver", "ग्रे": "grey",
  kala: "black", kaala: "black", kaali: "black", kaale: "black", kale: "black", kaaley: "black",
  safed: "white", safaid: "white",
  laal: "red", lal: "red", neela: "blue", neeli: "blue", nila: "blue", nili: "blue",
  hara: "green", hari: "green", haraa: "green",
  peela: "yellow", peeli: "yellow", pila: "yellow", pili: "yellow",
  gulabi: "pink", narangi: "orange", santri: "orange",
  bhura: "brown", bhoora: "brown", sunehra: "gold", sunehri: "gold", chandi: "silver",
  // occasions
  "शादी": "wedding", shaadi: "wedding", shadi: "wedding", shaadhi: "wedding",
  vivah: "wedding", "विवाह": "wedding", sagai: "wedding", "सगाई": "wedding",
  "हल्दी": "haldi", "मेहंदी": "mehendi", "मेहँदी": "mehendi", "संगीत": "sangeet",
  "दिवाली": "diwali", "त्योहार": "festive", "त्यौहार": "festive", tyohaar: "festive", tyohar: "festive",
  "पूजा": "puja", pooja: "puja", "ईद": "eid",
  "पार्टी": "party", "ऑफिस": "office", "दफ्तर": "office", daftar: "office",
  "रोज़": "everyday", "रोज": "everyday", roz: "everyday", rozana: "everyday", "रोजाना": "everyday",
  "कॉलेज": "college", "यात्रा": "travel", yatra: "travel", "छुट्टी": "travel",
  // fabrics
  "सूती": "cotton", sooti: "cotton", suti: "cotton", "कॉटन": "cotton",
  "रेशम": "silk", resham: "silk", "सिल्क": "silk", "लिनन": "linen",
  "खादी": "khadi", "ऊन": "wool", "ऊनी": "wool", ooni: "wool", "हैंडलूम": "handloom",
  "चिकनकारी": "chikankari",
  // department
  "औरत": "women", "औरतों": "women", "महिला": "women", "महिलाओं": "women",
  aurat: "women", aurton: "women", mahila: "women", mahilaon: "women",
  "लड़की": "women", "लड़कियों": "women", ladki: "women", ladkiyon: "women",
  "आदमी": "men", "आदमियों": "men", "पुरुष": "men",
  aadmi: "men", admi: "men", purush: "men", "लड़का": "men", "लड़कों": "men", ladka: "men", ladkon: "men",
  // plain words
  "सस्ता": "cheap", "सस्ते": "cheap", sasta: "cheap", saste: "cheap",
  "रुपये": "rupees", "रुपए": "rupees", rupaye: "rupees", rupay: "rupees", rupaya: "rupees",
};

const ALIAS_KEYS = Object.keys(HINDI_ALIASES).sort((a, b) => b.length - a.length);
const ALIAS_RE = new RegExp(
  `(?<![\\p{L}\\p{N}-])(${ALIAS_KEYS.map(escapeKey).join("|")})(?![\\p{L}\\p{N}])`,
  "gu",
);

// Word numerals only count when a scale follows ("do hazaar"), so the English
// word "do" is never turned into a number.
const HINDI_NUMERALS = {
  ek: 1, ik: 1, "एक": 1, do: 2, "दो": 2, teen: 3, tin: 3, "तीन": 3,
  char: 4, chaar: 4, "चार": 4, paanch: 5, panch: 5, "पांच": 5, "पाँच": 5,
  chhe: 6, chah: 6, chhah: 6, "छह": 6, saat: 7, "सात": 7,
  aath: 8, "आठ": 8, nau: 9, "नौ": 9, das: 10, "दस": 10,
  dedh: 1.5, "डेढ़": 1.5, dhai: 2.5, "ढाई": 2.5, "ढ़ाई": 2.5,
};
const NUMERAL_KEYS = Object.keys(HINDI_NUMERALS).sort((a, b) => b.length - a.length).map(escapeKey);
const THOUSAND = "hazaar|hazar|hajaar|hajar|thousand|हज़ार|हजार";
const HUNDRED = "sau|सौ|hundred";

const NUMERAL_SCALE_RE = new RegExp(
  `(?<![\\p{L}\\p{N}])(${NUMERAL_KEYS.join("|")})\\s+(${THOUSAND}|${HUNDRED})(?![\\p{L}\\p{N}])`,
  "gu",
);
const DIGIT_SCALE_RE = new RegExp(
  `(?<![\\p{L}\\p{N}])(\\d+(?:\\.\\d+)?)\\s*(${THOUSAND}|${HUNDRED})(?![\\p{L}\\p{N}])`,
  "gu",
);
const RUPEES_AFTER_RE = /(?<![\p{L}\p{N}])(\d+(?:\.\d+)?)\s*(?:rupaye|rupay|rupaya|rupye|rupees|रुपये|रुपए|रूपये)(?![\p{L}\p{N}])/gu;
const UNDER_PHRASE_RE = /(?<![\p{L}\p{N}])(\d+(?:\.\d+)?)\s*(?:se\s+kam|se\s+kum|se\s+neeche|se\s+nice|se\s+andar|tak|तक|से\s+कम|के\s+नीचे)(?![\p{L}\p{N}])/gu;
const OVER_PHRASE_RE = /(?<![\p{L}\p{N}])(\d+(?:\.\d+)?)\s*(?:se\s+zyada|se\s+jyada|se\s+adhik|से\s+ज्यादा|से\s+अधिक|के\s+ऊपर)(?![\p{L}\p{N}])/gu;

const scaleFor = (word) => (/^(sau|सौ|hundred)$/i.test(word) ? 100 : 1000);

/** Rewrite Hindi/Hinglish words into the catalogue's English vocabulary. */
function expandHindi(text = "") {
  let out = String(text).toLowerCase().replace(/।/g, " ");
  // "do hazaar" means two thousand rupees in a shop query, so the scaled value
  // carries the currency marker that keeps a number from being read as a size.
  out = out.replace(NUMERAL_SCALE_RE, (_, numeral, scale) => `₹${HINDI_NUMERALS[numeral] * scaleFor(scale)}`);
  out = out.replace(DIGIT_SCALE_RE, (_, digits, scale) => `₹${Number(digits) * scaleFor(scale)}`);
  out = out.replace(UNDER_PHRASE_RE, (_, digits) => `under ${digits}`);
  out = out.replace(OVER_PHRASE_RE, (_, digits) => `over ${digits}`);
  out = out.replace(RUPEES_AFTER_RE, (_, digits) => `₹${digits}`);
  out = out.replace(ALIAS_RE, (hit) => HINDI_ALIASES[hit.toLowerCase()]);
  return out;
}

/** Normalise any way a shopper names a garment into the catalogue's own values. */
function resolveGarment(text) {
  const t = normalise(text);
  for (const key of GARMENT_KEYS) {
    if (new RegExp(`\\b${escapeKey(key)}\\b`).test(t)) return key;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Budget shorthand. A number only becomes a price ceiling when it is
// unambiguous: an explicit cue ("under", "budget of", "up to"), a currency
// marker (₹ / Rs / INR) or the "k" thousands suffix. A bare number — a size, a
// quantity or a year — is never treated as money.
// ---------------------------------------------------------------------------
const K_SHORTHAND = /(\d+(?:\.\d+)?)\s*k\b/gi;

function toRupees(digits, thousands) {
  const n = parseFloat(digits);
  if (!Number.isFinite(n)) return null;
  return Math.round(thousands ? n * 1000 : n);
}

function parsePrice(text) {
  const t = priceText(text);
  let max = null;
  let min = null;

  const plausible = (v) => v !== null && v >= 100 && v <= 1000000;
  // "from 2020" is a year, not a floor price.
  const yearLike = (digits, thousands, hasCurrency) =>
    !thousands && !hasCurrency && /^\d{4}$/.test(digits) && Number(digits) >= 1900 && Number(digits) <= 2100;

  const noteMax = (value) => {
    if (plausible(value)) max = max === null ? value : Math.min(max, value);
  };
  const noteMin = (value) => {
    if (plausible(value)) min = min === null ? value : Math.max(min, value);
  };

  // 1. Cue words: "under 3000", "up to 3K", "budget of 2000", "less than ₹3,000".
  // A ceiling cue is unambiguous, so "under 2000" is always money.
  let m;
  const maxCueRe = /(?:under|below|less than|cheaper than|no more than|at most|upto|up to|within|max(?:imum)?|budget(?: of)?)\s*(₹|rs\.?|inr|rupees)?\s*(\d+(?:\.\d+)?)\s*(k\b)?/gi;
  while ((m = maxCueRe.exec(t))) {
    noteMax(toRupees(m[2], Boolean(m[3])));
  }

  const minCueRe = /(over|above|more than|min(?:imum)?|starting at|from)\s*(₹|rs\.?|inr|rupees)?\s*(\d+(?:\.\d+)?)\s*(k\b)?/gi;
  while ((m = minCueRe.exec(t))) {
    // "from" and "starting at" are weak cues: "from 2020" is a year, not a floor.
    const weakCue = /^(from|starting at)$/i.test(m[1]);
    if (weakCue && yearLike(m[3], Boolean(m[4]), Boolean(m[2]))) continue;
    noteMin(toRupees(m[3], Boolean(m[4])));
  }

  // 2. Currency markers on their own: "₹2,000", "Rs. 2000", "INR 2000".
  const currencyRe = /(?:₹|rs\.?|inr|rupees)\s*(\d+(?:\.\d+)?)\s*(k\b)?/gi;
  while ((m = currencyRe.exec(t))) noteMax(toRupees(m[1], Boolean(m[2])));

  // 3. Standalone thousands shorthand: "3K", "2k", "2.5K".
  while ((m = K_SHORTHAND.exec(t))) noteMax(toRupees(m[1], true));

  return { max, min };
}

function detectExclusions(text) {
  const colours = new Set();
  const terms = [];
  const re = /(?:not|no|without|avoid|except|exclude|excluding)\s+([a-z-]+)/gi;
  let m;
  while ((m = re.exec(text))) {
    const word = m[1];
    const hit = COLOURS.find(([w]) => w === word);
    if (hit) colours.add(hit[1]);
    else if (!STOP.has(word)) terms.push(word);
  }
  return { colours: [...colours], terms };
}

// ---------------------------------------------------------------------------
// THREAD A — structured language interpretation.
// ---------------------------------------------------------------------------
export function threadA(text = "", imageHint = null) {
  // Hindi and Hinglish are rewritten into catalogue English first, so every
  // signal below (garment, colour, occasion, budget) works in either language.
  const expanded = expandHindi(text);
  const t = normalise(expanded);
  const { max, min } = parsePrice(priceText(expanded));
  const exclusions = detectExclusions(t);

  const garment = resolveGarment(expanded);
  const garmentInfo = garment ? GARMENT_MAP[garment] : null;

  const colours = [...new Set(COLOURS.filter(([w]) => new RegExp(`\\b${w}\\b`).test(t)).map(([, c]) => c))].filter(
    (c) => !exclusions.colours.includes(c)
  );

  const occasions = [...new Set(OCCASIONS.filter(([w]) => new RegExp(`\\b${w}`).test(t)).map(([, o]) => o))];
  const fabrics = [...new Set(FABRICS.filter(([w]) => new RegExp(`\\b${w}`).test(t)).map(([, f]) => f))];
  const fits = [...new Set(FITS.filter(([w]) => new RegExp(`\\b${w}`).test(t)).map(([, f]) => f))];

  let gender = null;
  if (/\b(women|woman|womens|female|her|ladies)\b/.test(t)) gender = "Women";
  else if (/\b(men|man|mens|male|him|gents)\b/.test(t)) gender = "Men";
  else if (/\bunisex\b/.test(t)) gender = "Unisex";

  const keywords = t
    .split(/[^a-z0-9-]+/)
    .filter((w) => w && !STOP.has(w) && w.length > 1)
    .filter((w) => !/^\d+$/.test(w));

  // Explicit text always beats image-derived attributes in the merge below.
  return {
    query: text,
    maxPrice: max,
    minPrice: min,
    category: garmentInfo?.category || null,
    subcategory: garmentInfo?.subcategory || null,
    gender,
    colours,
    exclusions,
    occasions,
    fabrics,
    fits,
    keywords,
    isEmpty: !text.trim() && !imageHint,
    caption:
      imageHint && !text.trim()
        ? "Products matching the reference palette, tone and silhouette signals."
        : text.trim(),
  };
}

// ---------------------------------------------------------------------------
// THREAD B — independent visual analysis of the uploaded reference.
// Uses a small canvas sample. Returns palette + tone + detail signals; it does
// not produce an embedding. The UI labels it as an on-device approximation.
// ---------------------------------------------------------------------------
export function threadB(file) {
  return new Promise((resolve, reject) => {
    if (!file) return resolve(null);
    if (!/^image\//.test(file.type)) return reject(new Error("That file is not an image."));
    if (file.size > 8 * 1024 * 1024) return reject(new Error("Please use an image under 8 MB."));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const size = 48;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);
        const buckets = new Map();
        let rSum = 0, gSum = 0, bSum = 0, satSum = 0, lightSum = 0, edge = 0, n = 0;
        let prev = null;
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i], g = data[i + 1], b = data[i + 2];
          const max = Math.max(r, g, b), min = Math.min(r, g, b);
          const l = (max + min) / 2 / 255;
          const s = max === min ? 0 : (max - min) / (255 - Math.abs(max + min - 255));
          rSum += r; gSum += g; bSum += b; satSum += s; lightSum += l;
          if (prev) {
            edge += Math.abs(r - prev[0]) + Math.abs(g - prev[1]) + Math.abs(b - prev[2]);
          }
          prev = [r, g, b];
          const key = `${Math.round(r / 32)}-${Math.round(g / 32)}-${Math.round(b / 32)}`;
          const cur = buckets.get(key) || { r: 0, g: 0, b: 0, count: 0 };
          cur.r += r; cur.g += g; cur.b += b; cur.count += 1;
          buckets.set(key, cur);
          n++;
        }
        const palette = [...buckets.values()]
          .sort((a, b) => b.count - a.count)
          .slice(0, 3)
          .map((c) => {
            const r = Math.round(c.r / c.count);
            const g = Math.round(c.g / c.count);
            const b = Math.round(c.b / c.count);
            return {
              r, g, b,
              hex: `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`,
              share: Math.round((c.count / n) * 100),
              family: nearestFamily(r, g, b),
            };
          });
        const saturation = satSum / n;
        const brightness = lightSum / n;
        const detail = Math.min(1, edge / (n * 60));
        const families = [...new Set(palette.map((c) => c.family))].filter(Boolean);
        resolve({
          palette,
          families,
          saturation: Math.round(saturation * 100) / 100,
          brightness: Math.round(brightness * 100) / 100,
          detail: Math.round(detail * 100) / 100,
          tone: brightness > 0.68 ? "Light" : brightness < 0.35 ? "Deep" : "Mid",
          patternHint: detail > 0.55 ? "Patterned or textured" : "Solid or softly textured",
          previewUrl: url,
          fileName: file.name,
        });
      } catch {
        reject(new Error("We couldn't read that image. Try a JPG or PNG."));
      }
    };
    img.onerror = () => reject(new Error("That image could not be opened. Try another file."));
    img.src = url;
  });
}

const FAMILY_HEX = {
  Yellow: [233, 190, 80], Green: [140, 160, 120], Ivory: [233, 226, 210], White: [242, 240, 235],
  Blue: [70, 100, 145], Pink: [200, 140, 150], Rust: [180, 105, 75], Black: [45, 45, 48],
  Grey: [140, 142, 140], Beige: [200, 185, 160], Brown: [130, 95, 65], Gold: [200, 168, 100],
  Silver: [180, 183, 188],
};

function nearestFamily(r, g, b) {
  let best = null;
  let bestDist = Infinity;
  Object.entries(FAMILY_HEX).forEach(([family, [fr, fg, fb]]) => {
    const d = (r - fr) ** 2 + (g - fg) ** 2 + (b - fb) ** 2;
    if (d < bestDist) { bestDist = d; best = family; }
  });
  return best;
}

const hexToRgb = (hex) => {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const colourDistance = (a, b) => {
  const [r1, g1, b1] = a;
  const [r2, g2, b2] = b;
  return Math.sqrt(2 * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + 3 * (b1 - b2) ** 2) / 765;
};

// ---------------------------------------------------------------------------
// Deterministic merge: text / explicit filters win over image-derived values.
// ---------------------------------------------------------------------------
function mergeIntent(textIntent, visual, overrides = {}) {
  // An override of null / [] is a deliberate "remove this" from the shopper's editable chips,
  // so only undefined falls back to what Thread A extracted.
  const merged = { ...textIntent, ...Object.fromEntries(Object.entries(overrides).filter(([, v]) => v !== undefined)) };
  if (visual) {
    merged.visualFamilies = visual.families;
    merged.visualTone = visual.tone;
    merged.visualDetail = visual.detail;
    if (!merged.colours?.length && overrides.colours === undefined && !merged.exclusions?.colours?.length) {
      merged.colours = visual.families.slice(0, 2);
      merged.coloursFromImage = true;
    }
  }
  merged.weights = visual ? { text: 0.4, image: 0.6 } : { text: 1, image: 0 };
  return merged;
}

export function textScore(product, intent) {
  const haystack = [
    product.name, product.brand, product.category, product.subcategory,
    product.color, product.colorFamily, product.fabric, product.pattern,
    product.fit, product.length, product.description, product.gender,
    ...(product.occasion || []), ...(product.tags || []),
  ].join(" ").toLowerCase();

  let score = 0;
  let signals = [];

  if (intent.category && product.category === intent.category) { score += 3.2; signals.push(product.category); }
  if (intent.subcategory && product.subcategory === intent.subcategory) { score += 3.6; signals.push(product.subcategory); }
  if (intent.gender && (product.gender === intent.gender)) score += 1.6;

  const colourMatches = (intent.colours || []).filter(
    (c) => product.colorFamily === c || product.color.toLowerCase().includes(c.toLowerCase())
  );
  if (colourMatches.length) { score += 2.2 * colourMatches.length; signals.push(`${colourMatches.join(", ")} palette`); }

  const occMatches = (intent.occasions || []).filter((o) => product.occasion.includes(o));
  if (occMatches.length) { score += 1.9 * occMatches.length; signals.push(occMatches.join(", ")); }

  const fabricMatches = (intent.fabrics || []).filter((f) => product.fabric.toLowerCase().includes(f));
  if (fabricMatches.length) { score += 1.7 * fabricMatches.length; signals.push(fabricMatches.join(", ")); }

  const fitMatches = (intent.fits || []).filter((f) => product.fit.toLowerCase().includes(f.toLowerCase()) || product.fitEase === f.toLowerCase());
  if (fitMatches.length) { score += 1.2; signals.push(`${fitMatches[0]} fit`); }

  const tokens = [...new Set(intent.keywords || [])];
  let tokenHits = 0;
  tokens.forEach((token) => {
    if (token.length < 3) return;
    if (haystack.includes(token)) { tokenHits += 1; }
    else if (token.length > 4 && haystack.includes(token.slice(0, token.length - 1))) { tokenHits += 0.5; }
  });
  score += tokenHits * 1.1;

  // Slight quality prior so equally-matching products surface the better ones.
  score += (product.rating - 4) * 0.5;
  score += Math.min(0.4, product.unitsSold30d / 100);

  return { score, signals: [...new Set(signals)].slice(0, 4) };
}

function visualScore(product, intent, visual) {
  if (!visual) return { score: 0, signals: [] };
  const productRgb = hexToRgb(product.colorHex || "#cccccc");
  const distances = visual.palette.map((c) => colourDistance(productRgb, [c.r, c.g, c.b]));
  const closeness = 1 - Math.min(...distances);
  const familyHit = visual.families.includes(product.colorFamily) ? 0.2 : 0;
  const toneBonus =
    visual.tone === "Light" && ["Ivory", "White", "Beige"].includes(product.colorFamily) ? 0.08 :
    visual.tone === "Deep" && ["Black", "Blue", "Rust", "Brown"].includes(product.colorFamily) ? 0.08 : 0;
  return {
    score: Math.max(0, closeness + familyHit + toneBonus),
    signals: [familyHit ? `${product.colorFamily} palette` : "", visual.detail > 0.55 ? "texture match" : "solid tone"].filter(Boolean),
  };
}

// Strict, non-negotiable constraints. Ranking only ever sees products that
// survive this pass: a ₹3,001 piece can never appear in "under 3K" results.
export function hardFilter(products, intent) {
  const excluded = { price: 0, category: 0, gender: 0, stock: 0, colour: 0, status: 0 };
  const kept = [];
  products.forEach((p) => {
    if (p.status !== "live") { excluded.status += 1; return; }
    if (intent.maxPrice && Number(p.price) > intent.maxPrice) { excluded.price += 1; return; }
    if (intent.minPrice && Number(p.price) < intent.minPrice) { excluded.price += 1; return; }
    if (intent.category && p.category !== intent.category) { excluded.category += 1; return; }
    if (intent.subcategory && p.subcategory !== intent.subcategory) { excluded.category += 1; return; }
    // A explicitly requested department is hard: unisex pieces stay eligible.
    if (intent.gender && p.gender !== intent.gender && p.gender !== "Unisex") { excluded.gender += 1; return; }
    if (intent.exclusions?.colours?.includes(p.colorFamily)) { excluded.colour += 1; return; }
    if (!(Number(p.stock) > 0)) { excluded.stock += 1; return; }
    kept.push(p);
  });
  return { kept, excluded };
}

export function search(products, { query, visual, overrides }) {
  const intent = mergeIntent(threadA(query, visual), visual, overrides);
  const { kept, excluded } = hardFilter(products, intent);
  const results = kept
    .map((p) => {
      const t = textScore(p, intent);
      const v = visualScore(p, intent, visual);
      const total = t.score * intent.weights.text + v.score * 8 * intent.weights.image;
      return {
        product: p,
        score: Math.round(total * 100) / 100,
        signals: [...new Set([...t.signals, ...v.signals])].slice(0, 3),
        colourFromImage: intent.coloursFromImage,
      };
    })
    .sort((a, b) => b.score - a.score);
  return {
    results,
    intent,
    excluded,
    weights: intent.weights,
    noResults: results.length === 0,
  };
}

export function explainIntent(intent) {
  const chips = [];
  if (intent.subcategory) chips.push({ key: "subcategory", label: intent.subcategory });
  else if (intent.category) chips.push({ key: "category", label: intent.category });
  if (intent.gender) chips.push({ key: "gender", label: intent.gender });
  (intent.colours || []).forEach((c) => chips.push({ key: `colour:${c}`, label: c }));
  (intent.occasions || []).forEach((o) => chips.push({ key: `occasion:${o}`, label: o }));
  (intent.fabrics || []).forEach((f) => chips.push({ key: `fabric:${f}`, label: f }));
  (intent.fits || []).forEach((f) => chips.push({ key: `fit:${f}`, label: `${f} fit` }));
  if (intent.maxPrice) chips.push({ key: "maxPrice", label: `Under ${intent.maxPrice}` });
  if (intent.minPrice) chips.push({ key: "minPrice", label: `Over ${intent.minPrice}` });
  (intent.exclusions?.colours || []).forEach((c) => chips.push({ key: `exclude:${c}`, label: `No ${c}` }));
  return chips;
}
