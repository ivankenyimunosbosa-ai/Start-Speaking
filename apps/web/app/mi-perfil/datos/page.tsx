import Link from 'next/link';
import { identity } from '../../session';
import { deleteAccount } from './actions';

export default async function AccountData({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const user = await identity().catch(() => null);
  const { error } = await searchParams;
  return <main><p><Link href="/mi-perfil">Volver a Perfil</Link></p><h1>Mis datos</h1>
    {!user ? <p><Link href="/app">Iniciar sesión</Link></p> : <>
      <p><a href="/mi-perfil/exportar">Descargar mis datos en JSON</a></p>
      {!user.superAdmin && <>
        <h2>Borrar mi cuenta</h2>
        <p>Se eliminan tu perfil, tus sesiones y tu progreso. Esta acción es permanente.</p>
        <form action={deleteAccount}>
          <label>Escribe BORRAR para confirmar<input name="confirmation" required autoComplete="off" /></label>
          <button>Borrar mi cuenta</button>
        </form>
      </>}
      {error && <p role="alert">No se pudo borrar la cuenta. Revisa la confirmación o vuelve a iniciar sesión.</p>}
    </>}
    <p><Link href="/privacidad">Política de privacidad</Link> <Link href="/terminos">Términos de uso</Link></p>
  </main>;
}
