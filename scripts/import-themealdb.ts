// Import every recipe from TheMealDB (free test key "1") into Supabase.
// Usage:
//   npm run import:mealdb              -> import into Supabase
//   npm run import:mealdb -- --dry-run -> just download + convert, write out/themealdb.json
import { getClient, parseArgs, upsertRecipes, writeDryRun, type ImportRecipe } from './lib/importer';
import { mapMealDbCategory } from '../src/lib/classify';
import { normalizeName, parseMeasure } from '../src/lib/normalize';

const API = `https://www.themealdb.com/api/json/v1/${process.env.THEMEALDB_KEY ?? '1'}`;

async function getJson(url: string): Promise<any> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      return await res.json();
    } catch (e) {
      if (attempt === 3) throw e;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

/** Split TheMealDB's instruction blob into steps, dropping "STEP 1" style headers. */
export function splitSteps(text: string): string[] {
  return (text ?? '')
    .split(/\r?\n+/)
    .map((s) => s.trim())
    .filter((s) => s && !/^(step\s*\d+[:.]?|\d+[.)]?)$/i.test(s))
    .map((s) => s.replace(/^(step\s*\d+[:.)]?\s*|\d+[.)]\s+)/i, ''));
}

export function convertMeal(m: any): ImportRecipe {
  const ingredients = [];
  for (let i = 1; i <= 20; i++) {
    const name = (m[`strIngredient${i}`] ?? '').trim();
    if (!name) continue;
    const measure = (m[`strMeasure${i}`] ?? '').trim();
    const { quantity, unit, note } = parseMeasure(measure);
    ingredients.push({
      raw: [measure, name].filter(Boolean).join(' '),
      name: normalizeName(name),
      quantity,
      unit,
      note,
    });
  }
  const tags = (m.strTags ?? '').split(',').map((t: string) => t.trim()).filter(Boolean);
  return {
    source: 'themealdb',
    external_id: String(m.idMeal),
    title: m.strMeal,
    category: mapMealDbCategory(m.strCategory, m.strMeal),
    cuisine: m.strArea || m.strCountry || null,
    image_url: m.strMealThumb || null,
    steps: splitSteps(m.strInstructions),
    tags: [m.strCategory, ...tags].filter(Boolean),
    source_url: m.strSource || `https://www.themealdb.com/meal/${m.idMeal}`,
    video_url: m.strYoutube || null,
    ingredients,
  };
}

async function main() {
  const args = parseArgs();
  const meals = new Map<string, any>();

  // 1) Search by first letter: returns full recipes
  for (const letter of 'abcdefghijklmnopqrstuvwxyz0123456789') {
    const data = await getJson(`${API}/search.php?f=${letter}`);
    for (const m of data?.meals ?? []) meals.set(m.idMeal, m);
    process.stdout.write(`\rDownloaded ${meals.size} recipes (letter ${letter})   `);
  }
  // 2) Catch anything missed by walking the categories
  const cats = (await getJson(`${API}/list.php?c=list`))?.meals ?? [];
  for (const { strCategory } of cats) {
    const list = (await getJson(`${API}/filter.php?c=${encodeURIComponent(strCategory)}`))?.meals ?? [];
    for (const { idMeal } of list) {
      if (meals.has(idMeal)) continue;
      const full = (await getJson(`${API}/lookup.php?i=${idMeal}`))?.meals?.[0];
      if (full) meals.set(idMeal, full);
    }
  }
  console.log(`\nTotal: ${meals.size} recipes`);

  const recipes = [...meals.values()].map(convertMeal);
  if (args['dry-run']) return writeDryRun('themealdb', recipes);

  const db = getClient();
  let done = 0;
  for (let i = 0; i < recipes.length; i += 100) {
    done += await upsertRecipes(db, recipes.slice(i, i + 100));
    process.stdout.write(`\rImported ${done}/${recipes.length}`);
  }
  console.log('\nDone.');
}

if (process.argv[1]?.includes('import-themealdb')) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
