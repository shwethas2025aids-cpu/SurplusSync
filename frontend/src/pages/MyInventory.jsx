import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  Package,
  PlusCircle,
  Power,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  deleteInventoryListing,
  getMyInventoryListings,
  toggleInventoryStatus,
} from '../services/inventoryService';
import {
  INVENTORY_SORT_OPTIONS,
  INVENTORY_STATUSES,
} from '../validation/inventorySchemas';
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

function TableSkeleton() {
  return (
    <div className="space-y-3" aria-label="Loading inventory listings">
      {[1, 2, 3, 4].map((idx) => (
        <div
          key={idx}
          className="h-16 animate-pulse rounded-xl border border-slate-200 bg-white"
        />
      ))}
    </div>
  );
}

export default function MyInventory() {
  const navigate = useNavigate();

  const [listings, setListings] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Query state aligned with Backend inventoryQuerySchema
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [categoryInput, setCategoryInput] = useState('');
  const [appliedCategory, setAppliedCategory] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [page, setPage] = useState(1);

  // Action states
  const [togglingId, setTogglingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchListings = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response = await getMyInventoryListings({
        search: appliedSearch,
        category: appliedCategory,
        status: statusFilter,
        sortBy,
        page,
        limit: 10,
      });

      const data = response?.data || {};
      setListings(data.items || []);
      setPagination(
        data.pagination || {
          total: 0,
          page,
          limit: 10,
          totalPages: 1,
        }
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load your inventory listings.'));
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, appliedCategory, statusFilter, sortBy, page]);

  useEffect(() => {
    fetchListings();
  }, [fetchListings]);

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

  async function handleToggleVisibility(listing) {
    const nextStatus = listing.status === 'Inactive' ? 'Available' : 'Inactive';
    setTogglingId(listing._id);
    try {
      const response = await toggleInventoryStatus(listing._id, nextStatus);
      toast.success(
        response?.message ||
          `Listing marked as ${nextStatus}.`
      );
      await fetchListings();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to update listing status.'));
    } finally {
      setTogglingId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const response = await deleteInventoryListing(deleteTarget._id);
      toast.success(response?.message || 'Inventory listing deleted.');
      setDeleteTarget(null);

      // Go back one page if deleting the last row on page > 1
      if (listings.length === 1 && page > 1) {
        setPage((prev) => prev - 1);
      } else {
        await fetchListings();
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete inventory listing.'));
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
        eyebrow="Seller Inventory"
        title="My Inventory Listings"
        description="Search, filter, update stock or pricing, and manage active or inactive surplus lots."
        actions={
          <Link
            to="/inventory/add"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            <span>Add Inventory</span>
          </Link>
        }
      />

      {/* Search, Filters & Sorting */}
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
              placeholder="Search product name or description..."
              aria-label="Search inventory"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          <input
            type="text"
            value={categoryInput}
            onChange={(e) => setCategoryInput(e.target.value)}
            placeholder="Filter by category..."
            aria-label="Filter by category"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          />

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by status"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          >
            <option value="">All Statuses</option>
            {INVENTORY_STATUSES.map((status) => (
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
            aria-label="Sort inventory"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          >
            {INVENTORY_SORT_OPTIONS.map((opt) => (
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
              {pagination.total} listing{pagination.total === 1 ? '' : 's'} found
            </span>
          </div>
        </form>
      </Card>

      {loading ? (
        <TableSkeleton />
      ) : error ? (
        <ErrorState
          title="Could not load inventory listings"
          message={error}
          onRetry={fetchListings}
        />
      ) : listings.length === 0 ? (
        <EmptyState
          icon={Package}
          title={hasActiveFilters ? 'No matching listings found' : 'No inventory listings yet'}
          description={
            hasActiveFilters
              ? 'Try adjusting or clearing your search and status filters.'
              : 'Create your first surplus inventory listing to connect with matching B2B buyers.'
          }
          actionLabel={hasActiveFilters ? 'Reset Filters' : 'Add Inventory'}
          onAction={
            hasActiveFilters ? handleResetFilters : () => navigate('/inventory/add')
          }
        />
      ) : (
        <div className="space-y-4">
          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs md:block">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3.5">Product</th>
                    <th className="px-4 py-3.5">Category & Location</th>
                    <th className="px-4 py-3.5">Stock (Avail / Res)</th>
                    <th className="px-4 py-3.5">Selling Price</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {listings.map((item) => {
                    const thumb = item.images?.[0]?.url;
                    const unreserved = Math.max(
                      0,
                      (item.availableQuantity || 0) - (item.reservedQuantity || 0)
                    );
                    const canToggle =
                      (item.reservedQuantity || 0) === 0 &&
                      ['Available', 'Inactive'].includes(item.status);
                    const canDelete = (item.reservedQuantity || 0) === 0;

                    return (
                      <tr key={item._id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            {thumb ? (
                              <img
                                src={thumb}
                                alt={item.productName}
                                className="h-11 w-11 shrink-0 rounded-lg border border-slate-200 object-cover"
                              />
                            ) : (
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-400">
                                <Package className="h-5 w-5" aria-hidden="true" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <Link
                                to={`/inventory/${item._id}`}
                                className="block max-w-[220px] truncate font-semibold text-navy-900 hover:underline"
                              >
                                {item.productName}
                              </Link>
                              <p className="text-xs text-slate-500">
                                {item.condition}
                                {item.expiryDate
                                  ? ` · Exp ${formatDate(item.expiryDate)}`
                                  : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          <p className="font-medium text-slate-800">{item.category}</p>
                          <p className="mt-0.5">{item.pickupLocation}</p>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <p className="font-semibold text-slate-900">
                            {unreserved} free / {item.availableQuantity} {item.unit}
                          </p>
                          <p className="mt-0.5 text-slate-500">
                            Reserved: {item.reservedQuantity || 0} {item.unit}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <p className="font-semibold text-emerald-700">
                            {formatCurrency(item.sellingPrice)} / {item.unit}
                          </p>
                          <p className="mt-0.5 text-slate-400 line-through">
                            Orig: {formatCurrency(item.originalPrice)}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge status={item.status} />
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              to={`/matching/inventory/${item._id}`}
                              title="Find matching buyer requirements"
                              aria-label={`Find buyer matches for ${item.productName}`}
                              className="rounded-lg border border-slate-200 p-1.5 text-emerald-700 hover:bg-emerald-50"
                            >
                              <Sparkles className="h-4 w-4" aria-hidden="true" />
                            </Link>
                            <Link
                              to={`/inventory/${item._id}`}
                              title="View details"
                              aria-label={`View details for ${item.productName}`}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-navy-900"
                            >
                              <Eye className="h-4 w-4" aria-hidden="true" />
                            </Link>
                            <Link
                              to={`/inventory/${item._id}/edit`}
                              title="Edit listing"
                              aria-label={`Edit ${item.productName}`}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-navy-900"
                            >
                              <Edit3 className="h-4 w-4" aria-hidden="true" />
                            </Link>
                            {canToggle ? (
                              <button
                                type="button"
                                disabled={togglingId === item._id}
                                onClick={() => handleToggleVisibility(item)}
                                title={
                                  item.status === 'Inactive'
                                    ? 'Activate listing'
                                    : 'Deactivate listing'
                                }
                                aria-label={
                                  item.status === 'Inactive'
                                    ? `Activate ${item.productName}`
                                    : `Deactivate ${item.productName}`
                                }
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-amber-700 disabled:opacity-50"
                              >
                                <Power className="h-4 w-4" aria-hidden="true" />
                              </button>
                            ) : null}
                            <button
                              type="button"
                              disabled={!canDelete}
                              onClick={() => setDeleteTarget(item)}
                              title={
                                canDelete
                                  ? 'Delete listing'
                                  : 'Cannot delete while stock is reserved'
                              }
                              aria-label={`Delete ${item.productName}`}
                              className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="space-y-3 md:hidden">
            {listings.map((item) => {
              const canToggle =
                (item.reservedQuantity || 0) === 0 &&
                ['Available', 'Inactive'].includes(item.status);
              const canDelete = (item.reservedQuantity || 0) === 0;

              return (
                <Card key={item._id}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        to={`/inventory/${item._id}`}
                        className="block truncate text-base font-semibold text-navy-900 hover:underline"
                      >
                        {item.productName}
                      </Link>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {item.category} · {item.pickupLocation}
                      </p>
                    </div>
                    <StatusBadge status={item.status} />
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
                    <div>
                      <span className="text-slate-500">Stock:</span>{' '}
                      <strong className="text-slate-900">
                        {item.availableQuantity} {item.unit}
                      </strong>
                      <p className="text-slate-500">Reserved: {item.reservedQuantity || 0}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Price:</span>{' '}
                      <strong className="text-emerald-700">
                        {formatCurrency(item.sellingPrice)}
                      </strong>
                      <p className="text-slate-400">Orig: {formatCurrency(item.originalPrice)}</p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link
                      to={`/inventory/${item._id}`}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
                    >
                      Details
                    </Link>
                    <Link
                      to={`/inventory/${item._id}/edit`}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
                    >
                      Edit
                    </Link>
                    {canToggle ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={togglingId === item._id}
                        onClick={() => handleToggleVisibility(item)}
                      >
                        {item.status === 'Inactive' ? 'Activate' : 'Deactivate'}
                      </Button>
                    ) : null}
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={!canDelete}
                      onClick={() => setDeleteTarget(item)}
                    >
                      Delete
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Pagination */}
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
        isOpen={Boolean(deleteTarget)}
        title="Delete Inventory Listing"
        message={
          deleteTarget
            ? `Are you sure you want to permanently delete "${deleteTarget.productName}"? Associated uploaded images will also be removed.`
            : ''
        }
        confirmLabel="Delete Listing"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </MainLayout>
  );
}

