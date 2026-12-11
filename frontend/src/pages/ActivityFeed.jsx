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
import { useNotifications } from '../context/NotificationContext';
import { getMyActivities } from '../services/activityService';
import { getSocket } from '../services/socketService';
import { extractErrorMessage } from '../services/api';
import { ACTIVITY_TYPES } from '../validation/messageSchemas';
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

function formatActivityTypeLabel(type) {
  return String(type || '')
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export default function ActivityFeed() {
  const { user } = useAuth();
  const { socketStatus } = useNotifications();

  const [items, setItems] = useState([]);
  const [typeFilter, setTypeFilter] = useState('');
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
      const response = await getMyActivities({
        type: typeFilter || undefined,
        page,
        limit: 20,
      });
      const data = response?.data || {};
      setItems(data.items || []);
      setPagination(
        data.pagination || { total: 0, page, limit: 20, totalPages: 1 }
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load activity feed.'));
    } finally {
      setLoading(false);
    }
  }, [typeFilter, page]);

  useEffect(() => {
    fetchActivities();
  }, [fetchActivities]);

  // Append real-time activity events scoped to the authenticated user
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;

    const handleActivityNew = (payload) => {
      const activity = payload?.activity;
      if (!activity?._id) return;
      if (typeFilter && activity.type !== typeFilter) return;

      if (page === 1) {
        setItems((prev) => {
          if (prev.some((item) => String(item._id) === String(activity._id))) {
            return prev;
          }
          return [activity, ...prev].slice(0, 20);
        });
        setPagination((prev) => ({
          ...prev,
          total: (prev.total || 0) + 1,
        }));
      }
    };

    socket.on('activity:new', handleActivityNew);
    return () => {
      socket.off('activity:new', handleActivityNew);
    };
  }, [socketStatus, page, typeFilter]);

  return (
    <MainLayout>
      <div className="space-y-6">
        <PageHeader
          title="Activity Feed"
          subtitle="Chronological log of your surplus listings, negotiations, reservations, orders, and messages."
          actions={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={fetchActivities}
              disabled={loading}
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
          }
        />

        {/* Type Filter Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor="activity-type-filter"
              className="text-sm font-medium text-slate-700"
            >
              Event Type:
            </label>
            <select
              id="activity-type-filter"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-emerald-600 focus:outline-none"
            >
              <option value="">All Activity Events</option>
              {ACTIVITY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {formatActivityTypeLabel(type)}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-slate-500">
            Showing {items.length} of {pagination.total} recorded events
          </p>
        </div>

        <Card>
          {loading ? (
            <div className="py-12">
              <LoadingSpinner label="Loading activity feed..." />
            </div>
          ) : error ? (
            <ErrorState message={error} onRetry={fetchActivities} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={ActivityIcon}
              title="No recorded activities"
              description={
                typeFilter
                  ? 'No events match this filter yet.'
                  : 'Your marketplace and trading events will appear here automatically.'
              }
            />
          ) : (
            <div className="divide-y divide-slate-200">
              {items.map((activity) => {
                const actorName =
                  typeof activity.actor === 'object' && activity.actor !== null
                    ? activity.actor.businessName || activity.actor.ownerName
                    : null;
                const targetLink = resolveRelatedEntityLink(
                  activity.relatedEntity,
                  user
                );

                return (
                  <div
                    key={activity._id}
                    className="flex flex-col justify-between gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={formatActivityTypeLabel(activity.type)} />
                        <h3 className="text-sm font-semibold text-slate-900">
                          {activity.title}
                        </h3>
                      </div>
                      <p className="text-sm text-slate-600">
                        {activity.description}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <span>{formatDateTime(activity.createdAt)}</span>
                        {actorName && <span>Actor: {actorName}</span>}
                      </div>
                    </div>

                    {targetLink && (
                      <Link
                        to={targetLink}
                        className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                      >
                        View details
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {!loading && !error && pagination.totalPages > 1 && (
            <div className="mt-6 flex items-center justify-between border-t border-slate-200 pt-4">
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
        </Card>
      </div>
    </MainLayout>
  );
}
