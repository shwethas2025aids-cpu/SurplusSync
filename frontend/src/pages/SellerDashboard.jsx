import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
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
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  Boxes,
  Clock,
  Inbox,
  MessageSquare,
  Package,
  PlusCircle,
  RefreshCw,
  Sparkles,
  Star,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { getSellerDashboard } from '../services/inventoryService';
import { getReceivedRequests } from '../services/requestService';
import { getSellerTransactions } from '../services/transactionService';
import { extractErrorMessage } from '../services/api';
import { formatCurrency, formatDate } from '../utils/formatters';
import { canBuy } from '../utils/roleHelpers';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import StatusBadge from '../components/common/StatusBadge';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading seller dashboard">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-5"
          >
            <div className="h-3.5 w-24 rounded bg-slate-200" />
            <div className="mt-4 h-7 w-20 rounded bg-slate-200" />
            <div className="mt-3 h-3 w-32 rounded bg-slate-100" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white lg:col-span-2" />
        <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    </div>
  );
}

function MetricCard({ title, value, subtitle, icon: Icon, accent = 'navy' }) {
  const iconTone =
    accent === 'emerald'
      ? 'bg-emerald-50 text-emerald-700'
      : accent === 'amber'
        ? 'bg-amber-50 text-amber-700'
        : 'bg-slate-100 text-navy-900';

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
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${iconTone}`}>
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        ) : null}
      </div>
    </Card>
  );
}

export default function SellerDashboard() {
  const { user } = useAuth();
  const { unreadCount } = useNotifications();
  const navigate = useNavigate();
  const [dashboard, setDashboard] = useState(null);
  const [receivedCount, setReceivedCount] = useState(0);
  const [counterOfferedCount, setCounterOfferedCount] = useState(0);
  const [sellerTransactions, setSellerTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError('');

    try {
      const [response, receivedRes, counterRes, txRes] = await Promise.all([
        getSellerDashboard(),
        getReceivedRequests({ limit: 1, page: 1 }),
        getReceivedRequests({ status: 'Counter Offered', limit: 1, page: 1 }),
        getSellerTransactions({ limit: 50, page: 1 }),
      ]);
      setDashboard(response?.data || null);
      setReceivedCount(receivedRes?.data?.pagination?.total ?? 0);
      setCounterOfferedCount(counterRes?.data?.pagination?.total ?? 0);
      setSellerTransactions(txRes?.data?.items || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load seller dashboard metrics.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard(false);
  }, [fetchDashboard]);

  const inventory = dashboard?.inventory || {};
  const requests = dashboard?.requests || {};
  const sales = dashboard?.sales || {};
  const alerts = dashboard?.alerts || {};
  const categoryBreakdown = Array.isArray(inventory.categoryBreakdown)
    ? inventory.categoryBreakdown
    : [];
  const lowStockListings = alerts.lowStockListings || [];
  const expiringSoonListings = alerts.expiringSoonListings || [];
  const expiredListings = alerts.expiredListings || [];
  const overstockListings = alerts.overstockListings || [];
  const recentActivities = dashboard?.recentActivities || [];

  const txStageCounts = {
    Confirmed: sellerTransactions.filter((t) => t.status === 'Confirmed').length,
    Preparing: sellerTransactions.filter((t) => t.status === 'Preparing').length,
    Ready: sellerTransactions.filter((t) => t.status === 'Ready for Pickup').length,
    Dispatched: sellerTransactions.filter((t) => t.status === 'Dispatched').length,
    Delivered: sellerTransactions.filter((t) => t.status === 'Delivered').length,
  };

  return (
    <MainLayout>
      <PageHeader
        eyebrow="Seller Workspace"
        title="Seller Dashboard"
        description="Real-time overview of your surplus inventory stock, alerts, incoming requests, and completed sales."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              loading={refreshing}
              onClick={() => fetchDashboard(true)}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Refresh</span>
            </Button>
            {canBuy(user) ? (
              <Link
                to="/buyer/dashboard"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <span>Buyer Dashboard</span>
              </Link>
            ) : null}
            <Link
              to="/requests/received"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Inbox className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>Received Requests ({requests.pendingIncomingRequests ?? 0})</span>
            </Link>
            <Link
              to="/transactions/seller"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <span>Seller Orders ({sellerTransactions.length})</span>
            </Link>
            <Link
              to="/messages"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <MessageSquare className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>Messages</span>
            </Link>
            <Link
              to="/notifications"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Bell className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <span>Alerts ({unreadCount})</span>
            </Link>
            <Link
              to="/analytics"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <BarChart3 className="h-4 w-4 text-navy-900" aria-hidden="true" />
              <span>Analytics</span>
            </Link>
            <Link
              to="/reviews"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Star className="h-4 w-4 text-amber-500" aria-hidden="true" />
              <span>
                Reviews ({(dashboard?.ratingSummary?.averageRating || 0).toFixed(1)})
              </span>
            </Link>
            <Link
              to="/ai-assistant"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Sparkles className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>AI Assistant</span>
            </Link>
            <Link
              to="/inventory/my-listings"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Package className="h-4 w-4" aria-hidden="true" />
              <span>My Listings</span>
            </Link>
            <Link
              to="/inventory/add"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              <span>Add Inventory</span>
            </Link>
          </div>
        }
      />

      {loading ? (
        <DashboardSkeleton />
      ) : error ? (
        <ErrorState
          title="Could not load seller dashboard"
          message={error}
          onRetry={() => fetchDashboard(false)}
        />
      ) : (
        <div className="space-y-6">
          {/* Primary Metric Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              title="Total Listings"
              value={inventory.totalListings ?? 0}
              subtitle={`${inventory.activeListings ?? 0} active / partially reserved`}
              icon={Package}
              accent="navy"
            />
            <MetricCard
              title="Available Stock"
              value={inventory.totalUnreservedQuantity ?? 0}
              subtitle={`${inventory.totalAvailableQuantity ?? 0} total units on hand`}
              icon={Boxes}
              accent="emerald"
            />
            <MetricCard
              title="Reserved Stock"
              value={inventory.totalReservedQuantity ?? 0}
              subtitle={`${requests.acceptedOffersAndReservations ?? 0} active offers/reservations`}
              icon={Clock}
              accent="amber"
            />
            <MetricCard
              title="Pending Requests"
              value={requests.pendingIncomingRequests ?? 0}
              subtitle={`${receivedCount} received · ${counterOfferedCount} counteroffers · ${
                requests.acceptedOffersCount ?? 0
              } accepted`}
              icon={Inbox}
              accent="emerald"
            />
          </div>

          {/* Alerts Summary Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Low-Stock Alerts
              </p>
              <p className="mt-1.5 text-xl font-bold text-amber-700">
                {lowStockListings.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Threshold: &le; {alerts.thresholds?.lowStockThreshold ?? 10} units
              </p>
            </Card>
            <Card>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Expiring Soon
              </p>
              <p className="mt-1.5 text-xl font-bold text-amber-700">
                {expiringSoonListings.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Within {alerts.thresholds?.expiryAlertDays ?? 7} days
              </p>
            </Card>
            <Card>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Expired Inventory
              </p>
              <p className="mt-1.5 text-xl font-bold text-rose-700">
                {expiredListings.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">Excluded from buyer search</p>
            </Card>
            <Card>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Overstock Alerts
              </p>
              <p className="mt-1.5 text-xl font-bold text-navy-900">
                {overstockListings.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                &ge; {alerts.thresholds?.overstockMinQuantity ?? 100} units or{' '}
                {alerts.thresholds?.overstockUnsoldDays ?? 30}+ days
              </p>
            </Card>
          </div>

          {/* Seller Fulfillment Pipeline Summary */}
          <Card
            title="Order Fulfillment Stages"
            subtitle="Confirmed and in-progress transactions awaiting preparation, pickup, or buyer completion."
            actions={
              <Link
                to="/transactions/seller"
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
              >
                <span>Manage Seller Orders</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          >
            <div className="grid grid-cols-2 gap-3 text-center text-xs sm:grid-cols-6">
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-slate-500">Confirmed</p>
                <p className="mt-1 text-lg font-bold text-navy-900">
                  {txStageCounts.Confirmed}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-slate-500">Preparing</p>
                <p className="mt-1 text-lg font-bold text-indigo-700">
                  {txStageCounts.Preparing}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-slate-500">Ready Pickup</p>
                <p className="mt-1 text-lg font-bold text-teal-700">
                  {txStageCounts.Ready}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-slate-500">Dispatched</p>
                <p className="mt-1 text-lg font-bold text-blue-700">
                  {txStageCounts.Dispatched}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-slate-500">Delivered</p>
                <p className="mt-1 text-lg font-bold text-emerald-700">
                  {txStageCounts.Delivered}
                </p>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
                <p className="text-emerald-800">Completed</p>
                <p className="mt-1 text-lg font-bold text-emerald-700">
                  {sales.completedTransactionsCount ?? 0}
                </p>
              </div>
            </div>
          </Card>

          {/* Chart & Stock Alerts Breakdown */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card
              title="Stock by Category"
              subtitle="Available vs. reserved quantities across your listed product categories."
              className="lg:col-span-2"
            >
              {categoryBreakdown.length === 0 ? (
                <EmptyState
                  icon={TrendingUp}
                  title="No category stock data yet"
                  description="Publish your first surplus inventory listing to see live category stock breakdowns."
                  actionLabel="Add Inventory"
                  onAction={() => navigate('/inventory/add')}
                  className="border-0 py-8"
                />
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={categoryBreakdown}
                      margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis
                        dataKey="category"
                        tick={{ fontSize: 12, fill: '#475569' }}
                        tickLine={false}
                      />
                      <YAxis tick={{ fontSize: 12, fill: '#475569' }} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '0.5rem',
                          borderColor: '#E2E8F0',
                          fontSize: '0.75rem',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '0.75rem' }} />
                      <Bar
                        dataKey="availableQuantity"
                        name="Available Qty"
                        fill="#10B981"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="reservedQuantity"
                        name="Reserved Qty"
                        fill="#0F172A"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card
              title="Inventory Attention Queue"
              subtitle="Expiring, expired, and low-stock listings requiring review."
            >
              {lowStockListings.length === 0 &&
              expiringSoonListings.length === 0 &&
              expiredListings.length === 0 ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                  <p className="font-semibold">All Active Stock Healthy</p>
                  <p className="mt-1 text-xs text-emerald-800">
                    No low-stock, expiring soon, or expired listings currently flagged.
                  </p>
                </div>
              ) : (
                <ul className="space-y-3">
                  {expiredListings.slice(0, 3).map((item) => (
                    <li
                      key={`exp-${item._id}`}
                      className="flex items-start justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50/70 p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <Link
                          to={`/inventory/${item._id}`}
                          className="block truncate font-semibold text-rose-900 hover:underline"
                        >
                          {item.productName}
                        </Link>
                        <p className="mt-0.5 text-rose-700">
                          Expired {formatDate(item.expiryDate)}
                        </p>
                      </div>
                      <StatusBadge status="Expired" />
                    </li>
                  ))}

                  {expiringSoonListings.slice(0, 3).map((item) => (
                    <li
                      key={`soon-${item._id}`}
                      className="flex items-start justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <Link
                          to={`/inventory/${item._id}`}
                          className="block truncate font-semibold text-amber-950 hover:underline"
                        >
                          {item.productName}
                        </Link>
                        <p className="mt-0.5 text-amber-800">
                          Expires {formatDate(item.expiryDate)} · {item.availableQuantity}{' '}
                          {item.unit}
                        </p>
                      </div>
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                    </li>
                  ))}

                  {lowStockListings.slice(0, 3).map((item) => (
                    <li
                      key={`low-${item._id}`}
                      className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <Link
                          to={`/inventory/${item._id}`}
                          className="block truncate font-semibold text-navy-900 hover:underline"
                        >
                          {item.productName}
                        </Link>
                        <p className="mt-0.5 text-slate-600">
                          Low stock: {Math.max(0, item.availableQuantity - (item.reservedQuantity || 0))}{' '}
                          {item.unit} free
                        </p>
                      </div>
                      <StatusBadge status={item.status} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          {/* Recent Inventory & Workspace Activity */}
          <Card
            title="Recent Inventory Activity"
            subtitle="Latest actions recorded on your SurplusSync seller account."
            actions={
              <div className="flex items-center gap-4">
                <Link
                  to="/activity"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                >
                  <span>Full Activity Feed</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <Link
                  to="/inventory/my-listings"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-navy-900 hover:underline"
                >
                  <span>View All Listings</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            }
          >
            {recentActivities.length === 0 ? (
              <p className="py-4 text-sm text-slate-500">
                No recent inventory or trading activity recorded yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {recentActivities.map((act) => (
                  <li key={act._id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{act.title}</p>
                      <p className="mt-0.5 text-xs text-slate-600">{act.description}</p>
                    </div>
                    <span className="text-xs text-slate-400">{formatDate(act.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </MainLayout>
  );
}
