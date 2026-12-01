import { PortalView } from '../portal';
export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return <PortalView portal="app" error={(await searchParams).error} />;
}
