import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { AlertCircle, Repeat, X } from 'lucide-react';
import { counterofferPurchaseRequest } from '../../services/requestService';
import { counterofferSchema } from '../../validation/requestSchemas';
import { extractErrorMessage, extractFieldErrors } from '../../services/api';
import { formatCurrency } from '../../utils/formatters';
import FormInput from '../common/FormInput';
import Button from '../common/Button';

/**
 * Seller counteroffer modal allowing revised unit price and/or quantity.
 * Counteroffers never reserve stock until the buyer accepts.
 */
export default function CounterofferModal({
  isOpen,
  request,
  onClose,
  onSuccess,
}) {
  const [serverError, setServerError] = useState('');

  const listing = request?.inventory;
  const unreserved = listing
    ? Math.max(0, (listing.availableQuantity || 0) - (listing.reservedQuantity || 0))
    : null;

  const {
    register,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(counterofferSchema),
    defaultValues: {
      counterOfferPrice: request?.counterOfferPrice ?? request?.proposedPrice ?? '',
      counterOfferQuantity:
        request?.counterOfferQuantity ?? request?.requestedQuantity ?? '',
      message: '',
    },
  });

  useEffect(() => {
    if (!isOpen || !request) return;
    setServerError('');
    reset({
      counterOfferPrice: request.counterOfferPrice ?? request.proposedPrice ?? '',
      counterOfferQuantity:
        request.counterOfferQuantity ?? request.requestedQuantity ?? '',
      message: '',
    });
  }, [isOpen, request, reset]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape' && !isSubmitting) onClose?.();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen || !request) return null;

  const watchedPrice = Number(watch('counterOfferPrice'));
  const watchedQty = Number(
    watch('counterOfferQuantity') || request.requestedQuantity
  );
  const totalAmount =
    Number.isFinite(watchedPrice) &&
    watchedPrice > 0 &&
    Number.isFinite(watchedQty) &&
    watchedQty > 0
      ? watchedPrice * watchedQty
      : 0;

  async function onSubmit(values) {
    setServerError('');

    if (
      unreserved !== null &&
      values.counterOfferQuantity &&
      Number(values.counterOfferQuantity) > unreserved
    ) {
      setError('counterOfferQuantity', {
        type: 'manual',
        message: `Counteroffer quantity exceeds unreserved stock (${unreserved}).`,
      });
      return;
    }

    try {
      const response = await counterofferPurchaseRequest(request._id, values);
      toast.success(response?.message || 'Counteroffer submitted');
      onSuccess?.(response?.data?.request);
    } catch (error) {
      const msg = extractErrorMessage(error, 'Failed to submit counteroffer.');
      const fieldErrors = extractFieldErrors(error);
      for (const [field, message] of Object.entries(fieldErrors)) {
        setError(field, { type: 'server', message });
      }
      setServerError(msg);
      toast.error(msg);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="counteroffer-modal-title"
      onClick={() => {
        if (!isSubmitting) onClose?.();
      }}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 id="counteroffer-modal-title" className="text-lg font-bold text-navy-900">
              Submit Counteroffer
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Propose an updated unit price or quantity to{' '}
              <strong>{request.buyer?.businessName || 'the buyer'}</strong>.
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close counteroffer modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
          <p className="font-semibold text-navy-900">{listing?.productName}</p>
          <p className="mt-1">
            Buyer requested <strong>{request.requestedQuantity} {listing?.unit}</strong> at{' '}
            <strong>{formatCurrency(request.proposedPrice)}</strong>/{listing?.unit}
            {unreserved !== null ? ` · Unreserved stock: ${unreserved} ${listing?.unit}` : ''}
          </p>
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormInput
              label={`Counteroffer Unit Price`}
              type="number"
              step="any"
              min="0.01"
              error={errors.counterOfferPrice?.message}
              required
              {...register('counterOfferPrice')}
            />
            <FormInput
              label={`Quantity (${listing?.unit || 'units'})`}
              type="number"
              step="any"
              min="1"
              max={unreserved !== null ? unreserved : undefined}
              error={errors.counterOfferQuantity?.message}
              hint="Defaults to buyer requested quantity"
              {...register('counterOfferQuantity')}
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            Counteroffer Total:{' '}
            <strong className="text-sm text-navy-900">
              {formatCurrency(totalAmount)}
            </strong>{' '}
            <span className="text-slate-500">(does not reserve stock until accepted)</span>
          </div>

          <FormInput
            label="Explanation / Note to Buyer (Optional)"
            as="textarea"
            placeholder="Explain bulk pricing, pickup schedule, or minimum quantity terms..."
            error={errors.message?.message}
            {...register('message')}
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
              <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isSubmitting ? 'Sending...' : 'Send Counteroffer'}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

