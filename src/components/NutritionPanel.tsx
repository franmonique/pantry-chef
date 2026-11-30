import { useState } from 'react';
import { perServing, sumNutrition, toGrams } from '../lib/nutrition';
import { searchOpenFoodFacts, type OffProduct } from '../lib/openfoodfacts';
import { saveIngredientNutrition, setPieceGrams } from '../lib/api';
import { displayName } from '../lib/normalize';
import type { Ingredient, RecipeLine } from '../lib/types';

const IGNORE = new Set(['water', 'ice']);

export function NutritionPanel({ lines, servings, onUpdated }: {
  lines: RecipeLine[];
  servings: number | null;
  onUpdated: (ing: Ingredient) => void;
}) {
  const [lookup, setLookup] = useState<{ ing: Ingredient; line: RecipeLine } | null>(null);
  const counted = lines.filter((l) => l.quantity != null && l.ingredient && !IGNORE.has(l.ingredient.name));
  const totals = sumNutrition(
    counted.map((l) => ({
      name: l.ingredient!.name,
      quantity: l.quantity,
      unit: l.unit,
      piece_grams: l.ingredient!.piece_grams,
      per100: l.ingredient!.kcal_100g != null ? l.ingredient : null,
    })),
  );
  const per = perServing(totals, servings);
  const fmt = (n: number) => (n >= 10 ? Math.round(n) : Math.round(n * 10) / 10);

  return (
    <div className="card nutrition">
      <h2>Nutrition <span className="muted small">(estimate{servings ? `, per serving of ${servings}` : ', whole recipe'})</span></h2>
      {totals.counted > 0 ? (
        <div className="macros">
          <div><b>{fmt(per.kcal)}</b><span>kcal</span></div>
          <div><b>{fmt(per.protein)} g</b><span>protein</span></div>
          <div><b>{fmt(per.carbs)} g</b><span>carbs</span></div>
          <div><b>{fmt(per.fat)} g</b><span>fat</span></div>
          <div><b>{fmt(per.fiber)} g</b><span>fibre</span></div>
          <div><b>{fmt(per.sugar)} g</b><span>sugar</span></div>
        </div>
      ) : (
        <p className="muted">No nutrition data yet. Look up the ingredients below on Open Food Facts.</p>
      )}
      <p className="muted small">
        Based on {totals.counted} of {totals.total} ingredients with an amount. Items like “to taste” aren’t counted.
      </p>
      <ul className="nut-list">
        {counted.filter((l, i) => counted.findIndex((x) => x.ingredient!.id === l.ingredient!.id) === i).map((l) => {
          const ing = l.ingredient!;
          const grams = toGrams(l.quantity, l.unit, ing.piece_grams);
          const needsPiece = grams == null;
          return (
            <li key={l.position}>
              <span>{displayName(ing.name)}</span>
              <span className="muted small">
                {ing.kcal_100g != null ? `${ing.kcal_100g} kcal/100g` : 'no data'}
                {needsPiece && ' · weight unknown'}
              </span>
              <button className="link" onClick={() => setLookup({ ing, line: l })}>
                {ing.kcal_100g != null && !needsPiece ? 'Change' : 'Look up'}
              </button>
            </li>
          );
        })}
      </ul>
      {lookup && (
        <OffLookup
          ingredient={lookup.ing}
          askPieceGrams={toGrams(lookup.line.quantity, lookup.line.unit, null) == null}
          onClose={() => setLookup(null)}
          onSaved={(ing) => {
            onUpdated(ing);
            setLookup(null);
          }}
        />
      )}
      <p className="muted small">Nutrition data: <a href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a> (ODbL).</p>
    </div>
  );
}

function OffLookup({ ingredient, askPieceGrams, onClose, onSaved }: {
  ingredient: Ingredient;
  askPieceGrams: boolean;
  onClose: () => void;
  onSaved: (ing: Ingredient) => void;
}) {
  const [q, setQ] = useState(ingredient.name);
  const [results, setResults] = useState<OffProduct[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [piece, setPiece] = useState<string>(ingredient.piece_grams?.toString() ?? '');
  const [manual, setManual] = useState({ kcal: '', protein: '', carbs: '', fat: '' });

  async function search() {
    setBusy(true);
    setError(null);
    try {
      setResults(await searchOpenFoodFacts(q));
    } catch (e) {
      setError(`Couldn't reach Open Food Facts (${(e as Error).message}). Try again or enter values by hand.`);
    } finally {
      setBusy(false);
    }
  }

  const pieceValue = piece.trim() ? Number(piece) : null;

  async function pick(p: Partial<OffProduct>) {
    setBusy(true);
    try {
      const saved = await saveIngredientNutrition(ingredient.id, { ...p, piece_grams: askPieceGrams || piece ? pieceValue : undefined });
      onSaved(saved);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="modal" onClick={onClose}>
      <div className="card" onClick={(e) => e.stopPropagation()}>
        <h2>Nutrition for “{displayName(ingredient.name)}”</h2>
        {(askPieceGrams || ingredient.piece_grams != null) && (
          <label>
            Weight of one item (grams)
            <input type="number" inputMode="decimal" value={piece} placeholder="e.g. 50 for an egg" onChange={(e) => setPiece(e.target.value)} />
          </label>
        )}
        <div className="row">
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && search()} />
          <button className="primary" onClick={search} disabled={busy}>Search</button>
        </div>
        {error && <p className="notice">{error}</p>}
        {results && results.length === 0 && <p className="muted">No products with nutrition data found. Try a simpler word.</p>}
        <ul className="off-results">
          {results?.map((p) => (
            <li key={p.code}>
              <button className="link" disabled={busy} onClick={() => pick(p)}>
                <b>{p.name}</b>{p.brand ? ` · ${p.brand}` : ''}
                <span className="muted small"> — {p.kcal_100g} kcal, P {p.protein_100g ?? '?'} / C {p.carbs_100g ?? '?'} / F {p.fat_100g ?? '?'} per 100 g</span>
              </button>
            </li>
          ))}
        </ul>
        <details>
          <summary>Or type it in (per 100 g)</summary>
          <div className="row">
            {(['kcal', 'protein', 'carbs', 'fat'] as const).map((k) => (
              <label key={k} className="small-field">
                {k}
                <input type="number" inputMode="decimal" value={manual[k]} onChange={(e) => setManual({ ...manual, [k]: e.target.value })} />
              </label>
            ))}
          </div>
          <button
            disabled={busy || !manual.kcal}
            onClick={() =>
              pick({
                code: undefined,
                name: 'Entered by hand',
                brand: null,
                kcal_100g: Number(manual.kcal),
                protein_100g: manual.protein ? Number(manual.protein) : null,
                carbs_100g: manual.carbs ? Number(manual.carbs) : null,
                fat_100g: manual.fat ? Number(manual.fat) : null,
                sugar_100g: null,
                fiber_100g: null,
                salt_100g: null,
              })
            }
          >
            Save
          </button>
        </details>
        <div className="row end">
          {askPieceGrams && ingredient.kcal_100g != null && (
            <button disabled={busy || pieceValue == null} onClick={async () => {
              await setPieceGrams(ingredient.id, pieceValue);
              onSaved({ ...ingredient, piece_grams: pieceValue });
            }}>Save weight only</button>
          )}
          <button onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
