import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Building2,
  Calendar,
  ClipboardList,
  Edit3,
  MapPin,
  MessageSquare,
  Package,
  Power,
  Send,
  Sparkles,
  Star,
  Store,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { canBuy, canSell } from '../utils/roleHelpers';
import {
  deleteInventoryListing,
  getInventoryDetails,
  toggleInventoryStatus,
} from '../services/inventoryService';
import { normalizeAIError, summarizeInventory } from '../services/aiService';
import { addToWatchlist, removeFromWatchlist } from '../services/watchlistService';
import { getSellerTransactions } from '../services/transactionService';
import { extractErrorMessage } from '../services/api';
import { formatCurrency, formatDate } from '../utils/formatters';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import StatusBadge from '../components/common/StatusBadge';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorState from '../components/common/ErrorState';
import ConfirmDialog from '../components/common/ConfirmDialog';
import SendRequestModal from '../components/requests/SendRequestModal';

export default function InventoryDetails() {
  const { id } = useParams();
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [listing, setListing] = useState(null);
  const [completedTxQuantity, setCompletedTxQuantity] = useState(0);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [sendModalOpen, setSendModalOpen] = useState(false);
  const [aiSummary, setAiSummary] = useState(null);
  const [summarizingAi, setSummarizingAi] = useState(false);
  const [aiSummaryError, setAiSummaryError] = useState('');
  const [togglingWatchlist, setTogglingWatchlist] = useState(false);

  const fetchListing = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getInventoryDetails(id);
      const loaded = response?.data?.inventory || null;
      setListing(loaded);
      setSelectedImageIdx(0);

      // For owner seller, fetch real completed transaction quantity for stock settlement clarity
      const loadedSellerId =
        typeof loaded?.seller === 'object' ? loaded?.seller?._id : loaded?.seller;
      if (user && loadedSellerId && user._id === loadedSellerId) {
        try {
          const txRes = await getSellerTransactions({ status: 'Completed', limit: 50 });
          const txItems = txRes?.data?.items || [];
          const settledUnits = txItems
            .filter((t) => {
              const txInvId =
                typeof t.inventory === 'object' ? t.inventory?._id : t.inventory;
              return txInvId === loaded._id;
            })
            .reduce((sum, t) => sum + (t.quantity || 0), 0);
          setCompletedTxQuantity(settledUnits);
        } catch {
          setCompletedTxQuantity(0);
        }
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to fetch inventory listing details.'));
    } finally {
      setLoading(false);
    }
  }, [id, user]);

  useEffect(() => {
    fetchListing();
  }, [fetchListing]);

  const sellerObj = typeof listing?.seller === 'object' ? listing.seller : null;
  const sellerId = sellerObj?._id || listing?.seller;
  const isOwner = Boolean(user && sellerId && user._id === sellerId);
  const canToggleStatus =
    isOwner &&
    (listing?.reservedQuantity || 0) === 0 &&
    ['Available', 'Inactive'].includes(listing?.status);
  const canDelete = isOwner && (listing?.reservedQuantity || 0) === 0;

  async function handleToggleVisibility() {
    if (!listing) return;
    const nextStatus = listing.status === 'Inactive' ? 'Available' : 'Inactive';
    setTogglingStatus(true);
    try {
      const response = await toggleInventoryStatus(listing._id, nextStatus);
      setListing(response?.data?.inventory || listing);
      toast.success(response?.message || `Listing marked as ${nextStatus}`);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to update listing status.'));
    } finally {
      setTogglingStatus(false);
    }
  }

  async function handleDelete() {
    if (!listing) return;
    setDeleting(true);
    try {
      const response = await deleteInventoryListing(listing._id);
      toast.success(response?.message || 'Inventory listing deleted.');
      navigate('/inventory/my-listings', { replace: true });
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to delete listing.'));
      setDeleting(false);
    }
  }

  const isSavedInWatchlist = Boolean(
    listing?._id &&
      (user?.watchlist || []).some((wId) => String(wId) === String(listing._id))
  );

  async function handleToggleWatchlist() {
    if (!listing || togglingWatchlist) return;
    setTogglingWatchlist(true);
    try {
      if (isSavedInWatchlist) {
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
      setTogglingWatchlist(false);
    }
  }

  async function handleGenerateAiSummary() {
    if (!listing || summarizingAi) return;
    setSummarizingAi(true);
    setAiSummaryError('');
    try {
      const res = await summarizeInventory({
        productName: listing.productName,
        category: listing.category,
        condition: listing.condition,
        availableQuantity: listing.availableQuantity,
        unit: listing.unit,
        sellingPrice: listing.sellingPrice,
        description: listing.description,
      });
      setAiSummary(res.data);
    } catch (err) {
      const normalized = normalizeAIError(err);
      setAiSummaryError(normalized.message);
      toast.error(normalized.message);
    } finally {
      setSummarizingAi(false);
    }
  }

  const images = listing?.images || [];
  const activeImage = images[selectedImageIdx] || null;
  const unreserved = listing
    ? Math.max(0, (listing.availableQuantity || 0) - (listing.reservedQuantity || 0))
    : 0;
  const isExpiredByDate = Boolean(
    listing?.expiryDate && new Date(listing.expiryDate) <= new Date()
  );
  const isPurchasable = Boolean(
    listing &&
      ['Available', 'Partially Reserved'].includes(listing.status) &&
      unreserved > 0 &&
      !isExpiredByDate
  );
  const savingsPercent =
    listing && listing.originalPrice > 0 && listing.sellingPrice < listing.originalPrice
      ? Math.round(
          ((listing.originalPrice - listing.sellingPrice) / listing.originalPrice) * 100
        )
      : 0;

  return (
    <MainLayout>
      <PageHeader
        eyebrow="Inventory Details"
        title={listing?.productName || 'Listing Details'}
        description={
          listing ? `${listing.category} · Pickup in ${listing.pickupLocation}` : ''
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={isOwner ? '/inventory/my-listings' : '/marketplace'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{isOwner ? 'Back to My Listings' : 'Back to Marketplace'}</span>
            </Link>

            {isOwner && listing ? (
              <>
                {['Available', 'Partially Reserved'].includes(listing.status) ? (
                  <Link
                    to={`/matching/inventory/${listing._id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>Buyer Matches</span>
                  </Link>
                ) : null}
                <Link
                  to={`/inventory/${listing._id}/edit`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-navy-800"
                >
                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                  <span>Edit</span>
                </Link>
                {canToggleStatus ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={togglingStatus}
                    onClick={handleToggleVisibility}
                  >
                    <Power className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {listing.status === 'Inactive' ? 'Activate' : 'Deactivate'}
                    </span>
                  </Button>
                ) : null}
                <Button
                  variant="danger"
                  size="sm"
                  disabled={!canDelete}
                  onClick={() => setConfirmDeleteOpen(true)}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Delete</span>
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      {loading ? (
        <LoadingSpinner fullHeight label="Loading inventory details..." />
      ) : error ? (
        <ErrorState
          title="Could not load inventory listing"
          message={error}
          onRetry={fetchListing}
        />
      ) : listing ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left: Image Gallery & Description */}
          <div className="space-y-6 lg:col-span-2">
            <Card>
              {activeImage ? (
                <div className="space-y-3">
                  <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                    <img
                      src={activeImage.url}
                      alt={listing.productName}
                      className="h-72 w-full object-contain sm:h-80"
                    />
                  </div>
                  {images.length > 1 ? (
                    <div className="flex flex-wrap gap-2">
                      {images.map((img, idx) => (
                        <button
                          key={img.publicId}
                          type="button"
                          onClick={() => setSelectedImageIdx(idx)}
                          className={`overflow-hidden rounded-lg border-2 transition-colors ${
                            idx === selectedImageIdx
                              ? 'border-emerald-600'
                              : 'border-slate-200 opacity-75 hover:opacity-100'
                          }`}
                        >
                          <img
                            src={img.url}
                            alt={`${listing.productName} thumbnail ${idx + 1}`}
                            className="h-16 w-16 object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="flex h-60 flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-slate-400">
                  <Package className="h-10 w-10" aria-hidden="true" />
                  <p className="mt-2 text-xs font-medium text-slate-500">
                    No product images uploaded for this listing
                  </p>
                </div>
              )}
            </Card>

            <Card
              title="Product Specifications & Description"
              actions={
                isOwner && canSell(user) ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={summarizingAi}
                    disabled={summarizingAi}
                    onClick={handleGenerateAiSummary}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    <span>AI Quick Summary</span>
                  </Button>
                ) : null
              }
            >
              {aiSummaryError ? (
                <div
                  role="alert"
                  className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                >
                  {aiSummaryError}
                </div>
              ) : null}

              {aiSummary ? (
                <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-navy-900">
                      AI Advisory Summary (Preview Only — Listing Unchanged)
                    </span>
                    <button
                      type="button"
                      onClick={() => setAiSummary(null)}
                      className="font-medium text-slate-600 hover:text-slate-900"
                    >
                      Close
                    </button>
                  </div>
                  <p className="text-slate-800 leading-relaxed">{aiSummary.summary}</p>
                  {aiSummary.keySpecs?.length > 0 ? (
                    <ul className="list-disc pl-4 text-slate-700 space-y-0.5">
                      {aiSummary.keySpecs.map((spec, idx) => (
                        <li key={idx}>{spec}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}

              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
                {listing.description}
              </p>

              <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Condition
                  </dt>
                  <dd className="mt-1 font-semibold text-navy-900">{listing.condition}</dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1 text-xs font-medium uppercase tracking-wider text-slate-500">
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Manufacturing Date</span>
                  </dt>
                  <dd className="mt-1 font-medium text-slate-800">
                    {formatDate(listing.manufacturingDate)}
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1 text-xs font-medium uppercase tracking-wider text-slate-500">
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Expiry Date</span>
                  </dt>
                  <dd className="mt-1 font-medium text-slate-800">
                    {formatDate(listing.expiryDate)}
                  </dd>
                </div>
              </dl>
            </Card>
          </div>

          {/* Right: Pricing, Stock Breakdown & Seller Card */}
          <div className="space-y-6">
            <Card
              title="Pricing & Availability"
              actions={<StatusBadge status={listing.status} />}
            >
              <div className="space-y-4">
                <div className="rounded-lg bg-slate-50 p-4">
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Surplus Selling Price
                  </p>
                  <div className="mt-1 flex flex-wrap items-baseline gap-2">
                    <span className="text-2xl font-bold text-emerald-700">
                      {formatCurrency(listing.sellingPrice)}
                    </span>
                    <span className="text-xs text-slate-500">per {listing.unit}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs">
                    <span className="text-slate-400 line-through">
                      Original: {formatCurrency(listing.originalPrice)}
                    </span>
                    {savingsPercent > 0 ? (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">
                        {savingsPercent}% below original
                      </span>
                    ) : null}
                  </div>
                </div>

                <dl className={`grid gap-2 text-center text-xs ${isOwner ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
                  <div className="rounded-lg border border-slate-200 p-2.5">
                    <dt className="text-slate-500">Available</dt>
                    <dd className="mt-1 text-base font-bold text-navy-900">
                      {listing.availableQuantity}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-2.5">
                    <dt className="text-slate-500">Reserved</dt>
                    <dd className="mt-1 text-base font-bold text-amber-700">
                      {listing.reservedQuantity || 0}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2.5">
                    <dt className="text-emerald-800">Unreserved</dt>
                    <dd className="mt-1 text-base font-bold text-emerald-700">
                      {unreserved}
                    </dd>
                  </div>
                  {isOwner ? (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                      <dt className="text-slate-600">Sold (Completed)</dt>
                      <dd className="mt-1 text-base font-bold text-navy-900">
                        {completedTxQuantity}
                      </dd>
                    </div>
                  ) : null}
                </dl>

                <div className="flex items-start gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  <span>
                    Pickup Location:{' '}
                    <strong className="text-slate-800">{listing.pickupLocation}</strong>
                  </span>
                </div>
              </div>
            </Card>

            {sellerObj ? (
              <Card title="Seller Business">
                <div className="space-y-2.5 text-sm">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 shrink-0 text-navy-900" aria-hidden="true" />
                    <span className="font-semibold text-navy-900">
                      {sellerObj.businessName}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Category: {sellerObj.businessCategory} · {sellerObj.location}
                  </p>
                  <div className="flex items-center gap-3 text-xs text-slate-600">
                    <Link
                      to={`/businesses/${sellerObj._id}/reviews`}
                      className="inline-flex items-center gap-1 font-medium text-amber-700 hover:underline"
                    >
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                      {(sellerObj.averageRating || 0).toFixed(1)} (
                      {sellerObj.totalReviews || 0} reviews)
                    </Link>
                    <span>· {sellerObj.completedTradesCount || 0} completed trades</span>
                  </div>
                  {!isOwner && sellerObj?._id ? (
                    <div className="flex flex-wrap gap-2 pt-2">
                      <Link
                        to={`/messages?userId=${sellerObj._id}&inventoryId=${listing._id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                      >
                        <MessageSquare className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        <span>Message Seller</span>
                      </Link>
                      {canBuy(user) ? (
                        <Button
                          type="button"
                          variant={isSavedInWatchlist ? 'accent' : 'secondary'}
                          size="sm"
                          loading={togglingWatchlist}
                          disabled={togglingWatchlist}
                          onClick={handleToggleWatchlist}
                        >
                          {isSavedInWatchlist ? (
                            <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Bookmark className="h-3.5 w-3.5 text-navy-900" aria-hidden="true" />
                          )}
                          <span>{isSavedInWatchlist ? 'Saved in Watchlist' : 'Save to Watchlist'}</span>
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </Card>
            ) : null}

            {!isOwner && canBuy(user) ? (
              <Card
                title={
                  isPurchasable
                    ? 'Next Step: Procurement Workflow'
                    : 'Listing Unavailable for Purchase'
                }
              >
                {isPurchasable ? (
                  <div className="space-y-3 text-xs leading-relaxed text-slate-600">
                    <p>
                      Submit an independent purchase offer to{' '}
                      <strong className="text-slate-800">
                        {sellerObj?.businessName || 'this seller'}
                      </strong>
                      . Stock is only reserved when the seller accepts your request.
                    </p>
                    <div className="flex flex-col gap-2 pt-1">
                      <Button
                        variant="accent"
                        size="sm"
                        className="w-full"
                        onClick={() => setSendModalOpen(true)}
                      >
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Send Purchase Request</span>
                      </Button>
                      <Link
                        to="/requests/sent"
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>View Sent Requests</span>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 text-xs">
                    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
                      <AlertTriangle
                        className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                        aria-hidden="true"
                      />
                      <span>
                        This batch cannot currently be requested because its status is{' '}
                        <strong>{isExpiredByDate ? 'Expired' : listing.status}</strong> (
                        {unreserved} free {listing.unit} remaining).
                      </span>
                    </div>
                    <Link
                      to={`/marketplace?category=${encodeURIComponent(listing.category)}`}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-800"
                    >
                      <Store className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Browse Similar {listing.category}</span>
                    </Link>
                  </div>
                )}
              </Card>
            ) : null}
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        isOpen={confirmDeleteOpen}
        title="Delete Inventory Listing"
        message={
          listing
            ? `Are you sure you want to permanently delete "${listing.productName}"? Associated uploaded images will also be removed.`
            : ''
        }
        confirmLabel="Delete Listing"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />

      <SendRequestModal
        isOpen={sendModalOpen}
        inventory={listing}
        seller={sellerObj}
        defaultQuantity={Math.min(unreserved || 1, 1)}
        defaultPrice={listing?.sellingPrice}
        onClose={() => setSendModalOpen(false)}
        onSuccess={(createdReq) => {
          setSendModalOpen(false);
          if (createdReq?._id) {
            navigate(`/requests/${createdReq._id}`);
          }
        }}
      />
    </MainLayout>
  );
}

