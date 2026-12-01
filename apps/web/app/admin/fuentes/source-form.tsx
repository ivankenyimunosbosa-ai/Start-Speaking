'use client';
import { useState } from 'react';
import { checkSource, saveSource } from '../../noticias/actions';

export function SourceForm({ initial }: { initial?: {
  id: string; name: string; url: string; kind: 'RSS' | 'JSON'; enabled: boolean; lastChecked: string | null; lastError: string | null;
} }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  return <form action={async (form) => {
    setBusy(true);
    try { setStatus(await saveSource(initial?.id, form) ? 'Fuente guardada.' : 'No se pudo guardar la fuente. Comprueba el dominio permitido.'); }
    catch { setStatus('No se pudo guardar la fuente.'); }
    finally { setBusy(false); }
  }}>
    <label>Nombre<input name="name" defaultValue={initial?.name} required maxLength={100} /></label>
    <label>URL<input name="url" type="url" defaultValue={initial?.url} required /></label>
    <label>Formato<select name="kind" defaultValue={initial?.kind ?? 'RSS'}><option>RSS</option><option>JSON</option></select></label>
    <label className="check"><input name="enabled" type="checkbox" defaultChecked={initial?.enabled} /> Incluir en la ingesta programada</label>
    <button disabled={busy}>Guardar fuente</button>
    {initial && <button type="button" disabled={busy} onClick={() => {
      setBusy(true);
      void checkSource(initial.id).then((result) => {
        setStatus(result && !result.error ? 'Noticias nuevas: ' + result.inserted : 'No se pudo leer o adaptar la fuente.');
      }).catch(() => setStatus('No se pudo leer la fuente.')).finally(() => setBusy(false));
    }}>Probar ingesta</button>}
    {initial?.lastChecked && <p>Última ingesta · {new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeZone: 'Europe/Madrid' }).format(new Date(initial.lastChecked))}
      {initial.lastError ? ' · Error de lectura' : ''}</p>}
    {status && <p role="status">{status}</p>}
  </form>;
}
