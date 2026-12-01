import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { RankQuery, RankingView } from '@start/types';
import { tokens } from '@start/ui';

type Request = <T>(path: string, method?: 'GET' | 'POST', data?: unknown) => Promise<T>;

export function MobileRanking({ request, close }: { request: Request; close: () => void }) {
  const [period, setPeriod] = useState<RankQuery['period']>('WEEK');
  const [scope, setScope] = useState<RankQuery['scope']>('COMPANY');
  const [ranking, setRanking] = useState<RankingView>();
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    setError('');
    void request<RankingView>('/ranking?period=' + period + '&scope=' + scope).then((view) => {
      if (current) setRanking(view);
    }).catch(() => {
      if (current) { setRanking(undefined); setError(scope === 'TEAM' ? 'Tu cuenta no tiene un equipo asignado.' : 'Necesitas pertenecer a una empresa para ver el ranking.'); }
    });
    return () => { current = false; };
  }, [period, scope, request]);

  return <ScrollView contentContainerStyle={styles.page}>
    <Text accessibilityRole="header" style={styles.title}>Ranking</Text>
    <View style={styles.row}><Button label="Semanal" selected={period === 'WEEK'} onPress={() => setPeriod('WEEK')} />
      <Button label="Mensual" selected={period === 'MONTH'} onPress={() => setPeriod('MONTH')} /></View>
    <View style={styles.row}><Button label="Empresa" selected={scope === 'COMPANY'} onPress={() => setScope('COMPANY')} />
      <Button label="Equipo" selected={scope === 'TEAM'} onPress={() => setScope('TEAM')} /></View>
    {!!error && <Text accessibilityRole="alert">{error}</Text>}
    {ranking && <>
      <Text accessibilityRole="header" style={styles.subtitle}>{ranking.team ?? ranking.company}</Text>
      <Text>{ranking.position ? 'Tu posición es ' + ranking.position + ' con ' + ranking.points + ' puntos.' : 'Puedes aparecer en el ranking desde Perfil.'}</Text>
      {ranking.entries.map((entry, index) => <View key={index} style={styles.entry}>
        <Text>{entry.position}. {entry.alias}{entry.own ? ' (tú)' : ''}</Text>
        <Text>{entry.points} puntos</Text>
      </View>)}
    </>}
    <Button label="Volver a Inicio" onPress={close} />
  </ScrollView>;
}

function Button({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }}
    style={[styles.button, selected === false && styles.inactive]}>
    <Text style={selected === false ? styles.inactiveText : styles.text}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  page: { padding: tokens.spacing.lg, gap: tokens.spacing.md, backgroundColor: tokens.color.surface },
  title: { color: tokens.color.ink, fontSize: 28, fontWeight: '700' },
  subtitle: { color: tokens.color.ink, fontSize: 22, fontWeight: '600' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.spacing.sm },
  entry: { backgroundColor: tokens.color.paper, padding: 12, flexDirection: 'row', justifyContent: 'space-between' },
  button: { minHeight: 44, minWidth: 44, borderRadius: 6, paddingHorizontal: 10, justifyContent: 'center',
    alignItems: 'center', backgroundColor: tokens.color.primary },
  text: { color: tokens.color.paper, fontWeight: '700' },
  inactive: { backgroundColor: tokens.color.primaryTint },
  inactiveText: { color: tokens.color.primaryStrong },
});
