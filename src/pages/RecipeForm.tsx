import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { getRecipe, saveMyRecipe, searchIngredients, type LineInput } from '../lib/api';
import { uploadRecipePhoto } from '../lib/photos';
import { CATEGORY_ORDER, TEMPLATES, UNITS, type CategoryKey, type TemplateField } from '../lib/templates';
import { parseQuantity } from '../lib/normalize';
import type { Recipe } from '../lib/types';

interface Row extends Omit<LineInput, 'quantity'> {
  qty: string; // typed text, e.g. "1 1/2"
}

const emptyRow = (): Row => ({ name: '', qty: '', unit: '', note: '' });

// Remount the form when moving between /new, /new?copy=… and /edit/…
export default function RecipeFormPage() {
  const loc = useLocation();
  return <RecipeForm key={loc.pathname + loc.search} />;
}

function RecipeForm() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const copyFrom = params.get('copy');
  const nav = useNavigate();

  const [category, setCategory] = useState<CategoryKey>('mains');
  const [form, setForm] = useState({
    title: '', description: '', cuisine: '', servings: '', prep_minutes: '', cook_minutes: '', tags: '', notes: '', source_url: '',
  });
  const [details, setDetails] = useState<Recipe['details']>({});
  const [rows, setRows] = useState<Row[]>([emptyRow(), emptyRow(), emptyRow()]);
  const [steps, setSteps] = useState<string[]>(['']);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load a recipe to edit or copy
  useEffect(() => {
    const source = id ?? copyFrom;
    if (!source) return;
    getRecipe(source).then(({ recipe, lines }) => {
      setCategory(recipe.category);
      setForm({
        title: copyFrom ? `${recipe.title} (my version)` : recipe.title,
        description: recipe.description ?? '',
        cuisine: recipe.cuisine ?? '',
        servings: recipe.servings?.toString() ?? '',
        prep_minutes: recipe.prep_minutes?.toString() ?? '',
        cook_minutes: recipe.cook_minutes?.toString() ?? '',
        tags: recipe.tags.join(', '),
        notes: recipe.notes ?? '',
        source_url: recipe.source_url ?? '',
      });
      setDetails(recipe.details ?? {});
      setRows(
        lines.length
          ? lines.map((l) => ({
              name: l.ingredient?.name ?? l.raw,
              qty: l.quantity?.toString() ?? '',
              unit: l.unit ?? '',
              note: l.note ?? (l.quantity == null && l.ingredient ? l.raw : ''),
            }))
          : [emptyRow()],
      );
      setSteps(recipe.steps.length ? recipe.steps : ['']);
      setImageUrl(recipe.image_url);
    }).catch((e) => setError(e.message));
  }, [id, copyFrom]);

  const tpl = TEMPLATES[category];
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  const num = (s: string) => (s.trim() ? Number(s) : null);

  async function lookup(text: string) {
    if (text.trim().length < 2) return;
    try {
      setSuggestions((await searchIngredients(text, 12)).map((i) => i.name));
    } catch {
      /* offline: no suggestions */
    }
  }

  function updateRow(i: number, patch: Partial<Row>) {
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const newId = await saveMyRecipe(
        {
          id: id ?? undefined,
          title: form.title,
          category,
          description: form.description,
          cuisine: form.cuisine,
          servings: num(form.servings),
          prep_minutes: num(form.prep_minutes),
          cook_minutes: num(form.cook_minutes),
          steps,
          // Only keep fields that belong to this category's template
          details: Object.fromEntries(tpl.fields.filter((f) => details[f.key] !== undefined && details[f.key] !== '').map((f) => [f.key, details[f.key]])),
          tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
          notes: form.notes,
          source_url: form.source_url,
          image_url: imageUrl,
        },
        rows.map((r) => ({ name: r.name, quantity: parseQuantity(r.qty).value, unit: r.unit, note: r.note })),
      );
      if (photo) await uploadRecipePhoto(newId, photo);
      nav(`/recipe/${newId}`, { replace: true });
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <form className="recipe-form" onSubmit={save}>
      <h1>{id ? 'Edit recipe' : 'New recipe'}</h1>

      <label>
        Template / category
        <select value={category} onChange={(e) => setCategory(e.target.value as CategoryKey)}>
          {CATEGORY_ORDER.map((c) => <option key={c} value={c}>{TEMPLATES[c].emoji} {TEMPLATES[c].label}</option>)}
        </select>
      </label>

      <fieldset>
        <legend>Photo</legend>
        {photo ? (
          <img className="preview" src={URL.createObjectURL(photo)} alt="" />
        ) : imageUrl ? (
          <img className="preview" src={imageUrl} alt="" />
        ) : null}
        <input type="file" accept="image/*" capture="environment" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
        <p className="muted small">Optional. You can also add one later when you make it.</p>
      </fieldset>

      <fieldset>
        <legend>Basics</legend>
        <label>Title<input required value={form.title} onChange={set('title')} /></label>
        <label>Short description<textarea rows={2} value={form.description} onChange={set('description')} /></label>
        <div className="row">
          <label>Cuisine<input value={form.cuisine} onChange={set('cuisine')} placeholder="e.g. St. Lucian" /></label>
          <label>Servings<input type="number" min={1} inputMode="numeric" value={form.servings} onChange={set('servings')} /></label>
        </div>
        <div className="row">
          <label>Prep (min)<input type="number" min={0} inputMode="numeric" value={form.prep_minutes} onChange={set('prep_minutes')} /></label>
          <label>Cook (min)<input type="number" min={0} inputMode="numeric" value={form.cook_minutes} onChange={set('cook_minutes')} /></label>
        </div>
      </fieldset>

      {tpl.fields.length > 0 && (
        <fieldset>
          <legend>{tpl.emoji} {tpl.label} details</legend>
          {tpl.fields.map((f) => (
            <TemplateInput key={f.key} field={f} value={details[f.key]} onChange={(v) => setDetails({ ...details, [f.key]: v })} />
          ))}
        </fieldset>
      )}

      <fieldset>
        <legend>Ingredients</legend>
        <datalist id="ingredient-suggestions">
          {suggestions.map((s) => <option key={s} value={s} />)}
        </datalist>
        {rows.map((r, i) => (
          <div key={i} className="ing-row">
            <input className="qty" placeholder="Qty" value={r.qty} onChange={(e) => updateRow(i, { qty: e.target.value })} />
            <select className="unit" value={r.unit} onChange={(e) => updateRow(i, { unit: e.target.value })}>
              {UNITS.map((u) => <option key={u} value={u}>{u || '—'}</option>)}
            </select>
            <input className="name" list="ingredient-suggestions" placeholder="Ingredient" value={r.name}
              onChange={(e) => { updateRow(i, { name: e.target.value }); void lookup(e.target.value); }} />
            <input className="note" placeholder="Note (diced…)" value={r.note} onChange={(e) => updateRow(i, { note: e.target.value })} />
            <button type="button" className="link" aria-label="Remove" onClick={() => setRows(rows.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
        <button type="button" onClick={() => setRows([...rows, emptyRow()])}>+ Ingredient</button>
      </fieldset>

      <fieldset>
        <legend>Method</legend>
        {steps.map((s, i) => (
          <div key={i} className="step-row">
            <span className="step-no">{i + 1}</span>
            <textarea rows={2} value={s} onChange={(e) => setSteps(steps.map((x, j) => (j === i ? e.target.value : x)))} />
            <button type="button" className="link" aria-label="Remove" onClick={() => setSteps(steps.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
        <button type="button" onClick={() => setSteps([...steps, ''])}>+ Step</button>
      </fieldset>

      <fieldset>
        <legend>Extras</legend>
        <label>Tags (comma separated)<input value={form.tags} onChange={set('tags')} placeholder="quick, vegetarian, one-pot" /></label>
        <label>Notes<textarea rows={3} value={form.notes} onChange={set('notes')} /></label>
        <label>Source link<input type="url" value={form.source_url} onChange={set('source_url')} /></label>
      </fieldset>

      {error && <p className="notice">{error}</p>}
      <div className="row end sticky-save">
        <button type="button" onClick={() => nav(-1)}>Cancel</button>
        <button className="primary" disabled={saving}>{saving ? 'Saving…' : 'Save recipe'}</button>
      </div>
    </form>
  );
}

function TemplateInput({ field, value, onChange }: {
  field: TemplateField;
  value: string | number | boolean | null | undefined;
  onChange: (v: string | number | boolean | null) => void;
}) {
  if (field.type === 'boolean') {
    return (
      <label className="inline">
        <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} /> {field.label}
      </label>
    );
  }
  if (field.type === 'select') {
    return (
      <label>
        {field.label}
        <select value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value || null)}>
          <option value="">—</option>
          {field.options!.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      </label>
    );
  }
  if (field.type === 'textarea') {
    return (
      <label>
        {field.label}
        <textarea rows={2} value={(value as string) ?? ''} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} />
      </label>
    );
  }
  const numeric = field.type === 'number' || field.type === 'minutes' || field.type === 'temperature';
  const suffix = field.type === 'minutes' ? ' (min)' : field.type === 'temperature' ? ' (°C)' : '';
  return (
    <label>
      {field.label}{suffix}
      <input
        type={numeric ? 'number' : 'text'}
        inputMode={numeric ? 'numeric' : undefined}
        value={value == null ? '' : String(value)}
        placeholder={field.placeholder}
        onChange={(e) => onChange(numeric ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value)}
      />
    </label>
  );
}
