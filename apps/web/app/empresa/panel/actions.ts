'use server';
import { cookies } from 'next/headers';
import { assignEmployee, bulkInvite, employeeFilter, teamForm, uuidSchema, type CompanyPanel } from '@start/types';
import { revalidatePath } from 'next/cache';
const api = process.env.INTERNAL_API_URL ?? 'http://localhost:4000';

async function request(companyId: string, path: string, method = 'GET', data?: unknown) {
  if (!uuidSchema.safeParse(companyId).success) return null;
  const token = (await cookies()).get('access')?.value;
  if (!token) return null;
  return fetch(api + '/companies/' + companyId + path, { method, cache: 'no-store',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
  }).catch(() => null);
}

export async function companyPanel(companyId: string, filter: unknown) {
  const valid = employeeFilter.safeParse(filter);
  if (!valid.success) return null;
  const query = new URLSearchParams({ offset: String(valid.data.offset) });
  if (valid.data.teamId) query.set('teamId', valid.data.teamId);
  if (valid.data.search) query.set('search', valid.data.search);
  const response = await request(companyId, '/panel?' + query);
  return response?.ok ? await response.json() as CompanyPanel : null;
}

export async function companyInvites(companyId: string) {
  const response = await request(companyId, '/invitations');
  return response?.ok ? await response.json() as { id: string; email: string | null; expiresAt: string; consumedAt: string | null }[] : [];
}

export async function saveTeam(companyId: string, teamId: string | null, form: FormData) {
  const parsed = teamForm.safeParse({ name: form.get('name') });
  if (!parsed.success || (teamId && !uuidSchema.safeParse(teamId).success)) return false;
  const response = await request(companyId, '/teams' + (teamId ? '/' + teamId : ''), teamId ? 'PATCH' : 'POST', parsed.data);
  if (response?.ok) revalidatePath('/empresa/panel');
  return !!response?.ok;
}

export async function moveEmployee(companyId: string, userId: string, form: FormData) {
  const parsed = assignEmployee.safeParse({ teamId: form.get('teamId') || null });
  if (!uuidSchema.safeParse(userId).success || !parsed.success) return false;
  const response = await request(companyId, '/employees/' + userId + '/team', 'PATCH', parsed.data);
  if (response?.ok) revalidatePath('/empresa/panel');
  return !!response?.ok;
}

export async function removeEmployee(companyId: string, userId: string) {
  if (!uuidSchema.safeParse(userId).success) return false;
  const response = await request(companyId, '/employees/' + userId, 'DELETE');
  if (response?.ok) revalidatePath('/empresa/panel');
  return !!response?.ok;
}

export async function mailInvites(companyId: string, payload: unknown) {
  const parsed = bulkInvite.safeParse(payload);
  if (!parsed.success) return null;
  const response = await request(companyId, '/invitations/email', 'POST', parsed.data);
  if (!response?.ok) return null;
  revalidatePath('/empresa/panel');
  return await response.json() as { sent: number; failed: number };
}

export async function revokeInvitation(companyId: string, id: string) {
  if (!uuidSchema.safeParse(id).success) return false;
  const response = await request(companyId, '/invitations/' + id, 'DELETE');
  if (response?.ok) revalidatePath('/empresa/panel');
  return !!response?.ok;
}
