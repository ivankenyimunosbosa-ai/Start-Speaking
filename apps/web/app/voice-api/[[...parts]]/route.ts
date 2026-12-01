import { cookies } from 'next/headers';
import { uuidSchema } from '@start/types';

const api = process.env.INTERNAL_API_URL ?? 'http://localhost:4000';
type Context = { params: Promise<{ parts?: string[] }> };
type Tokens = { accessToken: string; refreshToken: string };
const rotations = new Map<string, Promise<Tokens | null>>();

function rotate(refreshToken: string) {
  const running = rotations.get(refreshToken);
  if (running) return running;
  const next = fetch(api + '/auth/refresh', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  }).then(async (response) => response.ok ? await response.json() as Tokens : null)
    .catch(() => null).finally(() => rotations.delete(refreshToken));
  rotations.set(refreshToken, next);
  return next;
}

async function proxy(request: Request, context: Context) {
  const parts = (await context.params).parts ?? [];
  const [id, action] = parts;
  const valid = request.method === 'GET'
    ? (parts.length === 0 || (parts.length === 1 && (id === 'topics' || uuidSchema.safeParse(id).success)))
    : (parts.length === 0 || (parts.length === 2 && uuidSchema.safeParse(id).success
      && ['connect', 'negotiate', 'turn', 'repeat', 'finish'].includes(action)));
  if (!valid) return new Response(null, { status: 404 });
  if (request.method === 'POST' && request.headers.get('sec-fetch-site') === 'cross-site') {
    return new Response(null, { status: 403 });
  }

  const jar = await cookies();
  const access = jar.get('access')?.value;
  const refresh = jar.get('refresh')?.value;
  if (!access && !refresh) return new Response(null, { status: 401 });
  const size = Number(request.headers.get('content-length') ?? '0');
  if (size > 5 * 1024 * 1024) return new Response(null, { status: 413 });

  const contentType = request.headers.get('content-type');
  const body = request.method === 'POST' ? await request.arrayBuffer() : undefined;
  if (body && body.byteLength > 5 * 1024 * 1024) return new Response(null, { status: 413 });
  const send = (token: string) => fetch(api + '/conversations' + (parts.length ? '/' + parts.join('/') : ''), {
    method: request.method, cache: 'no-store',
    headers: { Authorization: 'Bearer ' + token, ...(contentType ? { 'Content-Type': contentType } : {}) },
    body,
  }).catch(() => null);
  let response = access ? await send(access) : null;
  if ((!access || response?.status === 401) && refresh) {
    const next = await rotate(refresh);
    if (!next) return new Response(null, { status: 401 });
    const options = { httpOnly: true, secure: process.env.SECURE_COOKIES !== 'false', sameSite: 'lax' as const, path: '/' };
    jar.set('access', next.accessToken, { ...options, maxAge: 600 });
    jar.set('refresh', next.refreshToken, { ...options, maxAge: 30 * 24 * 3600 });
    response = await send(next.accessToken);
  }
  if (!response) return new Response(null, { status: 503 });
  return new Response(response.body, {
    status: response.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

export { proxy as GET, proxy as POST };
