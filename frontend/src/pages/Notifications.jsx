import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Bell, CheckCheck, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { getNotifications } from '../services/notificationService';
import { extractErrorMessage } from '../services/api';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import LoadingSpinner from '../components/common/LoadingSpinner';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import NotificationItem from '../components/notifications/NotificationItem';

export default function Notifications() {
  const { user } = useAuth();
  const {
    notifications: liveNotifications,
    unreadCount,
    socketStatus,
    markAsRead,
    markAllAsRead,
  } = useNotifications();

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
  });
  const [readFilter, setReadFilter] = useState(''); // '' | 'false' | 'true'
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [markingId, setMarkingId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  const fetchPage = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getNotifications({
        isRead: readFilter,
        page,
        limit: 20,
      });
      const data = response?.data || {};
      setItems(data.items || []);
      setPagination(
        data.pagination || { total: 0, page, limit: 20, totalPages: 1 }
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load notifications.'));
    } finally {
      setLoading(false);
    }
  }, [readFilter, page]);

  useEffect(() => {
    fetchPage();
  }, [fetchPage]);

  // Merge newly arrived real-time Socket notifications into page 1 cleanly without duplicates
  useEffect(() => {
    if (page !== 1 || readFilter === 'true' || liveNotifications.length === 0) {
      return;
    }

    setItems((prev) => {
      const merged = [...prev];
      const byId = new Map(merged.map((n) => [n._id, n]));
      let changed = false;

      for (const live of [...liveNotifications].reverse()) {
        if (!byId.has(live._id)) {
          merged.unshift(live);
          byId.set(live._id, live);
          changed = true;
        } else {
          const existing = byId.get(live._id);
          if (existing.isRead !== live.isRead) {
            const idx = merged.findIndex((item) => item._id === live._id);
            if (idx !== -1) {
              merged[idx] = { ...existing, isRead: live.isRead, readAt: live.readAt };
              changed = true;
            }
          }
        }
      }

      return changed ? merged.slice(0, 20) : prev;
    });
  }, [liveNotifications, page, readFilter]);

  async function handleMarkRead(id) {
    setMarkingId(id);
    try {
      await markAsRead(id);
      setItems((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
      if (readFilter === 'false') {
        await fetchPage();
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to mark notification as read.'));
    } finally {
      setMarkingId(null);
    }
  }

  async function handleMarkAll() {
    setMarkingAll(true);
    try {
      await markAllAsRead();
      toast.success('All notifications marked as read');
      await fetchPage();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to mark all as read.'));
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <MainLayout>
      <PageHeader
        eyebrow={`Notification Center · Socket: ${socketStatus}`}
        title="Notifications"
        description={`${unreadCount} unread notification${unreadCount === 1 ? '' : 's'} across requests, offers, reservations, orders, and messages.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={fetchPage}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Refresh</span>
            </Button>
            {unreadCount > 0 ? (
              <Button
                variant="accent"
                size="sm"
                loading={markingAll}
                onClick={handleMarkAll}
              >
                <CheckCheck className="h-4 w-4" aria-hidden="true" />
                <span>Mark All Read</span>
              </Button>
            ) : null}
          </div>
        }
      />

      <Card className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {[
              { value: '', label: 'All' },
              { value: 'false', label: `Unread (${unreadCount})` },
              { value: 'true', label: 'Read' },
            ].map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => {
                  setReadFilter(tab.value);
                  setPage(1);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  readFilter === tab.value
                    ? 'bg-navy-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="text-xs font-medium text-slate-500">
            {pagination.total} total notification{pagination.total === 1 ? '' : 's'}
          </span>
        </div>
      </Card>

      {loading ? (
        <LoadingSpinner fullHeight label="Loading notifications..." />
      ) : error ? (
        <ErrorState
          title="Could not load notifications"
          message={error}
          onRetry={fetchPage}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications in this view"
          description={
            readFilter === 'false'
              ? 'You have read all your notifications.'
              : 'Real-time updates for purchase requests, counteroffers, reservations, and messages will appear here.'
          }
          actionLabel={readFilter ? 'Show All Notifications' : undefined}
          onAction={readFilter ? () => setReadFilter('') : undefined}
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <NotificationItem
              key={item._id}
              notification={item}
              user={user}
              marking={markingId === item._id}
              onMarkRead={handleMarkRead}
            />
          ))}

          {pagination.totalPages > 1 ? (
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
              <p className="text-xs text-slate-600">
                Page <strong className="text-navy-900">{pagination.page}</strong> of{' '}
                <strong className="text-navy-900">{pagination.totalPages}</strong>
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Previous</span>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                >
                  <span>Next</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </MainLayout>
  );
}

