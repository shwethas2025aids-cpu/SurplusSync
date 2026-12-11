import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { AlertCircle, Truck, X } from 'lucide-react';
import { updateTransactionStatus } from '../../services/transactionService';
import {
  SELLER_TRANSITIONS,
  updateFulfillmentStatusSchema,
} from '../../validation/transactionSchemas';
import { extractErrorMessage } from '../../services/api';
import { toDateInputValue } from '../../utils/formatters';
import FormInput from '../common/FormInput';
import Button from '../common/Button';

/**
 * Seller modal strictly constrained to valid SELLER_TRANSITIONS[transaction.status].
 */
export default function UpdateFulfillmentModal({
  isOpen,
  transaction,
  onClose,
  onSuccess,
}) {
  const [serverError, setServerError] = useState('');
  const allowedNextStatuses = transaction
    ? SELLER_TRANSITIONS[transaction.status] || []
    : [];

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(updateFulfillmentStatusSchema),
    defaultValues: {
      status: allowedNextStatuses[0] || 'Preparing',
      note: '',
      location: transaction?.pickupDetails?.location || '',
      instructions: transaction?.pickupDetails?.instructions || '',
      scheduledDate: toDateInputValue(transaction?.pickupDetails?.scheduledDate),
      referenceCode: transaction?.pickupDetails?.referenceCode || '',
    },
  });

  useEffect(() => {
    if (!isOpen || !transaction) return;
    const validNext = SELLER_TRANSITIONS[transaction.status] || [];
    setServerError('');
    reset({
      status: validNext[0] || 'Preparing',
      note: '',
      location: transaction.pickupDetails?.location || '',
      instructions: transaction.pickupDetails?.instructions || '',
      scheduledDate: toDateInputValue(transaction.pickupDetails?.scheduledDate),
      referenceCode: transaction.pickupDetails?.referenceCode || '',
    });
  }, [isOpen, transaction, reset]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape' && !isSubmitting) onClose?.();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen || !transaction || allowedNextStatuses.length === 0) return null;

  async function onSubmit(values) {
    setServerError('');
    try {
      const response = await updateTransactionStatus(transaction._id, {
        status: values.status,
        note: values.note,
        pickupDetails: {
          location: values.location,
          instructions: values.instructions,
          scheduledDate: values.scheduledDate,
          referenceCode: values.referenceCode,
        },
      });
      toast.success(
        response?.message || `Fulfillment updated to ${values.status}`
      );
      onSuccess?.(response?.data?.transaction);
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to update fulfillment status.');
      setServerError(msg);
      toast.error(msg);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-fulfillment-title"
      onClick={() => {
        if (!isSubmitting) onClose?.();
      }}
    >
      <div
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 id="update-fulfillment-title" className="text-lg font-bold text-navy-900">
              Update Fulfillment Status
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Current status: <strong>{transaction.status}</strong> ·{' '}
              {transaction.inventory?.productName}
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {serverError ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{serverError}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-4 space-y-4">
          <FormInput
            label="Next Fulfillment Status"
            as="select"
            error={errors.status?.message}
            required
            {...register('status')}
          >
            {allowedNextStatuses.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </FormInput>

          <FormInput
            label="Status Update Note (Optional)"
            as="textarea"
            placeholder="Packed on pallets and staged at dock 2..."
            error={errors.note?.message}
            {...register('note')}
          />

          <FormInput
            label="Pickup Location"
            placeholder="Warehouse address / loading dock"
            error={errors.location?.message}
            {...register('location')}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormInput
              label="Scheduled Pickup Date"
              type="date"
              error={errors.scheduledDate?.message}
              {...register('scheduledDate')}
            />
            <FormInput
              label="Reference / Dispatch Code"
              placeholder="LR-8821"
              error={errors.referenceCode?.message}
              {...register('referenceCode')}
            />
          </div>

          <FormInput
            label="Pickup Instructions"
            placeholder="Call dispatch desk before pickup..."
            error={errors.instructions?.message}
            {...register('instructions')}
          />

          <div className="flex flex-wrap justify-end gap-2.5 border-t border-slate-100 pt-4">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={isSubmitting}>
              <Truck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isSubmitting ? 'Updating...' : 'Save Fulfillment Update'}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

