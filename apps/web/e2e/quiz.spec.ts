import { expect, test } from '@playwright/test';

test('article quiz corrects an answer immediately and schedules mistakes', async ({ page }) => {
  const password = process.env.DEMO_PASSWORD;
  test.skip(!password, 'Requires the demo database and API');
  await page.goto('/app');
  await page.getByLabel('Correo electrónico').fill('empleado3@example.test');
  await page.getByLabel('Contraseña').fill(password ?? '');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.getByRole('link', { name: 'Noticias', exact: true }).click();
  await page.getByRole('link', { name: 'A new way to monitor bridges' }).click();
  await page.getByRole('link', { name: 'Test de la noticia' }).click();
  await page.getByRole('button', { name: 'Empezar test' }).click();
  await page.getByRole('button', { name: 'previsión meteorológica' }).click();
  await expect(page.getByRole('status')).toContainText('Incorrecto');
  await page.getByRole('button', { name: 'Siguiente pregunta' }).click();
  await expect(page.getByText('Pregunta 2 de 3')).toBeVisible();
  await page.getByRole('button', { name: 'strain gauge', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Correcto');
  await page.getByRole('button', { name: 'Siguiente pregunta' }).click();
  await page.getByRole('button', { name: 'galga extensométrica' }).click();
  await page.getByRole('button', { name: 'Ver resultado' }).click();
  await expect(page.getByText('2 de 3 respuestas correctas')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Términos que vuelven a repaso' })).toBeVisible();
});
