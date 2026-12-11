import { Bot, Building2, Clock, ShieldCheck, UserCheck } from 'lucide-react';
import { formatDateTime } from '../../utils/formatters';
import StatusBadge from '../common/StatusBadge';

/**
 * Chronological fulfillment history timeline from Transaction.statusHistory.
 */
export default function TransactionTimeline({ history = [] }) {
  if (!Array.isArray(history) || history.length === 0) {
    return (
      <p className="py-4 text-sm text-slate-500">
        No transaction status updates recorded yet.
      </p>
    );
  }

  return (
    <ol className="relative space-y-4 border-l-2 border-slate-200 pl-5">
      {history.map((entry, idx) => {
        const isSeller = entry.actorRole === 'seller';
        const isBuyer = entry.actorRole === 'buyer';
        const isAdmin = entry.actorRole === 'admin';
        const Icon = isSeller
          ? Building2
          : isBuyer
            ? UserCheck
            : isAdmin
              ? ShieldCheck
              : Bot;
        const badgeTone = isSeller
          ? 'bg-navy-900 text-white'
          : isBuyer
            ? 'bg-emerald-600 text-white'
            : 'bg-slate-600 text-white';

        const roleLabel = entry.actorRole
          ? entry.actorRole.charAt(0).toUpperCase() + entry.actorRole.slice(1)
          : 'System';

        return (
          <li key={`${entry.timestamp || idx}-${idx}`} className="relative">
            <span
              className={`absolute -left-[29px] top-1 flex h-5 w-5 items-center justify-center rounded-full ring-4 ring-white ${badgeTone}`}
            >
              <Icon className="h-3 w-3" aria-hidden="true" />
            </span>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={entry.status} />
                  <span className="rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">
                    {roleLabel}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {formatDateTime(entry.timestamp)}
                </span>
              </div>

              {entry.note ? (
                <p className="mt-2 rounded border border-slate-200 bg-white px-3 py-2 text-slate-700">
                  {entry.note}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

