import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  checkRouteAuthorization,
  getDefaultAuthenticatedRoute,
  getRoleLabel,
  getTradingRoleLabel,
} from '../../utils/roleHelpers';
import LoadingSpinner from './LoadingSpinner';
import MainLayout from '../layout/MainLayout';
import Card from './Card';

/**
 * Route guard protecting authenticated pages and enforcing role / trading-capability rules.
 * Redirects unauthenticated visitors to `/login` while preserving intended location.
 * Note: Backend authorization remains the real security boundary.
 */
export default function ProtectedRoute({
  allowedRoles,
  requiredCapability,
  children,
}) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 text-center shadow-xs">
          <LoadingSpinner size="lg" label="Verifying your SurplusSync session..." />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const { allowed, reason } = checkRouteAuthorization(user, {
    allowedRoles,
    requiredCapability,
  });

  if (!allowed) {
    const fallbackRoute = getDefaultAuthenticatedRoute(user);

    return (
      <MainLayout>
        <div className="mx-auto max-w-xl py-8">
          <Card>
            <div className="flex flex-col items-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                <ShieldAlert className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="mt-4 text-lg font-bold text-navy-900">Access Restricted</h1>
              <p className="mt-2 text-sm text-slate-600">{reason}</p>
              <p className="mt-2 text-xs text-slate-500">
                Signed in as <strong className="text-slate-700">{user.email}</strong> (
                {getRoleLabel(user.role)}
                {user.role === 'member' ? ` · ${getTradingRoleLabel(user.tradingRole)}` : ''})
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link
                  to={fallbackRoute}
                  className="inline-flex items-center rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800"
                >
                  Go to Allowed Workspace
                </Link>
                <Link
                  to="/"
                  className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Back to Home
                </Link>
              </div>
            </div>
          </Card>
        </div>
      </MainLayout>
    );
  }

  return children ?? <Outlet />;
}

