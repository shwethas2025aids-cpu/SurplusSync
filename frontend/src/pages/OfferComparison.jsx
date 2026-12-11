import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  GitCompare,
  MapPin,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  acceptCounteroffer,
  cancelPurchaseRequest,
  confirmReservation,
  getOffersForRequirement,
  rejectCounteroffer,
} from '../services/requestService';
import { extractErrorMessage } from '../services/api';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import StatusBadge from '../components/common/StatusBadge';
import LoadingSpinner from '../components/common/LoadingSpinner';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import ActionNoteModal from '../components/requests/ActionNoteModal';

const OFFER_MODAL_META = {
  acceptCounter: {
    title: 'Accept Seller Counteroffer',
    description:
      'Accepting reserves this seller’s counteroffered stock and starts your confirmation timer.',
    confirmLabel: 'Accept & Reserve',
    confirmVariant: 'accent',
  },
  rejectCounter: {
    title: 'Reject Seller Counteroffer',
    description:
      'Decline this counteroffer. Offers from other sellers for this requirement remain untouched.',
    confirmLabel: 'Reject Counteroffer',
    confirmVariant: 'danger',
  },
  confirm: {
    title: 'Confirm Accepted Offer',
    description:
      'Confirm this seller’s accepted reservation before expiration.',
    confirmLabel: 'Confirm Reservation',
    confirmVariant: 'accent',
  },
  cancel: {
    title: 'Cancel Purchase Request',
    description:
      'Cancel this offer and release any reserved stock back to the seller.',
    confirmLabel: 'Cancel Request',
    confirmVariant: 'danger',
  },
};

export default function OfferComparison() {
  const { requirementId } = useParams();

  const [comparison, setComparison] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeAction, setActiveAction] = useState(null); // { type, request }
  const [submitting, setSubmitting] = useState(false);

  const fetchOffers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getOffersForRequirement(requirementId);
      setComparison(response?.data || null);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load seller offer comparison.'));
    } finally {
      setLoading(false);
    }
  }, [requirementId]);

  useEffect(() => {
    fetchOffers();
  }, [fetchOffers]);

  async function handleConfirmAction(message) {
    if (!activeAction) return;
    const { type, request } = activeAction;
    setSubmitting(true);
    try {
      let res;
      if (type === 'acceptCounter') res = await acceptCounteroffer(request._id, message);
      else if (type === 'rejectCounter') res = await rejectCounteroffer(request._id, message);
      else if (type === 'confirm') res = await confirmReservation(request._id, message);
      else if (type === 'cancel') res = await cancelPurchaseRequest(request._id, message);

      toast.success(res?.message || 'Offer updated');
      setActiveAction(null);
      await fetchOffers();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to update offer.'));
    } finally {
      setSubmitting(false);
    }
  }

  const requirement = comparison?.requirement;
  const summary = comparison?.comparisonSummary || {};
  const offers = comparison?.offers || [];
  const modalMeta = activeAction ? OFFER_MODAL_META[activeAction.type] : null;

  return (
    <MainLayout>
      <PageHeader
        eyebrow="Multi-Seller Comparison"
        title={
          requirement
            ? `Compare Seller Offers: "${requirement.productName}"`
            : 'Seller Offer Comparison'
        }
        description={
          requirement
            ? `Target Price: ${formatCurrency(requirement.targetPrice)} · Remaining Needed: ${requirement.remainingQuantity}/${requirement.requiredQuantity}`
            : 'Compare independent seller responses side-by-side.'
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              to={`/requirements/${requirementId}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Requirement Details</span>
            </Link>
            <Link
              to={`/matching/requirement/${requirementId}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Find More Sellers</span>
            </Link>
          </div>
        }
      />

      {loading ? (
        <LoadingSpinner fullHeight label="Loading seller offers for requirement..." />
      ) : error ? (
        <ErrorState
          title="Could not load offer comparison"
          message={error}
          onRetry={fetchOffers}
        />
      ) : (
        <div className="space-y-6">
          {/* Summary Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Requests Sent
              </p>
              <p className="mt-1.5 text-2xl font-bold text-navy-900">
                {summary.totalRequests ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {summary.pendingCount ?? 0} pending · {summary.counterOfferedCount ?? 0}{' '}
                counteroffers
              </p>
            </Card>
            <Card>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Accepted &amp; Confirmed
              </p>
              <p className="mt-1.5 text-2xl font-bold text-emerald-700">
                {(summary.acceptedCount ?? 0) + (summary.confirmedCount ?? 0)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Accepted Qty: {summary.acceptedTotalQuantity ?? 0} (Gap:{' '}
                {summary.remainingNeededAfterAccepted ?? 0})
              </p>
            </Card>
            <Card>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Best Active Unit Price
              </p>
              <p className="mt-1.5 text-2xl font-bold text-navy-900">
                {summary.bestOverallOfferPrice !== null &&
                summary.bestOverallOfferPrice !== undefined
                  ? formatCurrency(summary.bestOverallOfferPrice)
                  : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Best accepted:{' '}
                {summary.bestAcceptedOfferPrice !== null &&
                summary.bestAcceptedOfferPrice !== undefined
                  ? formatCurrency(summary.bestAcceptedOfferPrice)
                  : '—'}
              </p>
            </Card>
            <Card>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Declined / Closed
              </p>
              <p className="mt-1.5 text-2xl font-bold text-slate-700">
                {(summary.rejectedCount ?? 0) +
                  (summary.cancelledCount ?? 0) +
                  (summary.expiredCount ?? 0)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Other active seller offers remain unaffected
              </p>
            </Card>
          </div>

          {offers.length === 0 ? (
            <EmptyState
              icon={GitCompare}
              title="No offers yet for this requirement"
              description="Run Rule-Based Matching to find eligible sellers and send independent purchase requests."
            />
          ) : (
            <div className="space-y-4">
              {offers.map((offer) => {
                const reqDoc = offer.request || {};
                const seller = offer.seller || {};
                const inv = offer.inventory || {};
                const unit = inv.unit || 'units';
                const canCancel = ['Pending', 'Counter Offered', 'Accepted'].includes(
                  offer.status
                );

                return (
                  <Card key={reqDoc._id}>
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-bold text-navy-900">
                            {seller.businessName || 'Seller'}
                          </span>
                          <StatusBadge status={offer.status} />
                          {offer.reservedStockQuantity > 0 ? (
                            <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-800 ring-1 ring-sky-200">
                              {offer.reservedStockQuantity} {unit} Reserved
                            </span>
                          ) : null}
                        </div>

                        <p className="text-xs text-slate-600">
                          Listing:{' '}
                          <Link
                            to={`/inventory/${inv._id}`}
                            className="font-semibold text-emerald-700 hover:underline"
                          >
                            {inv.productName}
                          </Link>{' '}
                          ·{' '}
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" aria-hidden="true" />
                            {inv.pickupLocation || seller.location}
                          </span>
                        </p>

                        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-700">
                          <span>
                            Offered Qty:{' '}
                            <strong>
                              {offer.offerQuantity} {unit}
                            </strong>
                          </span>
                          <span>
                            Unit Price:{' '}
                            <strong className="text-emerald-700">
                              {formatCurrency(offer.offerUnitPrice)}/{unit}
                            </strong>
                          </span>
                          <span>
                            Total Amount:{' '}
                            <strong className="text-navy-900">
                              {formatCurrency(offer.offerTotalAmount)}
                            </strong>
                          </span>
                        </div>

                        {offer.status === 'Accepted' && offer.reservationExpiresAt ? (
                          <p className="flex items-center gap-1 text-xs font-medium text-sky-800">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              Expires: {formatDateTime(offer.reservationExpiresAt)}
                            </span>
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/requests/${reqDoc._id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Inspect</span>
                        </Link>

                        {offer.status === 'Counter Offered' ? (
                          <>
                            <Button
                              variant="accent"
                              size="sm"
                              onClick={() =>
                                setActiveAction({ type: 'acceptCounter', request: reqDoc })
                              }
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Accept Counter</span>
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() =>
                                setActiveAction({ type: 'rejectCounter', request: reqDoc })
                              }
                            >
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Reject</span>
                            </Button>
                          </>
                        ) : null}

                        {offer.status === 'Accepted' ? (
                          <Button
                            variant="accent"
                            size="sm"
                            onClick={() =>
                              setActiveAction({ type: 'confirm', request: reqDoc })
                            }
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Confirm Reservation</span>
                          </Button>
                        ) : null}

                        {canCancel ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              setActiveAction({ type: 'cancel', request: reqDoc })
                            }
                          >
                            <span>Cancel</span>
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      <ActionNoteModal
        isOpen={Boolean(activeAction)}
        title={modalMeta?.title || ''}
        description={modalMeta?.description || ''}
        confirmLabel={modalMeta?.confirmLabel || 'Confirm'}
        confirmVariant={modalMeta?.confirmVariant || 'primary'}
        loading={submitting}
        onConfirm={handleConfirmAction}
        onCancel={() => setActiveAction(null)}
      />
    </MainLayout>
  );
}

