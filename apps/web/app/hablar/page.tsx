import Link from 'next/link';
import { identity } from '../session';
import { VoicePractice } from './practice';

export default async function TalkPage({ searchParams }: { searchParams: Promise<{ tema?: string; origen?: string }> }) {
  const user = await identity().catch(() => null);
  const { tema, origen } = await searchParams;
  if (!user) return <main><h1>Hablar</h1><p><Link href="/app">Iniciar sesión</Link></p></main>;
  return <VoicePractice topic={tema?.slice(0, 140)} origin={origen === 'noticia' ? 'NEWS' : origen === 'aviso' ? 'NOTIFICATION' : 'HOME'} />;
}
