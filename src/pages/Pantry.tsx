import { useEffect, useMemo, useState } from 'react';
import { ensureIngredients, getCommonIngredients, getIngredientsByIds, searchIngredients } from '../lib/api';
import { usePantry } from '../lib/pantryStore';
import { displayName, normalizeName } from '../lib/normalize';
import type { Ingredient } from '../lib/types';

const GROUP_LABELS: Record<string, string> = {
  produce: '🥬 Fruit, veg & herbs',
  dairy_eggs: '🥚 Dairy & eggs',
  meat_fish: '🍗 Meat & fish',
  grains_pasta: '🍚 Grains, pasta & bread',
  beans_canned: '🥫 Beans, cans & stock',
  baking: '🧁 Baking',
  spices: '🌶️ Herbs & spices',
  condiments_oils: '🫙 Oils & condiments',
  drinks_other: '🧃 Drinks & other',
  other: '📦 Other',
};
const CACHE_KEY = 'pc.common-ingredients';

export default function Pantry() {
  const pantry = usePantry();
  const [common, setCommon] = useState<Ingredient[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(CACHE_KEY) ?? '[]');
    } catch {
      return [];
    }
  });
  const [extra, setExtra] = useState<Ingredient[]>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Ingredient[]>([]);
  const [onlyTicked, setOnlyTicked] = useState(false);

  useEffect(() => {
    getCommonIngredients()
      .then((list) => {
        setCommon(list);
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify(list));
        } catch {
          /* ignore */
        }
      })
      .catch(() => {});
  }, []);

  // Ticked items that aren't in the common list (added via search)
  useEffect(() => {
    if (common.length === 0) return;
    const commonIds = new Set(common.map((c) => c.id));
    const missing = [...pantry.ids].filter((id) => !commonIds.has(id) && !extra.some((e) => e.id === id));
    if (missing.length) getIngredientsByIds(missing).then((rows) => setExtra((prev) => [...prev, ...rows])).catch(() => {});
  }, [common, pantry.count]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (query.trim().length < 2) return setResults([]);
      searchIngredients(query).then(setResults).catch(() => setResults([]));
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  const groups = useMemo(() => {
    const g = new Map<string, Ingredient[]>();
    for (const i of [...common, ...extra.filter((e) => !common.some((c) => c.id === e.id))]) {
      if (onlyTicked && !pantry.has(i.id)) continue;
      const key = i.is_common ? i.grp : 'other';
      g.set(key, [...(g.get(key) ?? []), i]);
    }
    return Object.keys(GROUP_LABELS).filter((k) => g.has(k)).map((k) => [k, g.get(k)!.sort((a, b) => a.name.localeCompare(b.name))] as const);
  }, [common, extra, onlyTicked, pantry.count]);

  async function addNew() {
    const name = normalizeName(query);
    if (!name) return;
    const ids = await ensureIngredients([name]);
    const id = ids.get(name);
    if (id) {
      pantry.set(id, true);
      setQuery('');
    }
  }

  const exact = results.some((r) => r.name === normalizeName(query));

  return (
    <section>
      <h1>My pantry <span className="count">{pantry.count}</span></h1>
      <p className="muted">Tick what you have at home. Salt, pepper, cooking oils, water, sugar and flour are always assumed.</p>
      <div className="search">
        <input placeholder="Search any ingredient…" value={query} onChange={(e) => setQuery(e.target.value)} />
        {query.trim().length >= 2 && (
          <div className="dropdown">
            {results.map((r) => (
              <label key={r.id} className="check">
                <input type="checkbox" checked={pantry.has(r.id)} onChange={(e) => {
                  pantry.set(r.id, e.target.checked);
                  if (e.target.checked && !common.some((c) => c.id === r.id)) setExtra((p) => [...p.filter((x) => x.id !== r.id), r]);
                }} />
                {displayName(r.name)}
              </label>
            ))}
            {!exact && (
              <button className="link" onClick={addNew}>+ Add “{normalizeName(query)}” to my pantry</button>
            )}
          </div>
        )}
      </div>
      <label className="inline toggle">
        <input type="checkbox" checked={onlyTicked} onChange={(e) => setOnlyTicked(e.target.checked)} /> Show only what I have
      </label>
      {groups.map(([key, items]) => (
        <details key={key} className="group" open>
          <summary>
            {GROUP_LABELS[key]} <span className="muted">({items.filter((i) => pantry.has(i.id)).length}/{items.length})</span>
          </summary>
          <div className="checks">
            {items.map((i) => (
              <label key={i.id} className={pantry.has(i.id) ? 'check on' : 'check'}>
                <input type="checkbox" checked={pantry.has(i.id)} onChange={(e) => pantry.set(i.id, e.target.checked)} />
                {displayName(i.name)}
              </label>
            ))}
          </div>
        </details>
      ))}
      {pantry.count > 0 && (
        <button className="danger wide" onClick={() => {
          if (confirm('Untick everything in your pantry?')) [...pantry.ids].forEach((id) => pantry.set(id, false));
        }}>Untick everything</button>
      )}
    </section>
  );
}
