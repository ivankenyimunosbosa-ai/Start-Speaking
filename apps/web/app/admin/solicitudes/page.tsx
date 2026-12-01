import Link from 'next/link';
import { companyRequests, reviewRequest } from '../../gestion';

export default async function Requests() {
  const requests = await companyRequests();
  return <main><h1>Solicitudes de empresa</h1>
    {!requests && <p>Tu cuenta no tiene acceso a esta entrada.</p>}
    {requests?.length === 0 && <p>No hay solicitudes pendientes.</p>}
    {requests?.map(({ id, name }) => <article key={id}><h2>{name}</h2>
      <form><button formAction={reviewRequest.bind(null, id, 'APPROVED')}>Aprobar</button>
        <button formAction={reviewRequest.bind(null, id, 'REJECTED')}>Rechazar</button></form>
    </article>)}
    <p><Link href="/admin">Volver a Administración</Link></p>
  </main>;
}
