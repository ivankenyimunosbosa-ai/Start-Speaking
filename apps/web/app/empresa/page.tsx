import { PortalView } from '../portal';
export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return <PortalView portal="empresa" error={(await searchParams).error} />;
}
