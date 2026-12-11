import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { AlertCircle, Star } from 'lucide-react';
import { createReviewSchema } from '../../validation/phase13Schemas';
import { createReview } from '../../services/reviewService';
import { extractErrorMessage } from '../../services/api';
import Button from '../common/Button';

/**
 * Validated seller review form scoped to a single Completed buyer transaction.
 */
export default function ReviewForm({
  transactionId,
  sellerName = 'Seller Business',
  onReviewSubmitted,
}) {
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(createReviewSchema),
    defaultValues: {
      transactionId: transactionId || '',
      rating: 5,
      comment: '',
    },
  });

  const currentRating = Number(watch('rating')) || 0;
  const commentValue = watch('comment') || '';

  async function onSubmit(values) {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setSubmitting(true);
    setServerError('');

    try {
      const response = await createReview(values);
      toast.success(response?.message || 'Review submitted successfully');
      reset({ transactionId: transactionId || '', rating: 5, comment: '' });
      onReviewSubmitted?.(response?.data || {});
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to submit review.');
      setServerError(msg);
      toast.error(msg);
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <input type="hidden" {...register('transactionId')} />

      {serverError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{serverError}</span>
        </div>
      ) : null}

      <div>
        <span className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
          Rate Trade Experience with {sellerName}
        </span>
        <div className="mt-2 flex items-center gap-1.5">
          {[1, 2, 3, 4, 5].map((starVal) => (
            <button
              key={starVal}
              type="button"
              onClick={() =>
                setValue('rating', starVal, { shouldValidate: true, shouldDirty: true })
              }
              aria-label={`Rate ${starVal} star${starVal === 1 ? '' : 's'}`}
              className="rounded-lg p-1 transition hover:bg-amber-50 focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              <Star
                className={`h-6 w-6 ${
                  starVal <= currentRating
                    ? 'fill-amber-400 text-amber-500'
                    : 'text-slate-300'
                }`}
              />
            </button>
          ))}
          <span className="ml-2 text-xs font-semibold text-navy-900">
            {currentRating} / 5
          </span>
        </div>
        {errors.rating?.message ? (
          <p className="mt-1 text-xs text-rose-600">{errors.rating.message}</p>
        ) : null}
      </div>

      <div>
        <label
          htmlFor={`review-comment-${transactionId}`}
          className="block text-sm font-medium text-slate-700"
        >
          Written Feedback
        </label>
        <textarea
          id={`review-comment-${transactionId}`}
          rows={3}
          disabled={submitting}
          placeholder="Share accuracy of stock condition, communication, and warehouse pickup handoff..."
          {...register('comment')}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
        />
        <div className="mt-1 flex items-center justify-between text-[11px]">
          <span className="text-rose-600">{errors.comment?.message || ''}</span>
          <span
            className={
              commentValue.length > 1000
                ? 'font-semibold text-rose-600'
                : 'text-slate-400'
            }
          >
            {commentValue.length} / 1000
          </span>
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" variant="accent" loading={submitting} disabled={submitting}>
          Submit Seller Review
        </Button>
      </div>
    </form>
  );
}

