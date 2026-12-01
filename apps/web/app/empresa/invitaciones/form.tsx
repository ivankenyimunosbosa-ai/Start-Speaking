'use client';
import { useState } from 'react';
import { makeInvite } from '../../gestion';

export function InviteForm({ companies }: { companies: string[] }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  return <>
    <form action={async (form) => {
      const result = await makeInvite(String(form.get('companyId')), String(form.get('email') || '') || undefined);
      setFailed(!result);
      setUrl(result?.url ?? '');
    }}>
      {companies.length > 1 ? <label>Identificador de empresa<select name="companyId">
        {companies.map((companyId) => <option key={companyId}>{companyId}</option>)}
      </select></label> : <input name="companyId" type="hidden" value={companies[0]} />}
      <label>Correo electrónico (opcional)<input name="email" type="email" /></label>
      <button>Generar enlace</button>
    </form>
    {failed && <p role="alert">No se pudo crear el enlace.</p>}
    {url && <p role="status"><label>Enlace de un solo uso<input readOnly value={url} onFocus={(event) => event.target.select()} /></label></p>}
  </>;
}
