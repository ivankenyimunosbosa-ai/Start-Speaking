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
  const response = await request('/notifications/' + id + '/open', 'POST', {});
  return response?.ok ? await response.json() as { link: string } : null;
}
