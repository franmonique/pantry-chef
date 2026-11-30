-- Pantry Chef: Supabase schema
-- Run this once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Safe to re-run (uses IF NOT EXISTS / OR REPLACE where possible).

create extension if not exists pg_trgm with schema extensions;  -- fast "contains" search

-- ---------------------------------------------------------------------------
-- Ingredients: master list used by the pantry checklist, recipes and nutrition
-- ---------------------------------------------------------------------------
create table if not exists public.ingredients (
  id            bigint generated always as identity primary key,
  name          text not null unique,          -- normalised, lowercase, singular ("tomato")
  grp           text not null default 'other', -- produce, dairy, meat, seafood, grains, baking, spices, canned, condiments, frozen, beverages, other
  is_common     boolean not null default false,-- shown in the pantry checklist by default
  is_staple     boolean not null default false,-- salt, water, oil... ignored when matching recipes
  piece_grams   numeric,                       -- weight of "1" of this item (1 egg = 50 g), used for nutrition
  -- Nutrition per 100 g (from Open Food Facts or typed in by hand)
  off_code      text,
  off_name      text,
  kcal_100g     numeric,
  protein_100g  numeric,
  carbs_100g    numeric,
  sugar_100g    numeric,
  fat_100g      numeric,
  fiber_100g    numeric,
  salt_100g     numeric,
  created_at    timestamptz not null default now()
);
create index if not exists ingredients_name_trgm_idx on public.ingredients using gin (name extensions.gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- Recipes: one table for every source (themealdb, recipenlg, mine)
-- ---------------------------------------------------------------------------
create table if not exists public.recipes (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid references auth.users(id) on delete cascade, -- null = imported/shared
  source        text not null check (source in ('themealdb', 'recipenlg', 'mine')),
  external_id   text,                          -- id in the source db (prevents duplicates)
  title         text not null,
  category      text not null check (category in (
                  'desserts', 'snacks', 'mains', 'sides', 'breakfasts',
                  'breads_baked', 'beverages', 'soups_salads', 'basics')),
  cuisine       text,
  description   text,
  image_url     text,                          -- online image (TheMealDB) if any
  servings      int,
  prep_minutes  int,
  cook_minutes  int,
  steps         jsonb not null default '[]',   -- ["Chop onions", "Fry..."]
  details       jsonb not null default '{}',   -- category-template fields (oven temp, chill time...)
  tags          text[] not null default '{}',
  notes         text,
  source_url    text,
  video_url     text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (source, external_id)
);
create index if not exists recipes_category_idx on public.recipes (category);
create index if not exists recipes_owner_idx on public.recipes (owner_id);
create index if not exists recipes_title_trgm_idx on public.recipes using gin (title extensions.gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- Recipe ingredients
-- ---------------------------------------------------------------------------
create table if not exists public.recipe_ingredients (
  id            bigint generated always as identity primary key,
  recipe_id     uuid not null references public.recipes(id) on delete cascade,
  ingredient_id bigint references public.ingredients(id) on delete set null,
  position      int not null default 0,
  raw           text not null,                 -- original line: "2 large ripe tomatoes, diced"
  quantity      numeric,
  unit          text,                          -- g, kg, ml, l, tsp, tbsp, cup, oz, lb, pinch, piece...
  note          text
);
create index if not exists recipe_ingredients_recipe_idx on public.recipe_ingredients (recipe_id);
create index if not exists recipe_ingredients_ingredient_idx on public.recipe_ingredients (ingredient_id, recipe_id);

-- ---------------------------------------------------------------------------
-- Pantry: what you have at home
-- ---------------------------------------------------------------------------
create table if not exists public.pantry (
  owner_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  ingredient_id bigint not null references public.ingredients(id) on delete cascade,
  added_at      timestamptz not null default now(),
  primary key (owner_id, ingredient_id)
);

-- ---------------------------------------------------------------------------
-- Your personal layer on ANY recipe: photo when you make it, rating, notes
-- ---------------------------------------------------------------------------
create table if not exists public.recipe_meta (
  owner_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recipe_id     uuid not null references public.recipes(id) on delete cascade,
  photo_path    text,                          -- path in the "photos" storage bucket
  favorite      boolean not null default false,
  times_made    int not null default 0,
  last_made_at  timestamptz,
  rating        int check (rating between 1 and 5),
  my_notes      text,
  updated_at    timestamptz not null default now(),
  primary key (owner_id, recipe_id)
);

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.ingredients        enable row level security;
alter table public.recipes            enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.pantry             enable row level security;
alter table public.recipe_meta        enable row level security;

-- Ingredients: any signed-in user can read, add and update (nutrition lookups)
drop policy if exists ingredients_read  on public.ingredients;
drop policy if exists ingredients_write on public.ingredients;
drop policy if exists ingredients_update on public.ingredients;
create policy ingredients_read   on public.ingredients for select to authenticated using (true);
create policy ingredients_write  on public.ingredients for insert to authenticated with check (true);
create policy ingredients_update on public.ingredients for update to authenticated using (true) with check (true);

-- Recipes: read imported + your own; write only your own
drop policy if exists recipes_read   on public.recipes;
drop policy if exists recipes_insert on public.recipes;
drop policy if exists recipes_update on public.recipes;
drop policy if exists recipes_delete on public.recipes;
create policy recipes_read   on public.recipes for select to authenticated
  using (owner_id is null or owner_id = auth.uid());
create policy recipes_insert on public.recipes for insert to authenticated
  with check (owner_id = auth.uid() and source = 'mine');
create policy recipes_update on public.recipes for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy recipes_delete on public.recipes for delete to authenticated
  using (owner_id = auth.uid());

-- Recipe ingredients follow their recipe
drop policy if exists ri_read  on public.recipe_ingredients;
drop policy if exists ri_write on public.recipe_ingredients;
create policy ri_read on public.recipe_ingredients for select to authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_id
                 and (r.owner_id is null or r.owner_id = auth.uid())));
create policy ri_write on public.recipe_ingredients for all to authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_id and r.owner_id = auth.uid()))
  with check (exists (select 1 from public.recipes r where r.id = recipe_id and r.owner_id = auth.uid()));

-- Pantry + meta: only your own rows
drop policy if exists pantry_own on public.pantry;
create policy pantry_own on public.pantry for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists meta_own on public.recipe_meta;
create policy meta_own on public.recipe_meta for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Photo storage (private bucket, one folder per user)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('photos', 'photos', false)
on conflict (id) do nothing;

drop policy if exists photos_own on storage.objects;
create policy photos_own on storage.objects for all to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------------
-- Suggestions: recipes ranked by how many of their ingredients you have.
-- Staples (salt, water, oil...) are ignored. Unmatched ingredient lines count as missing.
-- ---------------------------------------------------------------------------
create or replace function public.suggest_recipes(
  p_category    text    default null,
  p_max_missing int     default 2,
  p_source      text    default null,
  p_limit       int     default 40,
  p_offset      int     default 0
)
returns table (
  id            uuid,
  title         text,
  category      text,
  source        text,
  image_url     text,
  photo_path    text,
  have_count    int,
  total_count   int,
  missing_count int,
  missing       text[]
)
language sql stable security invoker
set search_path = public
as $$
  with mine as (
    select ingredient_id from pantry where owner_id = auth.uid()
  ),
  candidates as (
    select distinct ri.recipe_id
    from recipe_ingredients ri
    where ri.ingredient_id in (select ingredient_id from mine)
  ),
  lines as (
    select ri.recipe_id,
           ri.ingredient_id,
           coalesce(i.name, ri.raw) as name,
           coalesce(ri.ingredient_id in (select ingredient_id from mine), false) as have
    from recipe_ingredients ri
    join candidates c on c.recipe_id = ri.recipe_id
    left join ingredients i on i.id = ri.ingredient_id
    where coalesce(i.is_staple, false) = false
  ),
  scored as (
    select recipe_id,
           count(distinct coalesce(ingredient_id::text, name)) filter (where have)          as have_count,
           count(distinct coalesce(ingredient_id::text, name))                               as total_count,
           array_agg(distinct name) filter (where not have)                                  as missing
    from lines
    group by recipe_id
  )
  select r.id, r.title, r.category, r.source, r.image_url, m.photo_path,
         s.have_count::int, s.total_count::int,
         (s.total_count - s.have_count)::int as missing_count,
         coalesce(s.missing, '{}')
  from scored s
  join recipes r on r.id = s.recipe_id
  left join recipe_meta m on m.recipe_id = r.id and m.owner_id = auth.uid()
  where (s.total_count - s.have_count) <= p_max_missing
    and (p_category is null or r.category = p_category)
    and (p_source is null or r.source = p_source)
  order by (s.total_count - s.have_count) asc,
           coalesce(m.favorite, false) desc,
           s.have_count desc,
           r.title
  limit p_limit offset p_offset;
$$;

grant execute on function public.suggest_recipes(text, int, text, int, int) to authenticated;

-- Keep updated_at fresh
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
drop trigger if exists recipes_touch on public.recipes;
create trigger recipes_touch before update on public.recipes
  for each row execute function public.touch_updated_at();
drop trigger if exists meta_touch on public.recipe_meta;
create trigger meta_touch before update on public.recipe_meta
  for each row execute function public.touch_updated_at();
