import { expect, test } from '@playwright/test';

const api = 'http://localhost:4000';
const demoCompany = '93e601bf-424f-4f66-87e7-e681a3185847';
const anotherCompany = '8d492887-9551-4b6d-a3ef-b378292f6313';

test('API protects tenant data and rotates refresh tokens once', async ({ request }) => {
  const password = process.env.DEMO_PASSWORD;
  test.skip(!password, 'Requires the demo database and DEMO_PASSWORD');

  const login = async (email: string) => {
    const response = await request.post(api + '/auth/login', { data: { email, password } });
    expect(response.ok()).toBe(true);
    return response.json() as Promise<{ accessToken: string; refreshToken: string }>;
  };
  const employee = await login('empleado1@example.test');
  const company = await login('empresa@example.test');
  const overview = (id: string, token: string) => request.get(api + '/companies/' + id + '/overview', {
    headers: { Authorization: 'Bearer ' + token },
  });

  expect((await overview(demoCompany, employee.accessToken)).status()).toBe(403);
  expect((await overview(demoCompany, company.accessToken)).status()).toBe(200);
  expect((await overview(anotherCompany, company.accessToken)).status()).toBe(403);

  const adminWithoutTotp = await request.post(api + '/auth/login', {
    data: { email: 'admin@example.test', password },
  });
  expect(adminWithoutTotp.status()).toBe(401);

  const rotation = (refreshToken: string) => request.post(api + '/auth/refresh', { data: { refreshToken } });
  const results = await Promise.all([rotation(employee.refreshToken), rotation(employee.refreshToken)]);
  expect(results.map((response) => response.status()).sort()).toEqual([200, 401]);
});
