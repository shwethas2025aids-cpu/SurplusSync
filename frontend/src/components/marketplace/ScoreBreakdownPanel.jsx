import { CheckCircle2 } from 'lucide-react';

const FACTOR_LABELS = [
  { key: 'productSimilarity', label: 'Product & Description' },
  { key: 'category', label: 'Category Fit' },
  { key: 'quantity', label: 'Quantity Fit' },
  { key: 'price', label: 'Price Fit' },
  { key: 'location', label: 'Location Fit' },
  { key: 'condition', label: 'Condition' },
  { key: 'expiry', label: 'Expiry Buffer' },
];

/**
 * Displays backend-calculated rule-based score factors and explanations verbatim.
 * Never fabricates or computes scores on the client.
 */
export default function ScoreBreakdownPanel({
  scoreBreakdown = {},
  weights = {},
  explanation = [],
}) {
  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/80 p-3.5">
      <p className="text-xs font-semibold uppercase tracking-wider text-navy-900">
        Rule-Based Score Breakdown (0–100 Points)
      </p>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
        {FACTOR_LABELS.map(({ key, label }) => {
          const earned = scoreBreakdown?.[key] ?? 0;
          const max = weights?.[key] ?? 0;
          const pct = max > 0 ? Math.min(100, Math.round((earned / max) * 100)) : 0;

          return (
            <div
              key={key}
              className="rounded-md border border-slate-200 bg-white p-2 text-xs"
            >
              <p className="truncate font-medium text-slate-600" title={label}>
                {label}
              </p>
              <p className="mt-1 font-bold text-navy-900">
                {earned}
                <span className="font-normal text-slate-400">/{max}</span>
              </p>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-600"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {Array.isArray(explanation) && explanation.length > 0 ? (
        <ul className="space-y-1 pt-1 text-xs text-slate-700">
          {explanation.map((line, idx) => (
            <li key={idx} className="flex items-start gap-1.5">
              <CheckCircle2
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

