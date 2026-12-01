import Link from 'next/link';
import { uuidSchema, type QuizStart } from '@start/types';
import { identity } from '../session';
import { VocabularyQuiz } from './quiz';

export default async function QuizPage({ searchParams }: { searchParams: Promise<{ noticia?: string; sesion?: string }> }) {
  const user = await identity().catch(() => null);
  const links = await searchParams;
  const article = uuidSchema.safeParse(links.noticia);
  const session = uuidSchema.safeParse(links.sesion);
  const options: QuizStart = article.success ? { context: 'NEWS', referenceId: article.data }
    : session.success ? { context: 'SESSION', referenceId: session.data } : { context: 'DAILY' };
  return <main><p><Link href="/app">Volver a Inicio</Link></p>
    <h1>{options.context === 'NEWS' ? 'Test de la noticia' : options.context === 'SESSION' ? 'Test de la práctica' : 'Test de vocabulario'}</h1>
    {user ? <VocabularyQuiz options={options} /> : <p><Link href="/app">Iniciar sesión</Link></p>}
  </main>;
}
