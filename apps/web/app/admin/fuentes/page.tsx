import Link from 'next/link';
import { newsSources } from '../../noticias/actions';
import { SourceForm } from './source-form';

export default async function Sources() {
  const sources = await newsSources();
  return <main><p><Link href="/admin">Volver a Administración</Link></p><h1>Fuentes de noticias</h1>
    {sources === null && <p>Tu cuenta no tiene acceso a esta entrada.</p>}
    {sources && <>
      <h2>Añadir fuente</h2><SourceForm />
      {sources.map((source) => <section key={source.id}>
        <h2>{source.name}{source.example ? ' · Ejemplo' : ''}</h2>
        {source.example ? <p>Fuente de demostración desactivada.</p> : <SourceForm initial={source} />}
      </section>)}
    </>}
  </main>;
}
