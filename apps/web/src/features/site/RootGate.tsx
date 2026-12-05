import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { wantsMemberView } from '@/lib/viewMode';
import { useAuth } from '@/lib/auth';
import { Spinner } from '@/components/ui/States';
import { MemberLayout } from '@/components/layout/MemberLayout';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { APP_MODE } from '@/lib/appMode';
import Landing from './pages/Landing';

const Loading = () => (
  <div className="grid min-h-screen place-items-center bg-bg" role="status" aria-live="polite"><Spinner size={36} /></div>
);

/** "/" layout: member shell when signed in, public shell otherwise; spinner while auth resolves. */
export function RootLayout() {
  const { status } = useAuth();
  if (status === 'loading') return <Loading />;
  if (APP_MODE && status !== 'authed') return <Navigate to="/login" replace />;
  return status === 'authed' ? <MemberLayout /> : <PublicLayout />;
}

/**
 * "/" content: public landing when signed out; staff go to their admin dashboard
 * (unless they chose the member app in this tab); everyone else gets the member home.
 */
export function RootIndex({ member }: { member: ReactNode }) {
  const { status, isStaff } = useAuth();
  if (status !== 'authed') return APP_MODE ? <Navigate to="/login" replace /> : <Landing />;
  if (isStaff && !wantsMemberView()) return <Navigate to="/admin" replace />;
  return <>{member}</>;
}
