// Nutrition: convert recipe quantities to grams and add up per-100 g values.

export interface Per100 {
  kcal_100g: number | null;
  protein_100g: number | null;
  carbs_100g: number | null;
  sugar_100g: number | null;
  fat_100g: number | null;
  fiber_100g: number | null;
  salt_100g: number | null;
}

export interface NutritionLine {
  name: string;
  quantity: number | null;
  unit: string | null;
  piece_grams?: number | null;
  per100?: Partial<Per100> | null;
}

export interface NutritionTotals {
  kcal: number;
  protein: number;
  carbs: number;
  sugar: number;
  fat: number;
  fiber: number;
  salt: number;
  counted: number;   // lines included
  total: number;     // lines considered
  skipped: string[]; // names we couldn't include
}

// Approximate grams per unit. Volume units assume a density of 1 (water); good enough for an estimate.
const UNIT_GRAMS: Record<string, number> = {
  g: 1, kg: 1000, mg: 0.001, oz: 28.35, lb: 453.6,
  ml: 1, l: 1000, tsp: 5, tbsp: 15, cup: 240, fl_oz: 29.6, qt: 946, pt: 473,
  pinch: 0.4, clove: 5, slice: 30, can: 400, stick: 113, handful: 30, bunch: 100, sprig: 1,
};

/** Grams for a quantity + unit, or null if we can't tell. */
export function toGrams(quantity: number | null, unit: string | null, pieceGrams?: number | null): number | null {
  if (quantity == null || !isFinite(quantity)) return null;
  const u = (unit ?? '').trim();
  if (!u || u === 'piece' || u === 'package') {
    return pieceGrams ? quantity * pieceGrams : null;
  }
  const g = UNIT_GRAMS[u];
  return g ? quantity * g : null;
}

/** Sum nutrition for a recipe. Lines without nutrition data or without a usable amount are skipped. */
export function sumNutrition(lines: NutritionLine[], ignore: (name: string) => boolean = () => false): NutritionTotals {
  const t: NutritionTotals = { kcal: 0, protein: 0, carbs: 0, sugar: 0, fat: 0, fiber: 0, salt: 0, counted: 0, total: 0, skipped: [] };
  for (const line of lines) {
    if (ignore(line.name)) continue;
    t.total++;
    const grams = toGrams(line.quantity, line.unit, line.piece_grams);
    const p = line.per100;
    if (grams == null || !p || p.kcal_100g == null) {
      t.skipped.push(line.name);
      continue;
    }
    const f = grams / 100;
    t.kcal += (p.kcal_100g ?? 0) * f;
    t.protein += (p.protein_100g ?? 0) * f;
    t.carbs += (p.carbs_100g ?? 0) * f;
    t.sugar += (p.sugar_100g ?? 0) * f;
    t.fat += (p.fat_100g ?? 0) * f;
    t.fiber += (p.fiber_100g ?? 0) * f;
    t.salt += (p.salt_100g ?? 0) * f;
    t.counted++;
  }
  return t;
}

export function perServing(t: NutritionTotals, servings: number | null | undefined): NutritionTotals {
  const s = servings && servings > 0 ? servings : 1;
  return { ...t, kcal: t.kcal / s, protein: t.protein / s, carbs: t.carbs / s, sugar: t.sugar / s, fat: t.fat / s, fiber: t.fiber / s, salt: t.salt / s };
}
