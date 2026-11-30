// Shared helpers for the import scripts: Supabase client + batched upserts.
import 'dotenv/config';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { CategoryKey } from '../../src/lib/templates';

export interface ImportIngredient {
  raw: string;
  name: string;          // normalised name ('' if unknown)
  quantity: number | null;
  unit: string;
  note: string;
}

export interface ImportRecipe {
  source: 'themealdb' | 'recipenlg';
  external_id: string;
  title: string;
  category: CategoryKey;
  cuisine: string | null;
  description?: string | null;
  image_url: string | null;
  servings?: number | null;
  steps: string[];
  tags: string[];
  source_url: string | null;
  video_url?: string | null;
  details?: Record<string, unknown>;
  ingredients: ImportIngredient[];
}

export function parseArgs(argv = process.argv.slice(2)): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      out[key] = next;
      i++;
    } else out[key] = true;
  }
  return out;
}

export function getClient(): SupabaseClient {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env (see README).');
    process.exit(1);
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

export function writeDryRun(name: string, recipes: ImportRecipe[]) {
  mkdirSync('out', { recursive: true });
  const file = `out/${name}.json`;
  writeFileSync(file, JSON.stringify(recipes, null, 2));
  const byCat: Record<string, number> = {};
  for (const r of recipes) byCat[r.category] = (byCat[r.category] ?? 0) + 1;
  console.log(`Dry run: ${recipes.length} recipes written to ${file}`);
  console.table(byCat);
}

const chunk = <T,>(arr: T[], n: number) =>
  Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

/** Returns a map name -> id, creating any ingredients that don't exist yet. */
async function ensureIngredients(db: SupabaseClient, names: string[]): Promise<Map<string, number>> {
  const ids = new Map<string, number>();
  const unique = [...new Set(names.filter(Boolean))];
  for (const part of chunk(unique, 100)) {
    const { error: insErr } = await db
      .from('ingredients')
      .upsert(part.map((name) => ({ name })), { onConflict: 'name', ignoreDuplicates: true });
    if (insErr) throw insErr;
    const { data, error } = await db.from('ingredients').select('id,name').in('name', part);
    if (error) throw error;
    for (const row of data ?? []) ids.set(row.name, row.id);
  }
  return ids;
}

/** Upsert a batch of recipes and replace their ingredient lines. */
export async function upsertRecipes(db: SupabaseClient, recipes: ImportRecipe[]): Promise<number> {
  if (recipes.length === 0) return 0;
  const ingIds = await ensureIngredients(db, recipes.flatMap((r) => r.ingredients.map((i) => i.name)));

  const rows = recipes.map((r) => ({
    owner_id: null,
    source: r.source,
    external_id: r.external_id,
    title: r.title.slice(0, 300),
    category: r.category,
    cuisine: r.cuisine,
    description: r.description ?? null,
    image_url: r.image_url,
    servings: r.servings ?? null,
    steps: r.steps,
    tags: r.tags,
    source_url: r.source_url,
    video_url: r.video_url ?? null,
    details: r.details ?? {},
  }));
  const { data: saved, error } = await db
    .from('recipes')
    .upsert(rows, { onConflict: 'source,external_id' })
    .select('id,external_id');
  if (error) throw error;
  const idByExt = new Map((saved ?? []).map((s) => [s.external_id as string, s.id as string]));

  const recipeIds = [...idByExt.values()];
  for (const part of chunk(recipeIds, 200)) {
    const { error: delErr } = await db.from('recipe_ingredients').delete().in('recipe_id', part);
    if (delErr) throw delErr;
  }

  const lines = recipes.flatMap((r) =>
    r.ingredients.map((ing, position) => ({
      recipe_id: idByExt.get(r.external_id)!,
      ingredient_id: ing.name ? ingIds.get(ing.name) ?? null : null,
      position,
      raw: ing.raw.slice(0, 500),
      quantity: ing.quantity,
      unit: ing.unit || null,
      note: ing.note || null,
    })),
  );
  for (const part of chunk(lines, 1000)) {
    const { error: lineErr } = await db.from('recipe_ingredients').insert(part);
    if (lineErr) throw lineErr;
  }
  return recipes.length;
}
