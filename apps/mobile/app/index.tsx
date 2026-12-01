import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { identitySchema, type QuizStart, type NewsArticleView, type RankingView } from '@start/types';
import { messages, tokens } from '@start/ui';

import { MobileProfile } from '../src/profile';
import { MobileVoice } from '../src/voice';
import { MobileNews } from '../src/news';
import { MobileQuiz } from '../src/quiz';
import { MobileRanking } from '../src/ranking';
import { registerExpoDevice } from '../src/push';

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
  const [signup, setSignup] = useState(false);
  const [magic, setMagic] = useState(false);
  const [magicLink, setMagicLink] = useState('');
  const [mailStatus, setMailStatus] = useState('');
  const [newName, setNewName] = useState('');
  const [user, setUser] = useState<{ name: string; accessToken: string } | null>(null);
  const [profile, setProfile] = useState(false);
  const [voice, setVoice] = useState(false);
  const [news, setNews] = useState(false);
  const [rank, setRank] = useState(false);
  const [articleId, setArticleId] = useState<string>();
  const [today, setToday] = useState<{ minutes: number; streak: number; topic: string }>();
  const [featured, setFeatured] = useState<NewsArticleView>();
  const [standing, setStanding] = useState<RankingView>();
  const opened = useRef<string | null>(null);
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
        if (signup) await session('register', { email, password, name: newName });
        setUser(await session('login', { email, password }));
        if (signup) setProfile(true);
        setPassword('');
      }
    } catch { setError(t.invalid); }
    finally { setBusy(false); }
  };
  const voiceRequest = useCallback(async <T,>(path: string, method: 'GET' | 'POST' | 'DELETE' = 'GET', data?: unknown) => {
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
  useEffect(() => {
    if (!user?.accessToken) return;
    void voiceRequest<{ minutes: number; streak: number; topic: string }>('/ranking/plan').then(setToday).catch(() => {});
    void voiceRequest<NewsArticleView[]>('/news').then((articles) => setFeatured(articles[0])).catch(() => {});
    void voiceRequest<RankingView>('/ranking').then(setStanding).catch(() => {});
    const onResponse = (response: Notifications.NotificationResponse) => {
      const id = response.notification.request.content.data.id;
      if (typeof id !== 'string' || opened.current === id) return;
      opened.current = id;
      void voiceRequest<{ link: string }>('/notifications/' + encodeURIComponent(id) + '/open', 'POST', {}).then(({ link }) => {
        const path = new URL(link, 'https://local.invalid');
        setVoice(path.pathname === '/hablar'); setVoiceTopic(path.searchParams.get('tema') ?? undefined);
        setNews(path.pathname.startsWith('/noticias')); setArticleId(path.pathname.split('/')[2]);
        setQuiz(path.pathname === '/test' ? { context: 'DAILY' } : undefined);
        setRank(path.pathname === '/ranking'); setProfile(false);
      }).catch(() => { opened.current = null; });
    };
    void Notifications.getLastNotificationResponseAsync().then((response) => { if (response) onResponse(response); });
    const subscription = Notifications.addNotificationResponseReceivedListener(onResponse);
    return () => subscription.remove();
  }, [user?.accessToken, voiceRequest]);
  const tab = rank ? 'Ranking' : quiz ? 'Test' : news ? 'Noticias' : voice ? 'Hablar' : 'Inicio';
  function go(target: string) {
    setRank(target === 'Ranking'); setQuiz(target === 'Test' ? { context: 'DAILY' } : undefined);
    setNews(target === 'Noticias'); setVoice(target === 'Hablar'); setVoiceTopic(undefined);
    setArticleId(undefined); setProfile(target === 'Perfil');
  }

  if (user) {
    let activity;
    if (profile) activity = <MobileProfile accessToken={user.accessToken} close={() => go('Inicio')} activatePush={() => registerExpoDevice(
      (endpoint) => voiceRequest<void>('/notifications/devices', 'POST', { provider: 'EXPO', endpoint }),
    )} assess={(form) => voiceRequest<{ level: string }>('/onboarding/voice-level', 'POST', form)}
      exportData={() => {
        void voiceRequest('/account/export').then((data) => Share.share({ message: JSON.stringify(data, null, 2), title: 'Mis datos' }))
          .catch(() => Alert.alert('No se pudieron exportar los datos.'));
      }} erase={() => Alert.alert('Borrar mi cuenta', 'Se eliminan tu perfil, tus sesiones y tu progreso.', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Borrar cuenta', style: 'destructive', onPress: () => {
          void voiceRequest<void>('/account', 'DELETE', { confirmation: 'DELETE' })
            .then(async () => { await SecureStore.deleteItemAsync(key); go('Inicio'); setUser(null); })
            .catch(() => Alert.alert('No se pudo borrar la cuenta.'));
        } },
      ])} />;
    else if (rank) activity = <MobileRanking request={voiceRequest} close={() => go('Inicio')} />;
    else if (quiz) activity = <MobileQuiz request={voiceRequest} options={quiz} close={() => go('Inicio')} />;
    else if (news) activity = <MobileNews request={voiceRequest} initialArticle={articleId} close={() => go('Inicio')}
      quiz={(id) => { go('Test'); setQuiz({ context: 'NEWS', referenceId: id }); }}
      talk={(topic) => { go('Hablar'); setVoiceTopic(topic); }} />;
    else if (voice) activity = <MobileVoice request={voiceRequest} suggestedTopic={voiceTopic} close={() => go('Inicio')}
      quiz={(id) => { go('Test'); setQuiz({ context: 'SESSION', referenceId: id }); }} />;
    else activity = <ScrollView contentContainerStyle={styles.page}>
      <Text accessibilityRole="header" style={styles.heading}>{t.welcome}, {name}</Text>
      {today && <View style={styles.card}>
        <Text style={styles.subheading}>Plan del día</Text>
        <Text>{today.minutes} min · Racha de {today.streak} días</Text>
        <Pressable style={styles.button} accessibilityRole="button" onPress={() => { go('Hablar'); setVoiceTopic(today.topic); }}>
          <Text style={styles.buttonText}>Empezar práctica sugerida</Text>
        </Pressable>
      </View>}
      {featured && <View style={styles.card}>
        <Text style={styles.subheading}>Noticia destacada</Text>
        <Pressable style={styles.button} accessibilityRole="button" onPress={() => { go('Noticias'); setArticleId(featured.id); }}>
          <Text style={styles.buttonText}>{featured.reading.title}</Text>
        </Pressable>
      </View>}
      {!!standing?.position && <Text>Puesto {standing.position} · {standing.points} puntos en el ranking semanal</Text>}
      <Pressable style={styles.button} accessibilityRole="button" onPress={() => go('Perfil')}>
        <Text style={styles.buttonText}>Configurar mi perfil</Text>
      </Pressable>
      <Pressable style={styles.button} accessibilityRole="button" disabled={busy} onPress={submit}>
        <Text style={styles.buttonText}>{t.logout}</Text>
      </Pressable>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    </ScrollView>;
    return <SafeAreaView style={styles.shell} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}><Text style={styles.subheading}>{t.app}</Text>
        <Pressable style={styles.avatar} accessibilityRole="button" accessibilityLabel="Perfil" onPress={() => go('Perfil')}>
          <Text style={styles.buttonText}>{name.slice(0, 1).toUpperCase()}</Text>
        </Pressable>
      </View>
      <View style={styles.activity}>{activity}</View>
      <View style={styles.tabs}>{['Inicio', 'Hablar', 'Noticias', 'Test', 'Ranking'].map((label) =>
        <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: !profile && tab === label }}
          style={[styles.tab, !profile && tab === label && styles.activeTab]} onPress={() => go(label)}>
          <Text style={styles.tabText}>{label}</Text>
        </Pressable>)}</View>
    </SafeAreaView>;
  }
  if (magic) return <SafeAreaView style={styles.shell}><ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
    <Text accessibilityRole="header" style={styles.heading}>Acceder con enlace</Text>
    <TextInput style={styles.input} accessibilityLabel={t.email} autoCapitalize="none" inputMode="email" value={email} onChangeText={setEmail} />
    <Pressable style={styles.button} accessibilityRole="button" onPress={() => {
      if (!api) { setMailStatus(t.unavailable); return; }
      void fetch(api + '/auth/magic', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }) }).then((response) =>
        setMailStatus(response.ok ? 'Si la cuenta está disponible, recibirás un correo.' : t.invalid)).catch(() => setMailStatus(t.unavailable));
    }}><Text style={styles.buttonText}>Enviar enlace</Text></Pressable>
    <Text>Copia el enlace del correo y pégalo aquí.</Text>
    <TextInput style={styles.input} accessibilityLabel="Enlace de acceso" autoCapitalize="none" secureTextEntry value={magicLink} onChangeText={setMagicLink} />
    <Pressable style={styles.button} accessibilityRole="button" onPress={() => {
      const token = magicLink.trim().split('#').at(-1) ?? '';
      if (!/^[a-f0-9]{64}$/.test(token)) { setMailStatus(t.invalid); return; }
      void session('magic/verify', { token }).then((current) => { setUser(current); setMagic(false); setMagicLink(''); })
        .catch(() => setMailStatus(t.invalid));
    }}><Text style={styles.buttonText}>Usar enlace</Text></Pressable>
    {!!mailStatus && <Text accessibilityLiveRegion="polite">{mailStatus}</Text>}
    <Pressable style={styles.button} accessibilityRole="button" onPress={() => setMagic(false)}>
      <Text style={styles.buttonText}>Volver a iniciar sesión</Text>
    </Pressable>
  </ScrollView></SafeAreaView>;
  return <SafeAreaView style={styles.shell}><ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
    <Text accessibilityRole="header" style={styles.heading}>{signup ? 'Crear cuenta' : t.employee}</Text>
    {signup && <><Text>Nombre</Text><TextInput style={styles.input} accessibilityLabel="Nombre" value={newName} onChangeText={setNewName} /></>}
    <Text>{t.email}</Text><TextInput style={styles.input} accessibilityLabel={t.email} autoCapitalize="none" inputMode="email" value={email} onChangeText={setEmail} />
    <Text>{t.password}</Text><TextInput style={styles.input} accessibilityLabel={t.password} secureTextEntry value={password} onChangeText={setPassword} />
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    <Pressable style={styles.button} accessibilityRole="button" onPress={submit} disabled={busy}>
      <Text style={styles.buttonText}>{signup ? 'Crear cuenta' : t.login}</Text>
    </Pressable>
    {!signup && <Pressable style={styles.button} accessibilityRole="button" onPress={() => { setMagic(true); setMailStatus(''); }}>
      <Text style={styles.buttonText}>Acceder con un enlace</Text></Pressable>}
    <Pressable style={styles.button} accessibilityRole="button" onPress={() => { setSignup(!signup); setError(''); }}>
      <Text style={styles.buttonText}>{signup ? 'Volver a iniciar sesión' : 'Crear una cuenta de empleado'}</Text>
    </Pressable>
  </ScrollView></SafeAreaView>;
}
const styles = StyleSheet.create({
  page: { flexGrow: 1, backgroundColor: tokens.color.surface, padding: tokens.spacing.lg, gap: tokens.spacing.sm },
  shell: { flex: 1, backgroundColor: tokens.color.surface },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: tokens.spacing.sm, backgroundColor: tokens.color.paper },
  subheading: { color: tokens.color.ink, fontWeight: '700', fontSize: 17 },
  avatar: { minWidth: 44, minHeight: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', backgroundColor: tokens.color.primary },
  activity: { flex: 1 },
  card: { backgroundColor: tokens.color.paper, gap: tokens.spacing.sm, padding: tokens.spacing.md, borderRadius: 10 },
  tabs: { flexDirection: 'row', backgroundColor: tokens.color.paper, padding: 4, borderTopWidth: 1, borderColor: tokens.color.primaryTint },
  tab: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  activeTab: { backgroundColor: tokens.color.primaryTint },
  tabText: { color: tokens.color.primaryStrong, fontSize: 12, fontWeight: '600' },
  heading: { color: tokens.color.ink, fontWeight: '700', fontSize: 28 },
  input: { borderWidth: 1, borderColor: tokens.color.muted, minHeight: tokens.spacing.touch, padding: tokens.spacing.sm },
  error: { color: tokens.color.error },
  button: { minHeight: tokens.spacing.touch, justifyContent: 'center', alignItems: 'center', backgroundColor: tokens.color.primary },
  buttonText: { color: tokens.color.paper, fontWeight: '700' },
});
