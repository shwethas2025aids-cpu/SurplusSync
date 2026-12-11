import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  MessageSquare,
  PackageCheck,
  ReceiptText,
  Send,
} from 'lucide-react';
import { formatDateTime } from '../../utils/formatters';
import { resolveRelatedEntityLink } from '../../utils/entityLinks';

function getTypeIcon(type) {
  if (type === 'NEW_MESSAGE') return MessageSquare;
  if (type === 'INVENTORY_ALERT' || type === 'RESERVATION_EXPIRED') return AlertTriangle;
  if (type === 'TRANSACTION_UPDATE') return ReceiptText;
  if (type?.startsWith('REQUEST_') || type?.startsWith('COUNTER_OFFER_')) return Send;
  if (type?.startsWith('RESERVATION_') || type === 'STOCK_AVAILABLE') return PackageCheck;
  return Bell;
}

/**
 * Reusable notification card displaying read/unread state, timestamp,
 * related resource navigation link, and Mark as Read button.
 */
export default function NotificationItem({
  notification,
  user,
  marking = false,
  onMarkRead,
  compact = false,
  onNavigate,
}) {
  const Icon = getTypeIcon(notification.type);
  const link = resolveRelatedEntityLink(notification.relatedEntity, user);

  return (
    <div
      className={`rounded-lg border p-3.5 transition-colors ${
        notification.isRead
          ? 'border-slate-200 bg-white'
          : 'border-emerald-200 bg-emerald-50/40'
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
            notification.isRead
              ? 'bg-slate-100 text-slate-600'
              : 'bg-emerald-100 text-emerald-700'
          }`}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
              <span>{notification.title}</span>
              {!notification.isRead ? (
                <span
                  aria-label="Unread notification"
                  className="inline-block h-2 w-2 rounded-full bg-emerald-600"
                />
              ) : null}
            </p>
            <span className="text-[11px] text-slate-400">
              {formatDateTime(notification.createdAt)}
            </span>
          </div>

          <p className={`mt-1 text-xs text-slate-600 ${compact ? 'line-clamp-2' : ''}`}>
            {notification.message}
          </p>

          <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs">
            {link ? (
              <Link
                to={link}
                onClick={onNavigate}
                className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
              >
                <span>Open Details</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            ) : null}

            {!notification.isRead && onMarkRead ? (
              <button
                type="button"
                disabled={marking}
                onClick={() => onMarkRead(notification._id)}
                className="inline-flex items-center gap-1 font-semibold text-navy-900 hover:underline disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mark as Read</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

