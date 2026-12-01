'use client';
import { useState } from 'react';
import { pointKinds, type PlatformCompany, type PlatformScenario, type ScoringRules } from '@start/types';
import { platformMutation } from './actions';

type TeamRole = 'EMPLOYEE' | 'COMPANY_ADMIN';
const nameOf = {
  PRACTICE_MINUTE: 'Minuto de práctica', CONVERSATION_COMPLETE: 'Conversación completada',
  QUIZ_CORRECT: 'Acierto en un test', NEWS_ACTION: 'Actividad de noticias', STREAK_DAY: 'Día de racha',
};
const values = (form: FormData, key: string) => String(form.get(key) || '').split(',').map((item) => item.trim()).filter(Boolean);
const text = (form: FormData, key: string) => String(form.get(key) || '').trim();

export function AdminForm({ resource, method, children, submit, build }: {
  resource: string; method: 'POST' | 'PATCH'; children: React.ReactNode; submit: string; build: (form: FormData) => unknown;
}) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  return <form action={async (form) => {
    setBusy(true);
    try { setStatus(await platformMutation(resource, method, build(form)) ? 'Guardado.' : 'No se pudo guardar. Revisa los datos.'); }
    catch { setStatus('No se pudo guardar.'); }
    finally { setBusy(false); }
  }}>{children}<button disabled={busy}>{submit}</button>{status && <span role="status">{status}</span>}</form>;
}

export function CompanyForm({ company }: { company?: PlatformCompany & { id: string } }) {
  return <AdminForm resource={'/companies' + (company ? '/' + company.id : '')} method={company ? 'PATCH' : 'POST'}
    submit={company ? 'Guardar empresa' : 'Crear empresa'} build={(form) => ({
      name: text(form, 'name'), domains: values(form, 'domains'), timezone: text(form, 'timezone'),
      active: form.has('active'), licenseLimit: text(form, 'licenseLimit') ? Number(form.get('licenseLimit')) : null,
    })}>
    <label>Nombre<input name="name" required maxLength={100} defaultValue={company?.name} /></label>
    <label>Dominios verificados, separados por comas<input name="domains" defaultValue={company?.domains.join(', ')} /></label>
    <label>Zona horaria<input name="timezone" required defaultValue={company?.timezone ?? 'Europe/Madrid'} /></label>
    <label>Límite de licencias<input name="licenseLimit" type="number" min={1} max={100000} defaultValue={company?.licenseLimit ?? undefined} /></label>
    <label className="check"><input name="active" type="checkbox" defaultChecked={company?.active ?? true} /> Empresa activa</label>
  </AdminForm>;
}

export function ScenarioForm({ initial }: { initial?: PlatformScenario & { id: string } }) {
  return <AdminForm resource={'/scenarios' + (initial ? '/' + initial.id : '')} method={initial ? 'PATCH' : 'POST'}
    submit={initial ? 'Guardar escenario' : 'Crear escenario'} build={(form) => ({
      title: text(form, 'title'), context: text(form, 'context'), assistantRole: text(form, 'role'),
      specialty: text(form, 'specialty') || null, objectives: values(form, 'objectives'), terms: values(form, 'terms'),
      active: form.has('active'),
    })}>
    <label>Título<input name="title" defaultValue={initial?.title} maxLength={100} required /></label>
    <label>Especialidad<input name="specialty" defaultValue={initial?.specialty ?? ''} maxLength={100} /></label>
    <label>Contexto<textarea name="context" defaultValue={initial?.context} maxLength={2000} required /></label>
    <label>Rol del tutor<input name="role" defaultValue={initial?.assistantRole} maxLength={200} required /></label>
    <label>Objetivos, separados por comas<input name="objectives" defaultValue={initial?.objectives.join(', ')} /></label>
    <label>Vocabulario, separado por comas<input name="terms" defaultValue={initial?.terms.join(', ')} /></label>
    <label className="check"><input name="active" type="checkbox" defaultChecked={initial?.active ?? true} /> Disponible</label>
  </AdminForm>;
}

export function NoticeForm({ notice }: { notice: { kind: string; title: string; body: string; enabled: boolean } }) {
  return <AdminForm resource={'/notices/' + notice.kind} method="PATCH" submit="Guardar plantilla"
    build={(form) => ({ title: text(form, 'title'), body: text(form, 'body'), enabled: form.has('enabled') })}>
    <label>Título<input name="title" required maxLength={80} defaultValue={notice.title} /></label>
    <label>Mensaje<textarea name="body" required maxLength={180} defaultValue={notice.body} /></label>
    <label className="check"><input type="checkbox" name="enabled" defaultChecked={notice.enabled} /> Plantilla activa</label>
  </AdminForm>;
}

export function ScoresForm({ scores }: { scores: ScoringRules }) {
  return <AdminForm resource="/scoring" method="PATCH" submit="Guardar pesos" build={(form) => Object.fromEntries(pointKinds.map((kind) =>
    [kind, { weight: Number(form.get(kind + '-weight')), dailyCap: Number(form.get(kind + '-cap')) }]))}>
    {pointKinds.map((kind) => <fieldset key={kind}><legend>{nameOf[kind]}</legend>
      <label>Puntos por unidad<input name={kind + '-weight'} type="number" min={0} max={1000} defaultValue={scores[kind].weight} required /></label>
      <label>Tope diario de puntos<input name={kind + '-cap'} type="number" min={0} max={10000} defaultValue={scores[kind].dailyCap} required /></label>
    </fieldset>)}
  </AdminForm>;
}

export function PolicyForm({ cap }: { cap: number }) {
  return <AdminForm resource="/notification-policy" method="PATCH" submit="Guardar límite"
    build={(form) => ({ dailyCap: Number(form.get('cap')) })}>
    <label>Máximo de avisos al día<input name="cap" type="number" min={0} max={10} required defaultValue={cap} /></label>
  </AdminForm>;
}

export function UserControls({ user, companies }: { user: { id: string; name: string; disabled: boolean; superAdmin: boolean;
  memberships: { companyId: string; roles: TeamRole[]; company: { name: string } }[] };
  companies: { id: string; name: string }[] }) {
  const [status, setStatus] = useState('');
  const [company, setCompany] = useState(companies[0]?.id ?? '');
  const membership = user.memberships.find((item) => item.companyId === company);
  async function change(method: 'PATCH' | 'DELETE', path: string, data?: unknown) {
    const ok = await platformMutation('/users/' + user.id + path, method, data).catch(() => false);
    setStatus(ok ? 'Guardado.' : 'No se pudo completar la acción.');
  }
  return <div>
    {!user.superAdmin && <>
      <button onClick={() => { void change('PATCH', '/block', { disabled: !user.disabled }); }}>
        {user.disabled ? 'Desbloquear usuario' : 'Bloquear usuario'}
      </button>
      <button onClick={() => {
        if (window.confirm('¿Borrar la cuenta de ' + user.name + ' y sus datos?')) void change('DELETE', '');
      }}>Borrar usuario</button>
    </>}
    {companies.length > 0 && <form action={async (form) => {
      const roles = ['EMPLOYEE', 'COMPANY_ADMIN'].filter((role) => form.has(role));
      await change('PATCH', '/roles', { companyId: company, roles });
    }}>
      <label>Empresa<select value={company} onChange={(event) => setCompany(event.target.value)}>
        {companies.map((entry) => <option value={entry.id} key={entry.id}>{entry.name}</option>)}
      </select></label>
      <label className="check" key={company + 'employee'}><input type="checkbox" name="EMPLOYEE" defaultChecked={membership?.roles.includes('EMPLOYEE')} /> Empleado</label>
      <label className="check" key={company + 'admin'}><input type="checkbox" name="COMPANY_ADMIN" defaultChecked={membership?.roles.includes('COMPANY_ADMIN')} /> Responsable de empresa</label>
      <button>Guardar roles</button>
    </form>}
    {status && <span role="status">{status}</span>}
  </div>;
}
