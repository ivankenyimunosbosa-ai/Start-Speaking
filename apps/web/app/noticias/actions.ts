'use server';
import { cookies } from 'next/headers';
import { newsAction, newsLevel, sourceInput, uuidSchema, type NewsArticleView, type NewsLevel } from '@start/types';
import { revalidatePath } from 'next/cache';

const api = process.env.INTERNAL_API_URL ?? 'http://localhost:4000';
async function fetchNews(path: string, method = 'GET', data?: unknown) {
  const token = (await cookies()).get('access')?.value;
  if (!token) return null;
  return fetch(api + '/news' + path, { method, cache: 'no-store',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
  }).catch(() => null);
}

export async function listNews(saved: boolean) {
  const response = await fetchNews(saved ? '?saved=1' : '');
  return response?.ok ? await response.json() as NewsArticleView[] : null;
}

export async function readNews(id: string, level?: NewsLevel) {
  if (!uuidSchema.safeParse(id).success || (level && !newsLevel.safeParse(level).success)) return null;
  const response = await fetchNews('/' + id + (level ? '?level=' + level : ''));
  return response?.ok ? await response.json() as NewsArticleView : null;
}

export async function actOnNews(id: string, action: unknown) {
  const checked = newsAction.safeParse(action);
  if (!uuidSchema.safeParse(id).success || !checked.success) return false;
  const response = await fetchNews('/' + id + '/action', 'POST', checked.data);
  if (response?.ok && ['SAVE', 'UNSAVE'].includes(checked.data.action)) revalidatePath('/noticias');
  return !!response?.ok;
}

export async function listenToNews(id: string, level: NewsLevel) {
  if (!uuidSchema.safeParse(id).success || !newsLevel.safeParse(level).success) return null;
  const response = await fetchNews('/' + id + '/audio', 'POST', { level });
  return response?.ok ? await response.json() as { audio: string; contentType: string } : null;
}

export async function newsSources() {
  const response = await fetchNews('/sources');
  return response?.ok ? await response.json() as {
    id: string; name: string; url: string; kind: 'RSS' | 'JSON'; enabled: boolean; example: boolean;
    lastChecked: string | null; lastError: string | null;
  }[] : null;
}

export async function saveSource(id: string | undefined, form: FormData) {
  const checked = sourceInput.safeParse({ name: form.get('name'), url: form.get('url'),
    kind: form.get('kind'), enabled: form.has('enabled') });
  if (!checked.success || (id && !uuidSchema.safeParse(id).success)) return false;
  const response = await fetchNews(id ? '/sources/' + id : '/sources', id ? 'PATCH' : 'POST', checked.data);
  if (response?.ok) revalidatePath('/admin/fuentes');
  return !!response?.ok;
}

export async function checkSource(id: string) {
  if (!uuidSchema.safeParse(id).success) return null;
  const response = await fetchNews('/sources/' + id + '/check', 'POST', {});
  if (!response?.ok) return null;
  revalidatePath('/admin/fuentes');
  return await response.json() as { inserted: number; error: string | null };
}
