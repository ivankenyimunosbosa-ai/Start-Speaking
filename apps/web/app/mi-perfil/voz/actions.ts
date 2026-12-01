'use server';
import { cookies } from 'next/headers';

export async function estimateVoice(form: FormData) {
  const file = form.get('audio');
  if (!(file instanceof File) || file.size === 0 || file.size > 2 * 1024 * 1024 || form.get('consent') !== 'true') return null;
  const token = (await cookies()).get('access')?.value;
  if (!token) return null;
  const api = process.env.INTERNAL_API_URL ?? 'http://localhost:4000';
  const response = await fetch(api + '/onboarding/voice-level', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: form,
  }).catch(() => null);
  return response?.ok ? await response.json() as { level: string } : null;
}
