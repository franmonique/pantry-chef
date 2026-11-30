import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { photoUrls } from '../lib/photos';
import { TEMPLATES, CATEGORY_ORDER, type CategoryKey } from '../lib/templates';
import type { Source } from '../lib/types';

export const SOURCE_LABEL: Record<Source, string> = { themealdb: 'TheMealDB', recipenlg: 'RecipeNLG', mine: 'Mine' };

/** Resolve signed URLs for a list of photo paths. */
export function usePhotoUrls(paths: (string | null | undefined)[]) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const key = paths.filter(Boolean).join('|');
  useEffect(() => {
    if (!key) return;
    let alive = true;
    photoUrls(key.split('|')).then((u) => alive && setUrls(u)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [key]);
  return urls;
}

export function RecipeImage({ src, category, alt }: { src: string | null | undefined; category: CategoryKey; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <div className="img placeholder">{TEMPLATES[category]?.emoji ?? '🍽️'}</div>;
  return <img className="img" src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} />;
}

export function RecipeCard(props: {
  id: string;
  title: string;
  category: CategoryKey;
  source: Source;
  imageSrc: string | null | undefined;
  children?: React.ReactNode;
}) {
  return (
    <Link to={`/recipe/${props.id}`} className="recipe-card">
      <RecipeImage src={props.imageSrc} category={props.category} alt={props.title} />
      <div className="body">
        <div className="title">{props.title}</div>
        <div className="meta">
          {TEMPLATES[props.category]?.label} · <span className={`src src-${props.source}`}>{SOURCE_LABEL[props.source]}</span>
        </div>
        {props.children}
      </div>
    </Link>
  );
}

export function CategoryChips({ value, onChange }: { value: CategoryKey | null; onChange: (c: CategoryKey | null) => void }) {
  return (
    <div className="chips">
      <button className={value === null ? 'chip on' : 'chip'} onClick={() => onChange(null)}>All</button>
      {CATEGORY_ORDER.map((c) => (
        <button key={c} className={value === c ? 'chip on' : 'chip'} onClick={() => onChange(c)}>
          {TEMPLATES[c].emoji} {TEMPLATES[c].label}
        </button>
      ))}
    </div>
  );
}

export function SourceSelect({ value, onChange }: { value: Source | null; onChange: (s: Source | null) => void }) {
  return (
    <select value={value ?? ''} onChange={(e) => onChange((e.target.value || null) as Source | null)}>
      <option value="">All sources</option>
      <option value="mine">My recipes</option>
      <option value="themealdb">TheMealDB</option>
      <option value="recipenlg">RecipeNLG</option>
    </select>
  );
}
