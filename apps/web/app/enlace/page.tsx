import Link from 'next/link';
import { messages } from '@start/ui';
import { requestMagic } from '../session';
const t = messages['es-ES'];
export default async function MagicRequest({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const { sent, error } = await searchParams;
  return <main><h1>Solicitar enlace de acceso</h1>
    {sent && <p role="status">Si tu cuenta está disponible, recibirás un correo.</p>}
    {error && <p role="alert">{t.unavailable}</p>}
    <form action={requestMagic}>
      <label>{t.email}<input name="email" type="email" autoComplete="email" required /></label>
      <button>Enviar enlace</button>
    </form>
    <p><Link href="/">Elegir otra entrada</Link></p>
  </main>;
}
