'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

const sections = [
  { href: '/app', name: 'Inicio', icon: 'M3 11 12 3l9 8v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM9 21v-7h6v7' },
  { href: '/hablar', name: 'Hablar', icon: 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3ZM5 11v1a7 7 0 0 0 14 0v-1M12 19v3M9 22h6' },
  { href: '/noticias', name: 'Noticias', icon: 'M4 4h16v16H4zM8 8h8M8 12h8M8 16h4' },
  { href: '/test', name: 'Test', icon: 'M6 4h12v17H6zM9 12l2 2 4-4M9 7h6' },
  { href: '/ranking', name: 'Ranking', icon: 'M4 20v-6h4v6zM10 20V4h4v16zM16 20v-9h4v9z' },
  { href: '/mi-perfil', name: 'Perfil', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 7 0 0 1 16 0' },
];

export function EmployeeShell({ signedIn, name, children }: { signedIn: boolean; name: string; children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const active = sections.find(({ href }) => path === href || path.startsWith(href + '/'));
  useEffect(() => {
    if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);

  useEffect(() => {
    if (signedIn && path === '/app' && sessionStorage.getItem('openInvitation')) {
      sessionStorage.removeItem('openInvitation');
      router.replace('/mi-perfil');
    }
  }, [path, router, signedIn]);

  if (!signedIn || !active) return children;
  return <div className="employee-shell">
    <a className="skip-link" href="#employee-content">Saltar a la actividad</a>
    <aside className="employee-rail">
      <Link href="/app" className="employee-brand" aria-label="Inicio"><span aria-hidden="true">EN</span><strong>{name}</strong></Link>
      <nav aria-label="Navegación de empleado">{sections.map((section) => <Link key={section.href} href={section.href}
        aria-current={active === section ? 'page' : undefined}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={section.icon} /></svg>
        <span>{section.name}</span>
      </Link>)}</nav>
    </aside>
    <div id="employee-content" className="employee-content" tabIndex={-1}>{children}</div>
  </div>;
}
