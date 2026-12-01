'use server';
import { cookies } from 'next/headers';
import { deviceRegistration, rankQuery, uuidSchema, type RankQuery, type RankingView } from '@start/types';
const api = process.env.INTERNAL_API_URL ?? 'http://localhost:4000';

async function request(path: string, method = 'GET', data?: unknown) {
  const token = (await cookies()).get('access')?.value;
  if (!token) return null;
  return fetch(api + path, { method, cache: 'no-store',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
  }).catch(() => null);
}

export async function ranking(input: RankQuery) {
  const parsed = rankQuery.safeParse(input);
  if (!parsed.success) return null;
  const { period, scope, companyId } = parsed.data;
  const search = new URLSearchParams({ period, scope });
  if (companyId) search.set('companyId', companyId);
  const response = await request('/ranking?' + search.toString());
  return response?.ok ? await response.json() as RankingView : null;
}

export async function plan() {
  const response = await request('/ranking/plan');
  return response?.ok ? await response.json() as { minutes: number; streak: number; practicedToday: boolean; topic: string } : null;
}

export async function pushSettings() {
  const response = await request('/notifications/settings');
  return response?.ok ? await response.json() as { publicKey: string | null; windows: Record<string, [number, number]> } : null;
}

export async function registerDevice(input: unknown) {
  const checked = deviceRegistration.safeParse(input);
  if (!checked.success) return false;
  const response = await request('/notifications/devices', 'POST', checked.data);
  return !!response?.ok;
}

export async function openNotification(id: string) {
  if (!uuidSchema.safeParse(id).success) return null;
  let response = await request('/notifications/' + id + '/open', 'POST', {});
  if (!response || response.status === 401) {
    const jar = await cookies();
    const refresh = jar.get('refresh')?.value;
    if (!refresh) return null;
    const rotated = await fetch(api + '/auth/refresh', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: refresh }),
    }).catch(() => null);
    if (!rotated?.ok) return null;
    const tokens = await rotated.json() as { accessToken: string; refreshToken: string };
    const options = { httpOnly: true, secure: process.env.SECURE_COOKIES !== 'false', sameSite: 'lax' as const, path: '/' };
    jar.set('access', tokens.accessToken, { ...options, maxAge: 600 });
    jar.set('refresh', tokens.refreshToken, { ...options, maxAge: 30 * 24 * 3600 });
    response = await request('/notifications/' + id + '/open', 'POST', {});
  }
  return response?.ok ? await response.json() as { link: string } : null;
}
