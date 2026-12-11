import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BarChart3,
  Boxes,
  ClipboardList,
  Package,
  RefreshCw,
  ShoppingBag,
  Star,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getAdminOverviewDashboard,
  getTradeAnalytics,
} from '../services/analyticsService';
import { getBuyerDashboard } from '../services/buyerService';
import { getSellerDashboard } from '../services/inventoryService';
import { extractErrorMessage } from '../services/api';
import { canBuy, canSell, isAdmin } from '../utils/roleHelpers';
import { formatCurrency } from '../utils/formatters';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorState from '../components/common/ErrorState';

const PERIOD_OPTIONS = [
  { value: 7, label: 'Last 7 days' },
  { value: 30, label: 'Last 30 days' },
  { value: 90, label: 'Last 90 days' },
  { value: 180, label: 'Last 180 days' },
  { value: 365, label: 'Last 365 days' },
];

const PIE_COLORS = ['#0f172a', '#059669', '#0284c7', '#d97706', '#6366f1', '#e11d48'];

function SummaryStatCard({ label, value, helper, icon: Icon }) {
  return (
    <Card className="h-full">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {label}
          </p>
          <p className="mt-2 text-2xl font-bold text-navy-900">{value}</p>
          {helper ? <p className="mt-1 text-xs text-slate-500">{helper}</p> : null}
        </div>
        {Icon ? (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-navy-900">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        ) : null}
      </div>
    </Card>
  );
}

export default function Analytics() {
  const { user } = useAuth();
  const [days, setDays] = useState(30);
  const [analytics, setAnalytics] = useState(null);
  const [buyerData, setBuyerData] = useState(null);
  const [sellerData, setSellerData] = useState(null);
  const [adminData, setAdminData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const buyerCap = canBuy(user);
  const sellerCap = canSell(user);
  const adminRole = isAdmin(user);

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [analyticsRes, bRes, sRes, aRes] = await Promise.all([
        getTradeAnalytics({ days }),
        buyerCap ? getBuyerDashboard().catch(() => null) : Promise.resolve(null),
        sellerCap ? getSellerDashboard().catch(() => null) : Promise.resolve(null),
        adminRole ? getAdminOverviewDashboard().catch(() => null) : Promise.resolve(null),
      ]);

      setAnalytics(analyticsRes?.data || null);
      setBuyerData(bRes?.data || null);
      setSellerData(sRes?.data || null);
      setAdminData(aRes?.data || null);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load analytics data.'));
    } finally {
      setLoading(false);
    }
  }, [days, buyerCap, sellerCap, adminRole]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const dailyTrends = analytics?.dailyTrends || [];
  const transactionsByStatus = analytics?.transactionsByStatus || [];
  const inventoryByCategory = analytics?.inventoryByCategory || [];

  const totalPeriodTransactions = transactionsByStatus.reduce(
    (sum, item) => sum + (item.count || 0),
    0
  );
  const totalPeriodVolume = transactionsByStatus.reduce(
    (sum, item) => sum + (item.totalAmount || 0),
    0
  );

  const buyerRequirementStatusData = buyerData?.requirementsByStatus
    ? Object.entries(buyerData.requirementsByStatus).map(([status, count]) => ({
        status,
        count,
      }))
    : [];

  return (
    <MainLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow={analytics?.scope === 'platform' ? 'Platform Analytics' : 'Business Analytics'}
          title="Trade & Inventory Analytics"
          subtitle="Live metrics aggregated directly from your MongoDB inventory, requirements, and transactions."
          actions={
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Select analytics window"
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 focus:border-emerald-600 focus:outline-none"
              >
                {PERIOD_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={fetchAnalytics}
                disabled={loading}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Refresh</span>
              </Button>
            </div>
          }
        />

        {loading ? (
          <LoadingSpinner fullHeight label="Aggregating MongoDB analytics..." />
        ) : error ? (
          <ErrorState
            title="Could not load analytics"
            message={error}
            onRetry={fetchAnalytics}
          />
        ) : (
          <div className="space-y-6">
            {/* Period & Role KPI Row */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <SummaryStatCard
                label={`Transactions (${days}d)`}
                value={totalPeriodTransactions}
                helper={`${formatCurrency(totalPeriodVolume)} total order value`}
                icon={BarChart3}
              />

              {sellerCap && sellerData ? (
                <>
                  <SummaryStatCard
                    label="Completed Sales Revenue"
                    value={formatCurrency(sellerData.sales?.totalRevenue ?? 0)}
                    helper={`${sellerData.sales?.completedTransactionsCount ?? 0} trades · ${
                      sellerData.sales?.totalSoldQuantity ?? 0
                    } units sold`}
                    icon={TrendingUp}
                  />
                  <SummaryStatCard
                    label="Active / Reserved Stock"
                    value={sellerData.inventory?.totalUnreservedQuantity ?? 0}
                    helper={`${sellerData.inventory?.totalReservedQuantity ?? 0} reserved · ${
                      sellerData.inventory?.totalListings ?? 0
                    } total listings`}
                    icon={Boxes}
                  />
                </>
              ) : null}

              {buyerCap && buyerData ? (
                <>
                  <SummaryStatCard
                    label="Completed Buyer Spend"
                    value={formatCurrency(buyerData.purchases?.totalSpending ?? 0)}
                    helper={`${buyerData.purchases?.completedPurchasesCount ?? 0} completed · ${
                      buyerData.purchases?.totalPurchasedQuantity ?? 0
                    } units`}
                    icon={ShoppingBag}
                  />
                  <SummaryStatCard
                    label="Active Requirements"
                    value={buyerData.activeRequirementsCount ?? 0}
                    helper={`${buyerData.savedListingsCount ?? 0} saved in watchlist`}
                    icon={ClipboardList}
                  />
                </>
              ) : null}

              {adminRole && adminData ? (
                <>
                  <SummaryStatCard
                    label="Platform Businesses"
                    value={adminData.users?.totalBusinesses ?? 0}
                    helper={`${adminData.users?.activeBusinesses ?? 0} active accounts`}
                    icon={Package}
                  />
                  <SummaryStatCard
                    label="Completed Trade Volume"
                    value={formatCurrency(adminData.transactions?.totalVolumeAmount ?? 0)}
                    helper={`${adminData.transactions?.completedTransactions ?? 0} completed trades`}
                    icon={TrendingUp}
                  />
                </>
              ) : null}

              {sellerCap && sellerData ? (
                <SummaryStatCard
                  label="Seller Rating"
                  value={`${(sellerData.ratingSummary?.averageRating || 0).toFixed(1)} / 5`}
                  helper={`${sellerData.ratingSummary?.totalReviews || 0} published buyer reviews`}
                  icon={Star}
                />
              ) : null}
            </div>

            {/* Daily Trade Trends + Transaction Status Breakdown */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <Card
                title={`Daily Trade Activity (Last ${days} Days)`}
                subtitle="Daily transaction volume and order counts recorded in MongoDB."
                className="lg:col-span-2"
              >
                {dailyTrends.length === 0 ? (
                  <p className="py-16 text-center text-sm text-slate-500">
                    No transactions recorded within the last {days} days.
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
                        <YAxis
                          yAxisId="right"
                          orientation="right"
                          tick={{ fontSize: 11 }}
                        />
                        <Tooltip />
                        <Legend />
                        <Area
                          yAxisId="left"
                          type="monotone"
                          dataKey="transactionsCount"
                          name="Transactions"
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
                title="Transactions by Status"
                subtitle={`Distribution across ${totalPeriodTransactions} order(s) in period.`}
              >
                {transactionsByStatus.length === 0 ? (
                  <p className="py-16 text-center text-sm text-slate-500">
                    No transactions to group by status yet.
                  </p>
                ) : (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={transactionsByStatus}
                          dataKey="count"
                          nameKey="status"
                          cx="50%"
                          cy="50%"
                          outerRadius={80}
                          label={({ status, count }) => `${status} (${count})`}
                        >
                          {transactionsByStatus.map((entry, idx) => (
                            <Cell
                              key={entry.status || idx}
                              fill={PIE_COLORS[idx % PIE_COLORS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card>
            </div>

            {/* Category & Requirement Breakdown */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {(sellerCap || adminRole) && (
                <Card
                  title={
                    adminRole
                      ? 'Platform Inventory by Category'
                      : 'Your Inventory Stock by Category'
                  }
                  subtitle="Listings count and available quantities grouped by category."
                  actions={
                    sellerCap ? (
                      <Link
                        to="/inventory/my-listings"
                        className="text-xs font-semibold text-emerald-700 hover:underline"
                      >
                        Manage Inventory
                      </Link>
                    ) : null
                  }
                >
                  {inventoryByCategory.length === 0 ? (
                    <p className="py-12 text-center text-sm text-slate-500">
                      No inventory categories available yet.
                    </p>
                  ) : (
                    <div className="h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={inventoryByCategory}
                          margin={{ top: 10, right: 16, left: 0, bottom: 20 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                          <Tooltip />
                          <Legend />
                          <Bar
                            dataKey="listingsCount"
                            name="Listings"
                            fill="#0f172a"
                            radius={[4, 4, 0, 0]}
                          />
                          <Bar
                            dataKey="totalAvailableQuantity"
                            name="Available Qty"
                            fill="#059669"
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </Card>
              )}

              {buyerCap && buyerData ? (
                <Card
                  title="Buyer Requirement Fulfillment Breakdown"
                  subtitle="Counts of your procurement requirements by status."
                  actions={
                    <Link
                      to="/requirements"
                      className="text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      View Requirements
                    </Link>
                  }
                >
                  {buyerRequirementStatusData.length === 0 ? (
                    <p className="py-12 text-center text-sm text-slate-500">
                      No buyer requirements posted yet.
                    </p>
                  ) : (
                    <div className="h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={buyerRequirementStatusData}
                          margin={{ top: 10, right: 16, left: 0, bottom: 20 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                          <Tooltip />
                          <Bar
                            dataKey="count"
                            name="Requirements"
                            fill="#059669"
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </Card>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </MainLayout>
  );
}

