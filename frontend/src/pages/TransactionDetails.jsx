import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardList,
  MapPin,
  MessageSquare,
  Package,
  Truck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  cancelTransaction,
  confirmDeliveryAndComplete,
  getTransactionById,
} from '../services/transactionService';
import { getBusinessReviews } from '../services/reviewService';
import {
  CANCELLABLE_TRANSACTION_STATUSES,
  COMPLETABLE_TRANSACTION_STATUSES,
  SELLER_TRANSITIONS,
} from '../validation/transactionSchemas';
import { extractErrorMessage } from '../services/api';
import { canBuy, canSell } from '../utils/roleHelpers';
import { formatCurrency, formatDate, formatDateTime } from '../utils/formatters';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import StatusBadge from '../components/common/StatusBadge';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorState from '../components/common/ErrorState';
import TransactionTimeline from '../components/transactions/TransactionTimeline';
import UpdateFulfillmentModal from '../components/transactions/UpdateFulfillmentModal';
import ActionNoteModal from '../components/requests/ActionNoteModal';
import ReviewCard from '../components/reviews/ReviewCard';
import ReviewForm from '../components/reviews/ReviewForm';

export default function TransactionDetails() {
  const { id } = useParams();
  const { user } = useAuth();

  const [transaction, setTransaction] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [noteAction, setNoteAction] = useState(null); // 'complete' | 'cancel'
  const [submittingNote, setSubmittingNote] = useState(false);
  const [existingReview, setExistingReview] = useState(null);

  const fetchTransaction = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getTransactionById(id);
      const tx = response?.data?.transaction || null;
      setTransaction(tx);

      if (tx?.status === 'Completed') {
        const sId = typeof tx.seller === 'object' ? tx.seller?._id : tx.seller;
        if (sId) {
          const revRes = await getBusinessReviews(sId, { page: 1, limit: 50 }).catch(() => null);
          const matched = (revRes?.data?.items || []).find(
            (r) => String(r.transaction) === String(tx._id)
          );
          setExistingReview(matched || null);
        }
      } else {
        setExistingReview(null);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to fetch transaction details.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchTransaction();
  }, [fetchTransaction]);

  const buyerId =
    typeof transaction?.buyer === 'object'
      ? transaction?.buyer?._id
      : transaction?.buyer;
  const sellerId =
    typeof transaction?.seller === 'object'
      ? transaction?.seller?._id
      : transaction?.seller;

  const isBuyer = Boolean(user && buyerId && user._id === buyerId && canBuy(user));
  const isSeller = Boolean(user && sellerId && user._id === sellerId && canSell(user));

  async function handleConfirmNoteAction(message) {
    if (!noteAction || !transaction) return;
    setSubmittingNote(true);
    try {
      const response =
        noteAction === 'complete'
          ? await confirmDeliveryAndComplete(transaction._id, message)
          : await cancelTransaction(transaction._id, message);

      toast.success(response?.message || 'Transaction updated');
      if (response?.data?.transaction) {
        setTransaction(response.data.transaction);
      } else {
        await fetchTransaction();
      }
      setNoteAction(null);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to process transaction update.'));
    } finally {
      setSubmittingNote(false);
    }
  }

  const inv = transaction?.inventory || {};
  const reqDoc = transaction?.requirement;
  const prDoc = transaction?.purchaseRequest;
  const unit = inv.unit || 'units';
  const sellerNextSteps = transaction
    ? SELLER_TRANSITIONS[transaction.status] || []
    : [];
  const canSellerAdvance = isSeller && sellerNextSteps.length > 0;
  const canBuyerComplete =
    isBuyer &&
    transaction &&
    COMPLETABLE_TRANSACTION_STATUSES.includes(transaction.status);
  const canCancel =
    (isBuyer || isSeller) &&
    transaction &&
    CANCELLABLE_TRANSACTION_STATUSES.includes(transaction.status);

  return (
    <MainLayout>
      <PageHeader
        eyebrow="Order & Fulfillment"
        title={inv.productName ? `Order: ${inv.productName}` : 'Transaction Details'}
        description={
          transaction
            ? `Created ${formatDateTime(transaction.createdAt)} · Current status: ${transaction.status}`
            : ''
        }
        actions={
          <Link
            to={isSeller && !isBuyer ? '/transactions/seller' : '/transactions/buyer'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Transactions</span>
          </Link>
        }
      />

      {loading ? (
        <LoadingSpinner fullHeight label="Loading transaction details..." />
      ) : error ? (
        <ErrorState
          title="Could not load transaction"
          message={error}
          onRetry={fetchTransaction}
        />
      ) : transaction ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Left: Order Totals, Pickup Details, Actions, History */}
            <div className="space-y-6 lg:col-span-2">
              <Card
                title="Order Summary & Stock Settlement"
                actions={<StatusBadge status={transaction.status} />}
              >
                <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                      Quantity
                    </dt>
                    <dd className="mt-1 font-bold text-navy-900">
                      {transaction.quantity} {unit}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                      Agreed Unit Price
                    </dt>
                    <dd className="mt-1 font-semibold text-emerald-700">
                      {formatCurrency(transaction.agreedUnitPrice)}/{unit}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                      Total Amount
                    </dt>
                    <dd className="mt-1 font-bold text-navy-900">
                      {formatCurrency(transaction.totalAmount)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                      Stock Accounting
                    </dt>
                    <dd className="mt-1 text-xs font-semibold text-slate-800">
                      {transaction.status === 'Completed'
                        ? 'Settled (deducted from inventory)'
                        : transaction.status === 'Cancelled'
                          ? 'Released back to listing'
                          : 'Held in reservedQuantity'}
                    </dd>
                  </div>
                </dl>

                {/* Pickup Details */}
                <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
                  <p className="font-semibold uppercase tracking-wider text-slate-600">
                    Pickup &amp; Logistics Details
                  </p>
                  <div className="mt-2 grid grid-cols-1 gap-2 text-slate-700 sm:grid-cols-2">
                    <p className="flex items-start gap-1.5">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>
                        Location:{' '}
                        <strong>
                          {transaction.pickupDetails?.location ||
                            inv.pickupLocation ||
                            'Not specified'}
                        </strong>
                      </span>
                    </p>
                    <p className="flex items-start gap-1.5">
                      <Calendar className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>
                        Scheduled:{' '}
                        <strong>
                          {transaction.pickupDetails?.scheduledDate
                            ? formatDate(transaction.pickupDetails.scheduledDate)
                            : 'Not scheduled'}
                        </strong>
                      </span>
                    </p>
                  </div>
                  {transaction.pickupDetails?.referenceCode ? (
                    <p className="mt-1.5 text-slate-700">
                      Reference Code:{' '}
                      <strong className="font-mono">
                        {transaction.pickupDetails.referenceCode}
                      </strong>
                    </p>
                  ) : null}
                  {transaction.pickupDetails?.instructions ? (
                    <p className="mt-1.5 text-slate-600">
                      Instructions: {transaction.pickupDetails.instructions}
                    </p>
                  ) : null}
                </div>

                {/* Action Bar */}
                {(canSellerAdvance || canBuyerComplete || canCancel) ? (
                  <div className="mt-5 flex flex-wrap gap-2.5 border-t border-slate-100 pt-4">
                    {canSellerAdvance ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => setUpdateModalOpen(true)}
                      >
                        <Truck className="h-4 w-4" aria-hidden="true" />
                        <span>Update Fulfillment Status</span>
                      </Button>
                    ) : null}

                    {canBuyerComplete ? (
                      <Button
                        variant="accent"
                        size="sm"
                        onClick={() => setNoteAction('complete')}
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Confirm Delivery &amp; Complete</span>
                      </Button>
                    ) : null}

                    {canCancel ? (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setNoteAction('cancel')}
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>Cancel Pre-Dispatch Order</span>
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </Card>

              <Card
                title="Fulfillment Status History"
                subtitle="Chronological backend status transitions recorded for this transaction."
              >
                <TransactionTimeline history={transaction.statusHistory} />
              </Card>

              {transaction.status === 'Completed' && (isBuyer || existingReview) ? (
                <Card
                  title="Seller Trade Review"
                  subtitle={
                    existingReview
                      ? 'Verified buyer feedback recorded for this completed transaction.'
                      : 'Leave a rating and review for the seller based on this completed trade.'
                  }
                  actions={
                    sellerId ? (
                      <Link
                        to={`/businesses/${sellerId}/reviews`}
                        className="text-xs font-semibold text-emerald-700 hover:underline"
                      >
                        All Seller Reviews
                      </Link>
                    ) : null
                  }
                >
                  {existingReview ? (
                    <ReviewCard review={existingReview} />
                  ) : isBuyer ? (
                    <ReviewForm
                      transactionId={transaction._id}
                      sellerName={transaction.seller?.businessName || 'Seller'}
                      onReviewSubmitted={(data) => {
                        if (data?.review) {
                          setExistingReview(data.review);
                        } else {
                          fetchTransaction();
                        }
                      }}
                    />
                  ) : null}
                </Card>
              ) : null}
            </div>

            {/* Right: Parties, Listing, Request & Requirement */}
            <div className="space-y-6">
              <Card title="Trading Participants">
                <div className="space-y-4 text-xs text-slate-600">
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Buyer
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-navy-900">
                      <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{transaction.buyer?.businessName}</span>
                    </p>
                    <p className="mt-0.5">
                      {transaction.buyer?.ownerName} · {transaction.buyer?.location}
                    </p>
                  </div>

                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Seller
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-navy-900">
                      <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{transaction.seller?.businessName}</span>
                    </p>
                    <p className="mt-0.5">
                      {transaction.seller?.ownerName} · {transaction.seller?.location}
                    </p>
                  </div>

                  {(isBuyer || isSeller) && (buyerId || sellerId) ? (
                    <Link
                      to={`/messages?userId=${isBuyer ? sellerId : buyerId}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span>{isBuyer ? 'Message Seller' : 'Message Buyer'}</span>
                    </Link>
                  ) : null}
                </div>
              </Card>

              {inv._id ? (
                <Card title="Inventory Listing">
                  <div className="space-y-2 text-xs text-slate-600">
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
                    <p>Category: {inv.category}</p>
                    <Link
                      to={`/inventory/${inv._id}`}
                      className="inline-block font-semibold text-emerald-700 hover:underline"
                    >
                      Inspect Listing &amp; Live Stock
                    </Link>
                  </div>
                </Card>
              ) : null}

              {prDoc?._id ? (
                <Card title="Linked Request & Requirement">
                  <div className="space-y-3 text-xs text-slate-600">
                    <div>
                      <p className="font-semibold text-slate-800">Source Purchase Request</p>
                      <Link
                        to={`/requests/${prDoc._id}`}
                        className="mt-0.5 inline-block font-semibold text-navy-900 hover:underline"
                      >
                        View Negotiation History ({prDoc.status})
                      </Link>
                    </div>

                    {reqDoc?._id ? (
                      <div className="border-t border-slate-100 pt-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <Link
                            to={`/requirements/${reqDoc._id}`}
                            className="flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                          >
                            <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{reqDoc.productName}</span>
                          </Link>
                          <StatusBadge status={reqDoc.status} />
                        </div>
                        <p className="mt-1">
                          Requirement Progress: {reqDoc.fulfilledQuantity} /{' '}
                          {reqDoc.requiredQuantity} {reqDoc.unit} ({reqDoc.remainingQuantity}{' '}
                          remaining)
                        </p>
                      </div>
                    ) : null}
                  </div>
                </Card>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <UpdateFulfillmentModal
        isOpen={updateModalOpen}
        transaction={transaction}
        onClose={() => setUpdateModalOpen(false)}
        onSuccess={(updatedTx) => {
          setUpdateModalOpen(false);
          if (updatedTx) {
            setTransaction(updatedTx);
          } else {
            fetchTransaction();
          }
        }}
      />

      <ActionNoteModal
        isOpen={Boolean(noteAction)}
        title={
          noteAction === 'complete'
            ? 'Confirm Delivery & Complete Order'
            : 'Cancel Pre-Dispatch Transaction'
        }
        description={
          noteAction === 'complete'
            ? 'Confirming delivery marks this order Completed, permanently deducts reserved inventory stock, and credits any linked buyer requirement.'
            : 'Pre-dispatch cancellation stops this order and releases reserved stock back to available inventory.'
        }
        confirmLabel={
          noteAction === 'complete' ? 'Confirm & Complete' : 'Cancel & Release Stock'
        }
        confirmVariant={noteAction === 'complete' ? 'accent' : 'danger'}
        messageLabel={
          noteAction === 'complete'
            ? 'Delivery Confirmation Note (Optional)'
            : 'Cancellation Reason (Optional)'
        }
        loading={submittingNote}
        onConfirm={handleConfirmNoteAction}
        onCancel={() => setNoteAction(null)}
      />
    </MainLayout>
  );
}

