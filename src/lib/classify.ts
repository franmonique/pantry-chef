import type { CategoryKey } from './templates';

// Specific dish names that would otherwise be misread by the generic rules below.
const OVERRIDES: Array<[CategoryKey, RegExp]> = [
  ['breads_baked', /\b(johnny ?cakes?|coconut bakes?|fried bakes?|bakes and|dominican bakes|hot cross buns?|pancake bread)\b/],
  ['sides', /\b(macaroni pie|rice (and|&|n) peas|peas (and|&|n) rice|mac(aroni)? (and|&|n) cheese|potato salad|garlic bread|cornbread stuffing)\b/],
  ['snacks', /\b(fish ?cakes?|crab ?cakes?|salt ?fish cakes?|accras?|spring rolls?|egg rolls?|cheese straws?)\b/],
  ['desserts', /\b(tea ?cake|cheesecake|coffee cake|rum cake|black cake|fruit ?cake|ice cream|sweet potato pie|pumpkin pie|apple pie|key lime pie|banana bread pudding|bread pudding)\b/],
  ['beverages', /\b(sorrel drink|rum punch|ginger beer|iced tea|hot chocolate(?! fudge| cake| sauce| pudding))\b/],
  ['mains', /\b(pot pie|shepherd'?s pie|cottage pie|meat pie|fish pie|chicken pie|steak (and|&) \w+ pie|pork pie|pasta bake|pizza|lasagne|lasagna|curry|stew|casserole|roast chicken|roast beef|roast pork|burger|sandwich(es)?|spanish tortilla|tacos?|burritos?|enchiladas?|quesadillas?|paella|jambalaya|biryani|pelau|oil down|stir[- ]fry)\b/],
];

// Generic keyword rules, checked in order. First match wins.
const RULES: Array<[CategoryKey, RegExp]> = [
  ['beverages', /\b(smoothie|shake|milkshake|lemonade|punch|cocktail|mocktail|margarita|mojito|daiquiri|sangria|juice|tea|latte|coffee|cocoa|eggnog|drink|spritzer|frappe|soda|cordial|lassi|mauby)\b/],
  ['desserts', /\b(cakes?|cupcakes?|pies?|tarts?|tartlets?|cookies?|brownies?|blondies?|fudge|pudding|custard|mousse|sorbet|gelato|cobbler|crumble|crisp|trifle|tiramisu|pavlova|meringues?|candy|truffles?|toffee|caramels?|dessert|parfait|souffle|eclairs?|donuts?|doughnuts?|macaroons?|macarons?|flan|panna cotta|baklava|churros?|shortbread|sundae|sweets?|confection)\b/],
  ['breakfasts', /\b(pancakes?|waffles?|french toast|omelet|omelette|frittata|scrambled|granola|porridge|oatmeal|overnight oats|breakfast|crepes?|eggs benedict|hash browns?|muesli|cereal|shakshuka)\b/],
  ['breads_baked', /\b(bread|loaf|buns?|rolls?|biscuits?|scones?|muffins?|bagels?|focaccia|ciabatta|baguette|brioche|naan|roti|pitas?|flatbreads?|tortillas?|cornbread|croissants?|pretzels?|crumpets?|sourdough|challah|crackers?|dumplings?)\b/],
  ['soups_salads', /\b(soups?|chowder|bisque|gazpacho|minestrone|broth|consomme|pho|ramen|salads?|slaw|coleslaw)\b/],
  ['basics', /\b(sauce|salsa|dressing|vinaigrette|marinade|rub|seasoning|spice mix|spice blend|stock|gravy|pesto|chutney|relish|pickles?|pickled|jam|jelly|preserves?|marmalade|mayonnaise|mayo|aioli|ketchup|syrup|glaze|frosting|icing|buttercream|pie crust|pastry|dough|curry powder|garam masala|ghee|condiment)\b/],
  ['snacks', /\b(dips?|hummus|guacamole|nachos|chips|crisps|popcorn|trail mix|bites|appetizers?|appetisers?|starters?|canapes?|bruschetta|crostini|samosas?|empanadas?|fritters?|wings|nuggets|skewers?|kebabs?|deviled eggs|devilled eggs|pinwheels|energy balls|bars|nuts|snacks?|tapas|sliders)\b/],
  ['sides', /\b(side|mashed|roasted vegetables|roast potatoes|fries|wedges|fried rice|pilaf|pilau|gratin|steamed|sauteed|glazed carrots|green beans|corn on the cob|plantains?|breadfruit|provisions?|stuffing|polenta|grits|baked beans|refried beans|coleslaw)\b/],
];

/** The main part of a title: "Chicken with garlic sauce" -> "chicken" */
function head(title: string): string {
  return title.split(/\s+(?:with|in|on|over|served|topped|en|con|au|a la)\s+/)[0];
}

function match(text: string, rules: Array<[CategoryKey, RegExp]>, skip: CategoryKey[] = []): CategoryKey | null {
  for (const [cat, re] of rules) {
    if (skip.includes(cat)) continue;
    if (re.test(text)) return cat;
  }
  return null;
}

/** Guess a category from a recipe title (and optional extra text like tags). */
export function classifyRecipe(title: string, extra = ''): CategoryKey {
  const t = title.toLowerCase();
  const h = head(t);
  return (
    match(t, OVERRIDES) ??
    match(h, RULES) ??
    // Words after "with/in" only count for categories that can't be mistaken for a sauce or a drink
    match(`${t} ${extra.toLowerCase()}`, RULES, ['basics', 'beverages', 'desserts']) ??
    'mains'
  );
}

/** Category from the title's main part only, or null. */
export function classifyHead(title: string): CategoryKey | null {
  const t = title.toLowerCase();
  return match(t, OVERRIDES) ?? match(head(t), RULES);
}

/** Map TheMealDB categories to ours, falling back to title keywords. */
export function mapMealDbCategory(mealDbCategory: string | null, title: string): CategoryKey {
  const c = (mealDbCategory ?? '').toLowerCase();
  const guess = classifyRecipe(title);
  const headGuess = classifyHead(title);
  switch (c) {
    case 'dessert':
      return guess === 'breads_baked' || guess === 'beverages' ? guess : 'desserts';
    case 'breakfast':
      return 'breakfasts';
    case 'side':
      return ['soups_salads', 'breads_baked', 'basics'].includes(guess) ? guess : 'sides';
    case 'starter':
      return ['soups_salads', 'basics', 'breads_baked'].includes(guess) ? guess : 'snacks';
    case 'miscellaneous':
    case 'vegan':
    case 'vegetarian':
      return guess;
    default:
      // Beef, Chicken, Lamb, Goat, Pork, Seafood, Pasta: mains unless the title clearly says otherwise
      return headGuess && ['soups_salads', 'basics', 'snacks', 'sides'].includes(headGuess) ? headGuess : 'mains';
  }
}
