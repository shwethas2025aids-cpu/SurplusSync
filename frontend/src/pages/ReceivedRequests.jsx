import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Inbox,
  Repeat,
  Search,
  XCircle,
} from 'lucide-react';
import {
  acceptPurchaseRequest,
  getReceivedRequests,
  rejectPurchaseRequest,
} from '../services/requestService';
import { REQUEST_SORT_OPTIONS, REQUEST_STATUSES } from '../validation/requestSchemas';
import { extractErrorMessage } from '../services/api';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import StatusBadge from '../components/common/StatusBadge';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import ActionNoteModal from '../components/requests/ActionNoteModal';
import CounterofferModal from '../components/requests/CounterofferModal';

function ReceivedSkeleton() {
  return (
    <div className="space-y-3" aria-label="Loading received requests">
      {[1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white"
        />
      ))}
    </div>
  );
}

export default function ReceivedRequests() {
  const [requests, setRequests] = useState([]);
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

  const [activeNoteAction, setActiveNoteAction] = useState(null); // { type: 'accept' | 'reject', request }
  const [submittingNote, setSubmittingNote] = useState(false);
  const [counterTarget, setCounterTarget] = useState(null);

  const fetchReceivedRequests = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getReceivedRequests({
        status: statusFilter,
        page,
        limit: 10,
      });
      const data = response?.data || {};
      setRequests(data.items || []);
      setPagination(
        data.pagination || {
          total: 0,
          page,
          limit: 10,
          totalPages: 1,
        }
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load incoming purchase requests.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page]);

  useEffect(() => {
    fetchReceivedRequests();
  }, [fetchReceivedRequests]);

  const displayedRequests = useMemo(() => {
    const query = searchInput.trim().toLowerCase();
    const filtered = query
      ? requests.filter((req) => {
          const prod = (req.inventory?.productName || '').toLowerCase();
          const buyerName = (req.buyer?.businessName || '').toLowerCase();
          return prod.includes(query) || buyerName.includes(query);
        })
      : requests;

    const sorted = [...filtered];
    if (sortBy === 'oldest') {
      sorted.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    } else if (sortBy === 'amount_desc') {
      sorted.sort((a, b) => (b.totalProposedAmount || 0) - (a.totalProposedAmount || 0));
    } else if (sortBy === 'amount_asc') {
      sorted.sort((a, b) => (a.totalProposedAmount || 0) - (b.totalProposedAmount || 0));
    }
    return sorted;
  }, [requests, searchInput, sortBy]);

  async function handleConfirmNoteAction(message) {
    if (!activeNoteAction) return;
    const { type, request } = activeNoteAction;
    setSubmittingNote(true);
    try {
      const response =
        type === 'accept'
          ? await acceptPurchaseRequest(request._id, message)
          : await rejectPurchaseRequest(request._id, message);

      toast.success(response?.message || 'Purchase request updated');
      setActiveNoteAction(null);
      await fetchReceivedRequests();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to process seller response.'));
    } finally {
      setSubmittingNote(false);
    }
  }

  return (
    <MainLayout>
      <PageHeader
        eyebrow="Seller Fulfillment"
        title="Received Purchase Requests"
        description="Accept offers to reserve stock atomically, submit counteroffers, or decline requests independently."
        actions={
          <Link
            to="/inventory/my-listings"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <span>My Inventory</span>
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
              placeholder="Filter visible by product or buyer..."
              aria-label="Search received requests"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by request status"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          >
            <option value="">All Statuses</option>
            {REQUEST_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort received requests"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          >
            {REQUEST_SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {loading ? (
        <ReceivedSkeleton />
      ) : error ? (
        <ErrorState
          title="Could not load received requests"
          message={error}
          onRetry={fetchReceivedRequests}
        />
      ) : displayedRequests.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={
            statusFilter || searchInput
              ? 'No matching received requests'
              : 'No incoming purchase requests yet'
          }
          description="Incoming buyer offers and counteroffer negotiations for your surplus listings will appear here."
          actionLabel={statusFilter || searchInput ? 'Clear Filters' : undefined}
          onAction={
            statusFilter || searchInput
              ? () => {
                  setStatusFilter('');
                  setSearchInput('');
                  setPage(1);
                }
              : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {displayedRequests.map((reqItem) => {
            const inv = reqItem.inventory || {};
            const buyer = reqItem.buyer || {};
            const unit = inv.unit || 'units';
            const canAccept = reqItem.status === 'Pending';
            const canRejectOrCounter = ['Pending', 'Counter Offered'].includes(
              reqItem.status
            );

            return (
              <Card key={reqItem._id}>
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Link
                        to={`/requests/${reqItem._id}`}
                        className="text-base font-bold text-navy-900 hover:underline"
                      >
                        {inv.productName || 'Inventory Listing'}
                      </Link>
                      <StatusBadge status={reqItem.status} />
                      {reqItem.reservedStockQuantity > 0 ? (
                        <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-800 ring-1 ring-sky-200">
                          {reqItem.reservedStockQuantity} {unit} Reserved
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
                      <span>
                        Buyer:{' '}
                        <strong className="text-slate-900">
                          {buyer.businessName || 'Buyer'}
                        </strong>
                        {buyer.location ? ` (${buyer.location})` : ''}
                      </span>
                      <span>
                        Requested:{' '}
                        <strong>
                          {reqItem.requestedQuantity} {unit}
                        </strong>{' '}
                        at{' '}
                        <strong className="text-emerald-700">
                          {formatCurrency(reqItem.proposedPrice)}/{unit}
                        </strong>
                      </span>
                      <span>
                        Total:{' '}
                        <strong className="text-navy-900">
                          {formatCurrency(reqItem.totalProposedAmount)}
                        </strong>
                      </span>
                    </div>

                    {reqItem.message ? (
                      <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                        Buyer note: &ldquo;{reqItem.message}&rdquo;
                      </p>
                    ) : null}

                    {reqItem.status === 'Counter Offered' &&
                    reqItem.counterOfferPrice !== null ? (
                      <p className="text-xs font-medium text-indigo-800">
                        Your counteroffer:{' '}
                        {reqItem.counterOfferQuantity || reqItem.requestedQuantity} {unit}{' '}
                        at {formatCurrency(reqItem.counterOfferPrice)}/{unit} (awaiting
                        buyer response)
                      </p>
                    ) : null}

                    {reqItem.status === 'Accepted' && reqItem.reservationExpiresAt ? (
                      <p className="flex items-center gap-1.5 text-xs font-medium text-sky-800">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          Reservation awaiting buyer confirmation until{' '}
                          {formatDateTime(reqItem.reservationExpiresAt)}
                        </span>
                      </p>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-500">
                      {inv._id ? (
                        <Link
                          to={`/inventory/${inv._id}`}
                          className="font-semibold text-navy-900 hover:underline"
                        >
                          View Listing
                        </Link>
                      ) : null}
                      <span>Received {formatDateTime(reqItem.createdAt)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                    <Link
                      to={`/requests/${reqItem._id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Timeline &amp; Details</span>
                    </Link>

                    {canAccept ? (
                      <Button
                        variant="accent"
                        size="sm"
                        onClick={() =>
                          setActiveNoteAction({ type: 'accept', request: reqItem })
                        }
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Accept</span>
                      </Button>
                    ) : null}

                    {canRejectOrCounter ? (
                      <>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => setCounterTarget(reqItem)}
                        >
                          <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Counteroffer</span>
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() =>
                            setActiveNoteAction({ type: 'reject', request: reqItem })
                          }
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reject</span>
                        </Button>
                      </>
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

      <ActionNoteModal
        isOpen={Boolean(activeNoteAction)}
        title={
          activeNoteAction?.type === 'accept'
            ? 'Accept Request & Reserve Stock'
            : 'Reject Purchase Request'
        }
        description={
          activeNoteAction?.type === 'accept'
            ? `Accepting will atomically reserve ${
                activeNoteAction?.request?.requestedQuantity
              } ${
                activeNoteAction?.request?.inventory?.unit || 'units'
              } and set a confirmation deadline for the buyer.`
            : 'Declining affects only this request; any other offers remain untouched.'
        }
        confirmLabel={
          activeNoteAction?.type === 'accept'
            ? 'Accept & Reserve'
            : 'Reject Request'
        }
        confirmVariant={activeNoteAction?.type === 'accept' ? 'accent' : 'danger'}
        messageLabel={
          activeNoteAction?.type === 'accept'
            ? 'Confirmation Note (Optional)'
            : 'Reason for Rejection (Optional)'
        }
        loading={submittingNote}
        onConfirm={handleConfirmNoteAction}
        onCancel={() => setActiveNoteAction(null)}
      />

      <CounterofferModal
        isOpen={Boolean(counterTarget)}
        request={counterTarget}
        onClose={() => setCounterTarget(null)}
        onSuccess={() => {
          setCounterTarget(null);
          fetchReceivedRequests();
        }}
      />
    </MainLayout>
  );
}

