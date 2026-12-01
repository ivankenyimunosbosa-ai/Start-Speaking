import Link from 'next/link';
import { identity } from '../../session';
import { InviteForm } from './form';

export default async function Invitations() {
  const user = await identity();
  const membership = user?.memberships.filter(({ roles }) => roles.includes('COMPANY_ADMIN')) ?? [];
  return <main><h1>Invitar a un empleado</h1>
    {membership.length ? <InviteForm companies={membership.map(({ companyId }) => companyId)} />
      : <p>Tu cuenta no tiene acceso a esta entrada.</p>}
    <p><Link href="/empresa">Volver a Empresa</Link></p>
  </main>;
}
