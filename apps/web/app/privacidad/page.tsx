import Link from 'next/link';

export default function Privacy() {
  return <main><h1>Política de privacidad</h1>
    <p className="legal-text">{process.env.PRIVACY_NOTICE || 'Texto pendiente de publicación.'}</p>
    <p><Link href="/mi-perfil/datos">Gestionar mis datos</Link> <Link href="/app">Volver a Inicio</Link></p>
  </main>;
}
