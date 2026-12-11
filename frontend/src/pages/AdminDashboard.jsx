import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowRight,
  Package,
  ReceiptText,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  getAdminInventory,
  getAdminOverview,
  getAdminReviews,
  getAdminTransactions,
} from '../services/adminService';
import { getTradeAnalytics } from '../services/analyticsService';
import { extractErrorMessage } from '../services/api';
import { formatCurrency, formatDateTime } from '../utils/formatters';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorState from '../components/common/ErrorState';

function AdminKpiCard({ title, value, subtitle, to, icon: Icon }) {
  return (
    <Card className="h-full">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {title}
          </p>
          <p className="mt-2 text-2xl font-bold text-navy-900">{value}</p>
          {subtitle ? <p className="mt-1 text-xs text-slate-600">{subtitle}</p> : null}
        </div>
        {Icon ? (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-navy-900">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        ) : null}
      </div>
      {to ? (
        <Link
          to={to}
          className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
        >
          <span>Manage</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      ) : null}
    </Card>
  );
}

export default function AdminDashboard() {
  const [overview, setOverview] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [txSummary, setTxSummary] = useState([]);
  const [inventoryCounts, setInventoryCounts] = useState({
    available: 0,
    inactive: 0,
    expired: 0,
  });
  const [reviewCounts, setReviewCounts] = useState({
    total: 0,
    hidden: 0,
    visible: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchAdminData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [
        ovRes,
        analyticsRes,
        txRes,
        availRes,
        inactRes,
        expRes,
        revRes,
      ] = await Promise.all([
        getAdminOverview(),
        getTradeAnalytics({ days: 30 }).catch(() => null),
        getAdminTransactions({ page: 1, limit: 1 }).catch(() => null),
        getAdminInventory({ status: 'Available', page: 1, limit: 1 }).catch(() => null),
        getAdminInventory({ status: 'Inactive', page: 1, limit: 1 }).catch(() => null),
        getAdminInventory({ status: 'Expired', page: 1, limit: 1 }).catch(() => null),
        getAdminReviews({ page: 1, limit: 50 }).catch(() => null),
      ]);

      setOverview(ovRes?.data || null);
      setAnalytics(analyticsRes?.data || null);
      setTxSummary(txRes?.data?.summaryByStatus || []);
      setInventoryCounts({
        available: availRes?.data?.pagination?.total ?? 0,
        inactive: inactRes?.data?.pagination?.total ?? 0,
        expired: expRes?.data?.pagination?.total ?? 0,
      });

      const revItems = revRes?.data?.items || [];
      const totalRevs = revRes?.data?.pagination?.total ?? revItems.length;
      const hiddenCount = revItems.filter((r) => r.isHidden).length;
      setReviewCounts({
        total: totalRevs,
        hidden: hiddenCount,
        visible: Math.max(0, totalRevs - hiddenCount),
      });
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load admin dashboard statistics.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAdminData();
  }, [fetchAdminData]);

  const users = overview?.users || {};
  const inventory = overview?.inventory || {};
  const transactions = overview?.transactions || {};
  const categoryStats = inventory.categoryStatistics || [];
  const recentActivity = overview?.recentPlatformActivity || [];
  const dailyTrends = analytics?.dailyTrends || [];
  const inactiveUsersCount = Math.max(
    0,
    (users.totalBusinesses ?? 0) - (users.activeBusinesses ?? 0)
  );

  return (
    <MainLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Platform Governance"
          title="Admin Overview"
          subtitle="Monitor registered businesses, marketplace inventory, order volume, review moderation, and platform logs."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={fetchAdminData}
                disabled={loading}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Refresh</span>
              </Button>
              <Link
                to="/admin/users"
                className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-navy-800"
              >
                <Users className="h-4 w-4" aria-hidden="true" />
                <span>Manage Users</span>
              </Link>
            </div>
          }
        />

        {loading ? (
          <LoadingSpinner fullHeight label="Loading platform governance overview..." />
        ) : error ? (
          <ErrorState
            title="Could not load admin overview"
            message={error}
            onRetry={fetchAdminData}
          />
        ) : (
          <div className="space-y-6">
            {/* Primary Admin Metrics */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <AdminKpiCard
                title="Registered Accounts"
                value={users.totalBusinesses ?? 0}
                subtitle={`${users.activeBusinesses ?? 0} active · ${inactiveUsersCount} deactivated · ${
                  users.totalAdmins ?? 0
                } admin(s)`}
                to="/admin/users"
                icon={Users}
              />

              <AdminKpiCard
                title="Platform Inventory"
                value={inventory.totalInventory ?? 0}
                subtitle={`${inventoryCounts.available} available · ${inventoryCounts.inactive} inactive · ${inventoryCounts.expired} expired`}
                to="/admin/inventory"
                icon={Package}
              />

              <AdminKpiCard
                title="Platform Transactions"
                value={transactions.totalTransactions ?? 0}
                subtitle={`${transactions.completedTransactions ?? 0} completed · ${formatCurrency(
                  transactions.totalVolumeAmount ?? 0
                )} volume`}
                to="/admin/transactions"
                icon={ReceiptText}
              />

              <AdminKpiCard
                title="Business Reviews"
                value={reviewCounts.total}
                subtitle={`${reviewCounts.visible} published · ${reviewCounts.hidden} hidden by moderation`}
                to="/admin/reviews"
                icon={ShieldAlert}
              />
            </div>

            {/* Secondary Completed Units + Status Summary */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <Card title="Completed Trade Volume">
                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Total Completed Amount</span>
                    <span className="text-lg font-bold text-emerald-700">
                      {formatCurrency(transactions.totalVolumeAmount ?? 0)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Completed Units Traded</span>
                    <span className="font-bold text-navy-900">
                      {transactions.totalUnitsTraded ?? 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Active / Partially Reserved Lots</span>
                    <span className="font-bold text-navy-900">
                      {inventory.activeListings ?? 0}
                    </span>
                  </div>
                </div>
              </Card>

              <Card
                title="Transactions by Status"
                subtitle="Live order breakdown across the platform."
                className="lg:col-span-2"
              >
                {txSummary.length === 0 ? (
                  <p className="py-4 text-sm text-slate-500">
                    No platform transactions recorded yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {txSummary.map((row) => (
                      <div
                        key={row.status}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                      >
                        <p className="font-semibold text-slate-600">{row.status}</p>
                        <p className="mt-1 text-lg font-bold text-navy-900">{row.count}</p>
                        <p className="text-slate-500">{formatCurrency(row.totalAmount)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>

            {/* Recharts Visualizations */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card
                title="Platform Daily Trade Activity (30 Days)"
                subtitle="Aggregated directly from MongoDB Transaction timestamps."
              >
                {dailyTrends.length === 0 ? (
                  <p className="py-14 text-center text-sm text-slate-500">
                    No platform transactions recorded in the last 30 days.
                  </p>
                ) : (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={dailyTrends}
                        margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                        <YAxis yAxisId="left" tick={{ fontSize: 11 }} allowDecimals={false} />
                        <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend />
                        <Area
                          yAxisId="left"
                          type="monotone"
                          dataKey="transactionsCount"
                          name="Orders"
                          stroke="#0f172a"
                          fill="#cbd5e1"
                        />
                        <Area
                          yAxisId="right"
                          type="monotone"
                          dataKey="totalAmount"
                          name="Amount"
                          stroke="#059669"
                          fill="#a7f3d0"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card>

              <Card
                title="Inventory Quantity by Category"
                subtitle="Available vs reserved surplus units grouped by category."
              >
                {categoryStats.length === 0 ? (
                  <p className="py-14 text-center text-sm text-slate-500">
                    No inventory listings available to chart.
                  </p>
                ) : (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={categoryStats}
                        margin={{ top: 10, right: 16, left: 0, bottom: 20 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                        <Tooltip />
                        <Legend />
                        <Bar
                          dataKey="totalAvailableQuantity"
                          name="Available Qty"
                          fill="#059669"
                          radius={[4, 4, 0, 0]}
                        />
                        <Bar
                          dataKey="totalReservedQuantity"
                          name="Reserved Qty"
                          fill="#d97706"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card>
            </div>

            {/* Recent Platform Activity */}
            <Card
              title="Recent Platform Activity"
              subtitle="Latest system and user actions recorded in MongoDB."
              actions={
                <Link
                  to="/admin/activities"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                >
                  <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>View Full Activity Log</span>
                </Link>
              }
            >
              {recentActivity.length === 0 ? (
                <p className="py-4 text-sm text-slate-500">
                  No platform activities logged yet.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {recentActivity.map((act) => (
                    <li
                      key={act._id}
                      className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-navy-900">
                            {act.type}
                          </span>
                          <p className="text-sm font-semibold text-slate-900">
                            {act.title}
                          </p>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600">{act.description}</p>
                        {act.actor?.businessName ? (
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            Actor: {act.actor.businessName} ({act.actor.role})
                          </p>
                        ) : null}
                      </div>
                      <span className="shrink-0 text-xs text-slate-400">
                        {formatDateTime(act.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        )}
      </div>
    </MainLayout>
  );
}

