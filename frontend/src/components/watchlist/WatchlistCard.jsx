import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookmarkCheck,
  Building2,
  MapPin,
  Package,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import StatusBadge from '../common/StatusBadge';
import Button from '../common/Button';

/**
 * Reusable saved-listing card displaying live availability, deleted/inactive alerts,
 * and alternative seller listings when an item becomes unavailable.
 */
export default function WatchlistCard({
  entry,
  savedIdSet,
  removingId,
  savingAltId,
  onRemove,
  onSaveAlternative,
}) {
  const {
    inventoryId,
    inventory,
    isDeleted,
    isAvailableForPurchase,
    unavailableReason,
    alternatives = [],
  } = entry;

  if (isDeleted || !inventory) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-700">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-rose-950">
                Saved Listing Unavailable (Removed)
              </h3>
              <p className="mt-1 text-xs text-rose-800">
                {unavailableReason || 'This inventory listing has been deleted by the seller.'}
              </p>
              <p className="mt-1 font-mono text-[11px] text-rose-700">
                Reference ID: {inventoryId}
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="danger"
            size="sm"
            loading={removingId === inventoryId}
            disabled={Boolean(removingId)}
            onClick={() => onRemove(inventoryId)}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Remove</span>
          </Button>
        </div>
      </div>
    );
  }

  const seller = typeof inventory.seller === 'object' ? inventory.seller : null;
  const thumb = inventory.images?.[0]?.url;
  const unreserved = Math.max(
    0,
    (inventory.availableQuantity || 0) - (inventory.reservedQuantity || 0)
  );

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start">
        {/* Thumbnail */}
        <Link
          to={`/inventory/${inventory._id}`}
          className="h-24 w-full shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 sm:w-28"
        >
          {thumb ? (
            <img
              src={thumb}
              alt={inventory.productName}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-slate-400">
              <Package className="h-7 w-7" aria-hidden="true" />
            </div>
          )}
        </Link>

        {/* Core Info */}
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/inventory/${inventory._id}`}
                  className="text-base font-bold text-navy-900 hover:underline"
                >
                  {inventory.productName}
                </Link>
                <StatusBadge status={inventory.status} />
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {inventory.category} · Condition: {inventory.condition}
              </p>
            </div>

            <div className="text-left sm:text-right">
              <p className="text-base font-bold text-emerald-700">
                {formatCurrency(inventory.sellingPrice)}{' '}
                <span className="text-xs font-normal text-slate-500">
                  / {inventory.unit}
                </span>
              </p>
              <p className="text-xs text-slate-600">
                Unreserved:{' '}
                <strong className="text-navy-900">
                  {unreserved} {inventory.unit}
                </strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {inventory.pickupLocation}
            </span>
            {seller ? (
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-navy-900" aria-hidden="true" />
                <span className="font-medium text-slate-800">{seller.businessName}</span>
                <Link
                  to={`/businesses/${seller._id}/reviews`}
                  className="inline-flex items-center gap-0.5 text-amber-700 hover:underline"
                >
                  <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                  <span>
                    {(seller.averageRating || 0).toFixed(1)} ({seller.totalReviews || 0})
                  </span>
                </Link>
              </span>
            ) : null}
          </div>

          {!isAvailableForPurchase && unavailableReason ? (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>{unavailableReason}</span>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Link
              to={`/inventory/${inventory._id}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline"
            >
              <span>View Listing Details</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={removingId === inventory._id}
              disabled={Boolean(removingId)}
              onClick={() => onRemove(inventory._id)}
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
              <span>Remove</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Alternative Sellers Suggested by Backend when Item is Unavailable */}
      {!isAvailableForPurchase && alternatives.length > 0 ? (
        <div className="border-t border-slate-200 bg-slate-50/80 px-5 py-3.5">
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-600">
            Alternative Sellers in {inventory.category}
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {alternatives.map((alt) => {
              const altSeller = typeof alt.seller === 'object' ? alt.seller : null;
              const altUnreserved = Math.max(
                0,
                (alt.availableQuantity || 0) - (alt.reservedQuantity || 0)
              );
              const alreadySaved = savedIdSet.has(String(alt._id));

              return (
                <div
                  key={alt._id}
                  className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-3 text-xs space-y-2"
                >
                  <div>
                    <Link
                      to={`/inventory/${alt._id}`}
                      className="font-semibold text-navy-900 hover:underline"
                    >
                      {alt.productName}
                    </Link>
                    <p className="mt-1 font-bold text-emerald-700">
                      {formatCurrency(alt.sellingPrice)}/{alt.unit}
                    </p>
                    <p className="text-slate-500">
                      {altUnreserved} {alt.unit} · {alt.pickupLocation}
                    </p>
                    {altSeller ? (
                      <p className="mt-0.5 text-slate-600">{altSeller.businessName}</p>
                    ) : null}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <Link
                      to={`/inventory/${alt._id}`}
                      className="font-semibold text-navy-900 hover:underline"
                    >
                      Inspect
                    </Link>
                    {alreadySaved ? (
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                        <BookmarkCheck className="h-3.5 w-3.5" />
                        Saved
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={savingAltId === alt._id}
                        onClick={() => onSaveAlternative(alt._id)}
                        className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 py-1 font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                      >
                        <Plus className="h-3 w-3" />
                        {savingAltId === alt._id ? 'Saving...' : 'Save'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

