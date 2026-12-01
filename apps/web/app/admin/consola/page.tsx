import Link from 'next/link';
import { identity } from '../../session';
import type { PlatformCompany, PlatformScenario, ScoringRules } from '@start/types';
import { platformRead } from './actions';
import { CompanyForm, NoticeForm, PolicyForm, ScenarioForm, ScoresForm, UserControls } from './forms';

type Company = PlatformCompany & { id: string; _count: { memberships: number } };
type User = { id: string; name: string; email: string; disabled: boolean; superAdmin: boolean;
  memberships: { companyId: string; roles: ('EMPLOYEE' | 'COMPANY_ADMIN')[]; company: { name: string } }[] };
type Scenario = PlatformScenario & { id: string };
type Notice = { kind: string; title: string; body: string; enabled: boolean; example: boolean };
type Audit = { id: string; actorId: string; action: string; companyId: string | null; createdAt: string };
type Metrics = { companies: { id: string; name: string; members: number; minutes: number }[];
  retention: { days: number; percent: number | null; eligible: number }[];
  alerts: { sent: number; opened: number; converted: number };
  ai: { period: string; currency: string; overall: number | null; averagePerUser: number | null; users: { userId: string; amount: number | null }[] } };

const date = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Madrid' });
const noticeName: Record<string, string> = { PLAN: 'Plan del día', NEWS: 'Noticia del día', STREAK: 'Racha', RANK: 'Cambio en ranking',
  WEEKLY: 'Resumen semanal', REVIEW: 'Repaso de vocabulario' };

export default async function ConsolePage({ searchParams }: { searchParams: Promise<{ buscar?: string }> }) {
  const agent = await identity().catch(() => null);
  const search = (await searchParams).buscar?.slice(0, 120);
  if (!agent?.superAdmin) return <main><h1>Administración de plataforma</h1><p><Link href="/admin">Iniciar sesión con 2FA</Link></p></main>;
  const [companies, users, scenarios, notices, scoring, policy, audit, metrics] = await Promise.all([
    platformRead<Company[]>('/companies'), platformRead<User[]>('/users', search),
    platformRead<Scenario[]>('/scenarios'), platformRead<Notice[]>('/notices'),
    platformRead<{ rules: ScoringRules; example: boolean }>('/scoring'), platformRead<{ dailyCap: number }>('/notification-policy'),
    platformRead<Audit[]>('/audit'), platformRead<Metrics>('/metrics'),
  ]);
  const names = new Map(users?.map((row) => [row.id, row.name]));
  const amount = (quantity: number | null | undefined) => quantity == null || !metrics ? 'Pendiente de configurar'
    : new Intl.NumberFormat('es-ES', { style: 'currency', currency: metrics.ai.currency, maximumFractionDigits: 4 }).format(quantity);

  return <main className="wide"><p><Link href="/admin">Volver a Administración</Link></p><h1>Administración de plataforma</h1>
    <nav aria-label="Administración"><a href="#metricas">Métricas</a><a href="#empresas">Empresas</a><a href="#usuarios">Usuarios</a>
      <a href="#escenarios">Escenarios</a><a href="#avisos">Avisos</a><a href="#puntos">Pesos</a><a href="#auditoria">Auditoría</a>
      <Link href="/admin/fuentes">Fuentes de noticias</Link><Link href="/admin/solicitudes">Solicitudes de empresa</Link></nav>
    <section id="metricas"><h2>Métricas del mes</h2>
      {metrics ? <>
        <dl className="metrics"><div><dt>Avisos enviados</dt><dd>{metrics.alerts.sent}</dd></div>
          <div><dt>Abiertos</dt><dd>{metrics.alerts.opened}</dd></div><div><dt>Con actividad</dt><dd>{metrics.alerts.converted}</dd></div>
          <div><dt>Coste estimado de IA</dt><dd>{amount(metrics.ai.overall)}</dd></div>
          <div><dt>Coste medio por usuario</dt><dd>{amount(metrics.ai.averagePerUser)}</dd></div></dl>
        <h3>Retención</h3><ul>{metrics.retention.map((item) => <li key={item.days}>
          Día {item.days} · {item.percent === null ? 'Aún sin datos' : item.percent + ' % de ' + item.eligible + ' usuarios'}
        </li>)}</ul>
        <h3>Uso por empresa</h3><ul>{metrics.companies.map((item) =>
          <li key={item.id}>{item.name} · {item.members} miembros · {item.minutes} min</li>)}</ul>
        <details><summary>Coste estimado por usuario</summary><ul>{metrics.ai.users.map((item) =>
          <li key={item.userId}>{names.get(item.userId) ?? item.userId} · {amount(item.amount)}</li>)}</ul></details>
      </> : <p>No se pudieron cargar las métricas.</p>}
    </section>
    <section id="empresas"><h2>Empresas</h2><CompanyForm />
      {companies?.map((company) => <details key={company.id}><summary>{company.name} · {company.active ? 'Activa' : 'Suspendida'}</summary>
        <p>{company._count.memberships} miembros</p>
        {company.active && <p><Link href={'/admin/soporte/' + company.id} prefetch={false}>Abrir vista de soporte</Link></p>}
        <CompanyForm company={company} />
      </details>)}
    </section>
    <section id="usuarios"><h2>Usuarios</h2><form method="get" action="/admin/consola#usuarios">
      <label>Buscar por nombre o correo<input name="buscar" defaultValue={search} maxLength={120} /></label><button>Buscar</button>
    </form>
      {users?.map((user) => <details key={user.id}><summary>{user.name} · {user.email}</summary>
        <p>{user.superAdmin ? 'Administración de plataforma' : user.disabled ? 'Bloqueado' : 'Activo'}</p>
        <ul>{user.memberships.map((item) => <li key={item.companyId}>{item.company.name} · {
          item.roles.map((role) => role === 'EMPLOYEE' ? 'Empleado' : 'Responsable').join(', ')
        }</li>)}</ul>
        <UserControls user={user} companies={companies ?? []} />
      </details>)}
    </section>
    <section id="escenarios"><h2>Escenarios de ingeniería</h2><ScenarioForm />
      {scenarios?.map((item) => <details key={item.id}><summary>{item.title}</summary><ScenarioForm initial={item} /></details>)}
    </section>
    <section id="avisos"><h2>Avisos</h2>{policy && <PolicyForm cap={policy.dailyCap} />}
      <p>Las variables de plantilla disponibles son {'{minutes}'}, {'{streak}'} y {'{places}'}.</p>
      {notices?.map((notice) => <details key={notice.kind}><summary>{noticeName[notice.kind]}{notice.example ? ' · Ejemplo' : ''}</summary>
        <NoticeForm notice={notice} /></details>)}
    </section>
    <section id="puntos"><h2>Pesos del ranking</h2>
      {scoring?.example && <p>Pesos de ejemplo.</p>}{scoring && <ScoresForm scores={scoring.rules} />}
    </section>
    <section id="auditoria"><h2>Auditoría</h2><div className="table-scroll"><table><thead><tr>
      <th scope="col">Fecha</th><th scope="col">Acción</th><th scope="col">Usuario</th><th scope="col">Empresa</th>
    </tr></thead><tbody>{audit?.map((row) => <tr key={row.id}>
      <td>{date.format(new Date(row.createdAt))}</td><td>{row.action}</td><td>{names.get(row.actorId) ?? row.actorId}</td>
      <td>{companies?.find((company) => company.id === row.companyId)?.name ?? '—'}</td>
    </tr>)}</tbody></table></div></section>
  </main>;
}
