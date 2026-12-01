import { expect, test } from '@playwright/test';

test('voice requires consent and conversation history is private', async ({ request }) => {
  const password = process.env.DEMO_PASSWORD;
  test.skip(!password, 'Requires the demo database and API');
  const api = 'http://localhost:4000';
  async function login(email: string) {
    const response = await request.post(api + '/auth/login', { data: { email, password } });
    expect(response.ok()).toBe(true);
    const session = await response.json() as { accessToken: string };
    return { Authorization: 'Bearer ' + session.accessToken };
  }
  const engineer = await login('empleado1@example.test');
  const company = await login('empresa@example.test');
  const input = { mode: 'ENGINEER', topic: 'Project kickoff', minutes: 5 };
  expect((await request.post(api + '/conversations', { data: { ...input, consent: false }, headers: engineer })).status()).toBe(400);
  const started = await request.post(api + '/conversations', { data: { ...input, consent: true }, headers: engineer });
  expect(started.status()).toBe(201);
  const { id } = await started.json() as { id: string };
  expect((await request.get(api + '/conversations/' + id, { headers: company })).status()).toBe(404);
  const end = () => request.post(api + '/conversations/' + id + '/finish', { data: {}, headers: engineer });
  expect((await end()).status()).toBe(200);
  expect((await end()).status()).toBe(200);
  const recent = await request.get(api + '/conversations', { headers: engineer });
  expect(await recent.json()).toEqual(expect.arrayContaining([expect.objectContaining({ id, topic: 'Project kickoff' })]));
});
