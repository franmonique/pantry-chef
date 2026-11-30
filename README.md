# Pantry Chef

A personal recipe app (installable PWA) that runs on free services:

- **Pantry checklist:** tick what you have at home, and it syncs between your phone and laptop.
- **Ideas:** recipes ranked by how many of their ingredients you already have. You can filter by category, by how many items you're missing, and by source.
- **One recipe database, three sources:** [TheMealDB](https://www.themealdb.com) (about 800 recipes with photos), [RecipeNLG](https://recipenlg.cs.put.poznan.pl) (a subset you choose) and **your own recipes**.
- **Templates per category:** Main dishes, Side dishes, Soups & salads, Breakfasts, Snacks & starters, Desserts, Breads & baked goods, Beverages, Basics & pantry. Every recipe has the same common fields, and each category adds its own (oven temp, rise time, chill time, served hot/cold…).
- **Your photos:** take a photo of any recipe when you make it (useful for RecipeNLG recipes, which have no images).
- **Nutrition estimates** from [Open Food Facts](https://world.openfoodfacts.org): look up an ingredient once and every recipe that uses it gets calories and macros.
- **Favourites, "I made this", ratings and notes** on any recipe. Imported recipes can be copied into your own editable version.
- **Works offline** for recipes you've already opened. Pantry changes are queued and synced when you're back online.

Stack: React + Vite + TypeScript, `vite-plugin-pwa`, Supabase (Postgres, Auth, Storage).

---

## 1. Create the Supabase project (free)

1. Sign up at <https://supabase.com> and click **New project**. Pick a region close to you and save the database password somewhere safe.
2. Open **SQL Editor → New query**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.
3. Do the same with [`supabase/seed.sql`](supabase/seed.sql). This adds about 185 common ingredients to the pantry checklist.
4. Go to **Authentication → Sign In / Providers → Email**:
   - For a personal app you can turn **Confirm email** off, so you can sign in straight away.
5. Go to **Project Settings → API Keys** (older dashboards: **Settings → API**) and copy:
   - the **Project URL**
   - the **anon / publishable** key (used by the app; safe to publish)
   - the **service_role / secret** key (used **only** by the import scripts; never put this in the app or in git)

## 2. Run it on your computer

Requires Node.js 20+.

```bash
cd ~/Documents/pantry-chef
cp .env.example .env      # then fill in the values from step 1.5
npm install
npm run dev               # opens http://localhost:5173
```

Create your account on the sign-in screen. Then, in Supabase, go to **Authentication → Sign In / Providers** and turn off **Allow new users to sign up** so nobody else can register.

## 3. Load the recipes

### TheMealDB (about 800 recipes with photos, about 1 minute)

```bash
npm run import:mealdb
# or preview without uploading:  npm run import:mealdb -- --dry-run   (writes out/themealdb.json)
```

The import uses the free test key `1` and is safe to re-run (it updates rather than duplicates).

### RecipeNLG (choose how many)

1. Download the dataset from <https://recipenlg.cs.put.poznan.pl>. You must accept its terms: **non-commercial research/educational use only**, which covers a personal app.
2. Unzip it to get `RecipeNLG_dataset.csv` (about 2.2 million recipes, about 2 GB, no photos).
3. Import a subset. The free Supabase database is **500 MB**, and 20,000 recipes is a comfortable starting point:

```bash
npm run import:recipenlg -- --file ~/Downloads/RecipeNLG_dataset.csv --limit 20000 --every 50
```

| Option | Meaning |
|---|---|
| `--limit 20000` | how many recipes to import |
| `--every 50` | take every 50th row, so you get a varied mix rather than the first 20,000 |
| `--skip N` | start after row N (the script prints the next value to use) |
| `--category desserts` | import only one category |
| `--max-ingredients 15` | skip very long recipes |
| `--dry-run` | write `out/recipenlg.json` instead of uploading |

Check how much space you've used in Supabase under **Project Settings → Usage** (or **Database → Database size**) before importing more.

RecipeNLG has no categories, so the scripts assign them from keywords in the title (see `src/lib/classify.ts`). A few will be wrong. Copy a recipe to your own version to fix its category.

### Your own recipes

Use the **➕ Add** tab. Pick the category first, because that decides which template fields appear.

## 4. Install on your phone (PWA)

The app has to be served over **HTTPS** to install. Free options:

**GitHub Pages (included workflow):**
1. Move the workflow into place (once), then push the repo to GitHub (see below):
   ```bash
   mkdir -p .github/workflows && mv docs/deploy.yml .github/workflows/deploy.yml
   ```
2. Go to repo **Settings → Pages → Source: GitHub Actions**.
3. Go to **Settings → Secrets and variables → Actions → New repository secret** and add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Every push to `main` builds and deploys the app to `https://<your-username>.github.io/pantry-chef/`.
5. In Supabase, go to **Authentication → URL Configuration** and add that address as the **Site URL**.

**Netlify / Vercel / Cloudflare Pages:** import the repo with build command `npm run build`, output folder `dist`, and the same two `VITE_…` environment variables.

Then open the site on your phone:
- **iPhone (Safari):** Share → **Add to Home Screen**
- **Android (Chrome):** menu → **Install app**

Sign in once on each device. The pantry, recipes, photos and notes sync through Supabase.

## 5. Put it on GitHub

```bash
cd ~/Documents/pantry-chef
git init
git add .
git commit -m "Pantry Chef: first version"
git branch -M main
git remote add origin https://github.com/<your-username>/pantry-chef.git
git push -u origin main
```

`.gitignore` already excludes `.env` (your keys), `node_modules`, build output and the RecipeNLG CSV. Before your first push, run `git status` and check that `.env` is **not** listed.

---

## How it works

```
Phone / laptop (PWA, offline cache)
      │ HTTPS
      ├── GitHub Pages / Netlify  → serves the app files
      ├── Supabase                → Postgres (recipes, pantry), login, photo storage
      └── Open Food Facts         → nutrition lookups (free, no key)

Your computer (one-off):  import scripts → TheMealDB API + RecipeNLG CSV → Supabase
```

**Database tables** (`supabase/schema.sql`):

| Table | What it holds |
|---|---|
| `ingredients` | Master list of normalised names ("tomato", "green onion"), pantry group, staple flag, grams per piece, and nutrition per 100 g |
| `recipes` | All recipes. `source` = `themealdb` / `recipenlg` / `mine`. `details` holds the category template fields |
| `recipe_ingredients` | Each ingredient line: original text, quantity, unit, and a link to `ingredients` |
| `pantry` | What you have (per user) |
| `recipe_meta` | Your layer on any recipe: photo, favourite, times made, rating, notes |
| Storage bucket `photos` | Your photos, private, one folder per user |

**Matching:** `suggest_recipes()` (SQL function) counts how many of each recipe's ingredients are in your pantry. It ignores staples (salt, pepper, oil, water, sugar, flour) and sorts by fewest missing items. Ingredient names from every source pass through the same normaliser (`src/lib/normalize.ts`), so "Spring Onions", "scallions" and "green onion" all match. To teach it new spellings, add them to `SYNONYMS`.

**Nutrition:** on a recipe page, tap **Look up** next to an ingredient, then search Open Food Facts and pick a product (or type values in by hand). The values are saved on the ingredient, so you only do this once per ingredient. Quantities are converted to grams (cups, tbsp and so on assume the density of water, and "1 egg" uses the item weight you enter). The results are an **estimate**.

**Templates:** defined in `src/lib/templates.ts`. To add a field, add it to the category's `fields` list. The form and recipe page pick it up automatically, with no database change needed.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | local dev server |
| `npm run build` | type-check and production build to `dist/` |
| `npm test` | unit tests (parsing, normalising, categories, nutrition, importers) |
| `npm run import:mealdb` | import TheMealDB |
| `npm run import:recipenlg -- --file …` | import a RecipeNLG subset |
| `npm run build:seed` | regenerate `supabase/seed.sql` from `scripts/data/common-ingredients.ts` |

## Free-tier notes

- Supabase free projects **pause after about a week with no activity**. Open the Supabase dashboard and click **Restore**; your data is kept. Using the app regularly keeps it awake.
- Free limits (check the current numbers on supabase.com/pricing): 500 MB database, 1 GB file storage. Photos are shrunk to about 200 KB before upload.
- Data licences: TheMealDB (free API, please credit it), RecipeNLG (non-commercial only), Open Food Facts (ODbL; credit shown in the app). Keep this a personal project unless you change data sources.
