import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import type { NewsAction, NewsArticleView, NewsLevel } from '@start/types';
import { tokens } from '@start/ui';

type Request = <T>(path: string, method?: 'GET' | 'POST', data?: unknown) => Promise<T>;

export function MobileNews({ request, close, talk, quiz, initialArticle }: { request: Request; close: () => void; talk: (topic: string) => void; quiz: (id: string) => void; initialArticle?: string }) {
  const [articles, setArticles] = useState<NewsArticleView[]>([]);
  const [article, setArticle] = useState<NewsArticleView>();
  const [onlySaved, setOnlySaved] = useState(false);
  const [term, setTerm] = useState<string>();
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const audioFile = useRef<File | null>(null);
  const player = useAudioPlayer();

  useEffect(() => {
    void request<NewsArticleView[]>('/news' + (onlySaved ? '?saved=1' : '')).then(setArticles)
      .catch(() => setError('No se pudieron cargar las noticias.'));
  }, [onlySaved, request]);
  useEffect(() => {
    if (initialArticle) void request<NewsArticleView>('/news/' + initialArticle).then(setArticle)
      .catch(() => setError('No se pudo abrir la noticia.'));
  }, [initialArticle, request]);
  useEffect(() => () => { if (audioFile.current?.exists) audioFile.current.delete(); }, []);

  async function load(id: string, level?: NewsLevel) {
    setError('');
    setStatus('');
    setTerm(undefined);
    try {
      const reading = await request<NewsArticleView>('/news/' + id + (level ? '?level=' + level : ''));
      setArticle(reading);
      if (!level) await request('/news/' + id + '/action', 'POST', { action: 'VIEW' });
    } catch { setError('No se pudo abrir la noticia.'); }
  }

  async function action(input: NewsAction) {
    if (!article) return;
    setError('');
    setStatus('');
    try {
      await request('/news/' + article.id + '/action', 'POST', input);
      if (['SAVE', 'UNSAVE'].includes(input.action)) setArticle({ ...article, saved: input.action === 'SAVE' });
      if (input.action === 'SHARE') setStatus('Compartida con tu equipo.');
      if (input.action === 'TERM') setStatus('Guardado en tu vocabulario.');
    } catch { setError('No se pudo completar la acción.'); }
  }

  async function listen(story: NewsArticleView) {
    setBusy(true);
    setError('');
    try {
      const result = await request<{ audio: string }>('/news/' + story.id + '/audio', 'POST', { level: story.level });
      player.pause();
      if (audioFile.current?.exists) audioFile.current.delete();
      const file = new File(Paths.cache, 'start-speaking-news-' + Date.now() + '.mp3');
      file.write(Uint8Array.from(atob(result.audio), (character) => character.charCodeAt(0)));
      audioFile.current = file;
      player.replace(file.uri);
      player.play();
    } catch { setError('El audio no está disponible.'); }
    finally { setBusy(false); }
  }

  return <ScrollView contentContainerStyle={styles.page}>
    <Text accessibilityRole="header" style={styles.title}>{article ? article.reading.title : 'Noticias de ingeniería'}</Text>
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {!!status && <Text accessibilityLiveRegion="polite">{status}</Text>}
    {!article ? <>
      <View style={styles.row}><Button label="Para ti" selected={!onlySaved} action={() => setOnlySaved(false)} />
        <Button label="Guardadas" selected={onlySaved} action={() => setOnlySaved(true)} /></View>
      {articles.length === 0 && <Text>Todavía no hay noticias en esta vista.</Text>}
      {articles.map((item) => <View style={styles.story} key={item.id}>
        <Text>{item.source}{item.example ? ' · Ejemplo' : ''}{item.shared ? ' · Compartida con tu equipo' : ''}</Text>
        <Button label={item.reading.title} action={() => { void load(item.id); }} />
        <Text>{item.reading.summary}</Text>
      </View>)}
      <Button label="Volver a Inicio" action={close} />
    </> : <>
      <Text>{article.source}{article.example ? ' · Ejemplo' : ''}</Text>
      <View style={styles.row}>{(['B1', 'B2'] as const).map((level) => <Button key={level} label={level} selected={article.level === level}
        action={() => { player.pause(); void load(article.id, level); }} />)}</View>
      <Text>{article.reading.summary}</Text>
      {!article.example && <Button label="Leer en la fuente original" action={() => { void Linking.openURL(article.url); }} />}
      <Button label="Escuchar resumen" disabled={busy} action={() => { void listen(article); }} />
      <Button label={article.saved ? 'Quitar de guardadas' : 'Guardar noticia'} action={() => { void action({ action: article.saved ? 'UNSAVE' : 'SAVE' }); }} />
      <Button label="Compartir con mi equipo" action={() => { void action({ action: 'SHARE' }); }} />
      <Button label="Hablar sobre esta noticia" action={() => { player.pause(); void action({ action: 'TALK' }); talk(article.reading.title); }} />
      <Button label="Test de la noticia" action={() => { player.pause(); quiz(article.id); }} />
      {!!article.glossary.length && <Text accessibilityRole="header" style={styles.subtitle}>Glosario</Text>}
      {article.glossary.map(({ word, translation }) => <View key={word} style={styles.story}>
        <Button label={word} selected={term === word} action={() => setTerm(term === word ? undefined : word)} />
        {term === word && <><Text>{translation}</Text><Button label="Guardar término" action={() => { void action({ action: 'TERM', word }); }} /></>}
      </View>)}
      <Button label="Volver a Noticias" action={() => {
        player.pause(); setArticle(undefined);
        void request<NewsArticleView[]>('/news' + (onlySaved ? '?saved=1' : '')).then(setArticles).catch(() => setError('No se pudieron cargar las noticias.'));
      }} />
    </>}
  </ScrollView>;
}

function Button({ label, action, selected, disabled }: { label: string; action: () => void; selected?: boolean; disabled?: boolean }) {
  return <Pressable onPress={action} accessibilityRole="button" disabled={disabled} accessibilityState={{ selected, disabled }}
    style={[styles.button, selected === false && styles.inactive]}>
    <Text style={selected === false ? styles.inactiveText : styles.text}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  page: { padding: tokens.spacing.lg, gap: tokens.spacing.md, backgroundColor: tokens.color.surface },
  title: { color: tokens.color.ink, fontSize: 28, fontWeight: '700' },
  subtitle: { color: tokens.color.ink, fontSize: 22, fontWeight: '600' },
  error: { color: tokens.color.error },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.spacing.sm },
  story: { gap: tokens.spacing.sm, backgroundColor: tokens.color.paper, padding: tokens.spacing.sm },
  button: { minHeight: 44, minWidth: 44, borderRadius: 6, paddingHorizontal: 10, justifyContent: 'center',
    alignItems: 'center', backgroundColor: tokens.color.primary },
  text: { color: tokens.color.paper, fontWeight: '700' },
  inactive: { backgroundColor: tokens.color.primaryTint },
  inactiveText: { color: tokens.color.primaryStrong },
});
