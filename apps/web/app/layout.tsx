import type { CSSProperties, ReactNode } from 'react';
import { messages, tokens } from '@start/ui';
import './style.css';

const theme = {
  ...Object.fromEntries(Object.entries(tokens.color).map(([name,value]) => ['--' + name, value])),
  '--body-font': tokens.font.body, '--heading-font': tokens.font.heading,
  '--touch': tokens.spacing.touch + 'px',
} as CSSProperties;
export const metadata = { title: process.env.APP_NAME || messages['es-ES'].app };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="es-ES"><body style={theme}>{children}</body></html>;
}
