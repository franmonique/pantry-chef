// Import a subset of RecipeNLG (https://recipenlg.cs.put.poznan.pl) into Supabase.
// The dataset (~2.2 million recipes, ~2 GB CSV, no images) must be downloaded by hand
// after accepting its terms (non-commercial research/educational use).
//
// Usage:
//   npm run import:recipenlg -- --file ~/Downloads/RecipeNLG_dataset.csv --limit 20000
// Options:
//   --file <path>        path to RecipeNLG_dataset.csv (required)
//   --limit <n>          max recipes to import (default 20000; keep the free 500 MB DB in mind)
//   --skip <n>           skip the first n rows (to import a different slice later)
//   --every <n>          take only every n-th row, for more variety (default 1)
//   --max-ingredients n  skip recipes with more ingredients than this (default 15)
//   --category <key>     only import one category (e.g. desserts)
//   --dry-run            write out/recipenlg.json instead of uploading
import { createReadStream, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { parse } from 'csv-parse';
import { getClient, parseArgs, upsertRecipes, writeDryRun, type ImportIngredient, type ImportRecipe } from './lib/importer';
import { classifyRecipe } from '../src/lib/classify';
import { isKnownName, normalizeName, parseIngredientLine } from '../src/lib/normalize';
import { COMMON } from './data/common-ingredients';

const COMMON_NAMES = new Set(Object.values(COMMON).flat().map((s) => s.split('|')[0]));
import type { CategoryKey } from '../src/lib/templates';

function parseList(cell: string): string[] {
  if (!cell) return [];
  try {
    const v = JSON.parse(cell);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    // Some rows use Python-style single quotes
    try {
      const v = JSON.parse(cell.replace(/'/g, '"'));
      return Array.isArray(v) ? v.map(String) : [];
    } catch {
      return [];
    }
  }
}

/** Match each ingredient line with the dataset's NER entity (clean name) it contains. */
export function buildIngredients(lines: string[], ner: string[]): ImportIngredient[] {
  const entities = [...ner].sort((a, b) => b.length - a.length);
  return lines.map((raw) => {
    const lower = raw.toLowerCase();
    const entity = entities.find((e) => e && lower.includes(e.toLowerCase()));
    const parsed = parseIngredientLine(raw);
    // Prefer the full line's name when it's a known, more specific ingredient ("evaporated milk" over "milk")
    const fromLine = normalizeName(parsed.text);
    const fromEntity = entity ? normalizeName(entity) : '';
    const name =
      fromLine && (COMMON_NAMES.has(fromLine) || isKnownName(fromLine)) && (!fromEntity || fromLine.includes(fromEntity))
        ? fromLine
        : fromEntity || fromLine;
    return {
      raw,
      name,
      quantity: parsed.quantity,
      unit: parsed.unit,
      note: '',
    };
  });
}

export function convertRow(row: string[]): ImportRecipe | null {
  // Columns: index, title, ingredients, directions, link, source, NER
  const [id, title, ingCell, dirCell, link, , nerCell] = row;
  if (!id || !title) return null;
  const lines = parseList(ingCell);
  const steps = parseList(dirCell);
  if (lines.length === 0 || steps.length === 0) return null;
  const ner = parseList(nerCell);
  const cleanTitle = title.trim().replace(/\s+/g, ' ');
  return {
    source: 'recipenlg',
    external_id: String(id).trim(),
    title: cleanTitle,
    category: classifyRecipe(cleanTitle),
    cuisine: null,
    image_url: null,
    steps,
    tags: [],
    source_url: link ? (link.startsWith('http') ? link : `https://${link}`) : null,
    ingredients: buildIngredients(lines, ner),
  };
}

async function main() {
  const args = parseArgs();
  const file = String(args.file ?? '').replace(/^~(?=$|\/)/, homedir());
  if (!file || !existsSync(file)) {
    console.error('Pass --file <path to RecipeNLG_dataset.csv>. Download it from https://recipenlg.cs.put.poznan.pl');
    process.exit(1);
  }
  const limit = Number(args.limit ?? 20000);
  const skip = Number(args.skip ?? 0);
  const every = Math.max(1, Number(args.every ?? 1));
  const maxIng = Number(args['max-ingredients'] ?? 15);
  const onlyCat = args.category ? (String(args.category) as CategoryKey) : null;
  const dry = Boolean(args['dry-run']);
  const db = dry ? null : getClient();

  const parser = createReadStream(file).pipe(parse({ relax_quotes: true, relax_column_count: true, from_line: 2 }));
  const kept: ImportRecipe[] = [];
  let batch: ImportRecipe[] = [];
  const seen = new Set<string>();
  let rowNo = 0;
  let imported = 0;

  for await (const row of parser as AsyncIterable<string[]>) {
    rowNo++;
    if (rowNo <= skip || (rowNo - skip) % every !== 0) continue;
    const r = convertRow(row);
    if (!r || r.ingredients.length > maxIng || r.ingredients.length < 2) continue;
    if (onlyCat && r.category !== onlyCat) continue;
    // Skip duplicate titles (the dataset has many copies of the same recipe)
    const key = r.title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    if (dry) kept.push(r);
    else {
      batch.push(r);
      if (batch.length === 250) {
        imported += await upsertRecipes(db!, batch);
        batch = [];
        process.stdout.write(`\rImported ${imported}/${limit} (row ${rowNo})`);
      }
    }
    if (kept.length + imported + batch.length >= limit) break;
  }
  if (dry) return writeDryRun('recipenlg', kept);
  imported += await upsertRecipes(db!, batch);
  console.log(`\nDone: ${imported} recipes imported. Next time use --skip ${rowNo} to continue.`);
}

if (process.argv[1]?.includes('import-recipenlg')) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
