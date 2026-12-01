import Link from 'next/link';
import { ranking } from '../engagement';

export default async function RankingPage({ searchParams }: { searchParams: Promise<{ periodo?: string; vista?: string }> }) {
  const filters = await searchParams;
  const period = filters.periodo === 'mes' ? 'MONTH' : 'WEEK';
  const scope = filters.vista === 'equipo' ? 'TEAM' : 'COMPANY';
  const item = await ranking({ period, scope });
  const href = (periodo: string, vista: string) => '/ranking?' + new URLSearchParams({ periodo, vista });
  return <main><p><Link href="/app">Volver a Inicio</Link></p><h1>Ranking</h1>
    <nav aria-label="Periodo y ámbito">
      <Link aria-current={period === 'WEEK' ? 'page' : undefined} href={href('semana', filters.vista ?? 'empresa')}>Semanal</Link>
      <Link aria-current={period === 'MONTH' ? 'page' : undefined} href={href('mes', filters.vista ?? 'empresa')}>Mensual</Link>
      <Link aria-current={scope === 'COMPANY' ? 'page' : undefined} href={href(filters.periodo ?? 'semana', 'empresa')}>Empresa</Link>
      <Link aria-current={scope === 'TEAM' ? 'page' : undefined} href={href(filters.periodo ?? 'semana', 'equipo')}>Equipo</Link>
    </nav>
    {!item ? <p>{scope === 'TEAM' ? 'Tu cuenta no tiene un equipo asignado.' : 'Necesitas pertenecer a una empresa para ver el ranking.'}</p> : <>
      <h2>{item.team ?? item.company}</h2>
      <p>{item.position ? 'Tu posición es ' + item.position + ' con ' + item.points + ' puntos.' : 'Puedes aparecer en el ranking desde Perfil.'}</p>
      <table><thead><tr><th scope="col">Posición</th><th scope="col">Participante</th><th scope="col">Puntos</th></tr></thead>
        <tbody>{item.entries.map((entry, index) => <tr key={index}><td>{entry.position}</td><td>{entry.alias}{entry.own ? ' (tú)' : ''}</td><td>{entry.points}</td></tr>)}</tbody>
      </table>
    </>}
  </main>;
}
