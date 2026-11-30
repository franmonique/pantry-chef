// Photos: shrink on the phone, upload to the private "photos" bucket, show via signed URLs.
import { supabase } from './supabase';
import { currentUserId, upsertMeta } from './api';

const BUCKET = 'photos';
const urlCache = new Map<string, { url: string; expires: number }>();

/** Resize to max 1280 px and re-encode as JPEG (~150-300 KB). */
export async function resizeImage(file: File, maxSize = 1280, quality = 0.82): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process photo'))), 'image/jpeg', quality),
  );
}

/** Upload a photo for a recipe (yours or imported) and remember it in recipe_meta. */
export async function uploadRecipePhoto(recipeId: string, file: File, oldPath?: string | null): Promise<string> {
  const uid = await currentUserId();
  const blob = await resizeImage(file);
  const path = `${uid}/${recipeId}-${Date.now()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false });
  if (error) throw new Error(error.message);
  await upsertMeta(recipeId, { photo_path: path });
  if (oldPath) await supabase.storage.from(BUCKET).remove([oldPath]);
  return path;
}

export async function removeRecipePhoto(recipeId: string, path: string) {
  await supabase.storage.from(BUCKET).remove([path]);
  await upsertMeta(recipeId, { photo_path: null });
  urlCache.delete(path);
}

/** Signed URLs (valid 1 hour) for a list of storage paths. */
export async function photoUrls(paths: string[]): Promise<Record<string, string>> {
  const now = Date.now();
  const out: Record<string, string> = {};
  const need: string[] = [];
  for (const p of new Set(paths.filter(Boolean))) {
    const c = urlCache.get(p);
    if (c && c.expires > now + 60_000) out[p] = c.url;
    else need.push(p);
  }
  if (need.length) {
    const { data } = await supabase.storage.from(BUCKET).createSignedUrls(need, 3600);
    for (const d of data ?? []) {
      if (d.signedUrl && d.path) {
        out[d.path] = d.signedUrl;
        urlCache.set(d.path, { url: d.signedUrl, expires: now + 3600_000 });
      }
    }
  }
  return out;
}
