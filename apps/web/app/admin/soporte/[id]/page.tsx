import Link from 'next/link';
import { companySupport } from '../../consola/actions';

export default async function SupportPage({ params }: { params: Promise<{ id: string }> }) {
  const panel = await companySupport((await params).id);
  return <main className="wide"><p><Link href="/admin/consola">Volver a Administración</Link></p><h1>Vista de soporte</h1>
    {panel ? <><h2>{panel.company}</h2><p>{panel.active} empleados activos · {panel.minutes} min esta semana</p>
      <div className="table-scroll"><table><thead><tr><th>Empleado</th><th>Equipo</th><th>Minutos</th><th>Aciertos</th></tr></thead>
        <tbody>{panel.employees.map((row) => <tr key={row.userId}><th scope="row">{row.name}</th>
          <td>{row.team?.name ?? 'Sin equipo'}</td><td>{row.minutes}</td><td>{row.correct}</td></tr>)}</tbody></table></div></>
      : <p>No se pudo abrir la vista de soporte.</p>}
  </main>;
}
