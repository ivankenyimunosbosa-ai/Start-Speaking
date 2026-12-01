import Link from 'next/link';

export default function Terms() {
  return <main><h1>Términos de uso</h1><p className="legal-text">{process.env.TERMS_NOTICE || 'Texto pendiente de publicación.'}</p>
    <p><Link href="/privacidad">Política de privacidad</Link> <Link href="/app">Volver a Inicio</Link></p></main>;
}
