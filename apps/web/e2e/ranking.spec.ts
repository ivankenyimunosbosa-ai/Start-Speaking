import { expect, test } from '@playwright/test';

test('ranking shows the opted-in alias and scores the same news action once', async ({ request }) => {
  const password = process.env.DEMO_PASSWORD;
  test.skip(!password, 'Requires the demo database and API');
  const api = 'http://localhost:4000';
  const signIn = await request.post(api + '/auth/login', { data: { email: 'empleado4@example.test', password } });
  expect(signIn.ok()).toBe(true);
  const authorization = await signIn.json() as { accessToken: string };
  const headers = { Authorization: 'Bearer ' + authorization.accessToken };
  const ranking = async () => {
    const response = await request.get(api + '/ranking?period=WEEK&scope=COMPANY', { headers });
    expect(response.ok()).toBe(true);
    return response.json() as Promise<{ points: number; entries: { own: boolean; alias: string }[] }>;
  };
  const before = await ranking();
  expect(before.entries.find(({ own }) => own)?.alias).toBe('Empleado 4');
  const feed = await request.get(api + '/news', { headers });
  const [article] = await feed.json() as { id: string }[];
  const view = () => request.post(api + '/news/' + article.id + '/action', { headers, data: { action: 'VIEW' } });
  expect((await view()).status()).toBe(204);
  const first = await ranking();
  expect(first.points).toBe(before.points + 1);
  expect((await view()).status()).toBe(204);
  expect((await ranking()).points).toBe(first.points);
  const other = await request.get(api + '/ranking?companyId=6f16e3ea-4aad-4182-8869-96b73946f995', { headers });
  expect(other.status()).toBe(404);
});
