import { useEffect, useState } from 'react';
import { searchRecipes } from '../lib/api';
import type { CategoryKey } from '../lib/templates';
import type { RecipeListItem, Source } from '../lib/types';
import { CategoryChips, RecipeCard, SourceSelect, usePhotoUrls } from '../components/RecipeCard';

const PAGE = 30;

export default function Browse() {
  const [q, setQ] = useState('');
  const [category, setCategory] = useState<CategoryKey | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [favorites, setFavorites] = useState(false);
  const [items, setItems] = useState<RecipeListItem[]>([]);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const urls = usePhotoUrls(items.map((i) => i.photo_path));

  async function load(p: number) {
    setLoading(true);
    setError(null);
    try {
      const res = await searchRecipes({ q, category, source, favorites, page: p, pageSize: PAGE });
      setItems((prev) => (p === 0 ? res : [...prev, ...res]));
      setMore(res.length === PAGE);
      setPage(p);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(() => void load(0), 300);
    return () => clearTimeout(t);
  }, [q, category, source, favorites]);

  return (
    <section>
      <h1>Recipes</h1>
      <input className="wide" placeholder="Search recipes…" value={q} onChange={(e) => setQ(e.target.value)} />
      <CategoryChips value={category} onChange={setCategory} />
      <div className="toolbar">
        <SourceSelect value={source} onChange={setSource} />
        <label className="inline">
          <input type="checkbox" checked={favorites} onChange={(e) => setFavorites(e.target.checked)} /> ★ Favourites
        </label>
      </div>
      {error && <p className="notice">{error}</p>}
      {!loading && items.length === 0 && !error && <p className="muted">No recipes found.</p>}
      <div className="grid">
        {items.map((r) => (
          <RecipeCard key={r.id} id={r.id} title={r.title} category={r.category} source={r.source}
            imageSrc={(r.photo_path && urls[r.photo_path]) || r.image_url} />
        ))}
      </div>
      {loading && <p className="muted center">Loading…</p>}
      {more && !loading && <button className="wide" onClick={() => load(page + 1)}>Show more</button>}
    </section>
  );
}
