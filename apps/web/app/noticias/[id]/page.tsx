import Link from 'next/link';
import { readNews } from '../actions';
import { Article } from './article';

export default async function StoryPage({ params }: { params: Promise<{ id: string }> }) {
  const article = await readNews((await params).id);
  if (!article) return <main><h1>Noticia no disponible</h1><p><Link href="/noticias">Volver a Noticias</Link></p></main>;
  return <Article initial={article} />;
}
