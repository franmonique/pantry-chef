import { describe, expect, it } from 'vitest';
import { normalizeName, parseIngredientLine, parseMeasure, parseQuantity } from './normalize';
import { classifyRecipe, mapMealDbCategory } from './classify';
import { sumNutrition, toGrams, perServing } from './nutrition';

describe('parseQuantity', () => {
  it.each([
    ['2 cups flour', 2],
    ['1 1/2 cups', 1.5],
    ['1/2 tsp', 0.5],
    ['½ cup', 0.5],
    ['1½ cups', 1.5],
    ['2-3 cloves', 2.5],
    ['1.5 kg', 1.5],
    ['salt', null],
  ])('%s -> %s', (input, expected) => {
    expect(parseQuantity(input).value).toBe(expected);
  });
});

describe('parseIngredientLine', () => {
  it('splits quantity, unit, text', () => {
    expect(parseIngredientLine('2 tablespoons olive oil')).toEqual({ quantity: 2, unit: 'tbsp', text: 'olive oil' });
    expect(parseIngredientLine('1 (14 oz) can diced tomatoes')).toEqual({ quantity: 1, unit: 'can', text: 'diced tomatoes' });
    expect(parseIngredientLine('3 large eggs')).toEqual({ quantity: 3, unit: '', text: 'large eggs' });
    expect(parseIngredientLine('1 c. sugar')).toEqual({ quantity: 1, unit: 'cup', text: 'sugar' });
  });
  it('parses TheMealDB measures', () => {
    expect(parseMeasure('200g')).toEqual({ quantity: 200, unit: 'g', note: '' });
    expect(parseMeasure('1 tbs')).toEqual({ quantity: 1, unit: 'tbsp', note: '' });
    expect(parseMeasure('To taste')).toEqual({ quantity: null, unit: '', note: 'To taste' });
  });
});

describe('normalizeName', () => {
  it.each([
    ['Tomatoes', 'tomato'],
    ['large ripe tomatoes, diced', 'tomato'],
    ['Spring Onions', 'green onion'],
    ['Plain Flour', 'all-purpose flour'],
    ['chicken thighs', 'chicken thigh'],
    ['Eggs', 'egg'],
    ['fresh coriander', 'cilantro'],
    ['Garlic Clove', 'garlic'],
    ['potatoes', 'potato'],
    ['Black Eyed Peas', 'black-eyed pea'],
    ['onions (finely chopped)', 'onion'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizeName(input)).toBe(expected);
  });
});

describe('classifyRecipe', () => {
  it.each([
    ['Chocolate Chip Cookies', 'desserts'],
    ['Chicken with Garlic Sauce', 'mains'],
    ['Chicken Pot Pie', 'mains'],
    ['Macaroni Pie', 'sides'],
    ['Pumpkin Soup', 'soups_salads'],
    ['Greek Salad', 'soups_salads'],
    ['Banana Bread', 'breads_baked'],
    ['Fluffy Pancakes', 'breakfasts'],
    ['Mango Smoothie', 'beverages'],
    ['Green Seasoning Sauce', 'basics'],
    ['Saltfish Accras', 'snacks'],
    ['Rice and Peas', 'sides'],
    ['Johnny Cakes', 'breads_baked'],
    ['Fish Cakes', 'snacks'],
    ['Beef Stew', 'mains'],
    ['Vanilla Cake with Caramel Sauce', 'desserts'],
  ])('%s -> %s', (title, expected) => {
    expect(classifyRecipe(title)).toBe(expected);
  });
  it('maps TheMealDB categories', () => {
    expect(mapMealDbCategory('Dessert', 'Apple Frangipan Tart')).toBe('desserts');
    expect(mapMealDbCategory('Beef', 'Beef and Mustard Pie')).toBe('mains');
    expect(mapMealDbCategory('Side', 'Roast Potatoes')).toBe('sides');
    expect(mapMealDbCategory('Starter', 'Broccoli & Stilton soup')).toBe('soups_salads');
    expect(mapMealDbCategory('Breakfast', 'Full English')).toBe('breakfasts');
  });
});

describe('nutrition', () => {
  it('converts units', () => {
    expect(toGrams(2, 'tbsp')).toBe(30);
    expect(toGrams(1, 'kg')).toBe(1000);
    expect(toGrams(2, '', 50)).toBe(100);
    expect(toGrams(2, '', null)).toBeNull();
  });
  it('sums and divides per serving', () => {
    const t = sumNutrition([
      { name: 'flour', quantity: 200, unit: 'g', per100: { kcal_100g: 364, protein_100g: 10 } },
      { name: 'egg', quantity: 2, unit: '', piece_grams: 50, per100: { kcal_100g: 143, protein_100g: 12.6 } },
      { name: 'mystery', quantity: 1, unit: 'cup', per100: null },
      { name: 'salt', quantity: 1, unit: 'tsp', per100: { kcal_100g: 0 } },
    ], (n) => n === 'salt');
    expect(Math.round(t.kcal)).toBe(871);
    expect(t.counted).toBe(2);
    expect(t.total).toBe(3);
    expect(t.skipped).toEqual(['mystery']);
    expect(Math.round(perServing(t, 4).kcal)).toBe(218);
  });
});
