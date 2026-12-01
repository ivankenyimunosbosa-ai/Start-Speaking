'use client';
import { useState } from 'react';
import { moveEmployee, removeEmployee, revokeInvitation, saveTeam, mailInvites } from './actions';
import type { CompanyEmployee, CompanyTeam } from '@start/types';

export function TeamForm({ companyId, team }: { companyId: string; team?: CompanyTeam }) {
  const [status, setStatus] = useState('');
  return <form action={async (form) => {
    setStatus(await saveTeam(companyId, team?.id ?? null, form).catch(() => false) ? 'Guardado.' : 'No se pudo guardar el equipo.');
  }}><label>{team ? 'Nombre de ' + team.name : 'Nombre del nuevo equipo'}
    <input defaultValue={team?.name} name="name" required maxLength={100} /></label>
    <button>{team ? 'Guardar equipo' : 'Crear equipo'}</button>
    {status && <span role="status">{status}</span>}
  </form>;
}

export function EmployeeControls({ companyId, employee, teams }: { companyId: string; employee: CompanyEmployee; teams: CompanyTeam[] }) {
  const [status, setStatus] = useState('');
  return <form action={async (form) => {
    setStatus(await moveEmployee(companyId, employee.userId, form).catch(() => false) ? 'Equipo actualizado.' : 'No se pudo cambiar el equipo.');
  }}>
    <label>Equipo de {employee.name}<select name="teamId" defaultValue={employee.team?.id ?? ''}>
      <option value="">Sin equipo</option>{teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
    </select></label>
    <button>Asignar</button>
    <button type="button" onClick={() => {
      if (!window.confirm('¿Dar de baja a ' + employee.name + ' en esta empresa?')) return;
      void removeEmployee(companyId, employee.userId).then((ok) => setStatus(ok ? 'Baja registrada.' : 'No se pudo dar de baja.'))
        .catch(() => setStatus('No se pudo dar de baja.'));
    }}>Dar de baja</button>
    {status && <span role="status">{status}</span>}
  </form>;
}

export function EmailInvites({ companyId, teams }: { companyId: string; teams: CompanyTeam[] }) {
  const [status, setStatus] = useState('');
  return <form action={async (form) => {
    const input = form.get('file');
    const text = input instanceof File && input.size <= 32_000 ? await input.text() : '';
    const csv = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((row) => row.trim().replace(/^"([^"]+)"$/, '$1'))
      .filter((row) => row && row.toLowerCase() !== 'email');
    const email = String(form.get('email') || '').trim();
    if (email) csv.unshift(email);
    const result = await mailInvites(companyId, { emails: [...new Set(csv)], teamId: form.get('teamId') || undefined }).catch(() => null);
    setStatus(result ? 'Enviadas: ' + result.sent + '. Fallidas: ' + result.failed + '.'
      : 'No se pudieron enviar las invitaciones. Comprueba los correos y la configuración SMTP.');
  }}>
    <label>Correo electrónico<input name="email" type="email" /></label>
    <label>CSV de una columna con encabezado email<input name="file" type="file" accept=".csv,text/csv" /></label>
    <label>Equipo<select name="teamId"><option value="">Sin equipo</option>
      {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label>
    <button>Enviar invitaciones</button>
    {status && <span role="status">{status}</span>}
  </form>;
}

export function Revoke({ companyId, id }: { companyId: string; id: string }) {
  const [status, setStatus] = useState('');
  return <><button onClick={() => {
    void revokeInvitation(companyId, id).then((ok) => setStatus(ok ? 'Revocada.' : 'No se pudo revocar.'))
      .catch(() => setStatus('No se pudo revocar.'));
  }}>Revocar invitación</button>{status && <span role="status">{status}</span>}</>;
}
