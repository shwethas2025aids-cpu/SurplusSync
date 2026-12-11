import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Edit3,
  Eye,
  GitCompare,
  PlusCircle,
  Search,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  closeRequirement,
  deleteRequirement,
  getMyRequirements,
} from '../services/requirementService';
import {
  REQUIREMENT_SORT_OPTIONS,
  REQUIREMENT_STATUSES,
} from '../validation/requirementSchemas';
import { extractErrorMessage } from '../services/api';
import { formatCurrency, formatDate } from '../utils/formatters';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import StatusBadge from '../components/common/StatusBadge';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import ConfirmDialog from '../components/common/ConfirmDialog';

function RequirementsSkeleton() {
  return (
    <div className="space-y-3" aria-label="Loading buyer requirements">
      {[1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white"
        />
      ))}
    </div>
  );
}

export default function Requirements() {
  const navigate = useNavigate();

  const [requirements, setRequirements] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Query filters matching requirementQuerySchema
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [categoryInput, setCategoryInput] = useState('');
  const [appliedCategory, setAppliedCategory] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [page, setPage] = useState(1);

  const [closeTarget, setCloseTarget] = useState(null);
  const [closing, setClosing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchRequirements = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getMyRequirements({
        search: appliedSearch,
        category: appliedCategory,
        status: statusFilter,
        sortBy,
        page,
        limit: 10,
      });

      const data = response?.data || {};
      setRequirements(data.items || []);
      setPagination(
        data.pagination || {
          total: 0,
          page,
          limit: 10,
          totalPages: 1,
        }
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load your buyer requirements.'));
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, appliedCategory, statusFilter, sortBy, page]);

  useEffect(() => {
    fetchRequirements();
  }, [fetchRequirements]);

  function handleApplyFilters(event) {
    event.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
    setAppliedCategory(categoryInput.trim());
  }

  function handleResetFilters() {
    setSearchInput('');
    setAppliedSearch('');
    setCategoryInput('');
    setAppliedCategory('');
    setStatusFilter('');
    setSortBy('newest');
    setPage(1);
  }

  async function handleConfirmClose() {
    if (!closeTarget) return;
    setClosing(true);
    try {
      const response = await closeRequirement(closeTarget._id);
      toast.success(response?.message || 'Buyer requirement closed.');
      setCloseTarget(null);
      await fetchRequirements();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to close requirement.'));
    } finally {
      setClosing(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const response = await deleteRequirement(deleteTarget._id);
      toast.success(response?.message || 'Buyer requirement deleted.');
      setDeleteTarget(null);
      if (requirements.length === 1 && page > 1) {
        setPage((p) => p - 1);
      } else {
        await fetchRequirements();
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete requirement.'));
    } finally {
      setDeleting(false);
    }
  }

  const hasActiveFilters = Boolean(
    appliedSearch || appliedCategory || statusFilter || sortBy !== 'newest'
  );

  return (
    <MainLayout>
      <PageHeader
        eyebrow="Buyer Procurement"
        title="My Buyer Requirements"
        description="Post sourcing requirements, track split fulfillment, and run transparent rule-based supplier matching."
        actions={
          <Link
            to="/requirements/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            <span>Create Requirement</span>
          </Link>
        }
      />

      {/* Search, Filters & Sort */}
      <Card className="mb-6">
        <form
          onSubmit={handleApplyFilters}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
        >
          <div className="relative lg:col-span-2">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search requirement product or description..."
              aria-label="Search requirements"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          <input
            type="text"
            value={categoryInput}
            onChange={(e) => setCategoryInput(e.target.value)}
            placeholder="Category (exact)..."
            aria-label="Filter by category"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          />

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by requirement status"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          >
            <option value="">All Statuses</option>
            {REQUIREMENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
            }}
            aria-label="Sort requirements"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          >
            {REQUIREMENT_SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-5">
            <Button type="submit" variant="primary" size="sm">
              Apply Filters
            </Button>
            {hasActiveFilters ? (
              <Button type="button" variant="secondary" size="sm" onClick={handleResetFilters}>
                Clear Filters
              </Button>
            ) : null}
            <span className="ml-auto text-xs font-medium text-slate-500">
              {pagination.total} requirement{pagination.total === 1 ? '' : 's'}
            </span>
          </div>
        </form>
      </Card>

      {loading ? (
        <RequirementsSkeleton />
      ) : error ? (
        <ErrorState
          title="Could not load requirements"
          message={error}
          onRetry={fetchRequirements}
        />
      ) : requirements.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={hasActiveFilters ? 'No matching requirements found' : 'No buyer requirements yet'}
          description={
            hasActiveFilters
              ? 'Try clearing or widening your search and status filters.'
              : 'Post your first procurement requirement to let SurplusSync score matching surplus lots.'
          }
          actionLabel={hasActiveFilters ? 'Reset Filters' : 'Create Requirement'}
          onAction={
            hasActiveFilters ? handleResetFilters : () => navigate('/requirements/new')
          }
        />
      ) : (
        <div className="space-y-4">
          {requirements.map((reqItem) => {
            const totalQty = reqItem.requiredQuantity || 1;
            const fulfilledQty = reqItem.fulfilledQuantity || 0;
            const pct = Math.min(100, Math.round((fulfilledQty / totalQty) * 100));
            const canEdit = reqItem.status !== 'Fulfilled';
            const canClose = ['Open', 'Partially Fulfilled'].includes(reqItem.status);
            const canDelete = fulfilledQty === 0;
            const canFindMatches = ['Open', 'Partially Fulfilled'].includes(reqItem.status);

            return (
              <Card key={reqItem._id}>
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Link
                        to={`/requirements/${reqItem._id}`}
                        className="text-base font-semibold text-navy-900 hover:underline"
                      >
                        {reqItem.productName}
                      </Link>
                      <StatusBadge status={reqItem.status} />
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {reqItem.category}
                      </span>
                    </div>

                    <p className="line-clamp-2 text-xs text-slate-600">
                      {reqItem.description}
                    </p>

                    <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
                      <span>
                        Qty:{' '}
                        <strong className="text-slate-900">
                          {reqItem.requiredQuantity} {reqItem.unit}
                        </strong>{' '}
                        ({reqItem.remainingQuantity} remaining)
                      </span>
                      <span>
                        Target:{' '}
                        <strong className="text-emerald-700">
                          {formatCurrency(reqItem.targetPrice)}/{reqItem.unit}
                        </strong>{' '}
                        (Max budget: {formatCurrency(reqItem.maximumBudget)})
                      </span>
                      <span>Location: {reqItem.preferredLocation}</span>
                      <span>Required by: {formatDate(reqItem.requiredByDate)}</span>
                    </div>

                    <div className="max-w-md pt-1">
                      <div className="mb-1 flex justify-between text-[11px] font-medium text-slate-500">
                        <span>Fulfillment Progress</span>
                        <span>
                          {fulfilledQty}/{reqItem.requiredQuantity} {reqItem.unit} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full rounded-full bg-emerald-600 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Row Actions */}
                  <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                    {canFindMatches ? (
                      <Link
                        to={`/matching/requirement/${reqItem._id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Find Matches</span>
                      </Link>
                    ) : null}

                    <Link
                      to={`/requests/requirement/${reqItem._id}/offers`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                    >
                      <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Compare Offers</span>
                    </Link>

                    <Link
                      to={`/requirements/${reqItem._id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Details</span>
                    </Link>

                    {canEdit ? (
                      <Link
                        to={`/requirements/${reqItem._id}/edit`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </Link>
                    ) : null}

                    {canClose ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setCloseTarget(reqItem)}
                      >
                        <XCircle className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                        <span>Close</span>
                      </Button>
                    ) : null}

                    {canDelete ? (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setDeleteTarget(reqItem)}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Delete</span>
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

      <ConfirmDialog
        isOpen={Boolean(closeTarget)}
        title="Close Buyer Requirement"
        message={
          closeTarget
            ? `Close "${closeTarget.productName}"? Fulfilled quantity history will be preserved, and you can reopen it later if needed.`
            : ''
        }
        confirmLabel="Close Requirement"
        confirmVariant="primary"
        loading={closing}
        onConfirm={handleConfirmClose}
        onCancel={() => setCloseTarget(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete Buyer Requirement"
        message={
          deleteTarget
            ? `Are you sure you want to permanently delete "${deleteTarget.productName}"?`
            : ''
        }
        confirmLabel="Delete Requirement"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </MainLayout>
  );
}

