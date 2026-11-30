import { describe, expect, it } from 'vitest';
import { convertMeal, splitSteps } from './import-themealdb';
import { buildIngredients, convertRow } from './import-recipenlg';

describe('TheMealDB conversion', () => {
  it('splits steps and drops step headers', () => {
    expect(splitSteps('step 1\r\nChop.\r\n\r\nSTEP 2\r\nFry.\r\n3. Serve.')).toEqual(['Chop.', 'Fry.', 'Serve.']);
  });
  it('converts a meal', () => {
    const r = convertMeal({
      idMeal: '52772', strMeal: 'Teriyaki Chicken Casserole', strCategory: 'Chicken', strArea: 'Japanese',
      strInstructions: 'Preheat oven.\r\nBake.', strMealThumb: 'https://x/img.jpg', strTags: 'Meat,Casserole',
      strIngredient1: 'soy sauce', strMeasure1: '3/4 cup', strIngredient2: 'Garlic', strMeasure2: '1 clove',
      strIngredient3: '', strMeasure3: '',
    });
    expect(r.category).toBe('mains');
    expect(r.cuisine).toBe('Japanese');
    expect(r.ingredients).toEqual([
      { raw: '3/4 cup soy sauce', name: 'soy sauce', quantity: 0.75, unit: 'cup', note: '' },
      { raw: '1 clove Garlic', name: 'garlic', quantity: 1, unit: 'clove', note: '' },
    ]);
    expect(r.tags).toEqual(['Chicken', 'Meat', 'Casserole']);
  });
});

describe('RecipeNLG conversion', () => {
  it('matches NER entities to lines', () => {
    const ings = buildIngredients(['2 c. chopped onions', '1/2 c. evaporated milk'], ['onions', 'milk']);
    expect(ings.map((i) => [i.name, i.quantity, i.unit])).toEqual([['onion', 2, 'cup'], ['evaporated milk', 0.5, 'cup']]);
  });
  it('converts a row', () => {
    const r = convertRow(['7', 'Easy Banana Bread', '["3 bananas", "2 c. flour"]', '["Mix.", "Bake."]', 'www.x.com/r', 'Gathered', '["bananas", "flour"]']);
    expect(r?.category).toBe('breads_baked');
    expect(r?.source_url).toBe('https://www.x.com/r');
    expect(r?.ingredients.map((i) => i.name)).toEqual(['banana', 'all-purpose flour']);
  });
});
