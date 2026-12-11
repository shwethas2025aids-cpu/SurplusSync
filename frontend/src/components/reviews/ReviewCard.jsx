import { Building2, MapPin, ShieldAlert, Star } from 'lucide-react';
import { formatDateTime } from '../../utils/formatters';

/**
 * Reusable business review card showing star rating, buyer details,
 * review text, timestamp, and moderation status when applicable.
 */
export default function ReviewCard({ review }) {
  const buyer = typeof review?.buyer === 'object' ? review.buyer : null;
  const rating = Number(review?.rating) || 0;

  return (
    <article
      className={`rounded-xl border p-4 shadow-xs ${
        review?.isHidden
          ? 'border-amber-200 bg-amber-50/50'
          : 'border-slate-200 bg-white'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-navy-900" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-navy-900">
              {buyer?.businessName || 'Verified Buyer'}
            </h3>
            {review?.isHidden ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                Hidden by Moderation
              </span>
            ) : null}
          </div>
          {buyer?.location ? (
            <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
              <MapPin className="h-3 w-3" aria-hidden="true" />
              <span>{buyer.location}</span>
            </p>
          ) : null}
        </div>

        <div className="flex flex-col items-end gap-1">
          <div
            className="flex items-center gap-0.5"
            aria-label={`Rated ${rating} out of 5 stars`}
          >
            {[1, 2, 3, 4, 5].map((starVal) => (
              <Star
                key={starVal}
                className={`h-4 w-4 ${
                  starVal <= rating
                    ? 'fill-amber-400 text-amber-500'
                    : 'text-slate-300'
                }`}
                aria-hidden="true"
              />
            ))}
            <span className="ml-1.5 text-xs font-bold text-slate-700">
              {rating}/5
            </span>
          </div>
          <span className="text-[11px] text-slate-400">
            {formatDateTime(review?.createdAt)}
          </span>
        </div>
      </div>

      <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
        {review?.comment}
      </p>

      {review?.isHidden && review?.moderationNote ? (
        <p className="mt-2 rounded bg-amber-100/70 px-2.5 py-1.5 text-xs text-amber-900">
          Moderation Note: {review.moderationNote}
        </p>
      ) : null}
    </article>
  );
}

