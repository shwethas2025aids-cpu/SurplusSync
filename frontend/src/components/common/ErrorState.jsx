import { AlertCircle, RefreshCw } from 'lucide-react';
import Button from './Button';

/**
 * Reusable error-state banner/card with an optional retry handler.
 */
export default function ErrorState({
  title = 'Unable to load data',
  message = 'An unexpected error occurred while contacting the server.',
  onRetry,
  retrying = false,
  className = '',
}) {
  return (
    <div
      role="alert"
      className={`flex flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-6 py-8 text-center ${className}`}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-rose-100 text-rose-700">
        <AlertCircle className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-rose-900">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-rose-700">{message}</p>
      {onRetry ? (
        <Button
          variant="secondary"
          size="sm"
          loading={retrying}
          onClick={onRetry}
          className="mt-4 border-rose-300 text-rose-800 hover:bg-rose-100"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </Button>
      ) : null}
    </div>
  );
}

