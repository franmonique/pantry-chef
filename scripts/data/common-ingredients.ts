// Common ingredients shown in the pantry checklist. Names must already be normalised
// (see src/lib/normalize.ts). Format: name | piece grams (weight of one item, optional).
// Staples are ignored when matching recipes (you're assumed to always have them).

export const STAPLES = ['salt', 'black pepper', 'water', 'vegetable oil', 'olive oil', 'ice', 'sugar', 'all-purpose flour'];

export const COMMON: Record<string, string[]> = {
  produce: [
    'onion|150', 'garlic|5', 'green onion|15', 'shallot|30', 'tomato|120', 'potato|200', 'sweet potato|250',
    'carrot|70', 'celery|40', 'sweet pepper|150', 'chili pepper|15', 'scotch bonnet pepper|10', 'cucumber|300',
    'lettuce|300', 'cabbage|900', 'spinach', 'callaloo', 'kale', 'broccoli|300', 'cauliflower|600', 'zucchini|200',
    'eggplant|300', 'pumpkin', 'squash', 'christophene|300', 'okra|12', 'green bean', 'corn|150', 'pea',
    'mushroom|20', 'avocado|200', 'lime|65', 'lemon|85', 'orange|150', 'banana|120', 'green banana|150',
    'plantain|250', 'breadfruit|1500', 'dasheen|300', 'yam|400', 'cassava|400', 'apple|180', 'mango|300',
    'pineapple|900', 'papaya|500', 'passion fruit|20', 'coconut|400', 'ginger', 'cilantro', 'parsley', 'thyme',
    'basil', 'mint', 'chives', 'rosemary', 'bay leaf|0.2', 'beet|130', 'radish|10', 'arugula', 'berry',
    'strawberry|12', 'grape|5', 'watermelon',
  ],
  dairy_eggs: [
    'egg|50', 'milk', 'butter', 'heavy cream', 'cream', 'sour cream', 'yogurt', 'cheddar', 'mozzarella',
    'parmesan', 'cream cheese', 'feta', 'evaporated milk', 'condensed milk', 'coconut milk',
  ],
  meat_fish: [
    'chicken breast|200', 'chicken thigh|120', 'chicken|1500', 'chicken wing|90', 'ground beef', 'beef',
    'stewing beef', 'pork', 'ground pork', 'pork chop|200', 'bacon|25', 'ham', 'sausage|70', 'lamb', 'goat',
    'saltfish', 'salmon|150', 'tuna', 'fish', 'shrimp|12', 'crab', 'smoked herring',
  ],
  grains_pasta: [
    'rice', 'brown rice', 'pasta', 'noodle', 'bread|30', 'tortilla|45', 'oats', 'cornmeal', 'couscous', 'quinoa',
    'breadcrumbs', 'all-purpose flour', 'self-rising flour', 'whole wheat flour',
  ],
  beans_canned: [
    'red kidney bean', 'black bean', 'chickpea', 'lentil', 'black-eyed pea', 'pigeon pea', 'canned tomato',
    'tomato paste', 'tomato sauce', 'sardine', 'corned beef', 'baked bean', 'chicken stock', 'beef stock',
    'vegetable stock', 'stock cube|10',
  ],
  baking: [
    'sugar', 'brown sugar', 'powdered sugar', 'honey', 'baking powder', 'baking soda', 'yeast', 'vanilla',
    'cocoa powder', 'chocolate', 'cornstarch', 'raisin', 'nut', 'peanut butter', 'almond', 'molasses',
  ],
  spices: [
    'salt', 'black pepper', 'cinnamon', 'nutmeg', 'allspice', 'clove', 'paprika', 'cumin', 'curry powder',
    'turmeric', 'chili powder', 'oregano', 'garlic powder', 'onion powder', 'cayenne pepper', 'mixed spice',
    'bay leaf', 'garam masala', 'seasoning salt',
  ],
  condiments_oils: [
    'vegetable oil', 'olive oil', 'coconut oil', 'soy sauce', 'vinegar', 'ketchup', 'mustard', 'mayonnaise',
    'hot sauce', 'worcestershire sauce', 'browning', 'green seasoning', 'barbecue sauce', 'sesame oil',
  ],
  drinks_other: ['water', 'ice', 'coffee', 'tea', 'rum', 'wine', 'orange juice'],
};
