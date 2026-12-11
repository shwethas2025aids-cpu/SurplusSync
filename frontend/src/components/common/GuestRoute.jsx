import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getDefaultAuthenticatedRoute } from '../../utils/roleHelpers';
import LoadingSpinner from './LoadingSpinner';

/**
 * Route wrapper for public guest-only auth pages (`/login`, `/register`).
 * Redirects already-authenticated users to their saved destination or default workspace.
 */
export default function GuestRoute({ children }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 text-center shadow-xs">
          <LoadingSpinner size="lg" label="Checking authentication status..." />
        </div>
      </div>
    );
  }

  if (isAuthenticated) {
    const fromLocation = location.state?.from;
    const redirectPath =
      fromLocation?.pathname && fromLocation.pathname !== '/login' && fromLocation.pathname !== '/register'
        ? `${fromLocation.pathname}${fromLocation.search || ''}`
        : getDefaultAuthenticatedRoute(user);

    return <Navigate to={redirectPath} replace />;
  }

  return children ?? <Outlet />;
}

