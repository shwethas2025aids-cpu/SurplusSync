import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  MapPin,
  Star,
} from 'lucide-react';
import { getMatchesForInventory } from '../services/matchingService';
import { extractErrorMessage } from '../services/api';
import { formatCurrency, formatDate } from '../utils/formatters';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import StatusBadge from '../components/common/StatusBadge';
import LoadingSpinner from '../components/common/LoadingSpinner';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import ScoreBreakdownPanel from '../components/marketplace/ScoreBreakdownPanel';

/**
 * Reverse Matching view for Sellers: discovers open buyer requirements compatible
 * with a seller-owned inventory listing via GET /api/matching/inventory/:inventoryId.
 */
export default function InventoryMatches() {
  const { inventoryId } = useParams();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [minScore, setMinScore] = useState('15');
  const [page, setPage] = useState(1);

  const fetchBuyerMatches = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getMatchesForInventory(inventoryId, {
        minScore,
        page,
        limit: 10,
      });
      setData(response?.data || null);
    } catch (err) {
      setError(
        extractErrorMessage(err, 'Failed to fetch compatible buyer requirements.')
      );
    } finally {
      setLoading(false);
    }
  }, [inventoryId, minScore, page]);

  useEffect(() => {
    fetchBuyerMatches();
  }, [fetchBuyerMatches]);

  const inventory = data?.inventory;
  const weights = data?.weights || {};
  const matches = data?.matches || [];
  const pagination = data?.pagination || {
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  };

  return (
    <MainLayout>
      <PageHeader
        eyebrow="Reverse Rule-Based Matching"
        title={
          inventory
            ? `Buyer Opportunities for "${inventory.productName}"`
            : 'Compatible Buyer Requirements'
        }
        description={
          inventory
            ? `${inventory.unreservedQuantity ?? 0} unreserved units · Status: ${inventory.status}`
            : 'Discover open buyer requirements matching your surplus inventory.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/inventory/${inventoryId}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Listing Details</span>
            </Link>
            <Link
              to="/inventory/my-listings"
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-navy-800"
            >
              <span>My Inventory</span>
            </Link>
          </div>
        }
      />

      <Card className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-sm">
            <label htmlFor="reverse-min-score" className="font-medium text-slate-700">
              Minimum Match Score:
            </label>
            <select
              id="reverse-min-score"
              value={minScore}
              onChange={(e) => {
                setMinScore(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            >
              <option value="0">0%+ (All Overlaps)</option>
              <option value="15">15%+ (Default)</option>
              <option value="40">40%+ (Moderate Fit)</option>
              <option value="65">65%+ (Strong Fit)</option>
            </select>
          </div>

          <span className="text-xs font-medium text-slate-500">
            {pagination.total} compatible buyer requirement
            {pagination.total === 1 ? '' : 's'}
          </span>
        </div>
      </Card>

      {loading ? (
        <LoadingSpinner fullHeight label="Evaluating open buyer requirements..." />
      ) : error ? (
        <ErrorState
          title="Could not load buyer matches"
          message={error}
          onRetry={fetchBuyerMatches}
        />
      ) : matches.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No compatible buyer requirements found"
          description="No active open buyer requirements currently meet this score threshold for your listing."
        />
      ) : (
        <div className="space-y-4">
          {matches.map((match) => {
            const req = match.requirement || {};
            const buyer = match.buyer || {};

            return (
              <Card key={req._id}>
                <div className="space-y-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-emerald-600 px-3 py-0.5 text-xs font-bold text-white">
                          {match.matchPercentage}% Match
                        </span>
                        <StatusBadge status={req.status} />
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                          {req.category}
                        </span>
                      </div>

                      <h2 className="text-base font-bold text-navy-900">
                        {req.productName}
                      </h2>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span>
                          Needs:{' '}
                          <strong className="text-slate-900">
                            {req.remainingQuantity} {req.unit}
                          </strong>{' '}
                          (Fulfillable by your stock: {match.fulfillableQuantity})
                        </span>
                        <span>
                          Target Price:{' '}
                          <strong className="text-emerald-700">
                            {formatCurrency(req.targetPrice)}/{req.unit}
                          </strong>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                          {req.preferredLocation}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                          By {formatDate(req.requiredByDate)}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs">
                      <p className="flex items-center gap-1.5 font-semibold text-navy-900">
                        <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{buyer.businessName}</span>
                      </p>
                      <p className="mt-0.5 text-slate-500">
                        {buyer.location} ·{' '}
                        <span className="inline-flex items-center gap-0.5 text-amber-700">
                          <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                          {(buyer.averageRating || 0).toFixed(1)}
                        </span>
                      </p>
                    </div>
                  </div>

                  <ScoreBreakdownPanel
                    scoreBreakdown={match.scoreBreakdown}
                    weights={weights}
                    explanation={match.explanation}
                  />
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
    </MainLayout>
  );
}

