import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  GitCompare,
  ReceiptText,
  Search,
  Send,
  XCircle,
} from 'lucide-react';
import {
  acceptCounteroffer,
  cancelPurchaseRequest,
  confirmReservation,
  getSentRequests,
  rejectCounteroffer,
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
import CreateTransactionModal from '../components/transactions/CreateTransactionModal';

function RequestsSkeleton() {
  return (
    <div className="space-y-3" aria-label="Loading sent purchase requests">
      {[1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white"
        />
      ))}
    </div>
  );
}

const MODAL_META = {
  acceptCounter: {
    title: 'Accept Seller Counteroffer',
    description:
      'Accepting reserves the counteroffered quantity from the seller immediately and starts your confirmation window.',
    confirmLabel: 'Accept & Reserve Stock',
    confirmVariant: 'accent',
  },
  rejectCounter: {
    title: 'Reject Seller Counteroffer',
    description:
      'Decline this counteroffer. Other independent requests you sent to different sellers stay active.',
    confirmLabel: 'Reject Counteroffer',
    confirmVariant: 'danger',
  },
  confirmReservation: {
    title: 'Confirm Reservation',
    description:
      'Lock your accepted reservation before expiry so the order can proceed to transaction completion in Phase 10.',
    confirmLabel: 'Confirm Reservation',
    confirmVariant: 'accent',
  },
  cancelRequest: {
    title: 'Cancel Purchase Request',
    description:
      'Cancel this request. If stock was already reserved upon acceptance, it will be released immediately.',
    confirmLabel: 'Cancel Request',
    confirmVariant: 'danger',
  },
};

export default function SentRequests() {
  const navigate = useNavigate();
  const [requests, setRequests] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Server filters + local search/sort
  const [statusFilter, setStatusFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [page, setPage] = useState(1);

  // Action modal state
  const [activeAction, setActiveAction] = useState(null); // { type, request }
  const [submittingAction, setSubmittingAction] = useState(false);
  const [txTargetRequest, setTxTargetRequest] = useState(null);

  const fetchSentRequests = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getSentRequests({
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
      setError(extractErrorMessage(err, 'Failed to fetch sent purchase requests.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page]);

  useEffect(() => {
    fetchSentRequests();
  }, [fetchSentRequests]);

  const displayedRequests = useMemo(() => {
    const query = searchInput.trim().toLowerCase();
    const filtered = query
      ? requests.filter((req) => {
          const prod = (req.inventory?.productName || '').toLowerCase();
          const sellerName = (req.seller?.businessName || '').toLowerCase();
          const reqName = (req.requirement?.productName || '').toLowerCase();
          return (
            prod.includes(query) ||
            sellerName.includes(query) ||
            reqName.includes(query)
          );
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

  async function handleConfirmAction(message) {
    if (!activeAction) return;
    const { type, request } = activeAction;
    setSubmittingAction(true);

    try {
      let res;
      if (type === 'acceptCounter') {
        res = await acceptCounteroffer(request._id, message);
      } else if (type === 'rejectCounter') {
        res = await rejectCounteroffer(request._id, message);
      } else if (type === 'confirmReservation') {
        res = await confirmReservation(request._id, message);
      } else if (type === 'cancelRequest') {
        res = await cancelPurchaseRequest(request._id, message);
      }

      toast.success(res?.message || 'Request updated successfully');
      setActiveAction(null);
      await fetchSentRequests();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to process request action.'));
    } finally {
      setSubmittingAction(false);
    }
  }

  const currentModalMeta = activeAction ? MODAL_META[activeAction.type] : null;

  return (
    <MainLayout>
      <PageHeader
        eyebrow="Buyer Procurement"
        title="Sent Purchase Requests"
        description="Track independent requests across sellers, review counteroffers, and confirm stock reservations."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              to="/requirements"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <span>My Requirements</span>
            </Link>
            <Link
              to="/marketplace"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <span>Explore Marketplace</span>
            </Link>
          </div>
        }
      />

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
              placeholder="Filter visible by product or seller..."
              aria-label="Search sent requests"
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
            <option value="">All Request Statuses</option>
            {REQUEST_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort sent requests"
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
        <RequestsSkeleton />
      ) : error ? (
        <ErrorState
          title="Could not load sent requests"
          message={error}
          onRetry={fetchSentRequests}
        />
      ) : displayedRequests.length === 0 ? (
        <EmptyState
          icon={Send}
          title={
            statusFilter || searchInput
              ? 'No matching sent requests'
              : 'No purchase requests sent yet'
          }
          description="Send purchase requests from Matching Results or any available Inventory listing."
          actionLabel={
            statusFilter || searchInput ? 'Clear Filters' : 'Browse Marketplace'
          }
          onAction={() => {
            if (statusFilter || searchInput) {
              setStatusFilter('');
              setSearchInput('');
              setPage(1);
            } else {
              navigate('/marketplace');
            }
          }}
        />
      ) : (
        <div className="space-y-4">
          {displayedRequests.map((reqItem) => {
            const inv = reqItem.inventory || {};
            const seller = reqItem.seller || {};
            const unit = inv.unit || 'units';
            const canCancel = ['Pending', 'Counter Offered', 'Accepted'].includes(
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
                        Seller:{' '}
                        <strong className="text-slate-900">
                          {seller.businessName || 'Seller'}
                        </strong>
                        {seller.location ? ` (${seller.location})` : ''}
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

                    {reqItem.counterOfferPrice !== null &&
                    reqItem.counterOfferPrice !== undefined ? (
                      <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs text-indigo-900">
                        <strong>Seller Counteroffer:</strong>{' '}
                        {reqItem.counterOfferQuantity || reqItem.requestedQuantity} {unit} at{' '}
                        <strong>
                          {formatCurrency(reqItem.counterOfferPrice)}/{unit}
                        </strong>
                        {reqItem.sellerResponse ? ` — "${reqItem.sellerResponse}"` : ''}
                      </div>
                    ) : null}

                    {reqItem.status === 'Accepted' && reqItem.reservationExpiresAt ? (
                      <p className="flex items-center gap-1.5 text-xs font-medium text-sky-800">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          Confirm reservation before{' '}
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
                      {reqItem.requirement?._id ? (
                        <>
                          <Link
                            to={`/requirements/${reqItem.requirement._id}`}
                            className="font-semibold text-emerald-700 hover:underline"
                          >
                            Requirement: {reqItem.requirement.productName}
                          </Link>
                          <Link
                            to={`/requests/requirement/${reqItem.requirement._id}/offers`}
                            className="inline-flex items-center gap-1 font-semibold text-indigo-700 hover:underline"
                          >
                            <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Compare Offers</span>
                          </Link>
                        </>
                      ) : null}
                      <span>Sent {formatDateTime(reqItem.createdAt)}</span>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                    <Link
                      to={`/requests/${reqItem._id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Timeline &amp; Details</span>
                    </Link>

                    {reqItem.status === 'Counter Offered' ? (
                      <>
                        <Button
                          variant="accent"
                          size="sm"
                          onClick={() =>
                            setActiveAction({ type: 'acceptCounter', request: reqItem })
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Accept Counteroffer</span>
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() =>
                            setActiveAction({ type: 'rejectCounter', request: reqItem })
                          }
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reject</span>
                        </Button>
                      </>
                    ) : null}

                    {reqItem.status === 'Buyer Confirmed' ? (
                      <Button
                        variant="accent"
                        size="sm"
                        onClick={() => setTxTargetRequest(reqItem)}
                      >
                        <ReceiptText className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Create Transaction</span>
                      </Button>
                    ) : null}

                    {reqItem.status === 'Accepted' ? (
                      <Button
                        variant="accent"
                        size="sm"
                        onClick={() =>
                          setActiveAction({
                            type: 'confirmReservation',
                            request: reqItem,
                          })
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
                          setActiveAction({ type: 'cancelRequest', request: reqItem })
                        }
                      >
                        Cancel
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

      <ActionNoteModal
        isOpen={Boolean(activeAction)}
        title={currentModalMeta?.title || ''}
        description={currentModalMeta?.description || ''}
        confirmLabel={currentModalMeta?.confirmLabel || 'Confirm'}
        confirmVariant={currentModalMeta?.confirmVariant || 'primary'}
        loading={submittingAction}
        onConfirm={handleConfirmAction}
        onCancel={() => setActiveAction(null)}
      />

      <CreateTransactionModal
        isOpen={Boolean(txTargetRequest)}
        purchaseRequest={txTargetRequest}
        onClose={() => setTxTargetRequest(null)}
        onSuccess={(createdTx) => {
          setTxTargetRequest(null);
          if (createdTx?._id) {
            navigate(`/transactions/${createdTx._id}`);
          }
        }}
      />
    </MainLayout>
  );
}
