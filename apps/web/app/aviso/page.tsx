'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { openNotification } from '../engagement';

export default function NotificationEntry() {
  const router = useRouter();
  const [errored, setErrored] = useState(false);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('id') ?? '';
    void openNotification(id).then((result) => {
      if (result?.link.startsWith('/') && !result.link.startsWith('//')) router.replace(result.link);
      else setErrored(true);
    }).catch(() => setErrored(true));
  }, [router]);
  return <main><h1>{errored ? 'Aviso no disponible' : 'Abriendo actividad'}</h1>
    {errored && <p><Link href="/app">Ir a Inicio</Link></p>}
  </main>;
}
