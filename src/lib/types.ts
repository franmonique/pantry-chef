import type { CategoryKey } from './templates';

export type Source = 'themealdb' | 'recipenlg' | 'mine';

export interface Ingredient {
  id: number;
  name: string;
  grp: string;
  is_common: boolean;
  is_staple: boolean;
  piece_grams: number | null;
  off_code: string | null;
  off_name: string | null;
  kcal_100g: number | null;
  protein_100g: number | null;
  carbs_100g: number | null;
  sugar_100g: number | null;
  fat_100g: number | null;
  fiber_100g: number | null;
  salt_100g: number | null;
}

export interface Recipe {
  id: string;
  owner_id: string | null;
  source: Source;
  external_id: string | null;
  title: string;
  category: CategoryKey;
  cuisine: string | null;
  description: string | null;
  image_url: string | null;
  servings: number | null;
  prep_minutes: number | null;
  cook_minutes: number | null;
  steps: string[];
  details: Record<string, string | number | boolean | null>;
  tags: string[];
  notes: string | null;
  source_url: string | null;
  video_url: string | null;
}

export interface RecipeLine {
  id?: number;
  recipe_id?: string;
  ingredient_id: number | null;
  position: number;
  raw: string;
  quantity: number | null;
  unit: string | null;
  note: string | null;
  ingredient?: Ingredient | null;
}

export interface RecipeMeta {
  recipe_id: string;
  photo_path: string | null;
  favorite: boolean;
  times_made: number;
  last_made_at: string | null;
  rating: number | null;
  my_notes: string | null;
}

export interface Suggestion {
  id: string;
  title: string;
  category: CategoryKey;
  source: Source;
  image_url: string | null;
  photo_path: string | null;
  have_count: number;
  total_count: number;
  missing_count: number;
  missing: string[];
}

export interface RecipeListItem {
  id: string;
  title: string;
  category: CategoryKey;
  source: Source;
  image_url: string | null;
  photo_path?: string | null;
}
