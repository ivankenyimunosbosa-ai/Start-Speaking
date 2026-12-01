import { expect, test } from '@playwright/test';

test('company panel exposes metrics and CSV to authorized members only', async ({ request }) => {
  const password = process.env.DEMO_PASSWORD;
  test.skip(!password, 'Requires the demo database and API');
  const api = 'http://localhost:4000';
  const companyId = '93e601bf-424f-4f66-87e7-e681a3185847';
  const headers = async (email: string) => {
    const response = await request.post(api + '/auth/login', { data: { email, password } });
    expect(response.ok()).toBe(true);
    return { Authorization: 'Bearer ' + (await response.json() as { accessToken: string }).accessToken };
  };
  const employee = await headers('empleado5@example.test');
  const admin = await headers('empresa@example.test');
  const panel = api + '/companies/' + companyId + '/panel';
  expect((await request.get(panel, { headers: employee })).status()).toBe(403);
  const response = await request.get(panel, { headers: admin });
  expect(response.ok()).toBe(true);
  const data = await response.json() as { employees: Record<string, unknown>[]; minutes: number };
  expect(data.employees.length).toBeGreaterThanOrEqual(10);
  expect(data.minutes).toBeGreaterThan(0);
  expect(data.employees[0]).not.toHaveProperty('transcript');
  expect(data.employees[0]).not.toHaveProperty('feedback');
  const exportResponse = await request.get(api + '/companies/' + companyId + '/reports/employees.csv', { headers: admin });
  expect(exportResponse.headers()['content-disposition']).toContain('empleados.csv');
  expect(await exportResponse.text()).toContain('Conversaciones');
  expect((await request.get(api + '/companies/59995e0f-87fd-47ac-900f-a18135b2920f/panel', { headers: admin })).status()).toBe(403);
});
