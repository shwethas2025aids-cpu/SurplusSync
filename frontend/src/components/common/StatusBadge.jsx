const STATUS_STYLES = {
  // Inventory & Requirement statuses
  Available: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  Open: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  'Partially Reserved': 'border-amber-200 bg-amber-50 text-amber-800',
  'Partially Fulfilled': 'border-amber-200 bg-amber-50 text-amber-800',
  Reserved: 'border-sky-200 bg-sky-50 text-sky-800',
  Fulfilled: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  Sold: 'border-slate-300 bg-slate-100 text-slate-700',
  Closed: 'border-slate-300 bg-slate-100 text-slate-700',
  Expired: 'border-rose-200 bg-rose-50 text-rose-700',
  Inactive: 'border-slate-300 bg-slate-100 text-slate-600',

  // Request & Transaction statuses
  Pending: 'border-amber-200 bg-amber-50 text-amber-800',
  Accepted: 'border-sky-200 bg-sky-50 text-sky-800',
  'Counter Offered': 'border-indigo-200 bg-indigo-50 text-indigo-800',
  'Buyer Confirmed': 'border-emerald-200 bg-emerald-50 text-emerald-800',
  Confirmed: 'border-sky-200 bg-sky-50 text-sky-800',
  Preparing: 'border-indigo-200 bg-indigo-50 text-indigo-800',
  'Ready for Pickup': 'border-teal-200 bg-teal-50 text-teal-800',
  Dispatched: 'border-blue-200 bg-blue-50 text-blue-800',
  Delivered: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  Completed: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  Rejected: 'border-rose-200 bg-rose-50 text-rose-700',
  Cancelled: 'border-rose-200 bg-rose-50 text-rose-700',

  // System statuses
  connected: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  loading: 'border-sky-200 bg-sky-50 text-sky-800',
  degraded: 'border-amber-200 bg-amber-50 text-amber-800',
  unavailable: 'border-rose-200 bg-rose-50 text-rose-700',
};

/**
 * Consistent pill badge for inventory, requirement, request, transaction, and system statuses.
 */
export default function StatusBadge({ status, className = '' }) {
  const styleClass =
    STATUS_STYLES[status] || 'border-slate-200 bg-slate-100 text-slate-700';

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styleClass} ${className}`}
    >
      {status}
    </span>
  );
}

