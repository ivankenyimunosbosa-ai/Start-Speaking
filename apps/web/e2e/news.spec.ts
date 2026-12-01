import { expect, test } from '@playwright/test';

test('example news exposes translations and can be saved', async ({ page }) => {
  const password = process.env.DEMO_PASSWORD;
  test.skip(!password, 'Requires the demo database and API');
  await page.goto('/app');
  await page.getByLabel('Correo electrónico').fill('empleado2@example.test');
  await page.getByLabel('Contraseña').fill(password ?? '');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.getByRole('link', { name: 'Noticias', exact: true }).click();
  await page.getByRole('link', { name: 'A new way to monitor bridges' }).click();
  await page.getByRole('button', { name: 'strain gauge' }).click();
  await expect(page.getByText('galga extensométrica')).toBeVisible();
  await page.getByRole('button', { name: 'Guardar término' }).click();
  await expect(page.getByRole('status')).toHaveText('Guardado en tu vocabulario.');
  await page.getByLabel('Nivel de lectura').selectOption('B2');
  await expect(page.getByText(/compare measured deformation/)).toBeVisible();
  await page.getByRole('button', { name: 'Guardar noticia' }).click();
  await expect(page.getByRole('button', { name: 'Quitar de guardadas' })).toBeVisible();
  await page.getByRole('link', { name: 'Volver a Noticias' }).click();
  await page.getByRole('link', { name: 'Guardadas' }).click();
  await expect(page.getByRole('link', { name: 'A new way to monitor bridges' })).toBeVisible();
});
