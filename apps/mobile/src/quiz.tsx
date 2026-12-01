import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import type { QuizStart, QuizView } from '@start/types';
import { tokens } from '@start/ui';

type Request = <T>(path: string, method?: 'GET' | 'POST', data?: unknown) => Promise<T>;

export function MobileQuiz({ request, options, close }: { request: Request; options: QuizStart; close: () => void }) {
  const [quiz, setQuiz] = useState<QuizView>();
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const file = useRef<File | null>(null);
  const player = useAudioPlayer();
  const question = quiz?.questions[index];

  useEffect(() => () => { if (file.current?.exists) file.current.delete(); }, []);

  async function begin() {
    setBusy(true); setError('');
    try {
      const current = await request<QuizView>('/quizzes', 'POST', options);
      setQuiz(current); setResults(current.completed);
      setIndex(Math.max(0, current.questions.findIndex((item) => !item.answer)));
    } catch { setError('No se pudo preparar el test. Comprueba tu conexión o guarda términos en tu vocabulario.'); }
    finally { setBusy(false); }
  }

  async function answer(option: number) {
    if (!quiz || !question || busy || question.answer) return;
    setError(''); setBusy(true);
    try { setQuiz(await request<QuizView>('/quizzes/' + quiz.id + '/answer', 'POST', { questionId: question.id, option })); }
    catch { setError('No se pudo guardar la respuesta.'); }
    finally { setBusy(false); }
  }

  async function listen() {
    if (!quiz || !question) return;
    try {
      const audio = await request<{ audio: string }>('/quizzes/' + quiz.id + '/listen/' + question.id, 'POST', {});
      player.pause();
      if (file.current?.exists) file.current.delete();
      const clip = new File(Paths.cache, 'start-speaking-quiz-' + Date.now() + '.mp3');
      clip.write(Uint8Array.from(atob(audio.audio), (character) => character.charCodeAt(0)));
      file.current = clip;
      player.replace(clip.uri); player.play();
    } catch { setError('El audio no está disponible.'); }
  }

  return <ScrollView contentContainerStyle={styles.page}>
    <Text accessibilityRole="header" style={styles.title}>
      {options.context === 'NEWS' ? 'Test de la noticia' : options.context === 'SESSION' ? 'Test de la práctica' : 'Test de vocabulario'}
    </Text>
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {!quiz && <Button disabled={busy} label="Empezar test" onPress={() => { void begin(); }} />}
    {!!quiz && results && <>
      <Text accessibilityRole="header" style={styles.subtitle}>Resultado</Text>
      <Text>{quiz.correct} de {quiz.questions.length} respuestas correctas</Text>
      {quiz.areas.map((area) => <Text key={area.area}>{area.area === 'TECHNICAL' ? 'Inglés técnico' : 'Inglés cotidiano'} · {area.correct}/{area.total}</Text>)}
      {!!quiz.review.length && <><Text accessibilityRole="header" style={styles.subtitle}>Términos que vuelven a repaso</Text>
        {quiz.review.map((word) => <Text key={word}>{word}</Text>)}</>}
    </>}
    {!!quiz && !results && question && <>
      <Text>Pregunta {index + 1} de {quiz.questions.length}</Text>
      <Text accessibilityRole="header" style={styles.subtitle}>{question.prompt}</Text>
      {question.kind === 'LISTEN' && <Button label="Escuchar palabra" onPress={() => { void listen(); }} />}
      {question.options.map((label, option) => <Button key={label} label={label}
        disabled={busy || !!question.answer} onPress={() => { void answer(option); }} />)}
      {question.answer && <View accessibilityLiveRegion="polite">
        <Text>{question.answer.correct ? 'Correcto.' : 'Incorrecto. La respuesta es «' + question.options[question.answer.right] + '».'}</Text>
        <Text>{question.answer.explanation}</Text>
      </View>}
      {question.answer && <Button label={quiz.completed ? 'Ver resultado' : 'Siguiente pregunta'} onPress={() => {
        player.pause(); setError('');
        const next = quiz.questions.findIndex((item) => !item.answer);
        if (next === -1) setResults(true);
        else setIndex(next);
      }} />}
    </>}
    <Button label="Volver a Inicio" onPress={close} />
  </ScrollView>;
}

function Button({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <Pressable onPress={onPress} accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }}
    style={[styles.button, disabled && styles.disabled]}><Text style={styles.text}>{label}</Text></Pressable>;
}

const styles = StyleSheet.create({
  page: { padding: tokens.spacing.lg, gap: tokens.spacing.md, backgroundColor: tokens.color.surface },
  title: { color: tokens.color.ink, fontSize: 28, fontWeight: '700' },
  subtitle: { color: tokens.color.ink, fontSize: 22, fontWeight: '600' },
  error: { color: tokens.color.error },
  button: { minHeight: 44, minWidth: 44, borderRadius: 6, paddingHorizontal: 10, justifyContent: 'center',
    alignItems: 'center', backgroundColor: tokens.color.primary },
  text: { color: tokens.color.paper, fontWeight: '700' },
  disabled: { opacity: 0.65 },
});
