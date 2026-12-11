import { useState } from 'react';
import toast from 'react-hot-toast';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage } from '../services/api';
import { getRoleLabel, getTradingRoleLabel } from '../utils/roleHelpers';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import StatusBadge from '../components/common/StatusBadge';

/**
 * Phase 5 authenticated workspace view for protected role-gated routes.
 * Displays real user session metadata from AuthContext while full module pages
 * are built in Phases 6–12.
 */
export default function WorkspacePlaceholder({
  title,
  description,
  phaseLabel = 'Upcoming Phase',
}) {
  const { user, refreshUser } = useAuth();
  const [refreshing, setRefreshing] = useState(false);

  async function handleRefreshSession() {
    setRefreshing(true);
    try {
      const updatedUser = await refreshUser();
      if (updatedUser) {
        toast.success(`Session active for ${updatedUser.email}`);
      } else {
        toast.error('Session expired. Redirecting to login.');
      }
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Failed to refresh user session.'));
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <MainLayout>
      <PageHeader
        eyebrow={phaseLabel}
        title={title}
        description={description}
        actions={
          <Button
            variant="secondary"
            size="sm"
            loading={refreshing}
            onClick={handleRefreshSession}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Verify Session</span>
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card
          title="Authenticated Session"
          subtitle="Restored and verified via GET /api/auth/me using your HttpOnly cookie."
          actions={<StatusBadge status="connected" />}
        >
          {user ? (
            <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Business Name
                </dt>
                <dd className="mt-1 font-semibold text-navy-900">{user.businessName}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Owner / Contact
                </dt>
                <dd className="mt-1 font-medium text-slate-800">{user.ownerName}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Email
                </dt>
                <dd className="mt-1 font-medium text-slate-800">{user.email}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Location
                </dt>
                <dd className="mt-1 font-medium text-slate-800">{user.location}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Account Role
                </dt>
                <dd className="mt-1 font-semibold text-navy-900">
                  {getRoleLabel(user.role)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Trading Capability
                </dt>
                <dd className="mt-1 font-semibold text-emerald-700">
                  {user.role === 'admin'
                    ? 'Platform Administration'
                    : getTradingRoleLabel(user.tradingRole)}
                </dd>
              </div>
            </dl>
          ) : null}
        </Card>

        <Card
          title="Role-Based Access Active"
          subtitle="Navigation links and route guards reflect your account permissions."
        >
          <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
            <div>
              <p className="font-semibold">Protected Route Verified</p>
              <p className="mt-1 text-emerald-800">
                Full UI features for <strong>{title}</strong> will be built in{' '}
                <strong>{phaseLabel}</strong>. In the meantime, your HttpOnly session and
                role-based navigation guards are active across all workspace routes.
              </p>
            </div>
          </div>
        </Card>
      </div>
    </MainLayout>
  );
}

