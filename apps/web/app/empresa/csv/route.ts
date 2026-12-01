import { cookies } from 'next/headers';
import { uuidSchema } from '@start/types';

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const companyId = uuidSchema.safeParse(query.get('companyId'));
  const token = (await cookies()).get('access')?.value;
  if (!companyId.success || !token) return new Response(null, { status: 401 });
  const api = process.env.INTERNAL_API_URL ?? 'http://localhost:4000';
  query.delete('companyId');
  const response = await fetch(api + '/companies/' + companyId.data + '/reports/employees.csv?' + query,
    { cache: 'no-store', headers: { Authorization: 'Bearer ' + token } }).catch(() => null);
  if (!response?.ok) return new Response(null, { status: response?.status ?? 503 });
  return new Response(response.body, { headers: {
    'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="empleados.csv"',
    'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
  } });
}
