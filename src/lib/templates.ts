// Recipe templates. Every recipe (TheMealDB, RecipeNLG or your own) uses the same
// common fields; each category adds its own extra fields, stored in recipes.details.

export type CategoryKey =
  | 'mains'
  | 'sides'
  | 'soups_salads'
  | 'breakfasts'
  | 'snacks'
  | 'desserts'
  | 'breads_baked'
  | 'beverages'
  | 'basics';

export type FieldType = 'text' | 'textarea' | 'number' | 'minutes' | 'temperature' | 'select' | 'boolean';

export interface TemplateField {
  key: string;
  label: string;
  type: FieldType;
  options?: string[];
  placeholder?: string;
  unit?: string;
}

export interface CategoryTemplate {
  key: CategoryKey;
  label: string;
  emoji: string;
  /** Extra fields for this category (saved in recipes.details) */
  fields: TemplateField[];
}

const yieldField: TemplateField = { key: 'yield', label: 'Makes', type: 'text', placeholder: 'e.g. 12 cookies, 1 loaf, 2 cups' };
const storageField: TemplateField = { key: 'storage', label: 'Storage', type: 'text', placeholder: 'e.g. Airtight tin, 5 days' };
const makeAheadField: TemplateField = { key: 'make_ahead', label: 'Make ahead / leftovers', type: 'textarea' };
const ovenTemp: TemplateField = { key: 'oven_temp', label: 'Oven temperature', type: 'temperature', unit: '°C' };

export const TEMPLATES: Record<CategoryKey, CategoryTemplate> = {
  mains: {
    key: 'mains',
    label: 'Main dishes',
    emoji: '🍲',
    fields: [
      { key: 'protein', label: 'Main protein', type: 'select', options: ['Chicken', 'Beef', 'Pork', 'Lamb / goat', 'Fish', 'Seafood', 'Eggs', 'Beans / lentils', 'Tofu', 'None'] },
      { key: 'method', label: 'Cooking method', type: 'select', options: ['Stovetop', 'Oven', 'Grill', 'Slow cooker', 'Pressure cooker', 'Air fryer', 'No cook'] },
      { key: 'serve_with', label: 'Serve with', type: 'text', placeholder: 'e.g. rice and peas, green salad' },
      makeAheadField,
    ],
  },
  sides: {
    key: 'sides',
    label: 'Side dishes',
    emoji: '🥔',
    fields: [
      { key: 'pairs_with', label: 'Goes well with', type: 'text', placeholder: 'e.g. grilled fish, stew chicken' },
      { key: 'method', label: 'Cooking method', type: 'select', options: ['Stovetop', 'Oven', 'Grill', 'Steamed', 'Fried', 'No cook'] },
      { key: 'serve_temp', label: 'Served', type: 'select', options: ['Hot', 'Warm', 'Room temperature', 'Cold'] },
    ],
  },
  soups_salads: {
    key: 'soups_salads',
    label: 'Soups & salads',
    emoji: '🥗',
    fields: [
      { key: 'kind', label: 'Type', type: 'select', options: ['Soup', 'Stew / broth', 'Salad', 'Grain / pasta salad'] },
      { key: 'serve_temp', label: 'Served', type: 'select', options: ['Hot', 'Cold', 'Either'] },
      { key: 'dressing', label: 'Dressing / garnish', type: 'text' },
      { key: 'freezes', label: 'Freezes well', type: 'boolean' },
      storageField,
    ],
  },
  breakfasts: {
    key: 'breakfasts',
    label: 'Breakfasts',
    emoji: '🍳',
    fields: [
      { key: 'style', label: 'Style', type: 'select', options: ['Sweet', 'Savoury', 'Drink / smoothie'] },
      { key: 'on_the_go', label: 'Good on the go', type: 'boolean' },
      makeAheadField,
    ],
  },
  snacks: {
    key: 'snacks',
    label: 'Snacks & starters',
    emoji: '🥟',
    fields: [
      yieldField,
      { key: 'serve_temp', label: 'Served', type: 'select', options: ['Hot', 'Room temperature', 'Cold'] },
      { key: 'dip', label: 'Dip / sauce', type: 'text' },
      storageField,
    ],
  },
  desserts: {
    key: 'desserts',
    label: 'Desserts',
    emoji: '🍰',
    fields: [
      yieldField,
      ovenTemp,
      { key: 'pan', label: 'Pan / dish size', type: 'text', placeholder: 'e.g. 20 cm round tin' },
      { key: 'chill_minutes', label: 'Chill / set time', type: 'minutes' },
      storageField,
    ],
  },
  breads_baked: {
    key: 'breads_baked',
    label: 'Breads & baked goods',
    emoji: '🍞',
    fields: [
      yieldField,
      ovenTemp,
      { key: 'rise_minutes', label: 'Rise / proof time', type: 'minutes' },
      { key: 'pan', label: 'Tin / tray', type: 'text', placeholder: 'e.g. 900 g loaf tin' },
      { key: 'leavening', label: 'Leavening', type: 'select', options: ['Yeast', 'Baking powder / soda', 'Sourdough', 'None'] },
      storageField,
    ],
  },
  beverages: {
    key: 'beverages',
    label: 'Beverages',
    emoji: '🥤',
    fields: [
      { key: 'serve_temp', label: 'Served', type: 'select', options: ['Hot', 'Cold', 'Iced', 'Frozen / blended'] },
      { key: 'alcoholic', label: 'Contains alcohol', type: 'boolean' },
      { key: 'glass', label: 'Glass / serving', type: 'text' },
      { key: 'garnish', label: 'Garnish', type: 'text' },
    ],
  },
  basics: {
    key: 'basics',
    label: 'Basics & pantry',
    emoji: '🫙',
    fields: [
      yieldField,
      { key: 'kind', label: 'Type', type: 'select', options: ['Sauce', 'Seasoning / spice mix', 'Dressing', 'Stock', 'Pickle / preserve', 'Dough', 'Other'] },
      { key: 'shelf_life', label: 'Keeps for', type: 'text', placeholder: 'e.g. 2 weeks in the fridge' },
      { key: 'uses', label: 'Use it in', type: 'text' },
    ],
  },
};

export const CATEGORY_ORDER: CategoryKey[] = [
  'mains', 'sides', 'soups_salads', 'breakfasts', 'snacks',
  'desserts', 'breads_baked', 'beverages', 'basics',
];

export const UNITS = ['', 'g', 'kg', 'ml', 'l', 'tsp', 'tbsp', 'cup', 'oz', 'lb', 'pinch', 'piece', 'clove', 'slice', 'can', 'bunch', 'handful'];
