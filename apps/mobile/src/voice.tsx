import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioPlayer, useAudioRecorder } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import type { ConversationTurn, PrivateFeedback, SessionStart, VoiceLanguage } from '@start/types';
import { tokens } from '@start/ui';

type Session = { id: string; topic: string; minutes: number };
type AudioResult = { audio: string; contentType: string };
type PracticeResult = { id: string; topic: string; turns: ConversationTurn[]; feedback: PrivateFeedback | null };
type Save = { id: string; topic: string };
type Request = <T>(path: string, method?: 'GET' | 'POST', data?: unknown) => Promise<T>;

const sample = { ENGINEER: 'Give an update in a project meeting', EVERYDAY: 'Talk about plans for the weekend' };
const unavailable = 'No se pudo completar la práctica. Comprueba el micrófono y vuelve a intentarlo.';

export function MobileVoice({ request, close, suggestedTopic, quiz }: { request: Request; close: () => void; suggestedTopic?: string; quiz: (id: string) => void }) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const player = useAudioPlayer();
  const [mode, setMode] = useState<SessionStart['mode']>('ENGINEER');
  const [topic, setTopic] = useState(suggestedTopic?.slice(0, 140) ?? sample.ENGINEER);
  const [minutes, setMinutes] = useState(5);
  const [consent, setConsent] = useState(false);
  const [session, setSession] = useState<Session>();
  const [history, setHistory] = useState<Save[]>([]);
  const [turns, setTurns] = useState<ConversationTurn[]>([]);
  const [result, setResult] = useState<PracticeResult>();
  const [language, setLanguage] = useState<VoiceLanguage>('en');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const deadline = useRef(0);
  const audioFile = useRef<File | null>(null);
  const stop = useRef<() => void>(() => {});
  const finishRef = useRef<() => void>(() => {});
  const clip = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recordingLock = useRef(false);
  const autoEnd = useRef(false);

  useEffect(() => {
    void request<Save[]>('/conversations').then(setHistory).catch(() => {});
  }, [request]);
  useEffect(() => () => {
    if (clip.current) clearTimeout(clip.current);
    const file = audioFile.current;
    try {
      if (file?.exists) file.delete();
    } finally { audioFile.current = null; }
    void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
  }, []);
  useEffect(() => {
    if (!session) return;
    const interval = setInterval(() => {
      const seconds = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) finishRef.current();
    }, 1000);
    return () => clearInterval(interval);
  }, [session]);

  function play(reply: AudioResult) {
    player.pause();
    if (audioFile.current?.exists) audioFile.current.delete();
    const file = new File(Paths.cache, 'start-speaking-' + Date.now() + '.mp3');
    file.write(Uint8Array.from(atob(reply.audio), (character) => character.charCodeAt(0)));
    audioFile.current = file;
    player.replace(file.uri);
    player.play();
  }

  async function begin() {
    setBusy(true);
    setError('');
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) { setError('Permite el acceso al micrófono en los ajustes del dispositivo.'); return; }
      const active = await request<Session>('/conversations', 'POST', { mode, topic, minutes, consent, origin: suggestedTopic ? 'NEWS' : 'HOME' });
      setTurns([]);
      autoEnd.current = false;
      setLanguage('en');
      setPaused(false);
      setRemaining(minutes * 60);
      deadline.current = Date.now() + minutes * 60_000;
      setSession(active);
    } catch { setError(unavailable); }
    finally { setBusy(false); }
  }

  async function sendClip() {
    if (!session || !recordingLock.current) return;
    recordingLock.current = false;
    if (clip.current) clearTimeout(clip.current);
    clip.current = null;
    setRecording(false);
    setBusy(true);
    setError('');
    let input: File | null = null;
    try {
      await recorder.stop();
      if (!recorder.uri) throw new Error('Empty recording');
      input = new File(recorder.uri);
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      const body = new FormData();
      body.append('language', language);
      // React Native FormData accepts native file references.
      body.append('audio', { uri: input.uri, name: 'voice.m4a', type: 'audio/mp4' } as unknown as Blob);
      const response = await request<AudioResult & { turns: ConversationTurn[] }>('/conversations/' + session.id + '/turn', 'POST', body);
      setTurns((previous) => [...previous, ...response.turns]);
      play(response);
      if (language === 'es') setLanguage('en');
    } catch { setError(unavailable); }
    finally {
      if (input?.exists) input.delete();
      setBusy(false);
    }
  }

  async function record() {
    if (recordingLock.current) { await sendClip(); return; }
    setBusy(true);
    try {
      player.pause();
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      recordingLock.current = true;
      setRecording(true);
      clip.current = setTimeout(() => stop.current(), 20_000);
    } catch { setError(unavailable); }
    finally { setBusy(false); }
  }

  async function finish() {
    if (!session || busy || recordingLock.current) return;
    setBusy(true);
    setError('');
    player.pause();
    try {
      const finished = await request<PracticeResult>('/conversations/' + session.id + '/finish', 'POST', {});
      setResult(finished);
      setSession(undefined);
      void request<Save[]>('/conversations').then(setHistory).catch(() => {});
    } catch { setError('No se pudo preparar el resumen. Vuelve a pulsar Terminar.'); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    stop.current = () => { void sendClip(); };
    finishRef.current = () => {
      if (!busy && !recordingLock.current && !autoEnd.current) { autoEnd.current = true; void finish(); }
    };
  });

  return <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
    <Text accessibilityRole="header" style={styles.title}>Hablar en inglés</Text>
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {!session && !result && <>
      <View style={styles.row}>
        <Button label="Modo Ingeniero" selected={mode === 'ENGINEER'} onPress={() => { setMode('ENGINEER'); setTopic(sample.ENGINEER); }} />
        <Button label="Modo Cotidiano" selected={mode === 'EVERYDAY'} onPress={() => { setMode('EVERYDAY'); setTopic(sample.EVERYDAY); }} />
      </View>
      <Text>Tema</Text><TextInput accessibilityLabel="Tema" style={styles.input} value={topic} onChangeText={setTopic} maxLength={140} />
      <Text>Duración</Text><View style={styles.row}>{[5, 10, 15, 20].map((value) =>
        <Button key={value} label={value + ' min'} selected={minutes === value} onPress={() => setMinutes(value)} />)}</View>
      <Button label="Acepto el procesamiento de mi voz para la práctica" selected={consent} onPress={() => setConsent(!consent)} />
      <Button label="Empezar práctica por turnos" disabled={!consent || busy || topic.trim().length < 2}
        onPress={() => { void begin(); }} />
      {!!history.length && <><Text accessibilityRole="header" style={styles.subtitle}>Historial</Text>{history.map((item) =>
        <Button key={item.id} label={item.topic} onPress={() => {
          void request<PracticeResult>('/conversations/' + item.id).then(setResult).catch(() => setError(unavailable));
        }} />)}</>}
    </>}
    {session && <>
      <Text accessibilityRole="header" style={styles.subtitle}>{session.topic}</Text>
      <Text>{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')} · Por turnos</Text>
      <Button label={recording ? 'Enviar respuesta' : 'Grabar respuesta'} disabled={busy || paused} onPress={() => { void record(); }} />
      <Button label={paused ? 'Reanudar' : 'Pausar'} disabled={busy || recording} onPress={() => { player.pause(); setPaused(!paused); }} />
      <Button label={language === 'en' ? 'Pedir ayuda en español' : 'Volver al inglés'} disabled={busy || recording}
        onPress={() => setLanguage(language === 'en' ? 'es' : 'en')} />
      <Button label="Repetir más despacio" disabled={busy || recording || !turns.length} onPress={() => {
        void request<AudioResult>('/conversations/' + session.id + '/repeat', 'POST', {}).then(play).catch(() => setError(unavailable));
      }} />
      <Button label="Terminar" disabled={busy || recording} onPress={() => { void finish(); }} />
      <Text accessibilityRole="header" style={styles.subtitle}>Transcripción</Text>
      {turns.map((turn, index) => <Text key={index}>{turn.role === 'user' ? 'Tú' : 'Tutor'} · {turn.text}</Text>)}
    </>}
    {result && <>
      <Text accessibilityRole="header" style={styles.subtitle}>Resumen de la práctica</Text>
      <Text>{result.topic}</Text>
      {result.feedback?.corrections.map((item, index) => <Text key={index}>{item.original} → {item.better}. {item.explanation}</Text>)}
      {result.feedback?.terms.map((item, index) => <Text key={index}>{item.word} · {item.translation}</Text>)}
      {result.feedback && <Text>Siguiente tema sugerido · {result.feedback.nextTopic}</Text>}
      {!!result.feedback?.terms.length && <Button label="Practicar los términos de la sesión" onPress={() => quiz(result.id)} />}
      <Button label="Volver a Hablar" onPress={() => setResult(undefined)} />
    </>}
    {!session && <Button label="Volver a Inicio" onPress={close} />}
  </ScrollView>;
}

function Button({ label, onPress, selected, disabled }: { label: string; onPress: () => void; selected?: boolean; disabled?: boolean }) {
  return <Pressable onPress={onPress} accessibilityRole="button" disabled={disabled}
    accessibilityState={{ selected, disabled }} style={[styles.button, selected === false && styles.inactive, disabled && styles.disabled]}>
      <Text style={selected === false ? styles.inactiveText : styles.buttonText}>{label}</Text>
    </Pressable>;
}

const styles = StyleSheet.create({
  page: { padding: tokens.spacing.lg, gap: tokens.spacing.md, backgroundColor: tokens.color.surface },
  title: { color: tokens.color.ink, fontSize: 28, fontWeight: '700' },
  subtitle: { color: tokens.color.ink, fontSize: 22, fontWeight: '600' },
  error: { color: tokens.color.error },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.spacing.sm },
  input: { borderWidth: 1, borderColor: tokens.color.muted, minHeight: 44, padding: tokens.spacing.sm },
  button: { minHeight: 44, minWidth: 44, borderRadius: 6, paddingHorizontal: 10, justifyContent: 'center',
    alignItems: 'center', backgroundColor: tokens.color.primary },
  buttonText: { color: tokens.color.paper, fontWeight: '700' },
  inactive: { backgroundColor: tokens.color.primaryTint },
  inactiveText: { color: tokens.color.primaryStrong },
  disabled: { opacity: 0.6 },
});
