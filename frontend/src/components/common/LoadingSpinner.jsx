import { Loader2 } from 'lucide-react';

const SIZE_MAP = {
  sm: 'h-4 w-4',
  md: 'h-6 w-6',
  lg: 'h-8 w-8',
};

/**
 * Accessible loading indicator for pages, panels, and async operations.
 */
export default function LoadingSpinner({
  label = 'Loading...',
  size = 'md',
  fullHeight = false,
  className = '',
}) {
  const iconSize = SIZE_MAP[size] || SIZE_MAP.md;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center gap-2 text-slate-600 ${
        fullHeight ? 'min-h-[240px]' : 'py-6'
      } ${className}`}
    >
      <Loader2 className={`${iconSize} animate-spin text-emerald-600`} aria-hidden="true" />
      {label ? <span className="text-sm font-medium">{label}</span> : null}
    </div>
  );
}

