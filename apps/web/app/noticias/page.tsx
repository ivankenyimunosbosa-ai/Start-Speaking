import Link from 'next/link';
import { listNews } from './actions';

export default async function NewsPage({ searchParams }: { searchParams: Promise<{ guardadas?: string }> }) {
  const saved = (await searchParams).guardadas === '1';
  const articles = await listNews(saved);
  return <main><p><Link href="/app">Volver a Inicio</Link></p>
    <h1>Noticias de ingeniería</h1>
    <nav aria-label="Noticias"><Link href="/noticias" aria-current={saved ? undefined : 'page'}>Para ti</Link>
      <Link href="/noticias?guardadas=1" aria-current={saved ? 'page' : undefined}>Guardadas</Link></nav>
    {articles === null && <p><Link href="/app">Iniciar sesión</Link></p>}
    {articles?.length === 0 && <p>{saved ? 'Todavía no has guardado ninguna noticia.' : 'Todavía no hay noticias disponibles.'}</p>}
    {articles?.map((article) => <article className="story" key={article.id}>
      <p>{article.source}{article.example ? ' · Ejemplo' : ''}{article.shared ? ' · Compartida con tu equipo' : ''}</p>
      <h2><Link href={'/noticias/' + article.id}>{article.reading.title}</Link></h2>
      <p>{article.reading.summary}</p>
    </article>)}
  </main>;
}
