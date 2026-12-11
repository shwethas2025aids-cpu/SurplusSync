import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  ReceiptText,
  Search,
  Truck,
  XCircle,
} from 'lucide-react';
import {
  cancelTransaction,
  getSellerTransactions,
} from '../services/transactionService';
import {
  CANCELLABLE_TRANSACTION_STATUSES,
  SELLER_TRANSITIONS,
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
import UpdateFulfillmentModal from '../components/transactions/UpdateFulfillmentModal';
import ActionNoteModal from '../components/requests/ActionNoteModal';

function TxSkeleton() {
  return (
    <div className="space-y-3" aria-label="Loading seller transactions">
      {[1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white"
        />
      ))}
    </div>
  );
}

export default function SellerTransactions() {
  const navigate = useNavigate();

  const [transactions, setTransactions] = useState([]);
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

  const [updateTargetTx, setUpdateTargetTx] = useState(null);
  const [cancelTargetTx, setCancelTargetTx] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getSellerTransactions({
        status: statusFilter,
        page,
        limit: 10,
      });
      const data = response?.data || {};
      setTransactions(data.items || []);
      setPagination(
        data.pagination || { total: 0, page, limit: 10, totalPages: 1 }
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to fetch seller transactions.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  const displayedTransactions = useMemo(() => {
    const query = searchInput.trim().toLowerCase();
    const filtered = query
      ? transactions.filter((tx) => {
          const prod = (tx.inventory?.productName || '').toLowerCase();
          const buyerName = (tx.buyer?.businessName || '').toLowerCase();
          return prod.includes(query) || buyerName.includes(query);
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

  async function handleConfirmCancel(reason) {
    if (!cancelTargetTx) return;
    setCancelling(true);
    try {
      const response = await cancelTransaction(cancelTargetTx._id, reason);
      toast.success(
        response?.message || 'Transaction cancelled and reserved stock released.'
      );
      setCancelTargetTx(null);
      await fetchTransactions();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to cancel transaction.'));
    } finally {
      setCancelling(false);
    }
  }

  return (
    <MainLayout>
      <PageHeader
        eyebrow="Seller Fulfillment"
        title="Seller Transactions"
        description="Manage confirmed B2B orders, advance fulfillment steps, and monitor stock settlement."
        actions={
          <Link
            to="/requests/received"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <span>Received Requests</span>
          </Link>
        }
      />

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
              placeholder="Search visible by product or buyer..."
              aria-label="Search seller transactions"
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
            aria-label="Sort seller transactions"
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
          title="Could not load seller transactions"
          message={error}
          onRetry={fetchTransactions}
        />
      ) : displayedTransactions.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title={
            statusFilter || searchInput
              ? 'No matching seller transactions'
              : 'No seller transactions yet'
          }
          description="Confirmed buyer reservations converted to orders will appear here for fulfillment updates."
          actionLabel={statusFilter || searchInput ? 'Clear Filters' : 'View Received Requests'}
          onAction={() => {
            if (statusFilter || searchInput) {
              setStatusFilter('');
              setSearchInput('');
              setPage(1);
            } else {
              navigate('/requests/received');
            }
          }}
        />
      ) : (
        <div className="space-y-4">
          {displayedTransactions.map((tx) => {
            const inv = tx.inventory || {};
            const buyer = tx.buyer || {};
            const unit = inv.unit || 'units';
            const nextSteps = SELLER_TRANSITIONS[tx.status] || [];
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
                        Buyer: <strong className="text-slate-900">{buyer.businessName}</strong>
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

                    <p className="text-xs text-slate-500">
                      Updated {formatDateTime(tx.updatedAt || tx.createdAt)}
                      {tx.stockSettled ? ' · Stock settled' : ' · Reserved for order'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/transactions/${tx._id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Details</span>
                    </Link>

                    {nextSteps.length > 0 ? (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => setUpdateTargetTx(tx)}
                      >
                        <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Update Status</span>
                      </Button>
                    ) : null}

                    {canCancel ? (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setCancelTargetTx(tx)}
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

      <UpdateFulfillmentModal
        isOpen={Boolean(updateTargetTx)}
        transaction={updateTargetTx}
        onClose={() => setUpdateTargetTx(null)}
        onSuccess={() => {
          setUpdateTargetTx(null);
          fetchTransactions();
        }}
      />

      <ActionNoteModal
        isOpen={Boolean(cancelTargetTx)}
        title="Cancel Pre-Dispatch Transaction"
        description="Cancelling before dispatch atomically releases this order’s reserved stock back to your available listing quantity."
        confirmLabel="Cancel & Release Stock"
        confirmVariant="danger"
        messageLabel="Reason for Cancellation (Optional)"
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onCancel={() => setCancelTargetTx(null)}
      />
    </MainLayout>
  );
}

