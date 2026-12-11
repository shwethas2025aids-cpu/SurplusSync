import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  PlusCircle,
  ReceiptText,
  Search,
  XCircle,
} from 'lucide-react';
import {
  cancelTransaction,
  confirmDeliveryAndComplete,
  getBuyerTransactions,
} from '../services/transactionService';
import { getSentRequests } from '../services/requestService';
import {
  CANCELLABLE_TRANSACTION_STATUSES,
  COMPLETABLE_TRANSACTION_STATUSES,
  TRANSACTION_SORT_OPTIONS,
  TRANSACTION_STATUSES,
} from '../validation/transactionSchemas';
import { extractErrorMessage } from '../services/api';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import StatusBadge from '../components/common/StatusBadge';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import CreateTransactionModal from '../components/transactions/CreateTransactionModal';
import ActionNoteModal from '../components/requests/ActionNoteModal';

function TxSkeleton() {
  return (
    <div className="space-y-3" aria-label="Loading buyer transactions">
      {[1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white"
        />
      ))}
    </div>
  );
}

export default function BuyerTransactions() {
  const navigate = useNavigate();

  const [transactions, setTransactions] = useState([]);
  const [confirmedRequests, setConfirmedRequests] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [statusFilter, setStatusFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [page, setPage] = useState(1);

  const [createTargetRequest, setCreateTargetRequest] = useState(null);
  const [noteAction, setNoteAction] = useState(null); // { type: 'complete' | 'cancel', tx }
  const [submittingNote, setSubmittingNote] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [txRes, confirmedRes] = await Promise.all([
        getBuyerTransactions({ status: statusFilter, page, limit: 10 }),
        getSentRequests({ status: 'Buyer Confirmed', limit: 20, page: 1 }),
      ]);

      const txData = txRes?.data || {};
      const loadedTx = txData.items || [];
      setTransactions(loadedTx);
      setPagination(
        txData.pagination || { total: 0, page, limit: 10, totalPages: 1 }
      );

      // Show Buyer Confirmed requests that do not already have a loaded transaction
      const allConfirmed = confirmedRes?.data?.items || [];
      const existingReqIds = new Set(
        loadedTx.map((t) =>
          typeof t.purchaseRequest === 'object'
            ? t.purchaseRequest?._id
            : t.purchaseRequest
        )
      );
      setConfirmedRequests(
        allConfirmed.filter((req) => !existingReqIds.has(req._id))
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to fetch buyer transactions.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const displayedTransactions = useMemo(() => {
    const query = searchInput.trim().toLowerCase();
    const filtered = query
      ? transactions.filter((tx) => {
          const prod = (tx.inventory?.productName || '').toLowerCase();
          const sellerName = (tx.seller?.businessName || '').toLowerCase();
          return prod.includes(query) || sellerName.includes(query);
        })
      : transactions;

    const sorted = [...filtered];
    if (sortBy === 'oldest') {
      sorted.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    } else if (sortBy === 'amount_desc') {
      sorted.sort((a, b) => (b.totalAmount || 0) - (a.totalAmount || 0));
    } else if (sortBy === 'amount_asc') {
      sorted.sort((a, b) => (a.totalAmount || 0) - (b.totalAmount || 0));
    }
    return sorted;
  }, [transactions, searchInput, sortBy]);

  async function handleConfirmNoteAction(message) {
    if (!noteAction) return;
    const { type, tx } = noteAction;
    setSubmittingNote(true);
    try {
      const response =
        type === 'complete'
          ? await confirmDeliveryAndComplete(tx._id, message)
          : await cancelTransaction(tx._id, message);

      toast.success(response?.message || 'Transaction updated');
      setNoteAction(null);
      await fetchData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to update transaction.'));
    } finally {
      setSubmittingNote(false);
    }
  }

  return (
    <MainLayout>
      <PageHeader
        eyebrow="Buyer Orders"
        title="Buyer Transactions"
        description="Track active fulfillment milestones, confirm received deliveries, and inspect completed trades."
        actions={
          <Link
            to="/requests/sent"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <span>Sent Requests</span>
          </Link>
        }
      />

      {/* Eligible Buyer Confirmed Reservations Ready for Transaction */}
      {!loading && confirmedRequests.length > 0 ? (
        <Card
          title="Confirmed Reservations Ready to Convert"
          subtitle="Create a transaction record to track seller pickup and delivery progress."
          className="mb-6 border-emerald-200 bg-emerald-50/40"
        >
          <div className="space-y-3">
            {confirmedRequests.map((reqItem) => {
              const inv = reqItem.inventory || {};
              const unit = inv.unit || 'units';
              const qty = reqItem.agreedQuantity || reqItem.requestedQuantity;
              const price = reqItem.agreedUnitPrice ?? reqItem.proposedPrice;

              return (
                <div
                  key={reqItem._id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-white p-3.5 text-xs"
                >
                  <div>
                    <Link
                      to={`/requests/${reqItem._id}`}
                      className="text-sm font-bold text-navy-900 hover:underline"
                    >
                      {inv.productName}
                    </Link>
                    <p className="mt-0.5 text-slate-600">
                      Seller: <strong>{reqItem.seller?.businessName}</strong> · {qty} {unit} at{' '}
                      <strong className="text-emerald-700">
                        {formatCurrency(price)}/{unit}
                      </strong>{' '}
                      (Total: {formatCurrency(qty * price)})
                    </p>
                  </div>
                  <Button
                    variant="accent"
                    size="sm"
                    onClick={() => setCreateTargetRequest(reqItem)}
                  >
                    <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Create Transaction</span>
                  </Button>
                </div>
              );
            })}
          </div>
        </Card>
      ) : null}

      {/* Filter & Search Bar */}
      <Card className="mb-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search visible by product or seller..."
              aria-label="Search buyer transactions"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by transaction status"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          >
            <option value="">All Statuses</option>
            {TRANSACTION_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort buyer transactions"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          >
            {TRANSACTION_SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {loading ? (
        <TxSkeleton />
      ) : error ? (
        <ErrorState
          title="Could not load buyer transactions"
          message={error}
          onRetry={fetchData}
        />
      ) : displayedTransactions.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title={
            statusFilter || searchInput
              ? 'No matching transactions found'
              : 'No buyer transactions yet'
          }
          description="Confirm an accepted seller reservation and create a transaction to begin tracking order fulfillment."
          actionLabel={statusFilter || searchInput ? 'Clear Filters' : 'View Sent Requests'}
          onAction={() => {
            if (statusFilter || searchInput) {
              setStatusFilter('');
              setSearchInput('');
              setPage(1);
            } else {
              navigate('/requests/sent');
            }
          }}
        />
      ) : (
        <div className="space-y-4">
          {displayedTransactions.map((tx) => {
            const inv = tx.inventory || {};
            const seller = tx.seller || {};
            const unit = inv.unit || 'units';
            const canComplete = COMPLETABLE_TRANSACTION_STATUSES.includes(tx.status);
            const canCancel = CANCELLABLE_TRANSACTION_STATUSES.includes(tx.status);

            return (
              <Card key={tx._id}>
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Link
                        to={`/transactions/${tx._id}`}
                        className="text-base font-bold text-navy-900 hover:underline"
                      >
                        {inv.productName || 'Transaction'}
                      </Link>
                      <StatusBadge status={tx.status} />
                    </div>

                    <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
                      <span>
                        Seller: <strong className="text-slate-900">{seller.businessName}</strong>
                      </span>
                      <span>
                        Quantity:{' '}
                        <strong>
                          {tx.quantity} {unit}
                        </strong>{' '}
                        at{' '}
                        <strong className="text-emerald-700">
                          {formatCurrency(tx.agreedUnitPrice)}/{unit}
                        </strong>
                      </span>
                      <span>
                        Total:{' '}
                        <strong className="text-navy-900">
                          {formatCurrency(tx.totalAmount)}
                        </strong>
                      </span>
                    </div>

                    {tx.pickupDetails?.location ? (
                      <p className="text-xs text-slate-500">
                        Pickup: {tx.pickupDetails.location}
                        {tx.pickupDetails.referenceCode
                          ? ` · Ref: ${tx.pickupDetails.referenceCode}`
                          : ''}
                      </p>
                    ) : null}

                    <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-500">
                      {tx.purchaseRequest?._id ? (
                        <Link
                          to={`/requests/${tx.purchaseRequest._id}`}
                          className="font-semibold text-navy-900 hover:underline"
                        >
                          Source Request
                        </Link>
                      ) : null}
                      {tx.requirement?._id ? (
                        <Link
                          to={`/requirements/${tx.requirement._id}`}
                          className="font-semibold text-emerald-700 hover:underline"
                        >
                          Requirement: {tx.requirement.productName}
                        </Link>
                      ) : null}
                      <span>Created {formatDateTime(tx.createdAt)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/transactions/${tx._id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Details &amp; History</span>
                    </Link>

                    {canComplete ? (
                      <Button
                        variant="accent"
                        size="sm"
                        onClick={() => setNoteAction({ type: 'complete', tx })}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Confirm Delivery</span>
                      </Button>
                    ) : null}

                    {canCancel ? (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setNoteAction({ type: 'cancel', tx })}
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Cancel</span>
                      </Button>
                    ) : null}
                  </div>
                </div>
              </Card>
            );
          })}

          {pagination.totalPages > 1 ? (
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
              <p className="text-xs text-slate-600">
                Page <strong className="text-navy-900">{pagination.page}</strong> of{' '}
                <strong className="text-navy-900">{pagination.totalPages}</strong>
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Previous</span>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                >
                  <span>Next</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      <CreateTransactionModal
        isOpen={Boolean(createTargetRequest)}
        purchaseRequest={createTargetRequest}
        onClose={() => setCreateTargetRequest(null)}
        onSuccess={(createdTx) => {
          setCreateTargetRequest(null);
          if (createdTx?._id) {
            navigate(`/transactions/${createdTx._id}`);
          } else {
            fetchData();
          }
        }}
      />

      <ActionNoteModal
        isOpen={Boolean(noteAction)}
        title={
          noteAction?.type === 'complete'
            ? 'Confirm Delivery & Complete Order'
            : 'Cancel Pre-Dispatch Transaction'
        }
        description={
          noteAction?.type === 'complete'
            ? 'Confirm receipt of goods. This completes the transaction, settles reserved inventory stock permanently, and updates requirement fulfillment.'
            : 'Pre-dispatch cancellation stops this order and atomically releases the reserved stock back to the seller’s available inventory.'
        }
        confirmLabel={
          noteAction?.type === 'complete'
            ? 'Confirm & Complete'
            : 'Cancel & Release Stock'
        }
        confirmVariant={noteAction?.type === 'complete' ? 'accent' : 'danger'}
        messageLabel={
          noteAction?.type === 'complete'
            ? 'Delivery Inspection Note (Optional)'
            : 'Cancellation Reason (Optional)'
        }
        loading={submittingNote}
        onConfirm={handleConfirmNoteAction}
        onCancel={() => setNoteAction(null)}
      />
    </MainLayout>
  );
}

