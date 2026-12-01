'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { NewsArticleView, NewsLevel } from '@start/types';
import { actOnNews, listenToNews, readNews } from '../actions';

export function Article({ initial }: { initial: NewsArticleView }) {
  const [article, setArticle] = useState(initial);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [term, setTerm] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [audioSrc, setAudioSrc] = useState('');
  const audio = useRef<HTMLAudioElement>(null);

  useEffect(() => { void actOnNews(initial.id, { action: 'VIEW' }).catch(() => {}); }, [initial.id]);
  useEffect(() => { if (audioSrc) void audio.current?.play().catch(() => {}); }, [audioSrc]);

  async function action(value: 'SAVE' | 'UNSAVE' | 'SHARE' | 'TERM' | 'TALK', word?: string) {
    setError(''); setStatus('');
    const ok = await actOnNews(article.id, { action: value, word }).catch(() => false);
    if (!ok) {
      setError(value === 'SHARE' ? 'Elige un equipo en tu empresa para compartir la noticia.' : 'No se pudo completar la acción.');
      return;
    }
    if (value === 'SAVE' || value === 'UNSAVE') setArticle((previous) => ({ ...previous, saved: value === 'SAVE' }));
    if (value === 'SHARE') setStatus('Compartida con tu equipo.');
    if (value === 'TERM') setStatus('Guardado en tu vocabulario.');
  }

  async function setLevel(level: NewsLevel) {
    setBusy(true);
    try {
      const reading = await readNews(article.id, level);
      if (!reading) { setError('No se pudo cambiar el nivel.'); return; }
      setArticle(reading);
      setAudioSrc('');
    } finally { setBusy(false); }
  }

  return <main><p><Link href="/noticias">Volver a Noticias</Link></p>
    <p>{article.source}{article.example ? ' · Ejemplo' : ''}</p>
    <h1 lang="en">{article.reading.title}</h1>
    <label>Nivel de lectura<select value={article.level} disabled={busy} onChange={(event) => {
      void setLevel(event.target.value === 'B2' ? 'B2' : 'B1').catch(() => setError('No se pudo cambiar el nivel.'));
    }}><option>B1</option><option>B2</option></select></label>
    <p lang="en">{article.reading.summary}</p>
    {!article.example && <p><a href={article.url} target="_blank" rel="noreferrer">Leer en la fuente original</a></p>}
    <nav aria-label="Acciones de la noticia">
      <button disabled={busy} onClick={() => {
        setBusy(true); setError('');
        void listenToNews(article.id, article.level).then((result) => {
          if (result) setAudioSrc('data:' + result.contentType + ';base64,' + result.audio);
          else setError('El audio no está disponible.');
        }).catch(() => setError('El audio no está disponible.')).finally(() => setBusy(false));
      }}>Escuchar resumen</button>
      <button onClick={() => { void action(article.saved ? 'UNSAVE' : 'SAVE'); }}>{article.saved ? 'Quitar de guardadas' : 'Guardar noticia'}</button>
      <button onClick={() => { void action('SHARE'); }}>Compartir con mi equipo</button>
      <Link href={'/hablar?origen=noticia&tema=' + encodeURIComponent(article.reading.title)}
        onClick={() => { void action('TALK'); }}>Hablar sobre esta noticia</Link>
      <Link href={'/test?noticia=' + article.id}>Test de la noticia</Link>
    </nav>
    {audioSrc && <audio ref={audio} src={audioSrc} controls aria-label="Resumen en audio" />}
    {error && <p role="alert">{error}</p>}
    {status && <p role="status">{status}</p>}
    {!!article.glossary.length && <section><h2>Glosario</h2>
      <ul>{article.glossary.map(({ word, translation }) => <li key={word}>
        <button lang="en" aria-expanded={term === word} onClick={() => setTerm(term === word ? undefined : word)}>{word}</button>
        {term === word && <p>{translation} <button onClick={() => { void action('TERM', word); }}>Guardar término</button></p>}
      </li>)}</ul>
    </section>}
  </main>;
}
