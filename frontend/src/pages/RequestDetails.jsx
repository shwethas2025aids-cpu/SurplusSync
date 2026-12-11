import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  GitCompare,
  MapPin,
  MessageSquare,
  Package,
  ReceiptText,
  Repeat,
  Star,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  acceptCounteroffer,
  acceptPurchaseRequest,
  cancelPurchaseRequest,
  confirmReservation,
  getRequestById,
  getReservationStatus,
  rejectCounteroffer,
  rejectPurchaseRequest,
} from '../services/requestService';
import { extractErrorMessage } from '../services/api';
import { canBuy, canSell } from '../utils/roleHelpers';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import StatusBadge from '../components/common/StatusBadge';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorState from '../components/common/ErrorState';
import NegotiationTimeline from '../components/requests/NegotiationTimeline';
import ReservationCountdown from '../components/requests/ReservationCountdown';
import ActionNoteModal from '../components/requests/ActionNoteModal';
import CounterofferModal from '../components/requests/CounterofferModal';
import CreateTransactionModal from '../components/transactions/CreateTransactionModal';

const NOTE_MODAL_CONFIG = {
  accept: {
    title: 'Accept Purchase Request',
    description:
      'Accepting atomically reserves the requested inventory quantity and gives the buyer a confirmation deadline.',
    confirmLabel: 'Accept & Reserve Stock',
    confirmVariant: 'accent',
  },
  reject: {
    title: 'Reject Purchase Request',
    description:
      'Decline this request. Any competing requests the buyer sent to other sellers remain untouched.',
    confirmLabel: 'Reject Request',
    confirmVariant: 'danger',
  },
  acceptCounter: {
    title: 'Accept Seller Counteroffer',
    description:
      'Accepting atomically reserves the counteroffered quantity at the seller’s proposed price.',
    confirmLabel: 'Accept & Reserve Stock',
    confirmVariant: 'accent',
  },
  rejectCounter: {
    title: 'Reject Seller Counteroffer',
    description:
      'Decline this counteroffer without affecting your other active requests.',
    confirmLabel: 'Reject Counteroffer',
    confirmVariant: 'danger',
  },
  confirm: {
    title: 'Confirm Stock Reservation',
    description:
      'Confirm this accepted reservation before it expires to hold the stock for order fulfillment.',
    confirmLabel: 'Confirm Reservation',
    confirmVariant: 'accent',
  },
  cancel: {
    title: 'Cancel Purchase Request',
    description:
      'Cancel this request and atomically release any reserved stock back to the seller.',
    confirmLabel: 'Cancel Request',
    confirmVariant: 'danger',
  },
};

export default function RequestDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [syncingReservation, setSyncingReservation] = useState(false);

  const [noteAction, setNoteAction] = useState(null);
  const [submittingAction, setSubmittingAction] = useState(false);
  const [counterModalOpen, setCounterModalOpen] = useState(false);
  const [txModalOpen, setTxModalOpen] = useState(false);

  const fetchRequest = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getRequestById(id);
      setRequest(response?.data?.request || null);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load purchase request details.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchRequest();
  }, [fetchRequest]);

  const handleSyncReservationStatus = useCallback(async () => {
    setSyncingReservation(true);
    try {
      await getReservationStatus(id);
      const updated = await getRequestById(id);
      setRequest(updated?.data?.request || null);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to sync reservation status.'));
    } finally {
      setSyncingReservation(false);
    }
  }, [id]);

  const buyerId =
    typeof request?.buyer === 'object' ? request?.buyer?._id : request?.buyer;
  const sellerId =
    typeof request?.seller === 'object' ? request?.seller?._id : request?.seller;
  const isBuyer = Boolean(user && buyerId && user._id === buyerId && canBuy(user));
  const isSeller = Boolean(user && sellerId && user._id === sellerId && canSell(user));

  async function handleConfirmNoteAction(message) {
    if (!noteAction || !request) return;
    setSubmittingAction(true);

    try {
      let res;
      if (noteAction === 'accept') res = await acceptPurchaseRequest(request._id, message);
      else if (noteAction === 'reject') res = await rejectPurchaseRequest(request._id, message);
      else if (noteAction === 'acceptCounter') res = await acceptCounteroffer(request._id, message);
      else if (noteAction === 'rejectCounter') res = await rejectCounteroffer(request._id, message);
      else if (noteAction === 'confirm') res = await confirmReservation(request._id, message);
      else if (noteAction === 'cancel') res = await cancelPurchaseRequest(request._id, message);

      toast.success(res?.message || 'Request updated successfully');
      if (res?.data?.request) {
        setRequest(res.data.request);
      } else {
        await fetchRequest();
      }
      setNoteAction(null);
    } catch (err) {
      const msg = extractErrorMessage(err, 'Action could not be completed.');
      toast.error(msg);
      // Re-sync request on conflict/expiry (409) so UI displays the latest state immediately
      if (err?.response?.status === 409) {
        await fetchRequest();
      }
    } finally {
      setSubmittingAction(false);
    }
  }

  const inv = request?.inventory || {};
  const unit = inv.unit || 'units';
  const counterparty = isBuyer ? request?.seller : request?.buyer;
  const counterpartyLabel = isBuyer ? 'Seller Business' : 'Buyer Business';
  const modalMeta = noteAction ? NOTE_MODAL_CONFIG[noteAction] : null;

  const effectiveQty =
    request?.agreedQuantity ?? request?.counterOfferQuantity ?? request?.requestedQuantity;
  const effectivePrice =
    request?.agreedUnitPrice ?? request?.counterOfferPrice ?? request?.proposedPrice;

  return (
    <MainLayout>
      <PageHeader
        eyebrow="Request & Negotiation"
        title={inv.productName ? `Request: ${inv.productName}` : 'Purchase Request Details'}
        description={
          request
            ? `Created ${formatDateTime(request.createdAt)} · Current status: ${request.status}`
            : ''
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={isSeller ? '/requests/received' : '/requests/sent'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{isSeller ? 'Received Requests' : 'Sent Requests'}</span>
            </Link>

            {isBuyer && request?.requirement?._id ? (
              <Link
                to={`/requests/requirement/${request.requirement._id}/offers`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-navy-800"
              >
                <GitCompare className="h-4 w-4" aria-hidden="true" />
                <span>Compare Offers</span>
              </Link>
            ) : null}
          </div>
        }
      />

      {loading ? (
        <LoadingSpinner fullHeight label="Loading purchase request..." />
      ) : error ? (
        <ErrorState
          title="Unable to load request"
          message={error}
          onRetry={fetchRequest}
        />
      ) : request ? (
        <div className="space-y-6">
          {/* Reservation & Expiry Banner */}
          <ReservationCountdown
            status={request.status}
            reservationExpiresAt={request.reservationExpiresAt}
            reservedStockQuantity={request.reservedStockQuantity}
            unit={unit}
            confirmedAt={request.confirmedAt}
            expiredAt={request.expiredAt}
            refreshing={syncingReservation}
            onRefreshStatus={handleSyncReservationStatus}
          />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Left: Offer Summary + Action Bar + Chronological History */}
            <div className="space-y-6 lg:col-span-2">
              <Card
                title="Offer & Negotiation Terms"
                actions={<StatusBadge status={request.status} />}
              >
                <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                      Initial Qty
                    </dt>
                    <dd className="mt-1 font-semibold text-navy-900">
                      {request.requestedQuantity} {unit}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                      Initial Price
                    </dt>
                    <dd className="mt-1 font-semibold text-slate-800">
                      {formatCurrency(request.proposedPrice)}/{unit}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                      Active Offer Qty
                    </dt>
                    <dd className="mt-1 font-bold text-navy-900">
                      {effectiveQty} {unit}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                      Active Unit Price
                    </dt>
                    <dd className="mt-1 font-bold text-emerald-700">
                      {formatCurrency(effectivePrice)}/{unit}
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-3.5 text-xs">
                  <span>
                    Total Amount:{' '}
                    <strong className="text-base text-navy-900">
                      {formatCurrency(request.totalProposedAmount)}
                    </strong>
                  </span>
                  {request.status === 'Buyer Confirmed' ? (
                    <span className="font-medium text-emerald-700">
                      Reservation confirmed — ready to create a fulfillment transaction
                    </span>
                  ) : null}
                </div>

                {/* Role-Specific Actions */}
                <div className="mt-5 flex flex-wrap gap-2.5 border-t border-slate-100 pt-4">
                  {(isBuyer || isSeller) && request.status === 'Buyer Confirmed' ? (
                    <Button
                      variant="accent"
                      size="sm"
                      onClick={() => setTxModalOpen(true)}
                    >
                      <ReceiptText className="h-4 w-4" aria-hidden="true" />
                      <span>Create Transaction</span>
                    </Button>
                  ) : null}
                  {isSeller && request.status === 'Pending' ? (
                    <Button
                      variant="accent"
                      size="sm"
                      onClick={() => setNoteAction('accept')}
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>Accept &amp; Reserve Stock</span>
                    </Button>
                  ) : null}

                  {isSeller &&
                  ['Pending', 'Counter Offered'].includes(request.status) ? (
                    <>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => setCounterModalOpen(true)}
                      >
                        <Repeat className="h-4 w-4" aria-hidden="true" />
                        <span>Submit Counteroffer</span>
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setNoteAction('reject')}
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>Reject Request</span>
                      </Button>
                    </>
                  ) : null}

                  {isBuyer && request.status === 'Counter Offered' ? (
                    <>
                      <Button
                        variant="accent"
                        size="sm"
                        onClick={() => setNoteAction('acceptCounter')}
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Accept Counteroffer</span>
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setNoteAction('rejectCounter')}
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>Reject Counteroffer</span>
                      </Button>
                    </>
                  ) : null}

                  {isBuyer && request.status === 'Accepted' ? (
                    <Button
                      variant="accent"
                      size="sm"
                      onClick={() => setNoteAction('confirm')}
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>Confirm Reservation</span>
                    </Button>
                  ) : null}

                  {isBuyer &&
                  ['Pending', 'Counter Offered', 'Accepted'].includes(
                    request.status
                  ) ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setNoteAction('cancel')}
                    >
                      <span>Cancel Request</span>
                    </Button>
                  ) : null}
                </div>
              </Card>

              <Card
                title="Negotiation History"
                subtitle="Complete chronological audit trail of offers, responses, and reservations."
              >
                <NegotiationTimeline
                  history={request.negotiationHistory}
                  unit={unit}
                />
              </Card>
            </div>

            {/* Right: Counterparty, Listing & Requirement Links */}
            <div className="space-y-6">
              {counterparty ? (
                <Card title={counterpartyLabel}>
                  <div className="space-y-2 text-xs text-slate-600">
                    <p className="flex items-center gap-1.5 text-sm font-bold text-navy-900">
                      <Building2 className="h-4 w-4" aria-hidden="true" />
                      <span>{counterparty.businessName}</span>
                    </p>
                    <p>Contact: {counterparty.ownerName}</p>
                    <p className="flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{counterparty.location}</span>
                    </p>
                    <p className="inline-flex items-center gap-1 font-medium text-amber-700">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                      {(counterparty.averageRating || 0).toFixed(1)} (
                      {counterparty.totalReviews || 0} reviews)
                    </p>
                    {counterparty?._id && String(counterparty._id) !== String(user?._id) ? (
                      <div className="pt-2">
                        <Link
                          to={`/messages?userId=${counterparty._id}&requestId=${request._id}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                        >
                          <MessageSquare className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                          <span>{isBuyer ? 'Message Seller' : 'Message Buyer'}</span>
                        </Link>
                      </div>
                    ) : null}
                  </div>
                </Card>
              ) : null}

              {inv._id ? (
                <Card title="Inventory Listing">
                  <div className="space-y-2.5 text-xs text-slate-600">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to={`/inventory/${inv._id}`}
                        className="flex items-center gap-1.5 text-sm font-bold text-navy-900 hover:underline"
                      >
                        <Package className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{inv.productName}</span>
                      </Link>
                      <StatusBadge status={inv.status} />
                    </div>
                    <p>
                      Listed Price:{' '}
                      <strong className="text-emerald-700">
                        {formatCurrency(inv.sellingPrice)}/{unit}
                      </strong>
                    </p>
                    <p>
                      Stock: <strong>{inv.availableQuantity}</strong> on hand ·{' '}
                      <strong>{inv.reservedQuantity || 0}</strong> reserved
                    </p>
                    <Link
                      to={`/inventory/${inv._id}`}
                      className="inline-block pt-1 font-semibold text-emerald-700 hover:underline"
                    >
                      Open Listing Details
                    </Link>
                  </div>
                </Card>
              ) : null}

              {request.requirement?._id ? (
                <Card title="Linked Requirement">
                  <div className="space-y-2 text-xs text-slate-600">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        to={`/requirements/${request.requirement._id}`}
                        className="text-sm font-bold text-navy-900 hover:underline"
                      >
                        {request.requirement.productName}
                      </Link>
                      <StatusBadge status={request.requirement.status} />
                    </div>
                    <p>
                      Needed: {request.requirement.remainingQuantity} /{' '}
                      {request.requirement.requiredQuantity}{' '}
                      {request.requirement.unit}
                    </p>
                    <p>
                      Target Price: {formatCurrency(request.requirement.targetPrice)}/
                      {request.requirement.unit}
                    </p>
                  </div>
                </Card>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <ActionNoteModal
        isOpen={Boolean(noteAction)}
        title={modalMeta?.title || ''}
        description={modalMeta?.description || ''}
        confirmLabel={modalMeta?.confirmLabel || 'Confirm'}
        confirmVariant={modalMeta?.confirmVariant || 'primary'}
        loading={submittingAction}
        onConfirm={handleConfirmNoteAction}
        onCancel={() => setNoteAction(null)}
      />

      <CounterofferModal
        isOpen={counterModalOpen}
        request={request}
        onClose={() => setCounterModalOpen(false)}
        onSuccess={(updatedReq) => {
          setCounterModalOpen(false);
          if (updatedReq) {
            setRequest(updatedReq);
          } else {
            fetchRequest();
          }
        }}
      />

      <CreateTransactionModal
        isOpen={txModalOpen}
        purchaseRequest={request}
        onClose={() => setTxModalOpen(false)}
        onSuccess={(createdTx) => {
          setTxModalOpen(false);
          if (createdTx?._id) {
            navigate(`/transactions/${createdTx._id}`);
          }
        }}
      />
    </MainLayout>
  );
}

