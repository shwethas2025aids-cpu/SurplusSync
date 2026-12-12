import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Wrench,
  XCircle,
} from 'lucide-react';
import { checkApiHealth, extractErrorMessage } from '../../services/api';
import Button from './Button';

const BANNER_CONFIG = {
  loading: {
    container: 'border-sky-200 bg-sky-50 text-sky-900',
    badge: 'bg-sky-100 text-sky-800',
    label: 'Checking',
    Icon: Loader2,
    spin: true,
  },
  connected: {
    container: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    badge: 'bg-emerald-100 text-emerald-800',
    label: 'Connected',
    Icon: CheckCircle2,
    spin: false,
  },
  degraded: {
    container: 'border-amber-200 bg-amber-50 text-amber-900',
    badge: 'bg-amber-100 text-amber-800',
    label: 'Degraded',
    Icon: AlertTriangle,
    spin: false,
  },
  unavailable: {
    container: 'border-rose-200 bg-rose-50 text-rose-900',
    badge: 'bg-rose-100 text-rose-800',
    label: 'API Unavailable',
    Icon: XCircle,
    spin: false,
  },
};

// Module-level cache & in-flight deduplication prevent blinking / redundant GET /api/health
// across route transitions (where MainLayout remounts) or StrictMode double-mounts.
let cachedBannerState = null;
let inFlightHealthPromise = null;

export function resetSystemBannerCache() {
  cachedBannerState = null;
  inFlightHealthPromise = null;
}

/**
 * Dynamic SystemBanner component that verifies live backend connectivity via GET /api/health.
 * Displays real states: loading, connected, degraded (DB down), unavailable, or maintenance notice.
 */
export default function SystemBanner({
  maintenanceNotice = import.meta.env.VITE_MAINTENANCE_NOTICE || '',
  onStatusChange,
}) {
  const [status, setStatus] = useState(() => cachedBannerState?.status || 'loading');
  const [message, setMessage] = useState(
    () => cachedBannerState?.message || 'Verifying connection to SurplusSync backend...'
  );
  const [healthData, setHealthData] = useState(() => cachedBannerState?.healthData || null);

  // Store callback in a ref so parent inline handlers never re-trigger useEffect loops
  const onStatusChangeRef = useRef(onStatusChange);
  useEffect(() => {
    onStatusChangeRef.current = onStatusChange;
  }, [onStatusChange]);

  const notifyParent = useCallback((next) => {
    onStatusChangeRef.current?.(next);
  }, []);

  const verifyConnection = useCallback(
    async ({ forceRefresh = false } = {}) => {
      if (!forceRefresh && cachedBannerState) {
        setStatus(cachedBannerState.status);
        setMessage(cachedBannerState.message);
        setHealthData(cachedBannerState.healthData);
        notifyParent({
          status: cachedBannerState.status,
          health: cachedBannerState.healthData,
          error: cachedBannerState.error,
        });
        return;
      }

      setStatus('loading');
      setMessage('Verifying connection to SurplusSync backend...');
      notifyParent({ status: 'loading', health: null });

      if (!inFlightHealthPromise || forceRefresh) {
        inFlightHealthPromise = checkApiHealth().finally(() => {
          inFlightHealthPromise = null;
        });
      }

      try {
        const payload = await inFlightHealthPromise;
        const isDbConnected =
          Boolean(payload?.success) && payload?.data?.database === 'connected';

        if (isDbConnected) {
          const nextState = {
            status: 'connected',
            message: payload.message || 'Backend connected and MongoDB database online.',
            healthData: payload.data,
          };
          cachedBannerState = nextState;
          setStatus(nextState.status);
          setMessage(nextState.message);
          setHealthData(nextState.healthData);
          notifyParent({ status: 'connected', health: payload.data });
        } else {
          const nextState = {
            status: 'degraded',
            message:
              payload?.message || 'Backend API responded, but database is not connected.',
            healthData: payload?.data || null,
          };
          cachedBannerState = nextState;
          setStatus(nextState.status);
          setMessage(nextState.message);
          setHealthData(nextState.healthData);
          notifyParent({ status: 'degraded', health: payload?.data || null });
        }
      } catch (error) {
        const reason = extractErrorMessage(error, 'SurplusSync backend API is unavailable.');
        const nextState = {
          status: 'unavailable',
          message: `API Unavailable: ${reason}`,
          healthData: null,
          error: reason,
        };
        cachedBannerState = null; // Allow retry on next mount/navigation when genuinely down
        setStatus(nextState.status);
        setMessage(nextState.message);
        setHealthData(null);
        notifyParent({ status: 'unavailable', health: null, error: reason });
      }
    },
    [notifyParent]
  );

  useEffect(() => {
    verifyConnection({ forceRefresh: false });
  }, [verifyConnection]);

  const config = BANNER_CONFIG[status] || BANNER_CONFIG.loading;
  const StatusIcon = config.Icon;

  return (
    <div role="status" aria-live="polite" className="space-y-2">
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${config.container}`}
      >
        <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
          <StatusIcon
            className={`mt-0.5 h-4 w-4 shrink-0 sm:mt-0 ${config.spin ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span
              className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-bold uppercase tracking-wide ${config.badge}`}
            >
              {config.label}
            </span>
            <span className="font-medium">{message}</span>
            {healthData?.environment ? (
              <span className="text-xs opacity-80">
                (env: {healthData.environment} | db: {healthData.database})
              </span>
            ) : null}
          </div>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => verifyConnection({ forceRefresh: true })}
          disabled={status === 'loading'}
          className="shrink-0"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${status === 'loading' ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {status === 'loading' ? 'Checking...' : 'Recheck Connection'}
        </Button>
      </div>

      {maintenanceNotice ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-300 bg-slate-100 px-4 py-2.5 text-xs font-medium text-slate-800">
          <Wrench className="h-4 w-4 shrink-0 text-slate-600" aria-hidden="true" />
          <span>
            <strong className="mr-1.5 uppercase tracking-wide">Maintenance Notice:</strong>
            {maintenanceNotice}
          </span>
        </div>
      ) : null}
    </div>
  );
}
