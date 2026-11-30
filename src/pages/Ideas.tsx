import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { suggest } from '../lib/api';
import { usePantry } from '../lib/pantryStore';
import type { CategoryKey } from '../lib/templates';
import type { Source, Suggestion } from '../lib/types';
import { CategoryChips, RecipeCard, SourceSelect, usePhotoUrls } from '../components/RecipeCard';
import { displayName } from '../lib/normalize';

const PAGE = 40;

export default function Ideas() {
  const pantry = usePantry();
  const [category, setCategory] = useState<CategoryKey | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [maxMissing, setMaxMissing] = useState(2);
  const [items, setItems] = useState<Suggestion[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const urls = usePhotoUrls(items.map((i) => i.photo_path));

  async function load(offset: number) {
    setLoading(true);
    setError(null);
    try {
      const res = await suggest({ category, source, maxMissing, limit: PAGE, offset });
      setItems((prev) => (offset === 0 ? res : [...prev, ...res]));
      setMore(res.length === PAGE);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  // Reload when filters change or the pantry finishes syncing
  useEffect(() => {
    if (pantry.status === 'synced' || pantry.status === 'offline') void load(0);
  }, [category, source, maxMissing, pantry.status, pantry.count]);

  return (
    <section>
      <h1>What can I make?</h1>
      {pantry.count === 0 ? (
        <div className="card">
          <p>Your pantry is empty. Tick what you have at home first.</p>
          <Link className="button primary" to="/pantry">Open pantry</Link>
        </div>
      ) : (
        <>
          <CategoryChips value={category} onChange={setCategory} />
          <div className="toolbar">
            <label className="inline">
              Missing up to
              <select value={maxMissing} onChange={(e) => setMaxMissing(Number(e.target.value))}>
                {[0, 1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>{n === 0 ? 'nothing' : `${n} item${n > 1 ? 's' : ''}`}</option>
                ))}
              </select>
            </label>
            <SourceSelect value={source} onChange={setSource} />
          </div>
          {error && <p className="notice">{error}</p>}
          {!loading && items.length === 0 && !error && (
            <p className="muted">No matches yet. Try allowing more missing items, or tick more things in your pantry.</p>
          )}
          <div className="grid">
            {items.map((s) => (
              <RecipeCard key={s.id} id={s.id} title={s.title} category={s.category} source={s.source}
                imageSrc={(s.photo_path && urls[s.photo_path]) || s.image_url}>
                <div className={s.missing_count === 0 ? 'match full' : 'match'}>
                  {s.missing_count === 0 ? '✓ You have everything' : `Have ${s.have_count}/${s.total_count}`}
                </div>
                {s.missing_count > 0 && (
                  <div className="missing">Need: {s.missing.slice(0, 4).map(displayName).join(', ')}</div>
                )}
              </RecipeCard>
            ))}
          </div>
          {loading && <p className="muted center">Loading…</p>}
          {more && !loading && (
            <button className="wide" onClick={() => load(items.length)}>Show more</button>
          )}
        </>
      )}
    </section>
  );
}
