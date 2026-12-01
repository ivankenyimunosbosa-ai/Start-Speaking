import { expect, test } from '@playwright/test';

test('the web app provides an install manifest and a private offline fallback', async ({ request }) => {
  const response = await request.get('/manifest.webmanifest');
  expect(response.ok()).toBe(true);
  const manifest = await response.json() as { start_url: string; display: string; icons: { src: string }[] };
  expect(manifest.start_url).toBe('/app');
  expect(manifest.display).toBe('standalone');
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBe(true);
  expect((await request.get('/sin-conexion.html')).ok()).toBe(true);
});
