import type { CompanyEmployee } from '@start/types';

function cell(value: string | number | null) {
  const safe = String(value ?? '').replace(/^[\u0000-\u0020]+/, '');
  const escaped = /^[=+@\-]/u.test(safe) ? "'" + safe : safe;
  return '"' + escaped.replace(/"/g, '""') + '"';
}

export function employeeCsv(employees: CompanyEmployee[]) {
  const headers = ['Empleado', 'Equipo', 'Último uso', 'Minutos', 'Conversaciones', 'Aciertos', 'Nivel estimado', 'Variación semanal'];
  const rows = employees.map((employee) => [employee.name, employee.team?.name ?? '', employee.lastUse,
    employee.minutes, employee.sessions, employee.correct, employee.estimatedLevel, employee.trend]);
  return '\uFEFF' + [headers, ...rows].map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
