import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  Check,
  Lightbulb,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import {
  COMMON_INVENTORY_UNITS,
  createInventorySchema,
  editInventorySchema,
  INVENTORY_CONDITIONS,
} from '../../validation/inventorySchemas';
import {
  improveDescriptionInputSchema,
  suggestCategoryInputSchema,
} from '../../validation/aiSchemas';
import {
  generateListingSuggestions,
  improveInventoryDescription,
  normalizeAIError,
  suggestInventoryCategory,
} from '../../services/aiService';
import { toDateInputValue } from '../../utils/formatters';
import FormInput from '../common/FormInput';
import Button from '../common/Button';
import Card from '../common/Card';
import ImageUploader from './ImageUploader';

/**
 * Shared create/edit inventory listing form validated with Zod and React Hook Form.
 */
export default function InventoryForm({
  mode = 'create',
  initialListing = null,
  defaultPickupLocation = '',
  serverError = '',
  serverFieldErrors = {},
  submitting = false,
  onSubmitListing,
  onCancel,
}) {
  const isEdit = mode === 'edit';
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [removedPublicIds, setRemovedPublicIds] = useState([]);

  // Advisory AI assistant states (never modify fields or save records automatically)
  const [aiLoadingAction, setAiLoadingAction] = useState(null);
  const [aiError, setAiError] = useState('');
  const [descriptionAdvice, setDescriptionAdvice] = useState(null);
  const [descriptionDraft, setDescriptionDraft] = useState('');
  const [categoryAdvice, setCategoryAdvice] = useState(null);
  const [listingAdvice, setListingAdvice] = useState(null);
  const aiBusyRef = useRef(false);

  const canToggleStatus =
    isEdit &&
    initialListing &&
    (initialListing.reservedQuantity || 0) === 0 &&
    ['Available', 'Inactive'].includes(initialListing.status);

  const schema = isEdit ? editInventorySchema : createInventorySchema;

  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      productName: initialListing?.productName || '',
      description: initialListing?.description || '',
      category: initialListing?.category || '',
      availableQuantity: initialListing?.availableQuantity ?? '',
      unit: initialListing?.unit || 'units',
      originalPrice: initialListing?.originalPrice ?? '',
      sellingPrice: initialListing?.sellingPrice ?? '',
      condition: initialListing?.condition || 'New',
      manufacturingDate: toDateInputValue(initialListing?.manufacturingDate),
      expiryDate: toDateInputValue(initialListing?.expiryDate),
      pickupLocation: initialListing?.pickupLocation || defaultPickupLocation,
      ...(canToggleStatus ? { status: initialListing.status } : {}),
    },
  });

  // Apply backend validation errors returned after submission
  useEffect(() => {
    for (const [field, message] of Object.entries(serverFieldErrors || {})) {
      setError(field, { type: 'server', message });
    }
  }, [serverFieldErrors, setError]);

  function handleToggleRemoveExisting(publicId) {
    setRemovedPublicIds((prev) =>
      prev.includes(publicId)
        ? prev.filter((id) => id !== publicId)
        : [...prev, publicId]
    );
  }

  function handleFormSubmit(values) {
    const payload = { ...values };
    if (!canToggleStatus) {
      delete payload.status;
    }

    // Client-side guard matching backend stock invariant
    const reservedQty = initialListing?.reservedQuantity || 0;
    if (isEdit && Number(payload.availableQuantity) < reservedQty) {
      setError('availableQuantity', {
        type: 'manual',
        message: `Available quantity cannot fall below currently reserved quantity (${reservedQty}).`,
      });
      return;
    }

    onSubmitListing({
      payload,
      files: selectedFiles,
      removeImagePublicIds: removedPublicIds,
    });
  }

  async function handleSuggestCategory() {
    if (aiBusyRef.current) return;
    setAiError('');
    const values = getValues();
    const parsed = suggestCategoryInputSchema.safeParse({
      productName: values.productName || '',
      description: values.description || '',
    });

    if (!parsed.success) {
      const msg = parsed.error.issues?.[0]?.message || 'Enter product name and description first.';
      setAiError(msg);
      return;
    }

    aiBusyRef.current = true;
    setAiLoadingAction('category');
    try {
      const res = await suggestInventoryCategory(parsed.data);
      setCategoryAdvice(res.data);
    } catch (err) {
      const normalized = normalizeAIError(err);
      setAiError(normalized.message);
      toast.error(normalized.message);
    } finally {
      aiBusyRef.current = false;
      setAiLoadingAction(null);
    }
  }

  async function handleImproveDescription() {
    if (aiBusyRef.current) return;
    setAiError('');
    const values = getValues();
    const parsed = improveDescriptionInputSchema.safeParse({
      productName: values.productName || '',
      category: values.category || '',
      condition: values.condition || '',
      currentDescription: values.description || '',
    });

    if (!parsed.success) {
      const msg = parsed.error.issues?.[0]?.message || 'Enter product name and description first.';
      setAiError(msg);
      return;
    }

    aiBusyRef.current = true;
    setAiLoadingAction('description');
    try {
      const res = await improveInventoryDescription(parsed.data);
      setDescriptionAdvice(res.data);
      setDescriptionDraft(res.data.improvedDescription || '');
    } catch (err) {
      const normalized = normalizeAIError(err);
      setAiError(normalized.message);
      toast.error(normalized.message);
    } finally {
      aiBusyRef.current = false;
      setAiLoadingAction(null);
    }
  }

  async function handleListingSuggestions() {
    if (aiBusyRef.current) return;
    setAiError('');
    const values = getValues();
    const parsed = suggestCategoryInputSchema.safeParse({
      productName: values.productName || '',
      description: values.description || '',
    });

    if (!parsed.success) {
      const msg = parsed.error.issues?.[0]?.message || 'Enter product name and description first.';
      setAiError(msg);
      return;
    }

    aiBusyRef.current = true;
    setAiLoadingAction('listing');
    try {
      const res = await generateListingSuggestions({
        ...parsed.data,
        category: values.category || undefined,
        condition: values.condition || undefined,
        availableQuantity: values.availableQuantity,
        unit: values.unit || undefined,
        originalPrice: values.originalPrice,
        sellingPrice: values.sellingPrice,
      });
      setListingAdvice(res.data);
    } catch (err) {
      const normalized = normalizeAIError(err);
      setAiError(normalized.message);
      toast.error(normalized.message);
    } finally {
      aiBusyRef.current = false;
      setAiLoadingAction(null);
    }
  }

  function applyCategorySuggestion(cat) {
    setValue('category', cat, { shouldDirty: true, shouldValidate: true });
    setCategoryAdvice(null);
    toast.success(`Category updated to "${cat}". Review before saving.`);
  }

  function applyImprovedDescription() {
    const trimmed = descriptionDraft.trim();
    if (trimmed.length < 10) {
      setAiError('Edited description must remain at least 10 characters.');
      return;
    }
    setValue('description', trimmed, { shouldDirty: true, shouldValidate: true });
    setDescriptionAdvice(null);
    setDescriptionDraft('');
    toast.success('Description draft applied. Review and save when ready.');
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
        title="Product Details"
        subtitle="Provide clear B2B product information so buyers and matching scores evaluate your surplus batch accurately."
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormInput
              label="Product Name"
              placeholder="Corrugated Packaging Boxes (12x10x8)"
              error={errors.productName?.message}
              required
              {...register('productName')}
            />
            <FormInput
              label="Category"
              placeholder="Packaging & Containers"
              error={errors.category?.message}
              required
              {...register('category')}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormInput
              label="Condition"
              as="select"
              error={errors.condition?.message}
              required
              {...register('condition')}
            >
              {INVENTORY_CONDITIONS.map((cond) => (
                <option key={cond} value={cond}>
                  {cond}
                </option>
              ))}
            </FormInput>

            <FormInput
              label="Pickup Location"
              placeholder="Peenya Industrial Area, Bengaluru"
              error={errors.pickupLocation?.message}
              required
              {...register('pickupLocation')}
            />
          </div>

          <FormInput
            label="Product Description"
            as="textarea"
            placeholder="Specify grade, dimensions, packaging format, storage conditions, and minimum order notes..."
            error={errors.description?.message}
            required
            {...register('description')}
          />

          {/* Optional Advisory AI Listing Toolbar */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-navy-900">
                <Sparkles className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <span>Optional AI Listing Assistant (Advisory Only)</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={aiLoadingAction === 'category'}
                  disabled={Boolean(aiLoadingAction) || submitting}
                  onClick={handleSuggestCategory}
                >
                  <Tag className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  <span>Suggest Category</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={aiLoadingAction === 'description'}
                  disabled={Boolean(aiLoadingAction) || submitting}
                  onClick={handleImproveDescription}
                >
                  <Sparkles className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  <span>Improve Description</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={aiLoadingAction === 'listing'}
                  disabled={Boolean(aiLoadingAction) || submitting}
                  onClick={handleListingSuggestions}
                >
                  <Lightbulb className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                  <span>Listing Suggestions</span>
                </Button>
              </div>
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

            {/* Category Suggestion Review Box */}
            {categoryAdvice ? (
              <div className="rounded-lg border border-emerald-200 bg-white p-3 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-navy-900">
                    Suggested Category (Requires Your Confirmation)
                  </span>
                  <button
                    type="button"
                    onClick={() => setCategoryAdvice(null)}
                    className="font-medium text-slate-500 hover:text-slate-800"
                  >
                    Ignore
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="accent"
                    size="sm"
                    onClick={() => applyCategorySuggestion(categoryAdvice.primaryCategory)}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Use Primary: {categoryAdvice.primaryCategory}</span>
                  </Button>
                  {(categoryAdvice.alternativeCategories || []).map((altCat) => (
                    <button
                      key={altCat}
                      type="button"
                      onClick={() => applyCategorySuggestion(altCat)}
                      className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-800"
                    >
                      Use &ldquo;{altCat}&rdquo;
                    </button>
                  ))}
                </div>
                {categoryAdvice.reasoning ? (
                  <p className="text-slate-600">{categoryAdvice.reasoning}</p>
                ) : null}
              </div>
            ) : null}

            {/* Description Improvement Editable Review Box */}
            {descriptionAdvice ? (
              <div className="rounded-lg border border-emerald-200 bg-white p-3 text-xs space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-navy-900">
                    Suggested Description Draft (Editable — Not Applied Yet)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDescriptionAdvice(null);
                      setDescriptionDraft('');
                    }}
                    className="font-medium text-slate-500 hover:text-slate-800"
                  >
                    Reject / Keep Original
                  </button>
                </div>
                <textarea
                  rows={4}
                  value={descriptionDraft}
                  onChange={(e) => setDescriptionDraft(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
                {descriptionAdvice.highlights?.length > 0 ? (
                  <div>
                    <p className="font-semibold text-slate-700">Suggested Highlights:</p>
                    <ul className="mt-1 list-disc pl-4 text-slate-600 space-y-0.5">
                      {descriptionAdvice.highlights.map((h, i) => (
                        <li key={i}>{h}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {descriptionAdvice.tips?.length > 0 ? (
                  <div>
                    <p className="font-semibold text-slate-700">Seller Tips:</p>
                    <ul className="mt-1 list-disc pl-4 text-slate-600 space-y-0.5">
                      {descriptionAdvice.tips.map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setDescriptionAdvice(null);
                      setDescriptionDraft('');
                    }}
                  >
                    Keep Original
                  </Button>
                  <Button
                    type="button"
                    variant="accent"
                    size="sm"
                    onClick={applyImprovedDescription}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Apply to Description</span>
                  </Button>
                </div>
              </div>
            ) : null}

            {/* Structured Listing Suggestions Panel */}
            {listingAdvice ? (
              <div className="rounded-lg border border-sky-200 bg-white p-3 text-xs space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-navy-900">
                    Structured AI Listing Advice (Advisory Only)
                  </span>
                  <button
                    type="button"
                    onClick={() => setListingAdvice(null)}
                    className="font-medium text-slate-500 hover:text-slate-800"
                  >
                    Dismiss
                  </button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-50 p-2">
                  <div>
                    <span className="font-semibold text-slate-700">Title Suggestion: </span>
                    <span className="text-slate-900">{listingAdvice.titleSuggestion}</span>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setValue('productName', listingAdvice.titleSuggestion, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                      toast.success('Title suggestion applied.');
                    }}
                  >
                    Apply Title
                  </Button>
                </div>
                {listingAdvice.improvedDescription ? (
                  <div className="space-y-1">
                    <p className="font-semibold text-slate-700">Suggested Copy:</p>
                    <p className="rounded bg-slate-50 p-2 text-slate-700">
                      {listingAdvice.improvedDescription}
                    </p>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setValue('description', listingAdvice.improvedDescription, {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                        toast.success('Suggested description applied.');
                      }}
                    >
                      Apply Copy
                    </Button>
                  </div>
                ) : null}
                {listingAdvice.pricingGuidance ? (
                  <p className="text-slate-700">
                    <strong>Pricing Note:</strong> {listingAdvice.pricingGuidance}
                  </p>
                ) : null}
                {listingAdvice.suggestedTags?.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {listingAdvice.suggestedTags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                ) : null}
                {listingAdvice.packagingAndPickupTips?.length > 0 ? (
                  <div>
                    <p className="font-semibold text-slate-700">Packaging &amp; Pickup Tips:</p>
                    <ul className="mt-1 list-disc pl-4 text-slate-600 space-y-0.5">
                      {listingAdvice.packagingAndPickupTips.map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </Card>

      <Card
        title="Stock & Pricing"
        subtitle="Available stock can never drop below actively reserved buyer quantities."
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <FormInput
            label="Available Quantity"
            type="number"
            step="any"
            min={isEdit ? initialListing?.reservedQuantity || 0 : 0.01}
            placeholder="500"
            error={errors.availableQuantity?.message}
            hint={
              isEdit && (initialListing?.reservedQuantity || 0) > 0
                ? `${initialListing.reservedQuantity} ${initialListing.unit} currently reserved`
                : undefined
            }
            required
            {...register('availableQuantity')}
          />

          <FormInput
            label="Unit"
            placeholder="units, boxes, kg..."
            list="surplussync-inventory-units"
            error={errors.unit?.message}
            required
            {...register('unit')}
          />

          <FormInput
            label="Original Unit Price"
            type="number"
            step="any"
            min="0"
            placeholder="120.00"
            error={errors.originalPrice?.message}
            required
            {...register('originalPrice')}
          />

          <FormInput
            label="Selling Price / Unit"
            type="number"
            step="any"
            min="0.01"
            placeholder="85.00"
            error={errors.sellingPrice?.message}
            required
            {...register('sellingPrice')}
          />
        </div>

        <datalist id="surplussync-inventory-units">
          {COMMON_INVENTORY_UNITS.map((unitOption) => (
            <option key={unitOption} value={unitOption} />
          ))}
        </datalist>
      </Card>

      <Card
        title="Dates, Status & Product Images"
        subtitle="Optional manufacturing/expiry dates help buyers assess batch freshness and generate expiry alerts."
      >
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormInput
              label="Manufacturing Date"
              type="date"
              error={errors.manufacturingDate?.message}
              {...register('manufacturingDate')}
            />

            <FormInput
              label="Expiry Date"
              type="date"
              error={errors.expiryDate?.message}
              {...register('expiryDate')}
            />

            {canToggleStatus ? (
              <FormInput
                label="Listing Visibility Status"
                as="select"
                error={errors.status?.message}
                {...register('status')}
              >
                <option value="Available">Available</option>
                <option value="Inactive">Inactive (Hidden)</option>
              </FormInput>
            ) : isEdit && initialListing ? (
              <div className="space-y-1.5">
                <span className="block text-sm font-medium text-slate-700">
                  Current Status
                </span>
                <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-700">
                  {initialListing.status} (managed automatically)
                </p>
              </div>
            ) : null}
          </div>

          <ImageUploader
            existingImages={initialListing?.images || []}
            removedPublicIds={removedPublicIds}
            onToggleRemoveExisting={handleToggleRemoveExisting}
            selectedFiles={selectedFiles}
            onSelectedFilesChange={setSelectedFiles}
            disabled={submitting}
          />
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {onCancel ? (
          <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" variant="accent" loading={submitting}>
          {isEdit ? 'Save Changes' : 'Publish Inventory Listing'}
        </Button>
      </div>
    </form>
  );
}

