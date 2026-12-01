import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { levels, slots, specialties, type ProfileSnapshot } from '@start/types';
import { tokens } from '@start/ui';
import { MobileVoiceLevel } from './voice-level';

const titles = ['Tú y tu sector', 'Tu empresa', 'Tus gustos', 'Tu horario'];
const daysOfWeek = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const specialtyNames = ['Civil', 'Industrial', 'Mecánica', 'Eléctrica', 'Software', 'Química', 'Telecomunicaciones', 'Otra'];
const slotNames = ['Mañana', 'Mediodía', 'Tarde', 'Noche'];
const api = process.env.EXPO_PUBLIC_API_URL;
const csv = (value: string) => value.split(',').map((item) => item.trim()).filter(Boolean);
const optional = (value: string) => value.trim() || undefined;

export function MobileProfile({ accessToken, close, activatePush, assess, exportData, erase }: { accessToken: string; close: () => void; activatePush: () => Promise<string>; assess: (form: FormData) => Promise<{ level: string }>; exportData: () => void; erase: () => void }) {
  const [snapshot, setSnapshot] = useState<ProfileSnapshot>();
  const [step, setStep] = useState(1);
  const [error, setError] = useState('');
  const [pushStatus, setPushStatus] = useState('');
  async function send(input?: unknown) {
    const response = await fetch(api + '/onboarding', {
      method: input === undefined ? 'GET' : 'PATCH',
      headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
      body: input === undefined ? undefined : JSON.stringify(input),
    });
    if (!response.ok) throw new Error('Profile request failed');
    return await response.json() as ProfileSnapshot;
  }
  useEffect(() => {
    void send().then((result) => { setSnapshot(result); setStep(result.onboardingStep); })
      .catch(() => setError('No se pudo cargar el perfil.'));
  }, [accessToken]);

  async function save(data?: unknown) {
    setError('');
    try {
      const push = step === 4 && typeof data === 'object' && data !== null && 'pushConsent' in data && data.pushConsent
        ? activatePush().catch(() => 'No se pudo activar el envío de avisos.') : Promise.resolve('');
      const updated = await send({ step, data });
      setPushStatus(await push);
      setSnapshot(updated);
      setStep(updated.onboardingStep > 4 ? 5 : step + 1);
    } catch { setError('No se pudo guardar. Revisa los datos o vuelve a iniciar sesión.'); }
  }

  return <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
    {!!pushStatus && <Text accessibilityLiveRegion="polite">{pushStatus}</Text>}
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {snapshot && (step > 4 ? <>
      <Text accessibilityRole="header" style={styles.heading}>Tu perfil</Text>
      <Text>Primera práctica sugerida. Explica en inglés en qué trabajas y qué harás hoy.</Text>
      {titles.map((title, index) => <Button key={title} label={title} onPress={() => setStep(index + 1)} />)}
      <Button label="Exportar mis datos" onPress={exportData} />
      <Button label="Borrar mi cuenta" onPress={erase} />
    </> : <>
      <Text>Paso {step} de 4</Text>
      <Text accessibilityRole="header" style={styles.heading}>{titles[step - 1]}</Text>
      {step === 1 && <MobileVoiceLevel assess={assess} />}
      <Fields key={step} snapshot={snapshot} step={step} save={save} />
      {snapshot.onboardingStep <= 4 && <Button label="Saltar este paso" onPress={() => { void save(); }} />}
    </>)}
    <Button label="Volver a Inicio" onPress={close} />
  </ScrollView>;
}

function Fields({ snapshot, step, save }: { snapshot: ProfileSnapshot; step: number; save: (data: unknown) => Promise<void> }) {
  const membership = snapshot.memberships[0];
  const [name, setName] = useState(snapshot.name);
  const [job, setJob] = useState(snapshot.profile?.jobTitle ?? '');
  const [sector, setSector] = useState(snapshot.profile?.sector ?? '');
  const [specialty, setSpecialty] = useState(snapshot.profile?.specialty ?? '');
  const [level, setLevel] = useState(snapshot.profile?.selfLevel ?? '');
  const [invite, setInvite] = useState('');
  const [company, setCompany] = useState('');
  const [alias, setAlias] = useState(membership?.alias ?? '');
  const [rank, setRank] = useState(membership?.rankingOptIn ?? false);
  const [technical, setTechnical] = useState(snapshot.profile?.technicalInterests.join(', ') ?? '');
  const [everyday, setEveryday] = useState(snapshot.profile?.everydayInterests.join(', ') ?? '');
  const [goals, setGoals] = useState(snapshot.profile?.goals.join(', ') ?? '');
  const [days, setDays] = useState(snapshot.schedule?.days ?? []);
  const [times, setTimes] = useState(snapshot.schedule?.slots ?? []);
  const [minutes, setMinutes] = useState(snapshot.schedule?.minutes ?? 10);
  const [zone, setZone] = useState(snapshot.timezone);
  const [push, setPush] = useState(snapshot.schedule?.pushConsent ?? false);
  const [busy, setBusy] = useState(false);

  const data = () => {
    switch (step) {
      case 1: return { name, jobTitle: optional(job), sector: optional(sector), specialty: specialty || undefined, selfLevel: level || undefined };
      case 2: return { companyId: membership?.companyId, companyName: optional(company), inviteToken: optional(invite), alias: optional(alias), rankingOptIn: rank };
      case 3: return { technicalInterests: csv(technical), everydayInterests: csv(everyday), goals: csv(goals) };
      default: return { days, slots: times, timezone: zone.trim(), minutes, pushConsent: push };
    }
  };

  return <View style={styles.fields}>
    {step === 1 && <>
      <Field label="Nombre" value={name} change={setName} />
      <Field label="Puesto" value={job} change={setJob} />
      <Field label="Sector" value={sector} change={setSector} />
      <Text>Especialidad</Text><View style={styles.choices}>{specialties.map((item, index) =>
        <Button key={item} label={specialtyNames[index]} selected={specialty === item} onPress={() => setSpecialty(item)} />)}</View>
      <Text>Nivel de inglés</Text><View style={styles.choices}>{levels.map((item) =>
        <Button key={item} label={item} selected={level === item} onPress={() => setLevel(item)} />)}</View>
    </>}
    {step === 2 && <>
      {membership && <Text>{membership.company.name}{membership.team && ' · ' + membership.team.name}</Text>}
      <Field label="Código de invitación" value={invite} change={setInvite} />
      {!membership && <Field label="Solicitar alta de empresa" value={company} change={setCompany} />}
      <Field label="Alias" value={alias} change={setAlias} />
      <Button label="Aparecer en el ranking" selected={rank} onPress={() => setRank(!rank)} />
    </>}
    {step === 3 && <>
      <Text>Separa los temas con comas.</Text>
      <Field label="Intereses técnicos" value={technical} change={setTechnical} />
      <Field label="Intereses cotidianos" value={everyday} change={setEveryday} />
      <Field label="Objetivos" value={goals} change={setGoals} />
    </>}
    {step === 4 && <>
      <Text>Días disponibles</Text><View style={styles.choices}>{daysOfWeek.map((day, index) => {
        const value = index + 1;
        return <Button key={day} label={day} selected={days.includes(value)}
          onPress={() => setDays(days.includes(value) ? days.filter((current) => current !== value) : [...days, value])} />;
      })}</View>
      <Text>Franjas</Text><View style={styles.choices}>{slots.map((slot, index) =>
        <Button key={slot} label={slotNames[index]} selected={times.includes(slot)}
          onPress={() => setTimes(times.includes(slot) ? times.filter((current) => current !== slot) : [...times, slot])} />)}</View>
      <Text>Minutos al día</Text><View style={styles.choices}>{[5, 10, 20].map((item) =>
        <Button key={item} label={String(item)} selected={minutes === item} onPress={() => setMinutes(item)} />)}</View>
      <Field label="Zona horaria" value={zone} change={setZone} />
      <Button label="Recibir avisos de práctica en mi horario" selected={push} onPress={() => setPush(!push)} />
    </>}
    <Button label={step === 4 ? 'Terminar' : 'Guardar y continuar'} disabled={busy} onPress={() => {
      setBusy(true);
      void save(data()).finally(() => setBusy(false));
    }} />
  </View>;
}

function Field({ label, value, change }: { label: string; value: string; change: (value: string) => void }) {
  return <View><Text>{label}</Text><TextInput accessibilityLabel={label} value={value}
    onChangeText={change} maxLength={500} style={styles.input} /></View>;
}

function Button({ label, onPress, selected, disabled }: { label: string; onPress: () => void; selected?: boolean; disabled?: boolean }) {
  return <Pressable onPress={onPress} accessibilityRole="button" disabled={disabled}
    accessibilityState={{ selected, disabled }} style={[styles.button, selected === false && styles.inactive]}>
      <Text style={selected === false ? styles.inactiveText : styles.buttonText}>{label}</Text>
    </Pressable>;
}

const styles = StyleSheet.create({
  page: { padding: tokens.spacing.lg, gap: tokens.spacing.md, backgroundColor: tokens.color.surface },
  heading: { color: tokens.color.ink, fontSize: 28, fontWeight: '700' },
  error: { color: tokens.color.error },
  fields: { gap: tokens.spacing.sm },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.spacing.sm },
  input: { borderWidth: 1, borderColor: tokens.color.muted, minHeight: 44, padding: tokens.spacing.sm },
  button: { minHeight: 44, minWidth: 44, borderRadius: 6, paddingHorizontal: 10, justifyContent: 'center',
    alignItems: 'center', backgroundColor: tokens.color.primary },
  buttonText: { color: tokens.color.paper, fontWeight: '700' },
  inactive: { backgroundColor: tokens.color.primaryTint },
  inactiveText: { color: tokens.color.primaryStrong },
});
