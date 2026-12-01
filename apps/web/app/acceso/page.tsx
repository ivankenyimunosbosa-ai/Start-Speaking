'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { messages } from '@start/ui';
import { redeem } from '../session';
const t = messages['es-ES'];

export default function MagicPage() {
  const [failed, setFailed] = useState(false);
  const router = useRouter();
  return <main><h1>Acceso con enlace</h1>
    {failed && <p role="alert">{t.invalid}</p>}
    <form action={async (form) => {
      const code = String(form.get('totp') || '');
      if (await redeem(window.location.hash.slice(1), code || undefined)) {
        window.history.replaceState(null, '', '/acceso');
        router.replace('/');
      } else setFailed(true);
    }}>
      <label>{t.totp} (administración)<input name="totp" inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" /></label>
      <button>{t.login}</button>
    </form>
  </main>;
}
