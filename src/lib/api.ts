// All reads/writes to Supabase live here.
import { supabase } from './supabase';
import { normalizeName } from './normalize';
import type { CategoryKey } from './templates';
import type { Ingredient, Recipe, RecipeLine, RecipeListItem, RecipeMeta, Source, Suggestion } from './types';
import type { OffProduct } from './openfoodfacts';

function check<T>(res: { data: T | null; error: any }): T {
  if (res.error) throw new Error(res.error.message ?? String(res.error));
  return res.data as T;
}

/** Like check(), but a missing list becomes []. */
function list<T>(res: { data: T[] | null; error: any }): T[] {
  if (res.error) throw new Error(res.error.message ?? String(res.error));
  return res.data ?? [];
}

export async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('Not signed in');
  return id;
}

// ---------------------------------------------------------------------------
// Ingredients
// ---------------------------------------------------------------------------
export async function getCommonIngredients(): Promise<Ingredient[]> {
  return list(await supabase.from('ingredients').select('*').eq('is_common', true).order('name'));
}

export async function getIngredientsByIds(ids: number[]): Promise<Ingredient[]> {
  if (ids.length === 0) return [];
  return list(await supabase.from('ingredients').select('*').in('id', ids));
}

export async function searchIngredients(q: string, limit = 25): Promise<Ingredient[]> {
  const term = q.trim().toLowerCase();
  if (!term) return [];
  return list(
    await supabase.from('ingredients').select('*').ilike('name', `%${term}%`).order('is_common', { ascending: false }).order('name').limit(limit),
  );
}

/** Get ids for names, creating ingredients that don't exist yet. */
export async function ensureIngredients(names: string[]): Promise<Map<string, number>> {
  const unique = [...new Set(names.map(normalizeName).filter(Boolean))];
  const map = new Map<string, number>();
  if (unique.length === 0) return map;
  check(await supabase.from('ingredients').upsert(unique.map((name) => ({ name })), { onConflict: 'name', ignoreDuplicates: true }));
  const rows = list(await supabase.from('ingredients').select('id,name').in('name', unique));
  for (const r of rows) map.set(r.name, r.id);
  return map;
}

export async function saveIngredientNutrition(id: number, p: Partial<OffProduct> & { piece_grams?: number | null }) {
  const patch: Partial<Ingredient> = {
    off_code: p.code ?? null,
    off_name: p.name ? (p.brand ? `${p.name} (${p.brand})` : p.name) : null,
    kcal_100g: p.kcal_100g ?? null,
    protein_100g: p.protein_100g ?? null,
    carbs_100g: p.carbs_100g ?? null,
    sugar_100g: p.sugar_100g ?? null,
    fat_100g: p.fat_100g ?? null,
    fiber_100g: p.fiber_100g ?? null,
    salt_100g: p.salt_100g ?? null,
  };
  if (p.piece_grams !== undefined) patch.piece_grams = p.piece_grams;
  return check(await supabase.from('ingredients').update(patch).eq('id', id).select().single()) as Ingredient;
}

export async function setPieceGrams(id: number, grams: number | null) {
  check(await supabase.from('ingredients').update({ piece_grams: grams }).eq('id', id));
}

// ---------------------------------------------------------------------------
// Pantry
// ---------------------------------------------------------------------------
export async function fetchPantryIds(): Promise<number[]> {
  const rows = list(await supabase.from('pantry').select('ingredient_id'));
  return rows.map((r: { ingredient_id: number }) => r.ingredient_id);
}

export async function addToPantry(ids: number[]) {
  if (ids.length === 0) return;
  const owner_id = await currentUserId();
  check(await supabase.from('pantry').upsert(ids.map((ingredient_id) => ({ owner_id, ingredient_id })), { onConflict: 'owner_id,ingredient_id', ignoreDuplicates: true }));
}

export async function removeFromPantry(ids: number[]) {
  if (ids.length === 0) return;
  check(await supabase.from('pantry').delete().in('ingredient_id', ids));
}

// ---------------------------------------------------------------------------
// Recipes
// ---------------------------------------------------------------------------
export async function suggest(opts: { category?: CategoryKey | null; maxMissing?: number; source?: Source | null; limit?: number; offset?: number }): Promise<Suggestion[]> {
  // Leave out empty filters: GET requests would send them as the text "null"
  const args: Record<string, string | number> = {
    p_max_missing: opts.maxMissing ?? 2,
    p_limit: opts.limit ?? 40,
    p_offset: opts.offset ?? 0,
  };
  if (opts.category) args.p_category = opts.category;
  if (opts.source) args.p_source = opts.source;
  const res = await supabase.rpc('suggest_recipes', args, { get: true }); // GET so the offline cache keeps the last result
  return list(res as { data: Suggestion[] | null; error: any });
}

export async function searchRecipes(opts: {
  q?: string;
  category?: CategoryKey | null;
  source?: Source | null;
  favorites?: boolean;
  page?: number;
  pageSize?: number;
}): Promise<RecipeListItem[]> {
  const size = opts.pageSize ?? 30;
  const from = (opts.page ?? 0) * size;
  const metaSel = opts.favorites ? 'recipe_meta!inner(photo_path,favorite)' : 'recipe_meta(photo_path,favorite)';
  let q = supabase.from('recipes').select(`id,title,category,source,image_url,${metaSel}`);
  if (opts.q?.trim()) q = q.ilike('title', `%${opts.q.trim()}%`);
  if (opts.category) q = q.eq('category', opts.category);
  if (opts.source) q = q.eq('source', opts.source);
  if (opts.favorites) q = q.eq('recipe_meta.favorite', true);
  const rows = list(await q.order('title').range(from, from + size - 1)) as any[];
  return rows.map((r) => ({ ...r, photo_path: r.recipe_meta?.[0]?.photo_path ?? null }));
}

export async function getRecipe(id: string): Promise<{ recipe: Recipe; lines: RecipeLine[]; meta: RecipeMeta | null }> {
  const [recipe, lines, meta] = await Promise.all([
    supabase.from('recipes').select('*').eq('id', id).single(),
    supabase.from('recipe_ingredients').select('*, ingredient:ingredients(*)').eq('recipe_id', id).order('position'),
    supabase.from('recipe_meta').select('*').eq('recipe_id', id).maybeSingle(),
  ]);
  return { recipe: check(recipe) as Recipe, lines: list(lines) as RecipeLine[], meta: check(meta) as RecipeMeta | null };
}

export interface LineInput {
  name: string;
  quantity: number | null;
  unit: string;
  note: string;
}

export function lineRaw(l: LineInput): string {
  const qty = l.quantity != null ? String(+l.quantity.toFixed(3)) : '';
  return [qty, l.unit, l.name, l.note ? `(${l.note})` : ''].filter(Boolean).join(' ');
}

/** Create or update one of your own recipes, replacing its ingredient lines. */
export async function saveMyRecipe(recipe: Partial<Recipe> & { title: string; category: CategoryKey }, lines: LineInput[]): Promise<string> {
  const owner_id = await currentUserId();
  const row = {
    title: recipe.title.trim(),
    category: recipe.category,
    cuisine: recipe.cuisine || null,
    description: recipe.description || null,
    servings: recipe.servings ?? null,
    prep_minutes: recipe.prep_minutes ?? null,
    cook_minutes: recipe.cook_minutes ?? null,
    steps: (recipe.steps ?? []).map((s) => s.trim()).filter(Boolean),
    details: recipe.details ?? {},
    tags: recipe.tags ?? [],
    notes: recipe.notes || null,
    source_url: recipe.source_url || null,
    image_url: recipe.image_url ?? null,
  };
  let id = recipe.id;
  if (id) {
    check(await supabase.from('recipes').update(row).eq('id', id));
  } else {
    const created = check(await supabase.from('recipes').insert({ ...row, owner_id, source: 'mine' }).select('id').single()) as { id: string };
    id = created.id;
  }
  const clean = lines.filter((l) => l.name.trim());
  const ids = await ensureIngredients(clean.map((l) => l.name));
  check(await supabase.from('recipe_ingredients').delete().eq('recipe_id', id));
  if (clean.length) {
    check(
      await supabase.from('recipe_ingredients').insert(
        clean.map((l, position) => ({
          recipe_id: id,
          ingredient_id: ids.get(normalizeName(l.name)) ?? null,
          position,
          raw: lineRaw(l),
          quantity: l.quantity,
          unit: l.unit || null,
          note: l.note || null,
        })),
      ),
    );
  }
  return id!;
}

export async function deleteMyRecipe(id: string) {
  check(await supabase.from('recipes').delete().eq('id', id));
}

// ---------------------------------------------------------------------------
// Your layer on any recipe: favourite, made it, rating, notes, photo
// ---------------------------------------------------------------------------
export async function upsertMeta(recipeId: string, patch: Partial<RecipeMeta>): Promise<RecipeMeta> {
  const owner_id = await currentUserId();
  return check(
    await supabase.from('recipe_meta').upsert({ owner_id, recipe_id: recipeId, ...patch }, { onConflict: 'owner_id,recipe_id' }).select().single(),
  ) as RecipeMeta;
}
