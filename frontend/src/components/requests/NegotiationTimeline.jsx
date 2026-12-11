import { Bot, Building2, Clock, UserCheck } from 'lucide-react';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import StatusBadge from '../common/StatusBadge';

const ACTION_TITLES = {
  Created: 'Initial Buyer Request',
  Accepted: 'Seller Accepted & Reserved Stock',
  Rejected: 'Seller Rejected Request',
  'Counter Offered': 'Seller Counteroffer',
  'Counter Offer Accepted': 'Buyer Accepted Counteroffer',
  'Counter Offer Rejected': 'Buyer Rejected Counteroffer',
  'Buyer Confirmed': 'Buyer Confirmed Reservation',
  Cancelled: 'Buyer Cancelled Request',
  Expired: 'Reservation Expired (Stock Released)',
  Completed: 'Order Completed',
};

/**
 * Chronological display of backend negotiationHistory entries.
 * Distinguishes buyer, seller, and system actions using actual backend records only.
 */
export default function NegotiationTimeline({ history = [], unit = 'units' }) {
  if (!Array.isArray(history) || history.length === 0) {
    return (
      <p className="py-4 text-sm text-slate-500">
        No negotiation events recorded yet.
      </p>
    );
  }

  return (
    <ol className="relative space-y-4 border-l-2 border-slate-200 pl-5">
      {history.map((entry, idx) => {
        const isSeller = entry.actorRole === 'seller';
        const isBuyer = entry.actorRole === 'buyer';
        const RoleIcon = isSeller ? Building2 : isBuyer ? UserCheck : Bot;
        const badgeClass = isSeller
          ? 'bg-navy-900 text-white'
          : isBuyer
            ? 'bg-emerald-600 text-white'
            : 'bg-slate-600 text-white';

        const roleLabel = isSeller
          ? 'Seller'
          : isBuyer
            ? 'Buyer'
            : 'System';

        return (
          <li key={`${entry.timestamp || idx}-${idx}`} className="relative">
            <span
              className={`absolute -left-[29px] top-1 flex h-5 w-5 items-center justify-center rounded-full ring-4 ring-white ${badgeClass}`}
            >
              <RoleIcon className="h-3 w-3" aria-hidden="true" />
            </span>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-navy-900">
                    {ACTION_TITLES[entry.action] || entry.action}
                  </span>
                  <span className="rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">
                    {roleLabel}
                  </span>
                  <StatusBadge status={entry.status} />
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {formatDateTime(entry.timestamp)}
                </span>
              </div>

              {(entry.quantity !== undefined && entry.quantity !== null) ||
              (entry.pricePerUnit !== undefined && entry.pricePerUnit !== null) ? (
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-slate-700">
                  {entry.quantity !== undefined && entry.quantity !== null ? (
                    <span>
                      Quantity:{' '}
                      <strong>
                        {entry.quantity} {unit}
                      </strong>
                    </span>
                  ) : null}
                  {entry.pricePerUnit !== undefined && entry.pricePerUnit !== null ? (
                    <span>
                      Unit Price:{' '}
                      <strong className="text-emerald-700">
                        {formatCurrency(entry.pricePerUnit)}/{unit}
                      </strong>
                    </span>
                  ) : null}
                </div>
              ) : null}

              {entry.message ? (
                <p className="mt-2 rounded border border-slate-200 bg-white px-3 py-2 text-slate-700">
                  &ldquo;{entry.message}&rdquo;
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

