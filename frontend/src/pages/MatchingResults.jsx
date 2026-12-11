import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Filter,
  GitCompare,
  GitMerge,
  Info,
  MapPin,
  Package,
  Send,
  Star,
} from 'lucide-react';
import { getMatchesForRequirement } from '../services/matchingService';
import { MATCHING_SORT_OPTIONS } from '../validation/requirementSchemas';
import { extractErrorMessage } from '../services/api';
import { formatCurrency, formatDate } from '../utils/formatters';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import StatusBadge from '../components/common/StatusBadge';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import ScoreBreakdownPanel from '../components/marketplace/ScoreBreakdownPanel';
import SendRequestModal from '../components/requests/SendRequestModal';

function MatchingSkeleton() {
  return (
    <div className="space-y-4" aria-label="Calculating matching results">
      <div className="h-36 animate-pulse rounded-xl border border-slate-200 bg-white" />
      <div className="h-52 animate-pulse rounded-xl border border-slate-200 bg-white" />
      <div className="h-52 animate-pulse rounded-xl border border-slate-200 bg-white" />
    </div>
  );
}

export default function MatchingResults() {
  const { requirementId } = useParams();
  const navigate = useNavigate();

  const [matchData, setMatchData] = useState(null);
  const [selectedMatchForRequest, setSelectedMatchForRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Query state aligned with Backend matchingQuerySchema
  const [minScoreInput, setMinScoreInput] = useState('15');
  const [locationInput, setLocationInput] = useState('');
  const [maxPriceInput, setMaxPriceInput] = useState('');
  const [appliedFilters, setAppliedFilters] = useState({
    minScore: '15',
    location: '',
    maxPrice: '',
    fulfillmentType: 'all',
    sortBy: 'score_desc',
  });
  const [page, setPage] = useState(1);

  const fetchMatches = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getMatchesForRequirement(requirementId, {
        ...appliedFilters,
        page,
        limit: 10,
      });
      setMatchData(response?.data || null);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to calculate matching inventory.'));
    } finally {
      setLoading(false);
    }
  }, [requirementId, appliedFilters, page]);

  useEffect(() => {
    fetchMatches();
  }, [fetchMatches]);

  function handleApplyFilters(event) {
    event.preventDefault();
    setPage(1);
    setAppliedFilters((prev) => ({
      ...prev,
      minScore: minScoreInput !== '' ? minScoreInput : '15',
      location: locationInput.trim(),
      maxPrice: maxPriceInput.trim(),
    }));
  }

  function handleImmediateSelect(field, value) {
    setPage(1);
    setAppliedFilters((prev) => ({
      ...prev,
      [field]: value,
    }));
  }

  function handleResetFilters() {
    setMinScoreInput('15');
    setLocationInput('');
    setMaxPriceInput('');
    setPage(1);
    setAppliedFilters({
      minScore: '15',
      location: '',
      maxPrice: '',
      fulfillmentType: 'all',
      sortBy: 'score_desc',
    });
  }

  const requirement = matchData?.requirement;
  const weights = matchData?.weights || {};
  const fulfillmentPlan = matchData?.fulfillmentPlan;
  const matches = matchData?.matches || [];
  const pagination = matchData?.pagination || {
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  };

  return (
    <MainLayout>
      <PageHeader
        eyebrow="Rule-Based Matching Engine"
        title={
          requirement
            ? `Matches for "${requirement.productName}"`
            : 'Intelligent Matching Results'
        }
        description={
          requirement
            ? `Need ${requirement.remainingQuantity ?? requirement.requiredQuantity} ${
                requirement.unit
              } · Target ${formatCurrency(requirement.targetPrice)}/${
                requirement.unit
              } · Preferred ${requirement.preferredLocation}`
            : 'Transparent 0–100 deterministic matching across available surplus inventory.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/requirements/${requirementId}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Requirement Details</span>
            </Link>
            <Link
              to={`/requests/requirement/${requirementId}/offers`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <GitCompare className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>Compare Offers</span>
            </Link>
            <Link
              to="/requirements"
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-navy-800"
            >
              <span>All Requirements</span>
            </Link>
          </div>
        }
      />

      {/* Transparent Read-Only Explanation */}
      <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" aria-hidden="true" />
        <span>
          Scores (0–100) are calculated deterministically by the backend across product
          similarity, category, quantity, price, location, condition, and expiry suitability.
          Running matching is strictly read-only and never reserves inventory stock.
        </span>
      </div>

      {/* Matching Query Filters */}
      <Card className="mb-6">
        <form
          onSubmit={handleApplyFilters}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
        >
          <input
            type="number"
            min="0"
            max="100"
            value={minScoreInput}
            onChange={(e) => setMinScoreInput(e.target.value)}
            placeholder="Min score (0–100)"
            aria-label="Minimum match score"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          />

          <input
            type="text"
            value={locationInput}
            onChange={(e) => setLocationInput(e.target.value)}
            placeholder="Filter by pickup city..."
            aria-label="Filter by location"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          />

          <input
            type="number"
            min="0"
            step="any"
            value={maxPriceInput}
            onChange={(e) => setMaxPriceInput(e.target.value)}
            placeholder="Max price per unit"
            aria-label="Maximum unit price"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          />

          <select
            value={appliedFilters.fulfillmentType}
            onChange={(e) => handleImmediateSelect('fulfillmentType', e.target.value)}
            aria-label="Filter by fulfillment type"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          >
            <option value="all">Full &amp; Partial Matches</option>
            <option value="Full">Full Fulfillment Only</option>
            <option value="Partial">Partial Fulfillment Only</option>
          </select>

          <select
            value={appliedFilters.sortBy}
            onChange={(e) => handleImmediateSelect('sortBy', e.target.value)}
            aria-label="Sort matching results"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          >
            {MATCHING_SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-5">
            <Button type="submit" variant="accent" size="sm">
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Filter Matches</span>
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={handleResetFilters}>
              Reset
            </Button>
            <span className="ml-auto text-xs font-medium text-slate-500">
              {pagination.total} matching listing{pagination.total === 1 ? '' : 's'}
            </span>
          </div>
        </form>
      </Card>

      {loading ? (
        <MatchingSkeleton />
      ) : error ? (
        <ErrorState
          title="Could not load matching results"
          message={error}
          onRetry={fetchMatches}
        />
      ) : (
        <div className="space-y-6">
          {/* Multi-Seller Fulfillment Split Plan */}
          {fulfillmentPlan ? (
            <Card
              title="Multi-Seller Fulfillment Analysis"
              subtitle="Combined sourcing coverage across ranked matching suppliers."
              actions={
                <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-900 px-3 py-1 text-xs font-semibold text-white">
                  <GitMerge className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  <span>
                    {fulfillmentPlan.alternativeSellersCount ?? 0} Alternative Seller
                    {fulfillmentPlan.alternativeSellersCount === 1 ? '' : 's'}
                  </span>
                </span>
              }
            >
              <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-4">
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="text-slate-500">Needed Quantity</p>
                  <p className="mt-1 text-base font-bold text-navy-900">
                    {fulfillmentPlan.requiredQuantity} {requirement?.unit}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="text-slate-500">Single-Seller Full</p>
                  <p className="mt-1 text-base font-bold text-navy-900">
                    {fulfillmentPlan.isFullySatisfiableBySingleSeller ? 'Yes' : 'Split Needed'}
                  </p>
                </div>
                <div className="rounded-lg bg-emerald-50/70 p-3">
                  <p className="text-emerald-800">Combined Available</p>
                  <p className="mt-1 text-base font-bold text-emerald-700">
                    {fulfillmentPlan.totalAvailableAcrossMatches} {requirement?.unit}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="text-slate-500">Unfulfilled Gap</p>
                  <p className="mt-1 text-base font-bold text-navy-900">
                    {fulfillmentPlan.unfulfilledGap} {requirement?.unit}
                  </p>
                </div>
              </div>

              {Array.isArray(fulfillmentPlan.suggestedSplit) &&
              fulfillmentPlan.suggestedSplit.length > 0 ? (
                <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-3 py-2.5">Seller</th>
                        <th className="px-3 py-2.5">Matched Product</th>
                        <th className="px-3 py-2.5">Suggested Qty</th>
                        <th className="px-3 py-2.5">Unit Price</th>
                        <th className="px-3 py-2.5">Est. Subtotal</th>
                        <th className="px-3 py-2.5">Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {fulfillmentPlan.suggestedSplit.map((split) => (
                        <tr key={split.inventoryId}>
                          <td className="px-3 py-2.5 font-semibold text-navy-900">
                            {split.sellerName}
                          </td>
                          <td className="px-3 py-2.5">
                            <Link
                              to={`/inventory/${split.inventoryId}`}
                              className="font-medium text-emerald-700 hover:underline"
                            >
                              {split.productName}
                            </Link>
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-slate-900">
                            {split.allocatedQuantity} {requirement?.unit}
                          </td>
                          <td className="px-3 py-2.5">
                            {formatCurrency(split.sellingPrice)}
                          </td>
                          <td className="px-3 py-2.5 font-semibold">
                            {formatCurrency(split.estimatedSubtotal)}
                          </td>
                          <td className="px-3 py-2.5">
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">
                              {split.matchScore}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </Card>
          ) : null}

          {/* Ranked Match Results */}
          {matches.length === 0 ? (
            <EmptyState
              icon={Package}
              title="No matching inventory found"
              description="No active surplus listings currently meet your score and filter thresholds. Try lowering Minimum Score or adjusting filters."
              actionLabel="Reset Match Filters"
              onAction={handleResetFilters}
            />
          ) : (
            <div className="space-y-4">
              {matches.map((match) => {
                const inv = match.inventory || {};
                const seller = match.seller || inv.seller || {};
                const thumb = inv.images?.[0]?.url;

                return (
                  <Card key={inv._id}>
                    <div className="space-y-4">
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="flex items-start gap-4">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={inv.productName}
                              className="h-20 w-20 shrink-0 rounded-lg border border-slate-200 object-cover"
                            />
                          ) : (
                            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-400">
                              <Package className="h-7 w-7" aria-hidden="true" />
                            </div>
                          )}

                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-emerald-600 px-3 py-0.5 text-xs font-bold text-white">
                                {match.matchPercentage}% Match
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                  match.canFulfillFull
                                    ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                                    : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                                }`}
                              >
                                {match.fulfillmentType} Fulfillment ({match.fulfillableQuantity}{' '}
                                {inv.unit}
                                {match.shortfallQuantity > 0
                                  ? ` · ${match.shortfallQuantity} shortfall`
                                  : ''}
                                )
                              </span>
                              <StatusBadge status={inv.status} />
                            </div>

                            <Link
                              to={`/inventory/${inv._id}`}
                              className="block text-base font-bold text-navy-900 hover:underline"
                            >
                              {inv.productName}
                            </Link>

                            <p className="text-xs text-slate-600">
                              {inv.category} · Condition: <strong>{inv.condition}</strong> ·{' '}
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3" aria-hidden="true" />
                                {match.location || inv.pickupLocation}
                              </span>
                              {inv.expiryDate
                                ? ` · Exp ${formatDate(inv.expiryDate)}`
                                : ''}
                            </p>

                            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                              <span className="inline-flex items-center gap-1 font-semibold text-navy-900">
                                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                                {seller.businessName}
                              </span>
                              <span className="inline-flex items-center gap-1 text-amber-700">
                                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                                {(seller.averageRating || 0).toFixed(1)}
                              </span>
                              {inv.expiryDate ? (
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                                  {formatDate(inv.expiryDate)}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        {/* Right Pricing & Action Column */}
                        <div className="flex flex-col items-start gap-2 rounded-lg bg-slate-50 p-3.5 lg:min-w-[220px] lg:items-end">
                          <div className="lg:text-right">
                            <p className="text-xl font-bold text-emerald-700">
                              {formatCurrency(match.sellingPrice)}
                              <span className="ml-1 text-xs font-normal text-slate-500">
                                / {inv.unit}
                              </span>
                            </p>
                            <p className="text-xs text-slate-600">
                              Available for purchase:{' '}
                              <strong>
                                {match.availableForPurchase} {inv.unit}
                              </strong>
                            </p>
                          </div>

                          <Button
                            variant="accent"
                            size="sm"
                            className="w-full"
                            onClick={() => setSelectedMatchForRequest(match)}
                          >
                            <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Send Purchase Request</span>
                          </Button>
                          <Link
                            to={`/inventory/${inv._id}`}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <span>Inspect Listing</span>
                          </Link>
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
        </div>
      )}

      <SendRequestModal
        isOpen={Boolean(selectedMatchForRequest)}
        inventory={selectedMatchForRequest?.inventory}
        seller={selectedMatchForRequest?.seller}
        lockedRequirement={requirement}
        defaultQuantity={
          fulfillmentPlan?.suggestedSplit?.find(
            (s) => s.inventoryId === selectedMatchForRequest?.inventory?._id
          )?.allocatedQuantity ?? selectedMatchForRequest?.fulfillableQuantity
        }
        defaultPrice={selectedMatchForRequest?.sellingPrice}
        onClose={() => setSelectedMatchForRequest(null)}
        onSuccess={(createdReq) => {
          setSelectedMatchForRequest(null);
          if (createdReq?._id) {
            navigate(`/requests/${createdReq._id}`);
          }
        }}
      />
    </MainLayout>
  );
}

