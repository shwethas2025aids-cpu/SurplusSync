import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Bell, CheckCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { extractErrorMessage } from '../../services/api';
import NotificationItem from './NotificationItem';

/**
 * Navbar bell dropdown showing live unread badge, Socket.IO status dot,
 * recent notifications, and quick links to /notifications.
 */
export default function NotificationDropdown() {
  const { user } = useAuth();
  const {
    notifications,
    unreadCount,
    loading,
    socketStatus,
    markAsRead,
    markAllAsRead,
  } = useNotifications();

  const [open, setOpen] = useState(false);
  const [markingId, setMarkingId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  async function handleMarkOne(id) {
    setMarkingId(id);
    try {
      await markAsRead(id);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to mark notification as read.'));
    } finally {
      setMarkingId(null);
    }
  }

  async function handleMarkAll() {
    setMarkingAll(true);
    try {
      await markAllAsRead();
      toast.success('All notifications marked as read');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to mark all as read.'));
    } finally {
      setMarkingAll(false);
    }
  }

  const badgeText = unreadCount > 99 ? '99+' : String(unreadCount);
  const socketTone =
    socketStatus === 'connected'
      ? 'bg-emerald-500'
      : socketStatus === 'reconnecting' || socketStatus === 'connecting'
        ? 'bg-amber-400'
        : 'bg-slate-400';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span className="absolute -right-1.5 -top-1.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold text-white shadow-xs">
            {badgeText}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-80 rounded-xl border border-slate-200 bg-white shadow-xl sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div className="flex items-center gap-2">
              <p className="text-sm font-bold text-navy-900">Notifications</p>
              <span
                className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                title={`Real-time socket: ${socketStatus}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${socketTone}`} />
                {socketStatus === 'connected' ? 'Live' : socketStatus}
              </span>
            </div>

            {unreadCount > 0 ? (
              <button
                type="button"
                disabled={markingAll}
                onClick={handleMarkAll}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline disabled:opacity-50"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mark all read</span>
              </button>
            ) : null}
          </div>

          <div className="max-h-96 space-y-2 overflow-y-auto p-3">
            {loading && notifications.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                Loading notifications...
              </p>
            ) : notifications.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                You are all caught up — no notifications yet.
              </p>
            ) : (
              notifications.slice(0, 6).map((item) => (
                <NotificationItem
                  key={item._id}
                  notification={item}
                  user={user}
                  compact
                  marking={markingId === item._id}
                  onMarkRead={handleMarkOne}
                  onNavigate={() => setOpen(false)}
                />
              ))
            )}
          </div>

          <div className="border-t border-slate-100 px-4 py-2.5 text-center">
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-navy-900 hover:underline"
            >
              View All Notifications
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}

