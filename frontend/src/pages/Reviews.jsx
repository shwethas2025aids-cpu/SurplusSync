import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MapPin,
  RefreshCw,
  Star,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getBusinessReviews } from '../services/reviewService';
import { getBuyerTransactions } from '../services/transactionService';
import { getPublicBusinessProfile } from '../services/userService';
import { extractErrorMessage } from '../services/api';
import { canBuy, canSell, isAdmin } from '../utils/roleHelpers';
import { formatCurrency, formatDate } from '../utils/formatters';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import LoadingSpinner from '../components/common/LoadingSpinner';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import ReviewCard from '../components/reviews/ReviewCard';
import ReviewForm from '../components/reviews/ReviewForm';

export default function Reviews() {
  const { sellerId } = useParams();
  const { user, refreshUser } = useAuth();

  const targetSellerId = sellerId || (canSell(user) ? user?._id : '');
  const isViewingSpecificBusiness = Boolean(sellerId);

  const [business, setBusiness] = useState(null);
  const [businessStats, setBusinessStats] = useState(null);
  const [ratingBreakdown, setRatingBreakdown] = useState({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
  const [reviews, setReviews] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [reviewsError, setReviewsError] = useState('');

  // Buyer completed orders eligible for review submission
  const [completedTxList, setCompletedTxList] = useState([]);
  const [loadingTx, setLoadingTx] = useState(false);
  const [activeReviewTxId, setActiveReviewTxId] = useState(null);
  const [reviewedTxIds, setReviewedTxIds] = useState(new Set());

  const fetchReviewsData = useCallback(async () => {
    if (!targetSellerId) return;
    setLoadingReviews(true);
    setReviewsError('');
    try {
      const [revRes, profRes] = await Promise.all([
        getBusinessReviews(targetSellerId, { page, limit: 10 }),
        getPublicBusinessProfile(targetSellerId).catch(() => null),
      ]);
      const data = revRes?.data || {};
      setBusiness(data.business || profRes?.data?.business || null);
      setBusinessStats(profRes?.data?.stats || null);
      setRatingBreakdown(
        data.ratingBreakdown || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
      );
      setReviews(data.items || []);
      setPagination(data.pagination || { total: 0, page, limit: 10, totalPages: 1 });
    } catch (err) {
      setReviewsError(extractErrorMessage(err, 'Unable to load business reviews.'));
    } finally {
      setLoadingReviews(false);
    }
  }, [targetSellerId, page]);

  const fetchBuyerCompletedOrders = useCallback(async () => {
    if (isViewingSpecificBusiness || !canBuy(user)) return;
    setLoadingTx(true);
    try {
      const res = await getBuyerTransactions({ status: 'Completed', limit: 25, page: 1 });
      const txs = res?.data?.items || [];
      setCompletedTxList(txs);

      // Check existing visible seller reviews across unique sellers to detect reviewed orders
      const uniqueSellerIds = [
        ...new Set(
          txs
            .map((t) => (typeof t.seller === 'object' ? t.seller?._id : t.seller))
            .filter(Boolean)
        ),
      ];
      const reviewResponses = await Promise.all(
        uniqueSellerIds.map((sId) =>
          getBusinessReviews(sId, { page: 1, limit: 50 }).catch(() => null)
        )
      );
      const reviewedSet = new Set();
      reviewResponses.forEach((r) => {
        (r?.data?.items || []).forEach((rev) => {
          if (rev.transaction) reviewedSet.add(String(rev.transaction));
        });
      });
      setReviewedTxIds(reviewedSet);
    } catch {
      // Keep completed orders optional if error occurs
    } finally {
      setLoadingTx(false);
    }
  }, [isViewingSpecificBusiness, user]);

  useEffect(() => {
    fetchReviewsData();
  }, [fetchReviewsData]);

  useEffect(() => {
    fetchBuyerCompletedOrders();
  }, [fetchBuyerCompletedOrders]);

  const totalVisibleReviews = business?.totalReviews ?? pagination.total ?? 0;

  return (
    <MainLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow={isViewingSpecificBusiness ? 'Public Business Reputation' : 'Trust & Reputation'}
          title={
            business?.businessName
              ? `Reviews: ${business.businessName}`
              : 'Business Reviews & Ratings'
          }
          subtitle={
            isViewingSpecificBusiness
              ? 'Verified buyer reviews collected from completed SurplusSync trades.'
              : 'Review completed purchases and monitor verified seller ratings.'
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {isViewingSpecificBusiness ? (
                <Link
                  to="/marketplace"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Marketplace</span>
                </Link>
              ) : null}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  fetchReviewsData();
                  fetchBuyerCompletedOrders();
                }}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Refresh</span>
              </Button>
            </div>
          }
        />

        {/* Buyer Completed Orders Eligible for Review (shown on /reviews for buyer & both) */}
        {!isViewingSpecificBusiness && canBuy(user) ? (
          <Card
            title="Rate Your Completed Purchases"
            subtitle="Reviews are permitted strictly once per Completed transaction."
          >
            {loadingTx ? (
              <LoadingSpinner label="Checking completed purchases..." />
            ) : completedTxList.length === 0 ? (
              <p className="text-sm text-slate-500">
                No completed buyer transactions yet. Once you confirm delivery on an order,
                you can leave a verified seller review here or from Transaction Details.
              </p>
            ) : (
              <div className="space-y-4">
                {completedTxList.map((tx) => {
                  const sellerObj = typeof tx.seller === 'object' ? tx.seller : null;
                  const sId = sellerObj?._id || tx.seller;
                  const isReviewed = reviewedTxIds.has(String(tx._id));
                  const isFormOpen = activeReviewTxId === tx._id;

                  return (
                    <div
                      key={tx._id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <Link
                            to={`/transactions/${tx._id}`}
                            className="text-sm font-bold text-navy-900 hover:underline"
                          >
                            {tx.inventory?.productName || 'Completed Order'}
                          </Link>
                          <p className="text-xs text-slate-600">
                            Seller:{' '}
                            <Link
                              to={`/businesses/${sId}/reviews`}
                              className="font-semibold text-emerald-700 hover:underline"
                            >
                              {sellerObj?.businessName || 'Seller Business'}
                            </Link>{' '}
                            · {tx.quantity} {tx.inventory?.unit || 'units'} ·{' '}
                            {formatCurrency(tx.totalAmount)} · Completed{' '}
                            {formatDate(tx.completedAt || tx.updatedAt)}
                          </p>
                        </div>

                        {isReviewed ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Reviewed
                          </span>
                        ) : (
                          <Button
                            type="button"
                            variant={isFormOpen ? 'secondary' : 'accent'}
                            size="sm"
                            onClick={() =>
                              setActiveReviewTxId(isFormOpen ? null : tx._id)
                            }
                          >
                            <Star className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{isFormOpen ? 'Close Form' : 'Write Review'}</span>
                          </Button>
                        )}
                      </div>

                      {isFormOpen && !isReviewed ? (
                        <div className="rounded-lg border border-slate-200 bg-white p-4">
                          <ReviewForm
                            transactionId={tx._id}
                            sellerName={sellerObj?.businessName || 'Seller'}
                            onReviewSubmitted={() => {
                              setActiveReviewTxId(null);
                              setReviewedTxIds((prev) => new Set([...prev, String(tx._id)]));
                              refreshUser().catch(() => {});
                              fetchReviewsData();
                            }}
                          />
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        ) : null}

        {/* Public Seller Rating Summary & Received Reviews */}
        {targetSellerId ? (
          loadingReviews ? (
            <LoadingSpinner fullHeight label="Loading rating summary and reviews..." />
          ) : reviewsError ? (
            <ErrorState
              title="Could not load reviews"
              message={reviewsError}
              onRetry={fetchReviewsData}
            />
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Rating Breakdown Sidebar */}
              <div className="lg:col-span-4 space-y-4">
                <Card title="Rating Overview">
                  <div className="space-y-4">
                    <div className="flex items-center gap-4">
                      <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-navy-900 text-white">
                        <span className="text-2xl font-bold">
                          {(business?.averageRating || 0).toFixed(1)}
                        </span>
                        <span className="text-[10px] text-amber-300">out of 5</span>
                      </div>
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 truncate text-sm font-bold text-navy-900">
                          <Building2 className="h-4 w-4 shrink-0" />
                          <span className="truncate">{business?.businessName}</span>
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {totalVisibleReviews} verified review
                          {totalVisibleReviews === 1 ? '' : 's'}
                          {businessStats?.completedTradesCount !== undefined
                            ? ` · ${businessStats.completedTradesCount} completed trades`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 border-t border-slate-100 pt-3">
                      {[5, 4, 3, 2, 1].map((starKey) => {
                        const count = ratingBreakdown[starKey] || 0;
                        const pct =
                          totalVisibleReviews > 0
                            ? Math.round((count / totalVisibleReviews) * 100)
                            : 0;
                        return (
                          <div key={starKey} className="flex items-center gap-2 text-xs">
                            <span className="w-8 font-semibold text-slate-700">
                              {starKey}★
                            </span>
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-amber-400"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="w-8 text-right text-slate-500">{count}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </Card>
              </div>

              {/* Reviews List */}
              <div className="lg:col-span-8 space-y-4">
                {reviews.length === 0 ? (
                  <EmptyState
                    icon={Star}
                    title="No published reviews yet"
                    description="Reviews appear automatically once buyers complete transactions and leave feedback."
                  />
                ) : (
                  <div className="space-y-4">
                    {reviews.map((rev) => (
                      <ReviewCard key={rev._id} review={rev} />
                    ))}

                    {pagination.totalPages > 1 && (
                      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3">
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
              </div>
            </div>
          )
        ) : isAdmin(user) ? (
          <Card title="Admin Review Inspection">
            <p className="text-sm text-slate-600">
              Open any seller listing from the{' '}
              <Link to="/marketplace" className="font-semibold text-emerald-700 hover:underline">
                Marketplace
              </Link>{' '}
              and click the seller&apos;s rating summary to view public reviews and star
              distributions for that business.
            </p>
          </Card>
        ) : null}
      </div>
    </MainLayout>
  );
}

