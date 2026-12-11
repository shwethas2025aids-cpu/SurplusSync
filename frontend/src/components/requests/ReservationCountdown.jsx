import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock, Lock, RefreshCw, XCircle } from 'lucide-react';
import { formatDateTime } from '../../utils/formatters';
import Button from '../common/Button';

function formatCountdown(secondsTotal) {
  const safe = Math.max(0, Math.floor(secondsTotal));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;

  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

/**
 * Displays backend reservation & expiry countdown without computing stock mutations locally.
 */
export default function ReservationCountdown({
  status,
  reservationExpiresAt,
  reservedStockQuantity = 0,
  unit = 'units',
  confirmedAt,
  expiredAt,
  refreshing = false,
  onRefreshStatus,
}) {
  const [secondsLeft, setSecondsLeft] = useState(0);
  const autoCheckedExpiryRef = useRef(false);

  useEffect(() => {
    autoCheckedExpiryRef.current = false;

    if (status !== 'Accepted' || !reservationExpiresAt) {
      setSecondsLeft(0);
      return undefined;
    }

    const expiryMs = new Date(reservationExpiresAt).getTime();
    if (Number.isNaN(expiryMs)) {
      setSecondsLeft(0);
      return undefined;
    }

    const tick = () => {
      const diffSec = Math.max(0, Math.ceil((expiryMs - Date.now()) / 1000));
      setSecondsLeft(diffSec);

      if (diffSec === 0 && !autoCheckedExpiryRef.current) {
        autoCheckedExpiryRef.current = true;
        onRefreshStatus?.();
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [status, reservationExpiresAt, onRefreshStatus]);

  if (status === 'Buyer Confirmed') {
    return (
      <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold">Reservation Confirmed</p>
            <p className="mt-1 text-emerald-800">
              {reservedStockQuantity} {unit} reserved and locked for transaction fulfillment
              {confirmedAt ? ` on ${formatDateTime(confirmedAt)}` : ''}.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (status === 'Expired') {
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
        <div className="flex items-start gap-2.5">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold">Reservation Expired</p>
            <p className="mt-1 text-rose-800">
              The confirmation deadline passed
              {expiredAt ? ` (${formatDateTime(expiredAt)})` : ''}. Reserved stock has been
              released back to the seller&apos;s listing.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (status === 'Accepted' && reservationExpiresAt) {
    return (
      <div className="rounded-lg border border-sky-200 bg-sky-50 p-4 text-xs text-sky-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold">
                Stock Reserved ({reservedStockQuantity} {unit}) — Confirmation Required
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-sky-800">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {secondsLeft > 0 ? (
                    <>
                      Time remaining: <strong>{formatCountdown(secondsLeft)}</strong> (expires{' '}
                      {formatDateTime(reservationExpiresAt)})
                    </>
                  ) : (
                    'Reservation deadline reached — syncing live server status...'
                  )}
                </span>
              </p>
            </div>
          </div>

          {onRefreshStatus ? (
            <Button
              variant="secondary"
              size="sm"
              loading={refreshing}
              onClick={onRefreshStatus}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sync Status</span>
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
      No stock is currently reserved for this request (status: <strong>{status}</strong>).
    </div>
  );
}

