import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('export excludes credentials and deletion ends access', async ({ request }) => {
  const password = process.env.DEMO_PASSWORD;
  test.skip(!password, 'Requires the demo database and API');
  const api = 'http://localhost:4000';
  const email = 'privacy-' + randomUUID() + '@example.test';
  const registration = await request.post(api + '/auth/register', { data: { email, password, name: 'Persona de prueba' } });
  expect(registration.status()).toBe(204);
  const login = await request.post(api + '/auth/login', { data: { email, password } });
  const session = await login.json() as { accessToken: string };
  const headers = { Authorization: 'Bearer ' + session.accessToken };
  const exported = await request.get(api + '/account/export', { headers });
  expect(exported.status()).toBe(200);
  expect(await exported.json()).toMatchObject({ email, conversations: [] });
  expect(await exported.text()).not.toContain('passwordHash');
  expect((await request.delete(api + '/account', { headers, data: { confirmation: 'DELETE' } })).status()).toBe(204);
  expect((await request.get(api + '/account/export', { headers })).status()).toBe(401);
});
