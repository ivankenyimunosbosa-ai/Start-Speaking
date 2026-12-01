import Link from 'next/link';
import { getProfile } from './actions';
import { Wizard } from './wizard';

export default async function ProfilePage() {
  const profile = await getProfile();
  if (!profile) return <main><h1>Tu perfil</h1><p><Link href="/app">Volver a iniciar sesión</Link></p></main>;
  return <Wizard initial={profile} />;
}
