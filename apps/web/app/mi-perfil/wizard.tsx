'use client';
import Link from 'next/link';
import { useState } from 'react';
import { levels, slots, specialties } from '@start/types';
import { saveProfile } from './actions';
import { enableWebPush } from './push';
import { VoiceAssessment } from './voz/assessment';
import type { ProfileSnapshot } from '@start/types';

const titles = ['Tú y tu sector', 'Tu empresa', 'Tus gustos', 'Tu horario'];
const specialtyNames = ['Civil', 'Industrial', 'Mecánica', 'Eléctrica', 'Software', 'Química', 'Telecomunicaciones', 'Otra'];
const slotNames = ['Mañana', 'Mediodía', 'Tarde', 'Noche'];
const days = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const statuses = { PENDING: 'Pendiente', APPROVED: 'Aprobada', REJECTED: 'Rechazada' };
const text = (form: FormData, key: string) => String(form.get(key) ?? '').trim() || undefined;
const list = (form: FormData, key: string) => (text(form, key) ?? '').split(',').map((item) => item.trim()).filter(Boolean);

export function Wizard({ initial }: { initial: ProfileSnapshot }) {
  const [profile, setProfile] = useState(initial);
  const [step, setStep] = useState(initial.onboardingStep);
  const [companyId, setCompanyId] = useState(initial.memberships[0]?.companyId ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [pushStatus, setPushStatus] = useState('');
  const membership = profile.memberships.find((item) => item.companyId === companyId);
  const request = profile.companyRequests[0];

  async function submit(form: FormData) {
    setSaving(true);
    setError('');
    try {
      const companyData = () => ({
        companyId: companyId || undefined,
        inviteToken: text(form, 'inviteToken') ?? sessionStorage.getItem('companyInvitation') ?? undefined,
        companyName: text(form, 'companyName'),
        alias: text(form, 'alias'), rankingOptIn: form.has('rankingOptIn'),
      });
      const values = () => {
        switch (step) {
          case 1: return { name: text(form, 'name'), jobTitle: text(form, 'jobTitle'), specialty: text(form, 'specialty'),
            sector: text(form, 'sector'), selfLevel: text(form, 'selfLevel') };
          case 2: return companyData();
          case 3: return { technicalInterests: list(form, 'technicalInterests'), everydayInterests: list(form, 'everydayInterests'), goals: list(form, 'goals') };
          default: return { days: form.getAll('days').map(Number), slots: form.getAll('slots'), minutes: Number(form.get('minutes')),
            timezone: text(form, 'timezone'), pushConsent: form.has('pushConsent') };
        }
      };
      const skip = form.get('intent') === 'skip';
      const permission = !skip && step === 4 && form.has('pushConsent')
        ? enableWebPush().catch(() => 'No se pudo activar el envío de avisos.') : Promise.resolve('');
      const result = await saveProfile({ step, data: skip ? undefined : values() });
      setPushStatus(await permission);
      if (!result.profile) { setError(result.error ?? 'No se pudo guardar.'); return; }
      if (step === 2 && !skip) sessionStorage.removeItem('companyInvitation');
      setProfile(result.profile);
      setCompanyId(result.profile.memberships[0]?.companyId ?? '');
      setStep((current) => profile.onboardingStep > 4 ? 5 : current + 1);
    } catch { setError('No se pudo guardar. Vuelve a intentarlo.'); }
    finally { setSaving(false); }
  }

  if (step > 4) return <main><h1>Tu perfil</h1>
    {pushStatus && <p role="status">{pushStatus}</p>}
    <p>Bienvenido, {profile.name}. Tu primera práctica sugerida es explicar en inglés en qué trabajas y qué harás hoy.</p>
    <nav aria-label="Editar perfil">{titles.map((title, index) =>
      <button key={title} onClick={() => setStep(index + 1)}>{title}</button>)}</nav>
    <p><Link href="/mi-perfil/datos">Gestionar mis datos</Link> <Link href="/app">Ir a Inicio</Link></p>
  </main>;

  return <main><p>Paso {step} de 4</p><progress value={step} max={4} aria-label="Progreso del perfil" />
    <h1>{titles[step - 1]}</h1>
    {error && <p role="alert">{error}</p>}
    {step === 1 && <VoiceAssessment />}
    <form key={step} action={submit}>
      {step === 1 && <>
        <label>Nombre<input name="name" defaultValue={profile.name} required maxLength={100} /></label>
        <label>Puesto<input name="jobTitle" defaultValue={profile.profile?.jobTitle ?? ''} maxLength={100} /></label>
        <label>Especialidad<select name="specialty" defaultValue={profile.profile?.specialty ?? ''}>
          <option value="">Selecciona una especialidad</option>
          {specialties.map((value, index) => <option value={value} key={value}>{specialtyNames[index]}</option>)}
        </select></label>
        <label>Sector<input name="sector" defaultValue={profile.profile?.sector ?? ''} maxLength={100} /></label>
        <label>Nivel de inglés<select name="selfLevel" defaultValue={profile.profile?.selfLevel ?? ''}>
          <option value="">Selecciona tu nivel</option>{levels.map((level) => <option key={level}>{level}</option>)}
        </select></label>
      </>}
      {step === 2 && <>
        {!!profile.memberships.length && <label>Empresa<select value={companyId} onChange={(event) => setCompanyId(event.target.value)}>
          {profile.memberships.map((item) => <option key={item.companyId} value={item.companyId}>{item.company.name}</option>)}
        </select></label>}
        {membership?.team && <p>Equipo {membership.team.name}</p>}
        {request && <p>Solicitud para {request.name}. {statuses[request.status]}.</p>}
        <label>Código de invitación<input name="inviteToken" autoComplete="off" maxLength={64} /></label>
        {!membership && request?.status !== 'PENDING' && <label>Solicitar alta de empresa<input name="companyName" maxLength={100} /></label>}
        <label key={companyId + '-alias'}>Alias<input name="alias" defaultValue={membership?.alias ?? ''} maxLength={100} /></label>
        <label className="check" key={companyId + '-ranking'}><input type="checkbox" name="rankingOptIn" defaultChecked={membership?.rankingOptIn} /> Quiero aparecer en el ranking de mi empresa</label>
      </>}
      {step === 3 && <>
        <p>Escribe los temas separados por comas.</p>
        <label>Intereses técnicos<input name="technicalInterests" defaultValue={profile.profile?.technicalInterests.join(', ')} /></label>
        <label>Intereses cotidianos<input name="everydayInterests" defaultValue={profile.profile?.everydayInterests.join(', ')} /></label>
        <label>Objetivos<input name="goals" defaultValue={profile.profile?.goals.join(', ')} /></label>
      </>}
      {step === 4 && <>
        <fieldset><legend>Días disponibles</legend>{days.map((day, index) =>
          <label className="check" key={day}><input type="checkbox" name="days" value={index + 1} defaultChecked={profile.schedule?.days.includes(index + 1)} />{day}</label>)}</fieldset>
        <fieldset><legend>Franjas</legend>{slots.map((slot, index) =>
          <label className="check" key={slot}><input type="checkbox" name="slots" value={slot} defaultChecked={profile.schedule?.slots.includes(slot)} />{slotNames[index]}</label>)}</fieldset>
        <label>Minutos al día<select name="minutes" defaultValue={profile.schedule?.minutes ?? 10}>
          {[5, 10, 20].map((minutes) => <option key={minutes}>{minutes}</option>)}
        </select></label>
        <label>Zona horaria<input name="timezone" defaultValue={profile.timezone} required /></label>
        <label className="check"><input type="checkbox" name="pushConsent" defaultChecked={profile.schedule?.pushConsent} /> Quiero recibir avisos para practicar en el horario elegido</label>
      </>}
      <button disabled={saving} name="intent" value="save">{step === 4 ? 'Terminar' : 'Guardar y continuar'}</button>
      {profile.onboardingStep <= 4 && <button disabled={saving} name="intent" value="skip" formNoValidate>Saltar este paso</button>}
      {step > 1 && profile.onboardingStep <= 4 && <button disabled={saving} type="button" onClick={() => setStep(step - 1)}>Atrás</button>}
    </form>
  </main>;
}
