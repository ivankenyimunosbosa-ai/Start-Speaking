import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { File } from 'expo-file-system';
import { tokens } from '@start/ui';

export function MobileVoiceLevel({ assess }: { assess: (form: FormData) => Promise<{ level: string }> }) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [consent, setConsent] = useState(false);
  const [recording, setRecording] = useState(false);
  const [working, setWorking] = useState(false);
  const [status, setStatus] = useState('');
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const active = useRef(false);
  const finish = useRef<() => void>(() => {});

  useEffect(() => () => {
    if (pending.current) clearTimeout(pending.current);
    void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
  }, []);

  async function stop() {
    if (!active.current) return;
    active.current = false;
    if (pending.current) clearTimeout(pending.current);
    setRecording(false);
    setWorking(true);
    let clip: File | null = null;
    try {
      await recorder.stop();
      if (!recorder.uri) throw new Error('Empty recording');
      clip = new File(recorder.uri);
      await setAudioModeAsync({ allowsRecording: false });
      const form = new FormData();
      form.append('consent', 'true');
      form.append('audio', { uri: clip.uri, name: 'assessment.m4a', type: 'audio/mp4' } as unknown as Blob);
      const result = await assess(form);
      setStatus('Nivel estimado: ' + result.level + '.');
    } catch { setStatus('No se pudo estimar el nivel con la grabación.'); }
    finally { if (clip?.exists) clip.delete(); setWorking(false); }
  }

  useEffect(() => { finish.current = () => { void stop(); }; });

  async function start() {
    setStatus('');
    setWorking(true);
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) { setStatus('Permite el acceso al micrófono en los ajustes.'); return; }
      await setAudioModeAsync({ allowsRecording: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      active.current = true;
      setRecording(true);
      pending.current = setTimeout(() => finish.current(), 30_000);
    } catch { setStatus('No se pudo iniciar la grabación.'); }
    finally { setWorking(false); }
  }

  return <View style={styles.box}>
    <Text>Prueba de voz opcional · 30 segundos. Describe en inglés un proyecto reciente.</Text>
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: consent }} disabled={recording || working}
      style={styles.button} onPress={() => setConsent(!consent)}>
      <Text>{consent ? 'Consentimiento dado' : 'Acepto que se procese mi voz para estimar mi nivel'}</Text>
    </Pressable>
    <Pressable accessibilityRole="button" disabled={!consent || working} style={styles.button}
      onPress={() => { if (recording) void stop(); else void start(); }}>
      <Text>{recording ? 'Terminar grabación' : working ? 'Procesando…' : 'Grabar prueba'}</Text>
    </Pressable>
    {!!status && <Text accessibilityLiveRegion="polite">{status}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  box: { padding: tokens.spacing.sm, gap: tokens.spacing.sm, backgroundColor: tokens.color.paper },
  button: { minHeight: 44, backgroundColor: tokens.color.primaryTint, justifyContent: 'center', paddingHorizontal: 10 },
});
