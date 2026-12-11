import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Building2,
  Calendar,
  MapPin,
  Package,
  Star,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { addToWatchlist, removeFromWatchlist } from '../../services/watchlistService';
import { extractErrorMessage } from '../../services/api';
import { canBuy } from '../../utils/roleHelpers';
import { formatCurrency, formatDate } from '../../utils/formatters';
import StatusBadge from '../common/StatusBadge';

/**
 * Reusable B2B surplus product card for Marketplace browsing.
 */
export default function InventoryCard({ listing }) {
  const { user, refreshUser } = useAuth();
  const [savingWatchlist, setSavingWatchlist] = useState(false);

  const thumb = listing.images?.[0]?.url;
  const seller = typeof listing.seller === 'object' ? listing.seller : null;
  const sellerId = seller?._id || listing.seller;
  const isOwner = Boolean(user?._id && sellerId && String(user._id) === String(sellerId));
  const showWatchlistButton = Boolean(canBuy(user) && !isOwner);
  const isSaved = Boolean(
    listing?._id &&
      (user?.watchlist || []).some((wId) => String(wId) === String(listing._id))
  );

  async function handleWatchlistToggle() {
    if (!listing?._id || savingWatchlist) return;
    setSavingWatchlist(true);
    try {
      if (isSaved) {
        await removeFromWatchlist(listing._id);
        toast.success('Removed from watchlist');
      } else {
        await addToWatchlist(listing._id);
        toast.success('Added to watchlist');
      }
      await refreshUser().catch(() => {});
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to update watchlist.'));
    } finally {
      setSavingWatchlist(false);
    }
  }
  const unreserved =
    listing.unreservedQuantity ??
    Math.max(0, (listing.availableQuantity || 0) - (listing.reservedQuantity || 0));

  const savingsPercent =
    listing.originalPrice > 0 && listing.sellingPrice < listing.originalPrice
      ? Math.round(
          ((listing.originalPrice - listing.sellingPrice) / listing.originalPrice) * 100
        )
      : 0;

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition-shadow hover:shadow-md">
      {/* Product Image Header */}
      <div className="relative h-44 w-full bg-slate-100">
        {thumb ? (
          <img
            src={thumb}
            alt={listing.productName}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center text-slate-400">
            <Package className="h-9 w-9" aria-hidden="true" />
            <span className="mt-1 text-xs">No image</span>
          </div>
        )}

        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <StatusBadge status={listing.status} />
        </div>

        {savingsPercent > 0 ? (
          <span className="absolute right-3 top-3 rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-semibold text-white shadow-xs">
            -{savingsPercent}%
          </span>
        ) : null}
      </div>

      {/* Product Body */}
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <span className="truncate font-semibold uppercase tracking-wider text-emerald-700">
            {listing.category}
          </span>
          <span className="shrink-0 rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
            {listing.condition}
          </span>
        </div>

        <Link
          to={`/inventory/${listing._id}`}
          className="mt-2 line-clamp-1 text-base font-semibold text-navy-900 hover:underline"
        >
          {listing.productName}
        </Link>

        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
          {listing.description}
        </p>

        {/* Pricing & Quantity Block */}
        <div className="mt-4 rounded-lg bg-slate-50 p-3">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <span className="text-lg font-bold text-emerald-700">
                {formatCurrency(listing.sellingPrice)}
              </span>
              <span className="ml-1 text-xs text-slate-500">/ {listing.unit}</span>
            </div>
            {listing.originalPrice > listing.sellingPrice ? (
              <span className="text-xs text-slate-400 line-through">
                {formatCurrency(listing.originalPrice)}
              </span>
            ) : null}
          </div>

          <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
            <span>
              Available:{' '}
              <strong className="text-slate-900">
                {unreserved} {listing.unit}
              </strong>
            </span>
            {(listing.reservedQuantity || 0) > 0 ? (
              <span className="text-amber-700">
                Reserved: {listing.reservedQuantity} {listing.unit}
              </span>
            ) : null}
          </div>
        </div>

        {/* Location, Expiry & Seller Info */}
        <div className="mt-3 space-y-1.5 text-xs text-slate-600">
          <p className="flex items-center gap-1.5 truncate">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="truncate">{listing.pickupLocation}</span>
          </p>

          {listing.expiryDate ? (
            <p className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              <span>Expires: {formatDate(listing.expiryDate)}</span>
            </p>
          ) : null}

          {seller ? (
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
              <span className="flex min-w-0 items-center gap-1.5 font-medium text-slate-800">
                <Building2 className="h-3.5 w-3.5 shrink-0 text-navy-900" aria-hidden="true" />
                <span className="truncate">{seller.businessName}</span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 font-medium text-amber-700">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                {(seller.averageRating || 0).toFixed(1)}
              </span>
            </div>
          ) : null}
        </div>

        <div className="mt-4 flex items-center gap-2">
          <Link
            to={`/inventory/${listing._id}`}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-navy-800"
          >
            <span>View Details</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>

          {showWatchlistButton ? (
            <button
              type="button"
              disabled={savingWatchlist}
              onClick={handleWatchlistToggle}
              title={isSaved ? 'Remove from Watchlist' : 'Save to Watchlist'}
              aria-label={isSaved ? 'Remove from Watchlist' : 'Save to Watchlist'}
              className={`inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg border transition-colors disabled:opacity-50 ${
                isSaved
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {isSaved ? (
                <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Bookmark className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}

