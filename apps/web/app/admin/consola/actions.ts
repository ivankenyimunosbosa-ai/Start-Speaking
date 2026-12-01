'use server';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { uuidSchema, type CompanyPanel } from '@start/types';
const base = process.env.INTERNAL_API_URL ?? 'http://localhost:4000';
const adminResource = /^\/(?:companies(?:\/[a-f0-9-]{36}(?:\/support)?)?|users(?:\/[a-f0-9-]{36}(?:\/(?:block|roles))?)?|scenarios(?:\/[a-f0-9-]{36})?|notices(?:\/(?:PLAN|NEWS|STREAK|RANK|WEEKLY|REVIEW))?|scoring|notification-policy|audit|metrics)$/;

async function request(path: string, method: string, body?: unknown, search?: string) {
  if (!adminResource.test(path)) return null;
  const token = (await cookies()).get('access')?.value;
  if (!token) return null;
  return fetch(base + '/admin' + path + (search ? '?' + new URLSearchParams({ search }) : ''), {
    method, cache: 'no-store', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => null);
}

export async function platformRead<T>(resource: string, search?: string): Promise<T | null> {
  const response = await request(resource, 'GET', undefined, search);
  return response?.ok ? await response.json() as T : null;
}

export async function platformMutation(resource: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown) {
  if (!['POST', 'PATCH', 'DELETE'].includes(method)) return false;
  const result = await request(resource, method, body);
  if (result?.ok) revalidatePath('/admin/consola');
  return !!result?.ok;
}

export async function companySupport(id: string) {
  if (!uuidSchema.safeParse(id).success) return null;
  return platformRead<CompanyPanel>('/companies/' + id + '/support');
}
