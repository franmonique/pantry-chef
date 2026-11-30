// Open Food Facts lookup (free, no key). Data licence: ODbL. https://world.openfoodfacts.org
import type { Per100 } from './nutrition';

export interface OffProduct extends Per100 {
  code: string;
  name: string;
  brand: string | null;
}

const FIELDS = 'code,product_name,brands,nutriments';

function toProduct(p: any): OffProduct | null {
  const n = p?.nutriments ?? {};
  let kcal = num(n['energy-kcal_100g']);
  if (kcal == null && num(n['energy_100g']) != null) kcal = Math.round((num(n['energy_100g'])! / 4.184) * 10) / 10; // kJ -> kcal
  if (kcal == null) return null;
  return {
    code: String(p.code ?? ''),
    name: String(p.product_name || 'Unnamed product'),
    brand: Array.isArray(p.brands) ? p.brands.join(', ') : p.brands ?? null,
    kcal_100g: kcal,
    protein_100g: num(n['proteins_100g']),
    carbs_100g: num(n['carbohydrates_100g']),
    sugar_100g: num(n['sugars_100g']),
    fat_100g: num(n['fat_100g']),
    fiber_100g: num(n['fiber_100g']),
    salt_100g: num(n['salt_100g']),
  };
}

function num(v: unknown): number | null {
  const x = typeof v === 'string' ? parseFloat(v) : (v as number);
  return typeof x === 'number' && isFinite(x) ? x : null;
}

/** Search products by name. Tries the fast search API first, then the classic API. */
export async function searchOpenFoodFacts(query: string, limit = 12): Promise<OffProduct[]> {
  const q = encodeURIComponent(query.trim());
  const urls = [
    `https://search.openfoodfacts.org/search?q=${q}&page_size=${limit}&fields=${FIELDS}&langs=en`,
    `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${q}&search_simple=1&json=1&page_size=${limit}&fields=${FIELDS}`,
  ];
  let lastError: unknown = null;
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Open Food Facts returned ${res.status}`);
      const data = await res.json();
      const items: any[] = data.hits ?? data.products ?? [];
      return items.map(toProduct).filter((p): p is OffProduct => p !== null);
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError ?? new Error('Open Food Facts lookup failed');
}
