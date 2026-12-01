'use server';
import { cookies } from 'next/headers';
import { companyRequestReview, inviteCreate, uuidSchema } from '@start/types';
import { revalidatePath } from 'next/cache';

const api = process.env.INTERNAL_API_URL ?? 'http://localhost:4000';
async function call(path: string, method: 'GET' | 'POST' | 'PATCH', data?: unknown) {
  const token = (await cookies()).get('access')?.value;
  if (!token) return null;
  return fetch(api + path, { method, cache: 'no-store',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
  }).catch(() => null);
}

export async function makeInvite(companyId: string, email?: string) {
  if (!uuidSchema.safeParse(companyId).success) return null;
  const input = inviteCreate.safeParse({ email });
  if (!input.success) return null;
  const response = await call('/companies/' + companyId + '/invitations', 'POST', input.data);
  return response?.ok ? await response.json() as { url: string; expiresAt: string } : null;
}

type CompanyRequest = { id: string; name: string };
export async function companyRequests(): Promise<CompanyRequest[] | null> {
  const response = await call('/admin/company-requests', 'GET');
  return response?.ok ? await response.json() as CompanyRequest[] : null;
}

export async function reviewRequest(id: string, decision: 'APPROVED' | 'REJECTED') {
  if (!uuidSchema.safeParse(id).success || !companyRequestReview.safeParse({ decision }).success) return;
  await call('/admin/company-requests/' + id, 'PATCH', { decision });
  revalidatePath('/admin/solicitudes');
}
