import Link from 'next/link';
import { messages } from '@start/ui';
import { register } from '../session';
const t = messages['es-ES'];
export default async function Registration({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <main><h1>Crear cuenta</h1>
    {error && <p role="alert">{error === 'service' ? t.unavailable : t.invalid}</p>}
    <form action={register}>
      <label>Nombre<input name="name" autoComplete="name" maxLength={100} required /></label>
      <label>{t.email}<input name="email" type="email" autoComplete="email" required /></label>
      <label>{t.password}<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
      <button>Crear cuenta</button>
    </form>
    <p><Link href="/app">Volver a Empleado</Link></p>
  </main>;
}
