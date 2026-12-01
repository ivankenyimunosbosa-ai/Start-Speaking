'use server';
import { cookies } from 'next/headers';
import { onboardingUpdate } from '@start/types';
import type { ProfileSnapshot } from '@start/types';
const api = process.env.INTERNAL_API_URL ?? 'http://localhost:4000';

async function profileFetch(method: 'GET' | 'PATCH', body?: unknown) {
  const token = (await cookies()).get('access')?.value;
  if (!token) return null;
  return fetch(api + '/onboarding', { method, cache: 'no-store',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => null);
}

export async function getProfile() {
  const response = await profileFetch('GET');
  return response?.ok ? await response.json() as ProfileSnapshot : null;
}

export async function saveProfile(input: unknown) {
  const parsed = onboardingUpdate.safeParse(input);
  if (!parsed.success) return { error: 'Revisa los datos de este paso.' };
  const response = await profileFetch('PATCH', parsed.data);
  if (response?.ok) return { profile: await response.json() as ProfileSnapshot };
  if (response?.status === 403) return { error: 'Comprueba que has verificado tu correo y que puedes usar esta invitación.' };
  if (response?.status === 404) return { error: 'La invitación no está disponible.' };
  return { error: 'No se pudo guardar. Vuelve a intentarlo.' };
}
