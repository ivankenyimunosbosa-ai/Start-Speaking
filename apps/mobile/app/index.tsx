import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { identitySchema, type QuizStart } from '@start/types';
import { messages, tokens } from '@start/ui';

import { MobileProfile } from '../src/profile';
import { MobileVoice } from '../src/voice';
import { MobileNews } from '../src/news';
import { MobileQuiz } from '../src/quiz';

const t = messages['es-ES'];
const api = process.env.EXPO_PUBLIC_API_URL;
const key = 'refreshToken';
async function session(action: string, body: object) {
  if (!api) throw new Error('Missing API URL');
  const response = await fetch(api + '/auth/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error('Authentication failed');
  if (response.status === 204) return null;
  const tokens = await response.json() as { accessToken: string; refreshToken: string };
  await SecureStore.setItemAsync(key, tokens.refreshToken);
  const me = await fetch(api + '/me', { headers: { Authorization: 'Bearer ' + tokens.accessToken } });
  return { name: identitySchema.parse(await me.json()).name, accessToken: tokens.accessToken };
}

export default function Employee() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [user, setUser] = useState<{ name: string; accessToken: string } | null>(null);
  const [profile, setProfile] = useState(false);
  const [voice, setVoice] = useState(false);
  const [news, setNews] = useState(false);
  const [quiz, setQuiz] = useState<QuizStart>();
  const [voiceTopic, setVoiceTopic] = useState<string>();
  const name = user?.name ?? '';
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    void SecureStore.getItemAsync(key)
      .then(async (refreshToken) => { if (refreshToken) setUser(await session('refresh', { refreshToken })); })
      .catch(() => setError(t.unavailable)).finally(() => setBusy(false));
  }, []);
  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      if (name) {
        const refreshToken = await SecureStore.getItemAsync(key);
        if (refreshToken) await session('logout', { refreshToken });
        await SecureStore.deleteItemAsync(key);
        setUser(null);
      } else {
        setUser(await session('login', { email, password }));
        setPassword('');
      }
    } catch { setError(t.invalid); }
    finally { setBusy(false); }
  };
  const voiceRequest = useCallback(async <T,>(path: string, method: 'GET' | 'POST' = 'GET', data?: unknown) => {
    if (!api || !user?.accessToken) throw new Error('Missing API session');
    const send = (accessToken: string) => fetch(api + path, {
      method, headers: { Authorization: 'Bearer ' + accessToken,
        ...(data && !(data instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) },
      body: data instanceof FormData ? data : data === undefined ? undefined : JSON.stringify(data),
    });
    let response = await send(user.accessToken);
    if (response.status === 401) {
      const refreshToken = await SecureStore.getItemAsync(key);
      if (!refreshToken) throw new Error('Session expired');
      const next = await session('refresh', { refreshToken });
      if (!next) throw new Error('Session expired');
      setUser(next);
      response = await send(next.accessToken);
    }
    if (!response.ok) throw new Error('Voice request failed');
    if (response.status === 204) return undefined as T;
    return await response.json() as T;
  }, [user?.accessToken]);
  if (quiz && user) return <MobileQuiz request={voiceRequest} options={quiz} close={() => setQuiz(undefined)} />;
  if (news && user) return <MobileNews request={voiceRequest} close={() => setNews(false)} quiz={(id) => {
    setNews(false); setQuiz({ context: 'NEWS', referenceId: id });
  }} talk={(topic) => {
    setVoiceTopic(topic); setNews(false); setVoice(true);
  }} />;
  if (voice && user) return <MobileVoice request={voiceRequest} suggestedTopic={voiceTopic} quiz={(id) => { setVoice(false); setVoiceTopic(undefined); setQuiz({ context: 'SESSION', referenceId: id }); }} close={() => {
    setVoice(false); setVoiceTopic(undefined);
  }} />;
  if (profile && user) return <MobileProfile accessToken={user.accessToken} close={() => setProfile(false)} />;
  return <View style={styles.page}>
    <Text accessibilityRole="header" style={styles.heading}>{name ? t.welcome + ', ' + name : t.employee}</Text>
    {!name && <>
      <Text>{t.email}</Text>
      <TextInput style={styles.input} accessibilityLabel={t.email} autoCapitalize="none" inputMode="email" value={email} onChangeText={setEmail} />
      <Text>{t.password}</Text>
      <TextInput style={styles.input} accessibilityLabel={t.password} secureTextEntry value={password} onChangeText={setPassword} />
    </>}
    {!!name && <Pressable style={styles.button} accessibilityRole="button" onPress={() => setProfile(true)}><Text style={styles.buttonText}>Configurar mi perfil</Text></Pressable>}
    {!!name && <Pressable style={styles.button} accessibilityRole="button" onPress={() => setVoice(true)}><Text style={styles.buttonText}>Hablar</Text></Pressable>}
    {!!name && <Pressable style={styles.button} accessibilityRole="button" onPress={() => setNews(true)}><Text style={styles.buttonText}>Noticias</Text></Pressable>}
    {!!name && <Pressable style={styles.button} accessibilityRole="button" onPress={() => setQuiz({ context: 'DAILY' })}><Text style={styles.buttonText}>Test</Text></Pressable>}
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    <Pressable style={styles.button} accessibilityRole="button" onPress={submit} disabled={busy}>
      <Text style={styles.buttonText}>{name ? t.logout : t.login}</Text>
    </Pressable>
  </View>;
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: tokens.color.surface, padding: tokens.spacing.lg, gap: tokens.spacing.sm },
  heading: { color: tokens.color.ink, fontWeight: '700', fontSize: 28 },
  input: { borderWidth: 1, borderColor: tokens.color.muted, minHeight: tokens.spacing.touch, padding: tokens.spacing.sm },
  error: { color: tokens.color.error },
  button: { minHeight: tokens.spacing.touch, justifyContent: 'center', alignItems: 'center', backgroundColor: tokens.color.primary },
  buttonText: { color: tokens.color.paper, fontWeight: '700' },
});
