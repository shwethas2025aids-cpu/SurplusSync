import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, X } from 'lucide-react';
import { actionMessageSchema } from '../../validation/requestSchemas';
import FormInput from '../common/FormInput';
import Button from '../common/Button';

/**
 * Confirmation modal with an optional note/reason field for request actions
 * (Accept, Reject, Accept Counteroffer, Reject Counteroffer, Confirm, Cancel).
 */
export default function ActionNoteModal({
  isOpen,
  title,
  description,
  confirmLabel = 'Confirm',
  confirmVariant = 'primary',
  messageLabel = 'Optional Note / Reason',
  messagePlaceholder = 'Add an optional message for the other party...',
  loading = false,
  onConfirm,
  onCancel,
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(actionMessageSchema),
    defaultValues: { message: '' },
  });

  useEffect(() => {
    if (isOpen) {
      reset({ message: '' });
    }
  }, [isOpen, reset]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape' && !loading) onCancel?.();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, loading, onCancel]);

  if (!isOpen) return null;

  function submitForm(values) {
    onConfirm?.(values.message || '');
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="action-note-modal-title"
      onClick={() => {
        if (!loading) onCancel?.();
      }}
    >
      <div
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                confirmVariant === 'danger'
                  ? 'bg-rose-100 text-rose-700'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h3 id="action-note-modal-title" className="text-base font-bold text-navy-900">
                {title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{description}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit(submitForm)} className="mt-4 space-y-4">
          <FormInput
            label={messageLabel}
            as="textarea"
            placeholder={messagePlaceholder}
            error={errors.message?.message}
            {...register('message')}
          />

          <div className="flex flex-wrap justify-end gap-2.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={loading}
              onClick={onCancel}
            >
              Cancel
            </Button>
            <Button type="submit" variant={confirmVariant} size="sm" loading={loading}>
              {confirmLabel}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

