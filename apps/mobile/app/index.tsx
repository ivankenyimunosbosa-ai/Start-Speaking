import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { identitySchema } from '@start/types';
import { messages, tokens } from '@start/ui';

const t = messages['es-ES'];
const api = process.env.EXPO_PUBLIC_API_URL;
const key = 'refreshToken';
async function session(action: string, body: object) {
  if (!api) throw new Error('Missing API URL');
  const response = await fetch(api + '/auth/' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error('Authentication failed');
  if (response.status === 204) return '';
  const tokens = await response.json() as { accessToken: string; refreshToken: string };
  await SecureStore.setItemAsync(key, tokens.refreshToken);
  const me = await fetch(api + '/me', { headers: { Authorization: 'Bearer ' + tokens.accessToken } });
  return identitySchema.parse(await me.json()).name;
}

export default function Employee() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    void SecureStore.getItemAsync(key)
      .then(async (refreshToken) => { if (refreshToken) setName(await session('refresh', { refreshToken })); })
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
        setName('');
      } else {
        setName(await session('login', { email, password }));
        setPassword('');
      }
    } catch { setError(t.invalid); }
    finally { setBusy(false); }
  };
  return <View style={styles.page}>
    <Text accessibilityRole="header" style={styles.heading}>{name ? t.welcome + ', ' + name : t.employee}</Text>
    {!name && <>
      <Text>{t.email}</Text>
      <TextInput style={styles.input} accessibilityLabel={t.email} autoCapitalize="none" inputMode="email" value={email} onChangeText={setEmail} />
      <Text>{t.password}</Text>
      <TextInput style={styles.input} accessibilityLabel={t.password} secureTextEntry value={password} onChangeText={setPassword} />
    </>}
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
