import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  BarChart3,
  Bell,
  BookmarkCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  MessageSquare,
  PackageCheck,
  PlusCircle,
  RefreshCw,
  Send,
  ShoppingBag,
  Sparkles,
  Store,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import {
  getBuyerDashboard,
  getBuyerRequirementsSummary,
  getBuyerTransactionsSummary,
} from '../services/buyerService';
import { getSentRequests } from '../services/requestService';
import { extractErrorMessage } from '../services/api';
import { formatCurrency, formatDate } from '../utils/formatters';
import { resolveRelatedEntityLink } from '../utils/entityLinks';
import { canSell } from '../utils/roleHelpers';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import StatusBadge from '../components/common/StatusBadge';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';

function BuyerDashboardSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading buyer dashboard">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-5"
          >
            <div className="h-3.5 w-28 rounded bg-slate-200" />
            <div className="mt-4 h-7 w-16 rounded bg-slate-200" />
            <div className="mt-3 h-3 w-36 rounded bg-slate-100" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white lg:col-span-2" />
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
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

export default function BuyerDashboard() {
  const { user } = useAuth();
  const { unreadCount } = useNotifications();
  const [dashboard, setDashboard] = useState(null);
  const [requirements, setRequirements] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [counterOffersCount, setCounterOffersCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchBuyerData = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError('');

    try {
      const [dashRes, reqRes, txRes, counterRes] = await Promise.all([
        getBuyerDashboard(),
        getBuyerRequirementsSummary({ limit: 5, page: 1 }),
        getBuyerTransactionsSummary({ limit: 10, page: 1 }),
        getSentRequests({ status: 'Counter Offered', limit: 1, page: 1 }),
      ]);

      setDashboard(dashRes?.data || null);
      setRequirements(reqRes?.data?.items || []);
      setTransactions(txRes?.data?.items || []);
      setCounterOffersCount(counterRes?.data?.pagination?.total ?? 0);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load buyer dashboard metrics.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchBuyerData(false);
  }, [fetchBuyerData]);

  const requests = dashboard?.requests || {};
  const purchases = dashboard?.purchases || {};
  const recentNotifications = dashboard?.recentNotifications || [];
  const recentActivities = dashboard?.recentActivities || [];

  const activeTransactions = transactions.filter(
    (tx) => !['Completed', 'Cancelled'].includes(tx.status)
  );

  const requestChartData = [
    { stage: 'Pending', count: requests.pendingRequestsCount ?? 0 },
    { stage: 'Accepted', count: requests.acceptedRequestsCount ?? 0 },
    { stage: 'Confirmed', count: requests.confirmedRequestsCount ?? 0 },
    { stage: 'Rejected', count: requests.rejectedRequestsCount ?? 0 },
  ];

  const hasRequestActivity = (requests.sentRequestsCount ?? 0) > 0;

  return (
    <MainLayout>
      <PageHeader
        eyebrow="Buyer Workspace"
        title="Buyer Dashboard"
        description="Track your procurement requirements, sent purchase requests, active reservations, and completed purchases."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              loading={refreshing}
              onClick={() => fetchBuyerData(true)}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Refresh</span>
            </Button>
            {canSell(user) ? (
              <Link
                to="/seller/dashboard"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <span>Seller Dashboard</span>
              </Link>
            ) : null}
            <Link
              to="/messages"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <MessageSquare className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>Messages</span>
            </Link>
            <Link
              to="/analytics"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <BarChart3 className="h-4 w-4 text-navy-900" aria-hidden="true" />
              <span>Analytics</span>
            </Link>
            <Link
              to="/ai-assistant"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Sparkles className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>AI Assistant</span>
            </Link>
            <Link
              to="/requirements/new"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <PlusCircle className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>New Requirement</span>
            </Link>
            <Link
              to="/marketplace"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Store className="h-4 w-4" aria-hidden="true" />
              <span>Explore Marketplace</span>
            </Link>
          </div>
        }
      />

      {loading ? (
        <BuyerDashboardSkeleton />
      ) : error ? (
        <ErrorState
          title="Could not load buyer dashboard"
          message={error}
          onRetry={() => fetchBuyerData(false)}
        />
      ) : (
        <div className="space-y-6">
          {/* Primary Buyer KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              title="Active Requirements"
              value={dashboard?.activeRequirementsCount ?? 0}
              subtitle={`${dashboard?.requirementsByStatus?.Fulfilled ?? 0} fulfilled overall`}
              icon={ClipboardList}
              accent="navy"
            />
            <MetricCard
              title="Pending Requests"
              value={requests.pendingRequestsCount ?? 0}
              subtitle={`${requests.sentRequestsCount ?? 0} sent · ${counterOffersCount} counteroffers`}
              icon={Send}
              accent="amber"
            />
            <MetricCard
              title="Confirmed Reservations"
              value={requests.confirmedRequestsCount ?? 0}
              subtitle={`${requests.acceptedRequestsCount ?? 0} accepted awaiting confirmation`}
              icon={Clock}
              accent="emerald"
            />
            <MetricCard
              title="Confirmed & Completed Orders"
              value={purchases.completedPurchasesCount ?? 0}
              subtitle={`${activeTransactions.length} active fulfillment · ${formatCurrency(
                purchases.totalSpending ?? 0
              )} spent`}
              icon={ShoppingBag}
              accent="emerald"
            />
          </div>

          {/* Secondary Status Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Sent Requests &amp; Counteroffers
                  </p>
                  <p className="mt-1.5 text-xl font-bold text-navy-900">
                    {requests.sentRequestsCount ?? 0}{' '}
                    <span className="text-xs font-semibold text-indigo-700">
                      ({counterOffersCount} counteroffer{counterOffersCount === 1 ? '' : 's'})
                    </span>
                  </p>
                </div>
                <Send className="h-5 w-5 text-emerald-600" aria-hidden="true" />
              </div>
              <Link
                to="/requests/sent"
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
              >
                <span>Open Sent Requests</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Active Transactions
                  </p>
                  <p className="mt-1.5 text-xl font-bold text-navy-900">
                    {activeTransactions.length}
                  </p>
                </div>
                <PackageCheck className="h-5 w-5 text-emerald-600" aria-hidden="true" />
              </div>
              <Link
                to="/transactions/buyer"
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
              >
                <span>Manage Buyer Orders</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Saved Watchlist Items
                  </p>
                  <p className="mt-1.5 text-xl font-bold text-navy-900">
                    {dashboard?.savedListingsCount ?? 0}
                  </p>
                </div>
                <BookmarkCheck className="h-5 w-5 text-navy-900" aria-hidden="true" />
              </div>
              <Link
                to="/watchlist"
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
              >
                <span>Open Watchlist</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Unread Notifications
                  </p>
                  <p className="mt-1.5 text-xl font-bold text-amber-700">
                    {unreadCount ?? dashboard?.unreadNotificationsCount ?? 0}
                  </p>
                </div>
                <Bell className="h-5 w-5 text-amber-600" aria-hidden="true" />
              </div>
              <Link
                to="/notifications"
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
              >
                <span>Open Notifications</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Card>
          </div>

          {/* Requirement Fulfillment Progress & Request Pipeline Chart */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card
              title="Requirement Fulfillment Progress"
              subtitle="Live fulfilled vs. remaining quantities across your recent buyer requirements."
              actions={
                <Link
                  to="/requirements"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                >
                  <span>All Requirements</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              }
              className="lg:col-span-2"
            >
              {requirements.length === 0 ? (
                <EmptyState
                  icon={ClipboardList}
                  title="No buyer requirements yet"
                  description="Post a procurement requirement to calculate transparent 0–100 rule-based supplier matches."
                  className="border-0 py-8"
                />
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-800">
                      Open: {dashboard?.requirementsByStatus?.Open ?? 0}
                    </span>
                    <span className="rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-800">
                      Partially Fulfilled:{' '}
                      {dashboard?.requirementsByStatus?.['Partially Fulfilled'] ?? 0}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                      Fulfilled: {dashboard?.requirementsByStatus?.Fulfilled ?? 0}
                    </span>
                  </div>

                  {requirements.map((reqItem) => {
                    const totalQty = reqItem.requiredQuantity || 1;
                    const fulfilledQty = reqItem.fulfilledQuantity || 0;
                    const percent = Math.min(
                      100,
                      Math.round((fulfilledQty / totalQty) * 100)
                    );
                    const isMatchable = ['Open', 'Partially Fulfilled'].includes(
                      reqItem.status
                    );

                    return (
                      <div
                        key={reqItem._id}
                        className="rounded-lg border border-slate-200 bg-slate-50/70 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <Link
                              to={`/requirements/${reqItem._id}`}
                              className="text-sm font-semibold text-navy-900 hover:underline"
                            >
                              {reqItem.productName}
                            </Link>
                            <p className="text-xs text-slate-500">
                              {reqItem.category} · {fulfilledQty} / {reqItem.requiredQuantity}{' '}
                              {reqItem.unit} fulfilled ({reqItem.remainingQuantity} remaining)
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <StatusBadge status={reqItem.status} />
                            {isMatchable ? (
                              <Link
                                to={`/matching/requirement/${reqItem._id}`}
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                <Sparkles className="h-3 w-3" aria-hidden="true" />
                                <span>Matches</span>
                              </Link>
                            ) : null}
                          </div>
                        </div>

                        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className="h-full rounded-full bg-emerald-600 transition-all"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            <Card
              title="Purchase Request Breakdown"
              subtitle="Distribution of your sent requests across response stages."
            >
              {!hasRequestActivity ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                  <p className="font-semibold text-navy-900">No Requests Sent Yet</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Once you start sending purchase requests to matching sellers, their live
                    status counts will appear here.
                  </p>
                  <Link
                    to="/marketplace"
                    className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    <span>Browse Marketplace</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={requestChartData}
                      margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis
                        dataKey="stage"
                        tick={{ fontSize: 11, fill: '#475569' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#475569' }}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '0.5rem',
                          borderColor: '#E2E8F0',
                          fontSize: '0.75rem',
                        }}
                      />
                      <Bar
                        dataKey="count"
                        name="Requests"
                        fill="#10B981"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>

          {/* Active Transactions, Recent Notifications & Recent Activity */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card
              title="Recent Notifications"
              subtitle="Latest buyer alerts stored in MongoDB."
              actions={
                <Link
                  to="/notifications"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                >
                  <span>All Notifications</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              }
            >
              {recentNotifications.length === 0 ? (
                <p className="py-4 text-sm text-slate-500">
                  No notifications received yet.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {recentNotifications.map((item) => {
                    const targetLink = resolveRelatedEntityLink(item.relatedEntity, user);

                    return (
                      <li
                        key={item._id}
                        className="flex items-start justify-between gap-3 py-3 text-sm"
                      >
                        <div className="min-w-0">
                          {targetLink ? (
                            <Link
                              to={targetLink}
                              className="font-semibold text-navy-900 hover:underline"
                            >
                              {item.title}
                              {!item.isRead ? (
                                <span className="ml-2 inline-block h-2 w-2 rounded-full bg-emerald-600" />
                              ) : null}
                            </Link>
                          ) : (
                            <p className="font-semibold text-slate-900">
                              {item.title}
                              {!item.isRead ? (
                                <span className="ml-2 inline-block h-2 w-2 rounded-full bg-emerald-600" />
                              ) : null}
                            </p>
                          )}
                          <p className="mt-0.5 text-xs text-slate-600">{item.message}</p>
                        </div>
                        <span className="shrink-0 text-xs text-slate-400">
                          {formatDate(item.createdAt)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            <Card
              title="Recent Buyer Activity"
              subtitle="Audit feed of your recent buying events."
              actions={
                <Link
                  to="/activity"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                >
                  <span>Full Feed</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              }
            >
              {recentActivities.length === 0 ? (
                <p className="py-4 text-sm text-slate-500">
                  No recent buying activity recorded yet.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {recentActivities.map((act) => (
                    <li
                      key={act._id}
                      className="flex items-start justify-between gap-3 py-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                          <CheckCircle2
                            className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                            aria-hidden="true"
                          />
                          <span className="truncate">{act.title}</span>
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600">{act.description}</p>
                      </div>
                      <span className="shrink-0 text-xs text-slate-400">
                        {formatDate(act.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </MainLayout>
  );
}

