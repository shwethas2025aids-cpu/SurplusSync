import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Package,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  deleteAdminInventory,
  getAdminInventory,
} from '../services/adminService';
import { extractErrorMessage } from '../services/api';
import { formatCurrency } from '../utils/formatters';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import StatusBadge from '../components/common/StatusBadge';
import LoadingSpinner from '../components/common/LoadingSpinner';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import ConfirmDialog from '../components/common/ConfirmDialog';

const ADMIN_INVENTORY_STATUSES = [
  'Available',
  'Partially Reserved',
  'Reserved',
  'Sold',
  'Expired',
  'Inactive',
];

export default function AdminInventory() {
  const [items, setItems] = useState([]);
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [categoryInput, setCategoryInput] = useState('');
  const [appliedCategory, setAppliedCategory] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchInventory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getAdminInventory({
        search: appliedSearch || undefined,
        category: appliedCategory || undefined,
        status: statusFilter || undefined,
        page,
        limit: 10,
      });
      const data = response?.data || {};
      setItems(data.items || []);
      setPagination(data.pagination || { total: 0, page, limit: 10, totalPages: 1 });
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load platform inventory.'));
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, appliedCategory, statusFilter, page]);

  useEffect(() => {
    fetchInventory();
  }, [fetchInventory]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
    setAppliedCategory(categoryInput.trim());
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await deleteAdminInventory(deleteTarget._id);
      toast.success(res?.message || 'Inventory listing removed by administrator.');
      setDeleteTarget(null);
      await fetchInventory();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to remove inventory listing.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Admin Console"
          title="Platform Inventory Management"
          subtitle="Inspect all seller surplus listings and remove unreserved non-compliant lots safely."
          actions={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={fetchInventory}
              disabled={loading}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Refresh</span>
            </Button>
          }
        />

        {/* Filters */}
        <Card>
          <form
            onSubmit={handleSearchSubmit}
            className="grid grid-cols-1 gap-3 md:grid-cols-4"
          >
            <div className="relative md:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search product, description, or pickup location..."
                aria-label="Search platform inventory"
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <input
              type="text"
              value={categoryInput}
              onChange={(e) => setCategoryInput(e.target.value)}
              placeholder="Exact category filter..."
              aria-label="Filter by category"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
            />

            <div className="flex gap-2">
              <select
                aria-label="Filter by listing status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-emerald-600 focus:outline-none"
              >
                <option value="">All Statuses</option>
                {ADMIN_INVENTORY_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <Button type="submit" variant="primary" size="sm">
                Apply
              </Button>
            </div>
          </form>
        </Card>

        <Card>
          {loading ? (
            <div className="py-12">
              <LoadingSpinner label="Loading platform inventory..." />
            </div>
          ) : error ? (
            <ErrorState
              title="Could not load inventory"
              message={error}
              onRetry={fetchInventory}
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={Package}
              title="No matching inventory listings"
              description="Adjust your search or status filter criteria."
            />
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-slate-500">
                Showing {items.length} of {pagination.total} listing(s)
              </p>

              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Product &amp; Category</th>
                      <th className="px-4 py-3">Seller</th>
                      <th className="px-4 py-3">Stock (Avail / Rsv)</th>
                      <th className="px-4 py-3">Selling Price</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {items.map((item) => {
                      const seller = typeof item.seller === 'object' ? item.seller : null;
                      const hasReserved = (item.reservedQuantity || 0) > 0;

                      return (
                        <tr key={item._id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <Link
                              to={`/inventory/${item._id}`}
                              className="font-semibold text-navy-900 hover:underline"
                            >
                              {item.productName}
                            </Link>
                            <p className="text-xs text-slate-500">
                              {item.category} · {item.pickupLocation}
                            </p>
                          </td>

                          <td className="px-4 py-3 text-xs">
                            <p className="font-medium text-slate-800">
                              {seller?.businessName || 'Seller'}
                            </p>
                            <p className="text-slate-500">{seller?.email || ''}</p>
                          </td>

                          <td className="px-4 py-3 text-xs">
                            <span className="font-semibold text-navy-900">
                              {item.availableQuantity}
                            </span>{' '}
                            <span className="text-slate-400">/</span>{' '}
                            <span
                              className={
                                hasReserved
                                  ? 'font-semibold text-amber-700'
                                  : 'text-slate-500'
                              }
                            >
                              {item.reservedQuantity || 0} rsv
                            </span>{' '}
                            {item.unit}
                          </td>

                          <td className="px-4 py-3 text-xs font-bold text-emerald-700">
                            {formatCurrency(item.sellingPrice)}/{item.unit}
                          </td>

                          <td className="px-4 py-3">
                            <StatusBadge status={item.status} />
                          </td>

                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-2">
                              <Link
                                to={`/inventory/${item._id}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                              >
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Inspect</span>
                              </Link>

                              <Button
                                type="button"
                                variant="danger"
                                size="sm"
                                disabled={hasReserved || deleting}
                                title={
                                  hasReserved
                                    ? 'Listings with active stock reservations cannot be removed'
                                    : 'Administratively remove listing'
                                }
                                onClick={() => setDeleteTarget(item)}
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{hasReserved ? 'Locked' : 'Remove'}</span>
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {pagination.totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-slate-200 pt-4">
                  <p className="text-xs text-slate-500">
                    Page {pagination.page} of {pagination.totalPages}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="h-4 w-4" />
                      Previous
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={page >= pagination.totalPages}
                      onClick={() =>
                        setPage((p) => Math.min(pagination.totalPages, p + 1))
                      }
                    >
                      Next
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title="Remove Inventory Listing?"
          message={
            deleteTarget
              ? `Permanently delete "${deleteTarget.productName}" by ${
                  deleteTarget.seller?.businessName || 'this seller'
                }? Unreserved pending requests will be closed and the seller will be notified.`
              : ''
          }
          confirmLabel="Remove Listing"
          variant="danger"
          loading={deleting}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </MainLayout>
  );
}

