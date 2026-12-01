import { expect, test } from '@playwright/test';

test('each role has an entry and administration asks for a second factor', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Empleado' }).click();
  await expect(page.getByRole('heading', { name: 'Empleado' })).toBeVisible();
  await page.getByRole('link', { name: 'Elegir otra entrada' }).click();
  await page.getByRole('link', { name: 'Empresa', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Empresa' })).toBeVisible();
  await page.getByRole('link', { name: 'Elegir otra entrada' }).click();
  await page.getByRole('link', { name: 'Administración' }).click();
  await expect(page.getByLabel('Código de verificación')).toHaveAttribute('required', '');
});

test('employee signs in and belongs only to the employee portal', async ({ page }) => {
  const password = process.env.DEMO_PASSWORD;
  test.skip(!password, 'Requires the demo database and DEMO_PASSWORD');
  await page.goto('/app');
  await page.getByLabel('Correo electrónico').fill('empleado1@example.test');
  await page.getByLabel('Contraseña').fill(password ?? '');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page.getByText('Bienvenido, Empleado 1')).toBeVisible();
  await page.goto('/empresa');
  await expect(page.getByText('Tu cuenta no tiene acceso a esta entrada.')).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeVisible();
});
