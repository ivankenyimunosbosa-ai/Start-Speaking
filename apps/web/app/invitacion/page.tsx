'use client';
import { useRouter } from 'next/navigation';

export default function InvitationPage() {
  const router = useRouter();
  return <main><h1>Invitación de empresa</h1><p>Accede con tu cuenta o crea una para aceptar la invitación desde tu perfil.</p>
    <button onClick={() => {
      const token = window.location.hash.slice(1);
      if (/^[a-f0-9]{64}$/.test(token)) {
        sessionStorage.setItem('companyInvitation', token);
        sessionStorage.setItem('openInvitation', '1');
      }
      window.history.replaceState(null, '', '/invitacion');
      router.push('/app');
    }}>Continuar</button>
  </main>;
}
