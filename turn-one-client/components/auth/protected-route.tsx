'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth/auth-provider';
import { Waiting } from '@/components/shell/waiting';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export default function ProtectedRoute({ children }: ProtectedRouteProps) {
  const router = useRouter();
  const { isAuthenticated, loading } = useAuth();

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      // Come back here after signing in (e.g. /link?code=… from Turn One Link).
      const here = window.location.pathname + window.location.search;
      router.push(`/auth/login?next=${encodeURIComponent(here)}`);
    }
  }, [isAuthenticated, loading, router]);

  if (loading) {
    return <Waiting />;
  }

  if (!isAuthenticated) {
    return null;
  }

  return <>{children}</>;
}
