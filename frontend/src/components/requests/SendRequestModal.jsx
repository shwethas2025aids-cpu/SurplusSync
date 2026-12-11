import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { AlertCircle, Info, Send, X } from 'lucide-react';
import { createPurchaseRequest } from '../../services/requestService';
import { getMyRequirements } from '../../services/requirementService';
import { createPurchaseRequestSchema } from '../../validation/requestSchemas';
import { extractErrorMessage, extractFieldErrors } from '../../services/api';
import { formatCurrency } from '../../utils/formatters';
import FormInput from '../common/FormInput';
import Button from '../common/Button';

/**
 * Reusable modal allowing buyers to send a purchase request to a seller.
 * Sending a request never reserves stock on the backend.
 */
export default function SendRequestModal({
  isOpen,
  inventory,
  seller,
  lockedRequirement = null,
  defaultQuantity,
  defaultPrice,
  onClose,
  onSuccess,
}) {
  const [requirements, setRequirements] = useState([]);
  const [loadingReqs, setLoadingReqs] = useState(false);
  const [serverError, setServerError] = useState('');

  const unreservedStock = inventory
    ? Math.max(0, (inventory.availableQuantity || 0) - (inventory.reservedQuantity || 0))
    : 0;

  const {
    register,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(createPurchaseRequestSchema),
    defaultValues: {
      requirementId: lockedRequirement?._id || '',
      requestedQuantity: defaultQuantity ?? Math.min(unreservedStock || 1, 1),
      proposedPrice: defaultPrice ?? inventory?.sellingPrice ?? '',
      message: '',
    },
  });

  // Reset form defaults when modal opens for a specific listing
  useEffect(() => {
    if (!isOpen) return;
    setServerError('');
    reset({
      requirementId: lockedRequirement?._id || '',
      requestedQuantity: defaultQuantity ?? Math.min(unreservedStock || 1, 1),
      proposedPrice: defaultPrice ?? inventory?.sellingPrice ?? '',
      message: '',
    });
  }, [isOpen, lockedRequirement, defaultQuantity, defaultPrice, inventory, unreservedStock, reset]);

  // Fetch buyer's active requirements only when requirement is not already locked (e.g. InventoryDetails)
  useEffect(() => {
    if (!isOpen || lockedRequirement) return;
    let active = true;

    async function loadRequirements() {
      setLoadingReqs(true);
      try {
        const response = await getMyRequirements({ limit: 50, page: 1 });
        const all = response?.data?.items || [];
        if (active) {
          setRequirements(
            all.filter((r) => ['Open', 'Partially Fulfilled'].includes(r.status))
          );
        }
      } catch {
        if (active) setRequirements([]);
      } finally {
        if (active) setLoadingReqs(false);
      }
    }

    loadRequirements();
    return () => {
      active = false;
    };
  }, [isOpen, lockedRequirement]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape' && !isSubmitting) onClose?.();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen || !inventory) return null;

  const watchedQty = Number(watch('requestedQuantity'));
  const watchedPrice = Number(watch('proposedPrice'));
  const estimatedTotal =
    Number.isFinite(watchedQty) &&
    watchedQty > 0 &&
    Number.isFinite(watchedPrice) &&
    watchedPrice > 0
      ? watchedQty * watchedPrice
      : 0;

  async function onSubmit(values) {
    setServerError('');

    if (unreservedStock > 0 && Number(values.requestedQuantity) > unreservedStock) {
      setError('requestedQuantity', {
        type: 'manual',
        message: `Requested quantity cannot exceed currently unreserved stock (${unreservedStock} ${inventory.unit}).`,
      });
      return;
    }

    try {
      const response = await createPurchaseRequest({
        inventoryId: inventory._id,
        requirementId: lockedRequirement?._id || values.requirementId || null,
        requestedQuantity: values.requestedQuantity,
        proposedPrice: values.proposedPrice,
        message: values.message,
      });

      toast.success(response?.message || 'Purchase request sent successfully');
      onSuccess?.(response?.data?.request);
    } catch (error) {
      const message = extractErrorMessage(
        error,
        'Failed to send purchase request.'
      );
      const fieldErrors = extractFieldErrors(error);
      for (const [field, msg] of Object.entries(fieldErrors)) {
        setError(field, { type: 'server', message: msg });
      }
      setServerError(message);
      toast.error(message);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="send-request-title"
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
            <h2 id="send-request-title" className="text-lg font-bold text-navy-900">
              Send Purchase Request
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Review seller &amp; stock details before submitting your offer.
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

        {/* Listing & Seller Summary */}
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
          <p className="text-sm font-semibold text-navy-900">{inventory.productName}</p>
          <p className="mt-1 text-slate-600">
            Seller: <strong>{seller?.businessName || 'Verified Seller'}</strong> ·{' '}
            Pickup: {inventory.pickupLocation}
          </p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-slate-700">
            <span>
              Listed Price:{' '}
              <strong className="text-emerald-700">
                {formatCurrency(inventory.sellingPrice)}/{inventory.unit}
              </strong>
            </span>
            <span>
              Free Unreserved Stock:{' '}
              <strong>
                {unreservedStock} {inventory.unit}
              </strong>
            </span>
          </div>
        </div>

        <div className="mt-3 flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" aria-hidden="true" />
          <span>
            Sending a request does not reserve stock. You can submit independent requests
            to multiple sellers simultaneously.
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
          {lockedRequirement ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs">
              <span className="font-medium text-emerald-800">Linked Requirement: </span>
              <strong className="text-navy-900">{lockedRequirement.productName}</strong>{' '}
              ({lockedRequirement.remainingQuantity ?? lockedRequirement.requiredQuantity}{' '}
              {lockedRequirement.unit} remaining)
            </div>
          ) : (
            <FormInput
              label="Link to Buyer Requirement (Optional)"
              as="select"
              error={errors.requirementId?.message}
              hint={
                loadingReqs
                  ? 'Loading your active requirements...'
                  : 'Linking allows comparing multiple seller offers for one requirement.'
              }
              {...register('requirementId')}
            >
              <option value="">Direct Purchase Inquiry (No Requirement Linked)</option>
              {requirements.map((reqItem) => (
                <option key={reqItem._id} value={reqItem._id}>
                  {reqItem.productName} ({reqItem.remainingQuantity} {reqItem.unit} left)
                </option>
              ))}
            </FormInput>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormInput
              label={`Requested Quantity (${inventory.unit})`}
              type="number"
              step="any"
              min="1"
              max={unreservedStock || undefined}
              error={errors.requestedQuantity?.message}
              required
              {...register('requestedQuantity')}
            />
            <FormInput
              label={`Proposed Unit Price (per ${inventory.unit})`}
              type="number"
              step="any"
              min="0.01"
              error={errors.proposedPrice?.message}
              required
              {...register('proposedPrice')}
            />
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            Estimated Total Offer:{' '}
            <strong className="text-sm text-navy-900">
              {formatCurrency(estimatedTotal)}
            </strong>
          </div>

          <FormInput
            label="Message to Seller (Optional)"
            as="textarea"
            placeholder="Share pickup timeline, packaging notes, or pricing context..."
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
            <Button type="submit" variant="accent" size="sm" loading={isSubmitting}>
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isSubmitting ? 'Sending...' : 'Send Purchase Request'}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

