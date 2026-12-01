import type { CSSProperties, ReactNode } from 'react';
import { messages, tokens } from '@start/ui';
import { EmployeeShell } from './employee-shell';
import { identity } from './session';
import './style.css';

const theme = {
  ...Object.fromEntries(Object.entries(tokens.color).map(([name,value]) => ['--' + name, value])),
  '--body-font': tokens.font.body, '--heading-font': tokens.font.heading,
  '--touch': tokens.spacing.touch + 'px',
} as CSSProperties;
export const metadata = { title: process.env.APP_NAME || messages['es-ES'].app, appleWebApp: { capable: true }, icons: { apple: '/app-icon-192.png' } };
export const viewport = { themeColor: tokens.color.primaryStrong };

export default async function Layout({ children }: { children: ReactNode }) {
  const user = await identity().catch(() => null);
  const title = process.env.APP_NAME || messages['es-ES'].app;
  return <html lang="es-ES"><body style={theme}><EmployeeShell signedIn={!!user} name={title}>
    {children}
  </EmployeeShell></body></html>;
}
