import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity as ActivityIcon,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getAdminActivities } from '../services/adminService';
import { extractErrorMessage } from '../services/api';
import { resolveRelatedEntityLink } from '../utils/entityLinks';
import { formatDateTime } from '../utils/formatters';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import StatusBadge from '../components/common/StatusBadge';
import LoadingSpinner from '../components/common/LoadingSpinner';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';

function formatTypeLabel(type) {
  return String(type || '')
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export default function AdminActivities() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchActivities = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getAdminActivities({ page, limit: 20 });
      const data = response?.data || {};
      setItems(data.items || []);
      setPagination(data.pagination || { total: 0, page, limit: 20, totalPages: 1 });
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load platform activity logs.'));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    fetchActivities();
  }, [fetchActivities]);

  return (
    <MainLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Admin Audit Log"
          title="Platform Activity Feed"
          subtitle="Chronological operational audit trail across users, listings, orders, and moderation actions."
          actions={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={fetchActivities}
              disabled={loading}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Refresh</span>
            </Button>
          }
        />

        <Card>
          {loading ? (
            <div className="py-12">
              <LoadingSpinner label="Loading platform audit logs..." />
            </div>
          ) : error ? (
            <ErrorState
              title="Could not load platform activities"
              message={error}
              onRetry={fetchActivities}
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={ActivityIcon}
              title="No platform activity logged yet"
              description="System events and marketplace state changes will appear here chronologically."
            />
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-slate-500">
                Showing {items.length} of {pagination.total} recorded audit events
              </p>

              <div className="divide-y divide-slate-200">
                {items.map((act) => {
                  const accountObj = typeof act.user === 'object' ? act.user : null;
                  const actorObj = typeof act.actor === 'object' ? act.actor : null;
                  const targetLink = resolveRelatedEntityLink(act.relatedEntity, user);

                  // Admin cannot open member-only /messages private threads or member /requests/:id directly
                  const safeAdminLink =
                    targetLink &&
                    ['/inventory/', '/transactions/'].some((prefix) =>
                      targetLink.startsWith(prefix)
                    )
                      ? targetLink
                      : act.relatedEntity?.entityType === 'User' && act.relatedEntity?.entityId
                        ? `/admin/users/${act.relatedEntity.entityId}`
                        : null;

                  return (
                    <div
                      key={act._id}
                      className="flex flex-col justify-between gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={formatTypeLabel(act.type)} />
                          <h3 className="text-sm font-semibold text-navy-900">
                            {act.title}
                          </h3>
                        </div>
                        <p className="text-sm text-slate-600">{act.description}</p>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                          <span>{formatDateTime(act.createdAt)}</span>
                          {accountObj?.businessName ? (
                            <span>Account: {accountObj.businessName}</span>
                          ) : null}
                          {actorObj?.businessName ? (
                            <span>Actor: {actorObj.businessName}</span>
                          ) : null}
                        </div>
                      </div>

                      {safeAdminLink ? (
                        <Link
                          to={safeAdminLink}
                          className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                        >
                          <span>Inspect</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {pagination.totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-slate-200 pt-4">
                  <p className="text-xs text-slate-500">
                    Page {pagination.page} of {pagination.totalPages}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="h-4 w-4" />
                      Previous
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={page >= pagination.totalPages}
                      onClick={() =>
                        setPage((p) => Math.min(pagination.totalPages, p + 1))
                      }
                    >
                      Next
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    </MainLayout>
  );
}

