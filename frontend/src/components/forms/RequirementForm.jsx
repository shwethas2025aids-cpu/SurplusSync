import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { AlertCircle, Check, Sparkles, X } from 'lucide-react';
import {
  COMMON_INVENTORY_UNITS,
  INVENTORY_CONDITIONS,
} from '../../validation/inventorySchemas';
import {
  createRequirementSchema,
  editRequirementSchema,
} from '../../validation/requirementSchemas';
import { summarizeRequirementInputSchema } from '../../validation/aiSchemas';
import { normalizeAIError, summarizeRequirement } from '../../services/aiService';
import { toDateInputValue } from '../../utils/formatters';
import FormInput from '../common/FormInput';
import Button from '../common/Button';
import Card from '../common/Card';

/**
 * Shared create/edit Buyer Requirement form backed by React Hook Form + Zod.
 */
export default function RequirementForm({
  mode = 'create',
  initialRequirement = null,
  defaultLocation = '',
  serverError = '',
  serverFieldErrors = {},
  submitting = false,
  onSubmitRequirement,
  onCancel,
}) {
  const isEdit = mode === 'edit';
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiSummary, setAiSummary] = useState(null);
  const aiBusyRef = useRef(false);

  const canToggleStatus =
    isEdit &&
    initialRequirement &&
    ['Open', 'Closed'].includes(initialRequirement.status);

  const schema = isEdit ? editRequirementSchema : createRequirementSchema;

  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    setError,
    watch,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      productName: initialRequirement?.productName || '',
      category: initialRequirement?.category || '',
      description: initialRequirement?.description || '',
      requiredQuantity: initialRequirement?.requiredQuantity ?? '',
      unit: initialRequirement?.unit || 'units',
      targetPrice: initialRequirement?.targetPrice ?? '',
      maximumBudget: initialRequirement?.maximumBudget ?? '',
      preferredLocation: initialRequirement?.preferredLocation || defaultLocation,
      maxDistanceKm: initialRequirement?.maxDistanceKm ?? 100,
      minimumCondition: initialRequirement?.minimumCondition || 'Fair',
      requiredByDate: toDateInputValue(initialRequirement?.requiredByDate),
      ...(canToggleStatus ? { status: initialRequirement.status } : {}),
    },
  });

  useEffect(() => {
    for (const [field, message] of Object.entries(serverFieldErrors || {})) {
      setError(field, { type: 'server', message });
    }
  }, [serverFieldErrors, setError]);

  const watchedQty = Number(watch('requiredQuantity'));
  const watchedPrice = Number(watch('targetPrice'));
  const estimatedBudget =
    Number.isFinite(watchedQty) &&
    watchedQty > 0 &&
    Number.isFinite(watchedPrice) &&
    watchedPrice > 0
      ? (watchedQty * watchedPrice).toFixed(2)
      : null;

  function handleFormSubmit(values) {
    const payload = { ...values };
    if (!canToggleStatus) {
      delete payload.status;
    }

    if (payload.targetPrice === undefined || payload.targetPrice === '') {
      delete payload.targetPrice;
    }
    if (payload.maximumBudget === undefined || payload.maximumBudget === '') {
      delete payload.maximumBudget;
    }

    const fulfilledQty = initialRequirement?.fulfilledQuantity || 0;
    if (isEdit && Number(payload.requiredQuantity) < fulfilledQty) {
      setError('requiredQuantity', {
        type: 'manual',
        message: `Required quantity cannot be less than already fulfilled quantity (${fulfilledQty}).`,
      });
      return;
    }

    onSubmitRequirement(payload);
  }

  async function handleSummarizeRequirement() {
    if (aiBusyRef.current) return;
    setAiError('');
    const values = getValues();
    const parsed = summarizeRequirementInputSchema.safeParse({
      productName: values.productName || '',
      description: values.description || '',
    });

    if (!parsed.success) {
      setAiError(
        parsed.error.issues?.[0]?.message ||
          'Enter a product name and description first.'
      );
      return;
    }

    aiBusyRef.current = true;
    setAiLoading(true);
    try {
      const res = await summarizeRequirement({
        ...parsed.data,
        category: values.category || undefined,
        requiredQuantity: values.requiredQuantity,
        unit: values.unit || undefined,
        targetPrice: values.targetPrice,
        preferredLocation: values.preferredLocation || undefined,
      });
      setAiSummary(res.data);
    } catch (err) {
      const normalized = normalizeAIError(err);
      setAiError(normalized.message);
      toast.error(normalized.message);
    } finally {
      aiBusyRef.current = false;
      setAiLoading(false);
    }
  }

  function handleAppendSummaryToDescription() {
    if (!aiSummary?.summary) return;
    const current = (getValues('description') || '').trim();
    const nextText = current
      ? `${current}\n\nSummary & Specs:\n${aiSummary.summary}`
      : aiSummary.summary;

    setValue('description', nextText, { shouldDirty: true, shouldValidate: true });
    setAiSummary(null);
    toast.success('AI summary appended to description. Review before saving.');
  }

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} noValidate className="space-y-6">
      {serverError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{serverError}</span>
        </div>
      ) : null}

      <Card
        title="Requirement Specifications"
        subtitle="Describe what surplus inventory your business is looking to source."
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormInput
              label="Product Name"
              placeholder="Corrugated Shipping Boxes (5-ply)"
              error={errors.productName?.message}
              required
              {...register('productName')}
            />
            <FormInput
              label="Category"
              placeholder="Packaging"
              error={errors.category?.message}
              required
              {...register('category')}
            />
          </div>

          <FormInput
            label="Detailed Description"
            as="textarea"
            placeholder="Specify grade, dimensions, packaging tolerances, or certifications needed..."
            error={errors.description?.message}
            required
            {...register('description')}
          />

          {/* Advisory AI Requirement Clarity Helper */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-navy-900">
                <Sparkles className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <span>Optional AI Requirement Clarity Assistant (Advisory Only)</span>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={aiLoading}
                disabled={aiLoading || submitting}
                onClick={handleSummarizeRequirement}
              >
                <Sparkles className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                <span>Summarize &amp; Check Clarity</span>
              </Button>
            </div>

            {aiError ? (
              <div
                role="alert"
                className="flex items-start justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
              >
                <span>{aiError}</span>
                <button
                  type="button"
                  onClick={() => setAiError('')}
                  aria-label="Dismiss AI notice"
                  className="text-amber-700 hover:text-amber-950"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}

            {aiSummary ? (
              <div className="rounded-lg border border-emerald-200 bg-white p-3 text-xs space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-navy-900">
                    Sourcing Summary &amp; Checklist (Requires Confirmation to Apply)
                  </span>
                  <button
                    type="button"
                    onClick={() => setAiSummary(null)}
                    className="font-medium text-slate-500 hover:text-slate-800"
                  >
                    Ignore
                  </button>
                </div>
                <p className="text-slate-800 leading-relaxed">{aiSummary.summary}</p>
                {aiSummary.keySpecifications?.length > 0 ? (
                  <div>
                    <p className="font-semibold text-slate-700">Captured Specifications:</p>
                    <ul className="mt-1 list-disc pl-4 text-slate-600 space-y-0.5">
                      {aiSummary.keySpecifications.map((spec, idx) => (
                        <li key={idx}>{spec}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {aiSummary.sourcingChecklist?.length > 0 ? (
                  <div>
                    <p className="font-semibold text-slate-700">Clarification Checklist:</p>
                    <ul className="mt-1 list-disc pl-4 text-slate-600 space-y-0.5">
                      {aiSummary.sourcingChecklist.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setAiSummary(null)}
                  >
                    Ignore
                  </Button>
                  <Button
                    type="button"
                    variant="accent"
                    size="sm"
                    onClick={handleAppendSummaryToDescription}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Append Summary to Description</span>
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </Card>

      <Card
        title="Quantity, Budget & Delivery Criteria"
        subtitle="Provide a target price per unit, a total maximum budget, or both."
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <FormInput
            label="Required Quantity"
            type="number"
            step="any"
            min={isEdit ? Math.max(1, initialRequirement?.fulfilledQuantity || 1) : 1}
            placeholder="200"
            error={errors.requiredQuantity?.message}
            hint={
              isEdit && (initialRequirement?.fulfilledQuantity || 0) > 0
                ? `${initialRequirement.fulfilledQuantity} ${initialRequirement.unit} already fulfilled`
                : undefined
            }
            required
            {...register('requiredQuantity')}
          />

          <FormInput
            label="Unit"
            placeholder="boxes, kg, units..."
            list="surplussync-req-units"
            error={errors.unit?.message}
            required
            {...register('unit')}
          />

          <FormInput
            label="Target Price / Unit"
            type="number"
            step="any"
            min="0.01"
            placeholder="30.00"
            error={errors.targetPrice?.message}
            hint="Optional if Maximum Budget is provided"
            {...register('targetPrice')}
          />

          <FormInput
            label="Maximum Total Budget"
            type="number"
            step="any"
            min="0.01"
            placeholder={estimatedBudget || '6000.00'}
            error={errors.maximumBudget?.message}
            hint={
              estimatedBudget
                ? `Qty × target price = ${estimatedBudget}`
                : 'Auto-calculated if left blank'
            }
            {...register('maximumBudget')}
          />
        </div>

        <datalist id="surplussync-req-units">
          {COMMON_INVENTORY_UNITS.map((unitOption) => (
            <option key={unitOption} value={unitOption} />
          ))}
        </datalist>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <FormInput
            label="Preferred Location"
            placeholder="Bengaluru"
            error={errors.preferredLocation?.message}
            required
            {...register('preferredLocation')}
          />

          <FormInput
            label="Max Distance (km)"
            type="number"
            min="0"
            placeholder="100"
            error={errors.maxDistanceKm?.message}
            {...register('maxDistanceKm')}
          />

          <FormInput
            label="Minimum Condition"
            as="select"
            error={errors.minimumCondition?.message}
            required
            {...register('minimumCondition')}
          >
            {INVENTORY_CONDITIONS.map((cond) => (
              <option key={cond} value={cond}>
                {cond}
              </option>
            ))}
          </FormInput>

          <FormInput
            label="Required-By Date"
            type="date"
            error={errors.requiredByDate?.message}
            required
            {...register('requiredByDate')}
          />
        </div>

        {canToggleStatus ? (
          <div className="mt-4 max-w-xs">
            <FormInput
              label="Requirement Status"
              as="select"
              error={errors.status?.message}
              {...register('status')}
            >
              <option value="Open">Open (Active for Matching)</option>
              <option value="Closed">Closed</option>
            </FormInput>
          </div>
        ) : null}
      </Card>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {onCancel ? (
          <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" variant="accent" loading={submitting}>
          {isEdit ? 'Save Requirement' : 'Post Buyer Requirement'}
        </Button>
      </div>
    </form>
  );
}

