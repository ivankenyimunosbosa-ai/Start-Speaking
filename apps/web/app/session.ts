'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { identitySchema } from '@start/types';

const api = process.env.INTERNAL_API_URL ?? 'http://localhost:4000';
const cookieOptions = { httpOnly: true, secure: process.env.SECURE_COOKIES !== 'false',
  sameSite: 'lax' as const, path: '/' };
export type Portal = 'app' | 'empresa' | 'admin';
export async function identity() {
  const token = (await cookies()).get('access')?.value;
  if (!token) return null;
  const response = await fetch(api + '/me', { headers: { Authorization: 'Bearer ' + token } });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error('Identity service unavailable');
  return identitySchema.parse(await response.json());
}

async function save(response: Response) {
  const { accessToken, refreshToken } = await response.json() as { accessToken: string; refreshToken: string };
  const jar = await cookies();
  jar.set('access', accessToken, { ...cookieOptions, maxAge: 600 });
  jar.set('refresh', refreshToken, { ...cookieOptions, maxAge: 30 * 24 * 3600 });
}

export async function login(portal: Portal, form: FormData, onboarding = false) {
  const response = await fetch(api + '/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: form.get('email'), password: form.get('password'),
      totp: form.get('totp') || undefined }),
  }).catch(() => null);
  if (!response?.ok) redirect('/' + portal + '?error=' + (response && response.status < 500 ? 'credentials' : 'service'));
  await save(response);
  redirect(onboarding && portal === 'app' ? '/mi-perfil' : '/' + portal);
}

export async function refresh(portal: Portal) {
  const jar = await cookies();
  const response = await fetch(api + '/auth/refresh', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: jar.get('refresh')?.value }),
  }).catch(() => null);
  if (response?.ok) await save(response);
  else if (response && response.status < 500) { jar.delete('access'); jar.delete('refresh'); }
  redirect('/' + portal + (response?.ok ? '' : '?error=credentials'));
}

export async function logout(portal: Portal) {
  const jar = await cookies();
  const refreshToken = jar.get('refresh')?.value;
  if (refreshToken) {
    const response = await fetch(api + '/auth/logout', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }),
    }).catch(() => null);
    if (!response?.ok) redirect('/' + portal + '?error=service');
  }
  jar.delete('access');
  jar.delete('refresh');
  redirect('/' + portal);
}

export async function redeem(token: string, totp?: string) {
  const response = await fetch(api + '/auth/magic/verify', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, totp }),
  }).catch(() => null);
  if (!response?.ok) return false;
  await save(response);
  return true;
}

export async function register(form: FormData) {
  const response = await fetch(api + '/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: form.get('email'), name: form.get('name'), password: form.get('password') }),
  }).catch(() => null);
  if (!response?.ok) redirect('/registro?error=' + (response && response.status < 500 ? 'credentials' : 'service'));
  await login('app', form, true);
}

export async function requestMagic(form: FormData) {
  const response = await fetch(api + '/auth/magic', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: form.get('email') }),
  }).catch(() => null);
  redirect(response?.ok ? '/enlace?sent=1' : '/enlace?error=1');
}
