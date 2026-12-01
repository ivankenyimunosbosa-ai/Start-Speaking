import { cookies } from 'next/headers';
export async function GET() {
  const token = (await cookies()).get('access')?.value;
  if (!token) return new Response(null, { status: 401 });
  const api = process.env.INTERNAL_API_URL ?? 'http://localhost:4000';
  const result = await fetch(api + '/account/export', { cache: 'no-store', headers: { Authorization: 'Bearer ' + token } }).catch(() => null);
  if (!result?.ok) return new Response(null, { status: result?.status ?? 503 });
  return new Response(result.body, { headers: {
    'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="mis-datos.json"',
    'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
  } });
}
