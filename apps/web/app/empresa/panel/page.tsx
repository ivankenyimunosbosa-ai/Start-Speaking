import Link from 'next/link';
import { uuidSchema } from '@start/types';
import { identity } from '../../session';
import { ranking } from '../../engagement';
import { companyInvites, companyPanel } from './actions';
import { EmailInvites, EmployeeControls, Revoke, TeamForm } from './controls';

const date = new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeZone: 'Europe/Madrid' });

export default async function PanelPage({ searchParams }: { searchParams: Promise<{ empresa?: string; equipo?: string; buscar?: string; desde?: string }> }) {
  const params = await searchParams;
  const user = await identity().catch(() => null);
  const companies = user?.memberships.filter(({ roles }) => roles.includes('COMPANY_ADMIN')) ?? [];
  const selected = companies.find(({ companyId }) => companyId === params.empresa) ?? companies[0];
  const companyId = selected?.companyId;
  if (!companyId) return <main><h1>Panel de empresa</h1><p><Link href="/empresa">Acceder como responsable</Link></p></main>;
  const teamId = uuidSchema.safeParse(params.equipo).success ? params.equipo : undefined;
  const filter = { teamId, search: params.buscar?.slice(0, 120), offset: Number(params.desde || 0) };
  const [panel, invites, standings] = await Promise.all([
    companyPanel(companyId, filter), companyInvites(companyId), ranking({ companyId, period: 'WEEK', scope: 'COMPANY' }),
  ]);
  if (!panel) return <main><h1>Panel de empresa</h1><p>No se pudo cargar el panel.</p><Link href="/empresa">Volver a Empresa</Link></main>;
  const csv = new URLSearchParams({ companyId });
  if (teamId) csv.set('teamId', teamId);
  if (filter.search) csv.set('search', filter.search);
  const maximum = Math.max(1, ...panel.weeks.map(({ minutes }) => minutes));
  const metrics = [['Empleados activos', panel.active], ['Minutos', panel.minutes], ['Conversaciones', panel.sessions],
    ['Racha media', panel.averageStreak], ['Tests completados', panel.quizzes], ['Aciertos', panel.correct]] as const;
  return <main className="wide"><p><Link href="/empresa">Volver a Empresa</Link></p>
    <h1>{panel.company}</h1>
    <nav aria-label="Panel de empresa"><a href="#actividad">Actividad</a><a href="#empleados">Empleados</a><a href="#equipos">Equipos</a>
      <a href="#invitaciones">Invitaciones</a><a href="#ranking-empresa">Ranking</a></nav>
    <section id="actividad"><h2>Actividad de esta semana</h2>
      <dl className="metrics">{metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <figure><figcaption>Minutos de práctica por semana</figcaption><ol className="chart">{panel.weeks.map((week) =>
        <li key={week.start}><span>{date.format(new Date(week.start))}</span>
          <meter value={week.minutes} max={maximum} aria-label={date.format(new Date(week.start))} /><span>{week.minutes} min</span></li>)}</ol>
      </figure>
    </section>
    <section id="empleados"><h2>Empleados</h2>
      <form method="get">
        {companies.length > 1 ? <label>Empresa<select name="empresa" defaultValue={companyId}>
          {companies.map((item) => <option key={item.companyId}>{item.companyId}</option>)}</select></label>
          : <input name="empresa" value={companyId} type="hidden" />}
        <label>Buscar empleado<input name="buscar" defaultValue={filter.search} /></label>
        <label>Por equipo<select name="equipo" defaultValue={teamId ?? ''}>
          <option value="">Todos los equipos</option>{panel.teams.map((team) => <option value={team.id} key={team.id}>{team.name}</option>)}
        </select></label><button>Filtrar</button>
      </form>
      <p><a href={'/empresa/csv?' + csv}>Exportar CSV</a></p>
      <div className="table-scroll"><table>
        <thead><tr>{['Empleado', 'Equipo', 'Último uso', 'Minutos', 'Conversaciones', 'Aciertos', 'Nivel', 'Variación', 'Gestión'].map((value) =>
          <th key={value} scope="col">{value}</th>)}</tr></thead>
        <tbody>{panel.employees.map((employee) => <tr key={employee.userId}>
          <th scope="row">{employee.name}</th><td>{employee.team?.name ?? 'Sin equipo'}</td>
          <td>{employee.lastUse ? date.format(new Date(employee.lastUse)) : 'Sin actividad'}</td>
          <td>{employee.minutes}</td><td>{employee.sessions}</td><td>{employee.correct}</td>
          <td>{employee.estimatedLevel ?? 'Pendiente'}</td><td>{employee.trend > 0 ? '+' : ''}{employee.trend} min</td>
          <td><details><summary>Gestionar</summary><EmployeeControls companyId={companyId} employee={employee} teams={panel.teams} /></details></td>
        </tr>)}</tbody>
      </table></div>
      {panel.employees.length === 100 && <p><Link href={'/empresa/panel?' + new URLSearchParams({ empresa: companyId,
        equipo: teamId ?? '', buscar: filter.search ?? '', desde: String(filter.offset + 100) })}>Página siguiente</Link></p>}
    </section>
    <section id="equipos"><h2>Equipos</h2><TeamForm companyId={companyId} />
      {panel.teams.map((team) => <article key={team.id}><h3>{team.name} · {team.employees} empleados</h3><TeamForm companyId={companyId} team={team} /></article>)}
    </section>
    <section id="invitaciones"><h2>Invitaciones</h2><p><Link href="/empresa/invitaciones">Crear un enlace</Link></p>
      <EmailInvites companyId={companyId} teams={panel.teams} />
      {invites.map((invite) => <p key={invite.id}>{invite.email ?? 'Enlace sin correo'} · {
        invite.consumedAt ? 'Aceptada' : new Date(invite.expiresAt) <= new Date() ? 'Caducada' : 'Pendiente'
      } {!invite.consumedAt && new Date(invite.expiresAt) > new Date() && <Revoke companyId={companyId} id={invite.id} />}</p>)}
    </section>
    <section id="ranking-empresa"><h2>Ranking semanal</h2>
      <ol>{standings?.entries.map((entry, index) => <li key={index} value={entry.position}>{entry.alias} · {entry.points} puntos</li>)}</ol>
      <p><Link href="/ranking">Ver el ranking completo</Link></p>
    </section>
  </main>;
}
