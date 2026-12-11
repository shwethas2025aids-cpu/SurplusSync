import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  ReceiptText,
  RefreshCw,
} from 'lucide-react';
import { getAdminTransactions } from '../services/adminService';
import { extractErrorMessage } from '../services/api';
import { TRANSACTION_STATUSES } from '../validation/transactionSchemas';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import StatusBadge from '../components/common/StatusBadge';
import LoadingSpinner from '../components/common/LoadingSpinner';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';

export default function AdminTransactions() {
  const [items, setItems] = useState([]);
  const [summaryByStatus, setSummaryByStatus] = useState([]);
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

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getAdminTransactions({
        status: statusFilter || undefined,
        page,
        limit: 10,
      });
      const data = response?.data || {};
      setItems(data.items || []);
      setSummaryByStatus(data.summaryByStatus || []);
      setPagination(data.pagination || { total: 0, page, limit: 10, totalPages: 1 });
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load platform transactions.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  return (
    <MainLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Admin Console"
          title="Platform Transactions"
          subtitle="Read-only oversight of confirmed, in-transit, completed, and cancelled orders across the marketplace."
          actions={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={fetchTransactions}
              disabled={loading}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Refresh</span>
            </Button>
          }
        />

        {/* Summary Strip & Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor="admin-tx-status-filter"
              className="text-sm font-medium text-slate-700"
            >
              Order Status:
            </label>
            <select
              id="admin-tx-status-filter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-emerald-600 focus:outline-none"
            >
              <option value="">All Statuses</option>
              {TRANSACTION_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-2">
            {summaryByStatus.map((row) => (
              <span
                key={row.status}
                className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
              >
                {row.status}: <strong>{row.count}</strong> ({formatCurrency(row.totalAmount)})
              </span>
            ))}
          </div>
        </div>

        <Card>
          {loading ? (
            <div className="py-12">
              <LoadingSpinner label="Loading platform transactions..." />
            </div>
          ) : error ? (
            <ErrorState
              title="Could not load transactions"
              message={error}
              onRetry={fetchTransactions}
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={ReceiptText}
              title="No matching transactions"
              description="No marketplace orders match the selected filter."
            />
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-slate-500">
                Showing {items.length} of {pagination.total} transaction(s)
              </p>

              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Product &amp; Date</th>
                      <th className="px-4 py-3">Buyer</th>
                      <th className="px-4 py-3">Seller</th>
                      <th className="px-4 py-3">Quantity</th>
                      <th className="px-4 py-3">Total Amount</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {items.map((tx) => {
                      const inv = typeof tx.inventory === 'object' ? tx.inventory : {};
                      const buyer = typeof tx.buyer === 'object' ? tx.buyer : {};
                      const seller = typeof tx.seller === 'object' ? tx.seller : {};
                      const unit = inv?.unit || 'units';

                      return (
                        <tr key={tx._id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-navy-900">
                              {inv?.productName || 'Surplus Lot'}
                            </p>
                            <p className="text-xs text-slate-500">
                              {formatDateTime(tx.createdAt)}
                            </p>
                          </td>

                          <td className="px-4 py-3 text-xs">
                            <p className="font-medium text-slate-800">
                              {buyer?.businessName || 'Buyer'}
                            </p>
                            <p className="text-slate-500">{buyer?.location || ''}</p>
                          </td>

                          <td className="px-4 py-3 text-xs">
                            <p className="font-medium text-slate-800">
                              {seller?.businessName || 'Seller'}
                            </p>
                            <p className="text-slate-500">{seller?.location || ''}</p>
                          </td>

                          <td className="px-4 py-3 text-xs font-semibold text-slate-800">
                            {tx.quantity} {unit}
                          </td>

                          <td className="px-4 py-3 text-xs font-bold text-emerald-700">
                            {formatCurrency(tx.totalAmount)}
                          </td>

                          <td className="px-4 py-3">
                            <StatusBadge status={tx.status} />
                          </td>

                          <td className="px-4 py-3 text-right">
                            <Link
                              to={`/transactions/${tx._id}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Inspect</span>
                            </Link>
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
      </div>
    </MainLayout>
  );
}

