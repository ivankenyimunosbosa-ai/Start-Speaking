import type { MetadataRoute } from 'next';
import { messages, tokens } from '@start/ui';

export const dynamic = 'force-dynamic';

export default function manifest(): MetadataRoute.Manifest {
  const name = process.env.APP_NAME || messages['es-ES'].app;
  return { name, short_name: name, id: '/app', start_url: '/app', scope: '/', lang: 'es-ES',
    display: 'standalone', background_color: tokens.color.surface, theme_color: tokens.color.primaryStrong,
    icons: [{ src: '/app-icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/app-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
  };
}
