import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';

test('a new employee can complete and revisit the four setup steps', async ({ page, request }) => {
  const password = process.env.DEMO_PASSWORD;
  test.skip(!password, 'Requires the local API and demo database');
  const email = 'onboarding-' + randomUUID() + '@example.test';
  const registration = await request.post('http://localhost:4000/auth/register', {
    data: { email, password, name: 'Persona de prueba' },
  });
  expect(registration.status()).toBe(204);

  await page.goto('/app');
  await page.getByLabel('Correo electrónico').fill(email);
  await page.getByLabel('Contraseña').fill(password ?? '');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.getByRole('link', { name: 'Configurar mi perfil' }).click();
  await expect(page.getByText('Paso 1 de 4')).toBeVisible();
  await page.getByLabel('Puesto', { exact: true }).fill('Ingeniera de proyectos');
  await page.getByLabel('Especialidad').selectOption('civil');
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await expect(page.getByText('Paso 2 de 4')).toBeVisible();
  await page.getByRole('button', { name: 'Saltar este paso' }).click();
  await page.getByLabel('Intereses técnicos').fill('Puentes, estructuras');
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await page.getByRole('checkbox', { name: 'Lunes' }).check();
  await page.getByRole('checkbox', { name: 'Mañana' }).check();
  await page.getByRole('button', { name: 'Terminar' }).click();
  await expect(page.getByRole('heading', { name: 'Tu perfil' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Tú y tu sector' }).click();
  await expect(page.getByLabel('Puesto', { exact: true })).toHaveValue('Ingeniera de proyectos');
});

test('a company invitation grants only the employee role and can be used once', async ({ request }) => {
  const password = process.env.DEMO_PASSWORD;
  test.skip(!password, 'Requires the local API and demo database');
  const api = 'http://localhost:4000';
  const email = 'invite-' + randomUUID() + '@example.test';
  const companyId = '93e601bf-424f-4f66-87e7-e681a3185847';
  const tokenFor = async (email: string) => {
    const response = await request.post(api + '/auth/login', { data: { email, password } });
    expect(response.ok()).toBe(true);
    return (await response.json() as { accessToken: string }).accessToken;
  };
  const admin = await tokenFor('empresa@example.test');
  const invitation = await request.post(api + '/companies/' + companyId + '/invitations', {
    data: {}, headers: { Authorization: 'Bearer ' + admin },
  });
  expect(invitation.status()).toBe(201);
  const url = new URL((await invitation.json() as { url: string }).url);
  const data = { step: 2, data: { inviteToken: url.hash.slice(1), rankingOptIn: true, alias: 'Pórtico' } };
  const registration = await request.post(api + '/auth/register', { data: { email, password, name: 'Invitada' } });
  expect(registration.status()).toBe(204);
  const employee = await tokenFor(email);
  const headers = { Authorization: 'Bearer ' + employee };
  const accepted = await request.patch(api + '/onboarding', { data, headers });
  expect(accepted.ok()).toBe(true);
  const profile = await accepted.json();
  expect(profile.memberships).toEqual(expect.arrayContaining([expect.objectContaining({ companyId, alias: 'Pórtico', rankingOptIn: true })]));
  expect((await request.patch(api + '/onboarding', { data, headers })).status()).toBe(404);
  expect((await request.get(api + '/companies/' + companyId + '/overview', { headers })).status()).toBe(403);
});
