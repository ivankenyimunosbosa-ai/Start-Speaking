import Link from 'next/link';
import { messages } from '@start/ui';
const t = messages['es-ES'];
export default function Home() {
  return <main><h1>{process.env.APP_NAME || t.app}</h1><p>{t.choose}</p><nav aria-label={t.choose}>
    <Link href="/app">{t.employee}</Link><Link href="/empresa">{t.company}</Link>
    <Link href="/admin">{t.admin}</Link>
  </nav></main>;
}
