'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export async function deleteAccount(form: FormData) {
  if (form.get('confirmation') !== 'BORRAR') redirect('/mi-perfil/datos?error=1');
  const jar = await cookies();
  const token = jar.get('access')?.value;
  if (!token) redirect('/app');
  const api = process.env.INTERNAL_API_URL ?? 'http://localhost:4000';
  const response = await fetch(api + '/account', {
    method: 'DELETE', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirmation: 'DELETE' }),
  }).catch(() => null);
  if (!response?.ok) redirect('/mi-perfil/datos?error=1');
  jar.delete('access'); jar.delete('refresh');
  redirect('/');
}
