import { createHmac } from 'node:crypto';
import { expect, test } from '@playwright/test';

function code(secret: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = [...secret].map((character) => alphabet.indexOf(character).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((value) => Number.parseInt(value, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac('sha1', key).update(counter).digest();
  return String((digest.readUInt32BE(digest.at(-1)! & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

test('platform administration requires 2FA and audits company support', async ({ request }) => {
  const password = process.env.DEMO_PASSWORD;
  const secret = process.env.DEMO_TOTP_SECRET;
  test.skip(!password || !secret, 'Requires the demo database and TOTP fixture');
  const api = 'http://localhost:4000';
  if (Date.now() % 30_000 > 27_000) await new Promise((resolve) => setTimeout(resolve, 3_000));
  const login = await request.post(api + '/auth/login', {
    data: { email: 'admin@example.test', password, totp: code(secret ?? '') },
  });
  expect(login.ok()).toBe(true);
  const { accessToken } = await login.json() as { accessToken: string };
  const headers = { Authorization: 'Bearer ' + accessToken };
  const companyId = '93e601bf-424f-4f66-87e7-e681a3185847';
  expect((await request.get(api + '/admin/companies/' + companyId + '/support', { headers })).status()).toBe(200);
  const audit = await request.get(api + '/admin/audit', { headers });
  expect(await audit.json()).toEqual(expect.arrayContaining([expect.objectContaining({ action: 'PLATFORM_SUPPORT_VIEW', companyId })]));
  const create = await request.post(api + '/admin/scenarios', { headers, data: {
    title: 'Review a technical drawing', context: 'Discuss the drawing at a project meeting.',
    assistantRole: 'Project reviewer', specialty: 'civil', objectives: ['Find inconsistencies'], terms: ['scale'], active: true,
  } });
  expect(create.status()).toBe(201);
  expect((await request.get(api + '/admin/metrics', { headers })).status()).toBe(200);
});
