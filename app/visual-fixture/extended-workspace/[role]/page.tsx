import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import ExtendedWorkspaceFixture from '../../../components/workspace/ExtendedWorkspaceFixture';
export const dynamic = 'force-dynamic';
export default async function Page({ params, searchParams }: { params: Promise<{ role: string }>; searchParams: Promise<{ screen?: string }> }) {
  if (process.env.NODE_ENV === 'production' || process.env.E2E_VISUAL_FIXTURE !== 'true') notFound();
  if ((await headers()).get('host') !== '127.0.0.1:3197') notFound();
  const { role } = await params;
  if (role !== 'super-admin' && role !== 'corporate-customer') notFound();
  const { screen } = await searchParams;
  if (screen !== undefined && (role !== 'super-admin' || (screen !== 'directory' && screen !== 'dashboard'))) notFound();
  return <Suspense fallback={<p>Loading local visual fixture...</p>}><ExtendedWorkspaceFixture role={role} screen={screen === 'directory' ? 'directory' : screen === 'dashboard' ? 'dashboard' : 'controls'} /></Suspense>;
}
