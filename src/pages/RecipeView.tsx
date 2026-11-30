import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { deleteMyRecipe, getRecipe, upsertMeta } from '../lib/api';
import { removeRecipePhoto, uploadRecipePhoto } from '../lib/photos';
import { usePantry } from '../lib/pantryStore';
import { TEMPLATES } from '../lib/templates';
import { displayName } from '../lib/normalize';
import type { Recipe, RecipeLine, RecipeMeta } from '../lib/types';
import { RecipeImage, SOURCE_LABEL, usePhotoUrls } from '../components/RecipeCard';
import { NutritionPanel } from '../components/NutritionPanel';

export default function RecipeView() {
  const { id } = useParams();
  const nav = useNavigate();
  const pantry = usePantry();
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [lines, setLines] = useState<RecipeLine[]>([]);
  const [meta, setMeta] = useState<RecipeMeta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const urls = usePhotoUrls([meta?.photo_path]);

  useEffect(() => {
    if (!id) return;
    getRecipe(id)
      .then(({ recipe, lines, meta }) => {
        setRecipe(recipe);
        setLines(lines);
        setMeta(meta);
      })
      .catch((e) => setError(e.message));
  }, [id]);

  if (error) return <p className="notice">{error}</p>;
  if (!recipe) return <p className="muted center">Loading…</p>;

  const tpl = TEMPLATES[recipe.category];
  const mine = recipe.source === 'mine';
  const photo = meta?.photo_path ? urls[meta.photo_path] : null;
  const image = photo || recipe.image_url;

  async function patchMeta(patch: Partial<RecipeMeta>) {
    setMeta(await upsertMeta(recipe!.id, patch));
  }

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const path = await uploadRecipePhoto(recipe!.id, file, meta?.photo_path);
      setMeta((m) => ({ ...(m ?? emptyMeta(recipe!.id)), photo_path: path }));
    } catch (err) {
      alert(`Photo upload failed: ${(err as Error).message}`);
    } finally {
      setUploading(false);
    }
  }

  async function madeIt() {
    await patchMeta({ times_made: (meta?.times_made ?? 0) + 1, last_made_at: new Date().toISOString() });
    if (!image && confirm('Nice! Add a photo of how it turned out?')) fileRef.current?.click();
  }

  const details = tpl.fields.filter((f) => recipe.details?.[f.key] !== undefined && recipe.details?.[f.key] !== '' && recipe.details?.[f.key] !== null);

  return (
    <article className="recipe">
      <div className="hero">
        <RecipeImage src={image} category={recipe.category} alt={recipe.title} />
        <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={onPhoto} />
        <div className="hero-actions">
          <button onClick={() => fileRef.current?.click()} disabled={uploading}>
            {uploading ? 'Uploading…' : meta?.photo_path ? '📷 Change my photo' : image ? '📷 Add my photo' : '📷 Add photo when you make it'}
          </button>
          {meta?.photo_path && (
            <button className="link" onClick={async () => {
              if (!confirm('Remove your photo?')) return;
              await removeRecipePhoto(recipe.id, meta.photo_path!);
              setMeta({ ...meta, photo_path: null });
            }}>Remove</button>
          )}
        </div>
      </div>

      <h1>{recipe.title}</h1>
      <p className="muted">
        {tpl.emoji} {tpl.label}{recipe.cuisine ? ` · ${recipe.cuisine}` : ''} · {SOURCE_LABEL[recipe.source]}
        {recipe.source_url && (
          <> · <a href={recipe.source_url} target="_blank" rel="noreferrer">original</a></>
        )}
      </p>

      <div className="actions">
        <button onClick={() => patchMeta({ favorite: !meta?.favorite })}>{meta?.favorite ? '★ Favourite' : '☆ Favourite'}</button>
        <button onClick={madeIt}>✅ I made this{meta?.times_made ? ` (${meta.times_made}×)` : ''}</button>
        <span className="stars" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} className="link" onClick={() => patchMeta({ rating: meta?.rating === n ? null : n })}>
              {(meta?.rating ?? 0) >= n ? '★' : '☆'}
            </button>
          ))}
        </span>
        {mine ? (
          <>
            <Link className="button" to={`/edit/${recipe.id}`}>✏️ Edit</Link>
            <button className="danger" onClick={async () => {
              if (!confirm('Delete this recipe?')) return;
              await deleteMyRecipe(recipe.id);
              nav('/recipes');
            }}>Delete</button>
          </>
        ) : (
          <Link className="button" to={`/new?copy=${recipe.id}`}>📝 Save a copy to edit</Link>
        )}
      </div>

      {recipe.description && <p>{recipe.description}</p>}

      <dl className="facts">
        {recipe.servings && <Fact label="Servings" value={recipe.servings} />}
        {recipe.prep_minutes != null && <Fact label="Prep" value={`${recipe.prep_minutes} min`} />}
        {recipe.cook_minutes != null && <Fact label="Cook" value={`${recipe.cook_minutes} min`} />}
        {details.map((f) => {
          const v = recipe.details[f.key];
          const shown = f.type === 'boolean' ? (v ? 'Yes' : 'No') : f.type === 'minutes' ? `${v} min` : f.type === 'temperature' ? `${v} °C` : String(v);
          return <Fact key={f.key} label={f.label} value={shown} />;
        })}
      </dl>

      <h2>Ingredients</h2>
      <ul className="ingredients">
        {lines.map((l) => {
          const ing = l.ingredient;
          const have = ing ? pantry.has(ing.id) || ing.is_staple : false;
          return (
            <li key={l.position} className={have ? 'have' : 'need'}>
              <button
                className="tick"
                title={ing ? (have ? 'In your pantry' : 'Add to pantry') : 'Not linked to an ingredient'}
                disabled={!ing || ing.is_staple}
                onClick={() => ing && pantry.set(ing.id, !pantry.has(ing.id))}
              >
                {have ? '✓' : '○'}
              </button>
              <span>{l.raw}</span>
              {ing && ing.name.toLowerCase() !== l.raw.toLowerCase() && <span className="muted small"> · {displayName(ing.name)}</span>}
            </li>
          );
        })}
      </ul>

      <h2>Method</h2>
      <ol className="steps">
        {recipe.steps.map((s, i) => <li key={i}>{s}</li>)}
      </ol>

      {recipe.notes && (<><h2>Notes</h2><p className="pre">{recipe.notes}</p></>)}
      {recipe.video_url && <p><a href={recipe.video_url} target="_blank" rel="noreferrer">▶ Watch video</a></p>}

      <NutritionPanel
        lines={lines}
        servings={recipe.servings}
        onUpdated={(ing) => setLines((ls) => ls.map((l) => (l.ingredient?.id === ing.id ? { ...l, ingredient: { ...l.ingredient!, ...ing } } : l)))}
      />

      <h2>My notes</h2>
      <textarea
        defaultValue={meta?.my_notes ?? ''}
        placeholder="What you changed, how it went…"
        onBlur={(e) => e.target.value !== (meta?.my_notes ?? '') && patchMeta({ my_notes: e.target.value || null })}
      />
      {meta?.last_made_at && <p className="muted small">Last made {new Date(meta.last_made_at).toLocaleDateString()}</p>}
    </article>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function emptyMeta(recipe_id: string): RecipeMeta {
  return { recipe_id, photo_path: null, favorite: false, times_made: 0, last_made_at: null, rating: null, my_notes: null };
}
