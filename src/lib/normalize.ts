// Ingredient name + quantity normalisation, shared by the app and the import scripts.

const UNICODE_FRACTIONS: Record<string, string> = {
  '½': ' 1/2', '⅓': ' 1/3', '⅔': ' 2/3', '¼': ' 1/4', '¾': ' 3/4',
  '⅕': ' 1/5', '⅛': ' 1/8', '⅜': ' 3/8', '⅝': ' 5/8', '⅞': ' 7/8',
};

const UNIT_ALIASES: Record<string, string> = {
  g: 'g', gr: 'g', gram: 'g', grams: 'g', gm: 'g',
  kg: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg',
  ml: 'ml', millilitre: 'ml', milliliter: 'ml', millilitres: 'ml', milliliters: 'ml',
  l: 'l', litre: 'l', liter: 'l', litres: 'l', liters: 'l',
  tsp: 'tsp', tsps: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp', t: 'tsp',
  tbsp: 'tbsp', tbsps: 'tbsp', tbs: 'tbsp', tbl: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp', tblsp: 'tbsp', T: 'tbsp',
  cup: 'cup', cups: 'cup', c: 'cup',
  oz: 'oz', ounce: 'oz', ounces: 'oz',
  lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb',
  pinch: 'pinch', pinches: 'pinch', dash: 'pinch', dashes: 'pinch',
  clove: 'clove', cloves: 'clove',
  slice: 'slice', slices: 'slice',
  can: 'can', cans: 'can', tin: 'can', tins: 'can',
  bunch: 'bunch', bunches: 'bunch',
  handful: 'handful', handfuls: 'handful',
  piece: 'piece', pieces: 'piece', pc: 'piece', pcs: 'piece', whole: 'piece',
  pkg: 'package', package: 'package', packages: 'package', pkt: 'package', packet: 'package',
  stick: 'stick', sticks: 'stick',
  sprig: 'sprig', sprigs: 'sprig',
  qt: 'qt', quart: 'qt', quarts: 'qt',
  pt: 'pt', pint: 'pt', pints: 'pt',
  'fl oz': 'fl_oz', floz: 'fl_oz',
};

/** Parse "1 1/2", "1/2", "2-3", "1.5", "½" etc. Returns null when no number at the start. */
export function parseQuantity(input: string): { value: number | null; rest: string } {
  let s = input.trim();
  for (const [k, v] of Object.entries(UNICODE_FRACTIONS)) s = s.split(k).join(v);
  s = s.trim();
  const m = s.match(/^(\d+(?:[.,]\d+)?)(?:\s+(\d+)\/(\d+))?(?:\s*\/\s*(\d+))?(?:\s*(?:-|–|to)\s*(\d+(?:[.,]\d+)?(?:\s+\d+\/\d+)?|\d+\/\d+))?/);
  if (!m) return { value: null, rest: s };
  let value: number;
  const whole = parseFloat(m[1].replace(',', '.'));
  if (m[4]) {
    // "1/2" form: m[1] is numerator, m[4] denominator
    value = whole / parseInt(m[4], 10);
  } else if (m[2] && m[3]) {
    value = whole + parseInt(m[2], 10) / parseInt(m[3], 10);
  } else {
    value = whole;
  }
  if (m[5]) {
    // range "2-3": take the average
    const hi = parseQuantity(m[5]).value;
    if (hi != null && hi > value) value = (value + hi) / 2;
  }
  return { value: Math.round(value * 1000) / 1000, rest: s.slice(m[0].length).trim() };
}

/** Normalise a unit string; returns '' when not a unit. */
export function normalizeUnit(u: string): string {
  const clean = u.trim().replace(/\.$/, '');
  if (clean === 'T') return 'tbsp';
  return UNIT_ALIASES[clean.toLowerCase()] ?? '';
}

export interface ParsedLine {
  quantity: number | null;
  unit: string;
  text: string; // remainder after quantity + unit
}

/** "2 large tomatoes, diced" -> { quantity: 2, unit: '', text: 'large tomatoes, diced' } */
export function parseIngredientLine(line: string): ParsedLine {
  const { value, rest } = parseQuantity(line);
  let text = rest.replace(/^\(([^)]*)\)\s*/, ''); // "(14 oz) can tomatoes" -> "can tomatoes"
  let unit = '';
  const um = text.match(/^(fl\.?\s*oz|[A-Za-z]+\.?)(?:\s+|$)/);
  if (um) {
    const n = normalizeUnit(um[1].replace(/\s+/g, ' ').replace('fl. oz', 'fl oz'));
    if (n) {
      unit = n;
      text = text.slice(um[0].length);
    }
  }
  text = text.replace(/^of\s+/i, '').trim();
  return { quantity: value, unit, text };
}

/** Measures from TheMealDB like "1 tbs", "200g", "1/2 cup", "To taste". */
export function parseMeasure(measure: string): { quantity: number | null; unit: string; note: string } {
  const m = (measure ?? '').trim().replace(/(\d)([a-zA-Z])/g, '$1 $2');
  if (!m) return { quantity: null, unit: '', note: '' };
  const p = parseIngredientLine(m);
  return { quantity: p.quantity, unit: p.unit, note: p.text };
}

// Words that describe preparation/size rather than the ingredient itself
const DESCRIPTORS = new Set([
  'fresh', 'freshly', 'large', 'small', 'medium', 'big', 'chopped', 'diced', 'minced', 'sliced', 'grated',
  'shredded', 'crushed', 'ground', 'whole', 'ripe', 'finely', 'roughly', 'thinly', 'coarsely', 'peeled',
  'cooked', 'uncooked', 'raw', 'dried', 'frozen', 'thawed', 'softened', 'melted', 'beaten', 'boneless',
  'skinless', 'lean', 'extra', 'virgin', 'organic', 'canned', 'packed', 'heaping', 'level', 'about',
  'optional', 'plus', 'more', 'to', 'taste', 'for', 'serving', 'and', 'or', 'cut', 'into', 'pieces', 'cubed',
  'halved', 'quartered', 'trimmed', 'rinsed', 'drained', 'washed', 'room', 'temperature', 'cold', 'hot', 'warm',
  'lightly', 'well', 'firmly', 'sifted', 'divided', 'a', 'an', 'the', 'few', 'some', 'good', 'quality', 'of',
]);

const IRREGULAR: Record<string, string> = {
  tomatoes: 'tomato', potatoes: 'potato', leaves: 'leaf', loaves: 'loaf', halves: 'half',
  knives: 'knife', berries: 'berry', cherries: 'cherry', anchovies: 'anchovy', chillies: 'chilli',
  chilies: 'chili', chiles: 'chile', mangoes: 'mango', avocados: 'avocado', radishes: 'radish',
  peaches: 'peach', squashes: 'squash', sandwiches: 'sandwich', dishes: 'dish', molasses: 'molasses',
  hummus: 'hummus', couscous: 'couscous', breadcrumbs: 'breadcrumbs', asparagus: 'asparagus', citrus: 'citrus', swiss: 'swiss',
  grits: 'grits', oats: 'oats', greens: 'greens', noodles: 'noodle', lentils: 'lentil', peas: 'pea',
  'black eyed peas': 'black-eyed pea', 'black-eyed peas': 'black-eyed pea',
};

// Different spellings -> one canonical name
export const SYNONYMS: Record<string, string> = {
  'spring onion': 'green onion', scallion: 'green onion', 'salad onion': 'green onion', chive: 'chives',
  coriander: 'cilantro', 'coriander leaf': 'cilantro', 'fresh coriander': 'cilantro',
  'chilli': 'chili pepper', 'chili': 'chili pepper', 'red chilli': 'chili pepper', 'green chilli': 'chili pepper',
  'chile': 'chili pepper', 'chile pepper': 'chili pepper', 'hot pepper': 'chili pepper', 'scotch bonnet': 'scotch bonnet pepper',
  'bell pepper': 'sweet pepper', 'red pepper': 'sweet pepper', 'green pepper': 'sweet pepper', 'yellow pepper': 'sweet pepper',
  'capsicum': 'sweet pepper',
  'courgette': 'zucchini', 'aubergine': 'eggplant', 'mangetout': 'snow pea',
  'plain flour': 'all-purpose flour', 'flour': 'all-purpose flour', 'all purpose flour': 'all-purpose flour',
  'self raising flour': 'self-rising flour', 'self-raising flour': 'self-rising flour',
  'caster sugar': 'sugar', 'granulated sugar': 'sugar', 'white sugar': 'sugar', 'superfine sugar': 'sugar',
  'icing sugar': 'powdered sugar', "confectioners' sugar": 'powdered sugar', 'confectioners sugar': 'powdered sugar',
  'light brown sugar': 'brown sugar', 'dark brown sugar': 'brown sugar', 'soft brown sugar': 'brown sugar',
  'egg': 'egg', 'eggs': 'egg', 'egg yolk': 'egg', 'egg white': 'egg', 'free-range egg': 'egg',
  'unsalted butter': 'butter', 'salted butter': 'butter', 'margarine': 'butter',
  'whole milk': 'milk', 'semi-skimmed milk': 'milk', 'skimmed milk': 'milk', 'skim milk': 'milk',
  'double cream': 'heavy cream', 'heavy whipping cream': 'heavy cream', 'whipping cream': 'heavy cream', 'single cream': 'cream',
  'minced beef': 'ground beef', 'beef mince': 'ground beef', 'lean ground beef': 'ground beef',
  'minced pork': 'ground pork', 'pork mince': 'ground pork',
  'chicken breasts': 'chicken breast', 'chicken thighs': 'chicken thigh', 'chicken stock': 'chicken stock',
  'chicken broth': 'chicken stock', 'beef broth': 'beef stock', 'vegetable broth': 'vegetable stock',
  'prawn': 'shrimp', 'king prawn': 'shrimp', 'tiger prawn': 'shrimp',
  'garlic clove': 'garlic', 'garlic cloves': 'garlic',
  'olive oil': 'olive oil', 'extra virgin olive oil': 'olive oil', 'vegetable oil': 'vegetable oil',
  'sunflower oil': 'vegetable oil', 'canola oil': 'vegetable oil', 'cooking oil': 'vegetable oil', 'oil': 'vegetable oil',
  'salt': 'salt', 'sea salt': 'salt', 'kosher salt': 'salt', 'table salt': 'salt',
  'black pepper': 'black pepper', 'pepper': 'black pepper', 'ground black pepper': 'black pepper', 'peppercorn': 'black pepper',
  'soy sauce': 'soy sauce', 'soya sauce': 'soy sauce', 'light soy sauce': 'soy sauce', 'dark soy sauce': 'soy sauce',
  'tomato puree': 'tomato paste', 'tinned tomato': 'canned tomato', 'chopped tomato': 'canned tomato',
  'plum tomato': 'tomato', 'cherry tomato': 'tomato',
  'bicarbonate of soda': 'baking soda', 'bicarb': 'baking soda',
  'cornflour': 'cornstarch', 'corn starch': 'cornstarch',
  'parmesan cheese': 'parmesan', 'parmigiano reggiano': 'parmesan',
  'cheddar cheese': 'cheddar', 'mature cheddar': 'cheddar', 'sharp cheddar': 'cheddar',
  'mozzarella cheese': 'mozzarella',
  'lime juice': 'lime', 'lemon juice': 'lemon', 'lemon zest': 'lemon', 'lime zest': 'lime',
  'rocket': 'arugula', 'beetroot': 'beet', 'swede': 'rutabaga', 'yam': 'yam', 'sweet potatoes': 'sweet potato',
  'rice': 'rice', 'white rice': 'rice', 'long grain rice': 'rice', 'basmati rice': 'rice', 'jasmine rice': 'rice',
  'spaghetti': 'pasta', 'penne': 'pasta', 'macaroni': 'pasta', 'fusilli': 'pasta', 'linguine': 'pasta', 'rigatoni': 'pasta',
  'tagliatelle': 'pasta', 'fettuccine': 'pasta', 'farfalle': 'pasta',
  'water': 'water', 'cold water': 'water', 'warm water': 'water', 'boiling water': 'water', 'ice': 'ice',
  'vanilla extract': 'vanilla', 'vanilla essence': 'vanilla', 'vanilla pod': 'vanilla', 'vanilla bean': 'vanilla',
  'red onion': 'onion', 'white onion': 'onion', 'yellow onion': 'onion', 'brown onion': 'onion', 'shallot': 'shallot',
  'stock cube': 'stock cube', 'bouillon cube': 'stock cube', 'chicken stock cube': 'stock cube', 'beef stock cube': 'stock cube',
  'ketchup': 'ketchup', 'tomato ketchup': 'ketchup',
  'green banana': 'green banana', 'green fig': 'green banana',
};

// Names that are already canonical (checked before descriptor words are stripped)
const KEEP = new Set<string>([
  ...Object.values(SYNONYMS),
  'ground beef', 'ground pork', 'ground turkey', 'ground chicken', 'ground lamb', 'whole wheat flour',
  'canned tomato', 'hot sauce', 'cream cheese', 'sour cream', 'cold brew', 'hot chocolate', 'dried fruit',
  'evaporated milk', 'condensed milk', 'coconut milk', 'baking powder', 'baking soda', 'brown sugar',
]);

/** True if the name is one we treat as canonical (e.g. "evaporated milk"). */
export function isKnownName(name: string): boolean {
  return KEEP.has(name);
}

function singularizeWord(w: string): string {
  if (IRREGULAR[w]) return IRREGULAR[w];
  if (w.length <= 3) return w;
  if (/(ss|us|is)$/.test(w)) return w;
  if (/ies$/.test(w)) return w.slice(0, -3) + 'y';
  if (/(ches|shes|xes|zes)$/.test(w)) return w.slice(0, -2);
  if (/oes$/.test(w)) return w.slice(0, -2);
  if (/s$/.test(w)) return w.slice(0, -1);
  return w;
}

/**
 * Turn any ingredient text into a canonical name.
 * "2 Large Ripe Tomatoes, diced" -> "tomato"; "Spring Onions" -> "green onion".
 */
export function normalizeName(input: string): string {
  let s = (input ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  s = s.replace(/\([^)]*\)/g, ' ');           // remove (brackets)
  s = s.split(/[,;]| - | – /)[0];             // drop ", diced" etc.
  s = s.replace(/[^a-z\s'&-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  const full = IRREGULAR[s] ?? s;
  if (SYNONYMS[full]) return SYNONYMS[full];
  if (KEEP.has(full)) return full;
  const fullSingular = [...full.split(' ').slice(0, -1), singularizeWord(full.split(' ').pop()!)].join(' ');
  if (SYNONYMS[fullSingular]) return SYNONYMS[fullSingular];
  if (KEEP.has(fullSingular)) return fullSingular;
  let words = s.split(' ').filter((w) => !DESCRIPTORS.has(w));
  if (words.length === 0) words = s.split(' ');
  const joined = words.join(' ');
  if (IRREGULAR[joined]) return IRREGULAR[joined];
  if (SYNONYMS[joined]) return SYNONYMS[joined];
  // singularise the last word ("chicken thighs" -> "chicken thigh")
  const last = singularizeWord(words[words.length - 1]);
  const result = [...words.slice(0, -1), last].join(' ');
  return SYNONYMS[result] ?? result;
}

export function displayName(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}
