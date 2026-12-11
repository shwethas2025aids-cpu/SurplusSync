import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { AlertCircle, Info, ReceiptText, X } from 'lucide-react';
import { createTransaction } from '../../services/transactionService';
import { createTransactionSchema } from '../../validation/transactionSchemas';
import { extractErrorMessage } from '../../services/api';
import { formatCurrency } from '../../utils/formatters';
import FormInput from '../common/FormInput';
import Button from '../common/Button';

/**
 * Modal to create a fulfillment transaction from a Buyer Confirmed purchase request.
 */
export default function CreateTransactionModal({
  isOpen,
  purchaseRequest,
  onClose,
  onSuccess,
}) {
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(createTransactionSchema),
    defaultValues: {
      location: purchaseRequest?.inventory?.pickupLocation || '',
      instructions: '',
      scheduledDate: '',
      referenceCode: '',
    },
  });

  useEffect(() => {
    if (!isOpen || !purchaseRequest) return;
    setServerError('');
    reset({
      location: purchaseRequest.inventory?.pickupLocation || '',
      instructions: '',
      scheduledDate: '',
      referenceCode: '',
    });
  }, [isOpen, purchaseRequest, reset]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape' && !isSubmitting) onClose?.();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen || !purchaseRequest) return null;

  const inv = purchaseRequest.inventory || {};
  const unit = inv.unit || 'units';
  const qty = purchaseRequest.agreedQuantity || purchaseRequest.requestedQuantity;
  const price = purchaseRequest.agreedUnitPrice ?? purchaseRequest.proposedPrice;
  const total = qty * price;

  async function onSubmit(values) {
    setServerError('');
    try {
      const response = await createTransaction({
        purchaseRequestId: purchaseRequest._id,
        pickupDetails: values,
      });
      toast.success(response?.message || 'Transaction created successfully');
      onSuccess?.(response?.data?.transaction);
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to create transaction.');
      setServerError(msg);
      toast.error(msg);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-tx-modal-title"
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
            <h2 id="create-tx-modal-title" className="text-lg font-bold text-navy-900">
              Create Fulfillment Transaction
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Initialize order tracking from this Buyer Confirmed reservation.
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

        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
          <p className="text-sm font-semibold text-navy-900">{inv.productName}</p>
          <p className="mt-1 text-slate-600">
            Seller: <strong>{purchaseRequest.seller?.businessName || 'Seller'}</strong> ·{' '}
            Quantity:{' '}
            <strong>
              {qty} {unit}
            </strong>{' '}
            at <strong className="text-emerald-700">{formatCurrency(price)}/{unit}</strong>
          </p>
          <p className="mt-1 font-semibold text-navy-900">
            Agreed Total: {formatCurrency(total)}
          </p>
        </div>

        <div className="mt-3 flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" aria-hidden="true" />
          <span>
            SurplusSync tracks manual B2B pickup and delivery confirmation without simulating
            online card or bank payments.
          </span>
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
            label="Pickup / Delivery Location"
            placeholder="Gate 3 Loading Dock, Peenya Industrial Area"
            error={errors.location?.message}
            {...register('location')}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormInput
              label="Scheduled Pickup Date (Optional)"
              type="date"
              error={errors.scheduledDate?.message}
              {...register('scheduledDate')}
            />
            <FormInput
              label="Reference Code (Optional)"
              placeholder="PO-2026-041"
              error={errors.referenceCode?.message}
              {...register('referenceCode')}
            />
          </div>

          <FormInput
            label="Pickup Instructions (Optional)"
            as="textarea"
            placeholder="Contact dock supervisor 30 minutes prior to vehicle arrival..."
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
            <Button type="submit" variant="accent" size="sm" loading={isSubmitting}>
              <ReceiptText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isSubmitting ? 'Creating...' : 'Create Transaction'}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

