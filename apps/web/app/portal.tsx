import Link from 'next/link';
import { cookies } from 'next/headers';
import { messages } from '@start/ui';
import { plan, ranking } from './engagement';
import { listNews } from './noticias/actions';
import { identity, login, logout, refresh, type Portal } from './session';

const t = messages['es-ES'];
const titles = { app: t.employee, empresa: t.company, admin: t.admin };
const portalText = { back: 'Elegir otra entrada', expired: 'Continuar sesión', denied: 'Tu cuenta no tiene acceso a esta entrada.' };
export async function PortalView({ portal, error }: { portal: Portal; error?: string }) {
  const user = await identity().catch(() => null);
  const hasRefresh = (await cookies()).has('refresh');
  const permitted = portal === 'app' || (portal === 'admin' ? user?.superAdmin :
    user?.memberships.some(({ roles }) => roles.includes('COMPANY_ADMIN')));
  const [today, headlines, standings] = user && portal === 'app'
    ? await Promise.all([plan(), listNews(false), ranking({ period: 'WEEK', scope: 'COMPANY' })])
    : [null, null, null];
  const featured = headlines?.[0];
  return <main>
    <h1>{titles[portal]}</h1>
    {error && <p role="alert">{error === 'service' ? t.unavailable : t.invalid}</p>}
    {user ? <>
      <p>{permitted ? t.welcome + ', ' + user.name : portalText.denied}</p>
      {portal === 'app' && <>
        <nav aria-label="Actividades"><Link href="/mi-perfil">Configurar mi perfil</Link> <Link href="/hablar">Hablar</Link>
          <Link href="/noticias">Noticias</Link> <Link href="/test">Test</Link> <Link href="/ranking">Ranking</Link></nav>
        {today && <section className="story"><h2>Plan del día</h2><p>{today.minutes} min · Racha de {today.streak} días</p>
          <Link href={'/hablar?tema=' + encodeURIComponent(today.topic)}>Empezar práctica sugerida</Link></section>}
        {featured && <section className="story"><h2>Noticia destacada</h2>
          <Link href={'/noticias/' + featured.id}>{featured.reading.title}</Link></section>}
        {standings?.position && <p>Vas en el puesto {standings.position} del ranking semanal con {standings.points} puntos.</p>}
      </>}
      {permitted && portal === 'empresa' && <p><Link href="/empresa/panel">Abrir panel de empresa</Link> <Link href="/empresa/invitaciones">Crear invitación</Link></p>}
      {permitted && portal === 'admin' && <p><Link href="/admin/consola">Abrir consola</Link> <Link href="/admin/solicitudes">Solicitudes de empresa</Link> <Link href="/admin/fuentes">Fuentes de noticias</Link></p>}
      <form action={logout.bind(null, portal)}><button>{t.logout}</button></form>
    </> : <>
      {hasRefresh && <form action={refresh.bind(null, portal)}><button>{portalText.expired}</button></form>}
      <form action={login.bind(null, portal)}>
        <label>{t.email}<input name="email" type="email" autoComplete="email" required /></label>
        <label>{t.password}<input name="password" type="password" autoComplete="current-password" required minLength={12} /></label>
        {portal === 'admin' && <label>{t.totp}<input name="totp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required /></label>}
        <button>{t.login}</button>
      </form>
    <p><Link href="/enlace">Acceder con un enlace</Link> {portal === 'app' && <Link href="/registro">Crear cuenta</Link>}</p></>}
    <p><Link href="/">{portalText.back}</Link></p>
  </main>;
}
