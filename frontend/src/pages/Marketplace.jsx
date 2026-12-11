import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Filter,
  Search,
  ShoppingBag,
  Store,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getMarketplaceInventory } from '../services/inventoryService';
import {
  INVENTORY_CONDITIONS,
  INVENTORY_SORT_OPTIONS,
} from '../validation/inventorySchemas';
import { extractErrorMessage } from '../services/api';
import { canBuy } from '../utils/roleHelpers';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import InventoryCard from '../components/marketplace/InventoryCard';

function MarketplaceSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
      aria-label="Loading marketplace listings"
    >
      {[1, 2, 3, 4, 5, 6].map((idx) => (
        <div
          key={idx}
          className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white"
        />
      ))}
    </div>
  );
}

export default function Marketplace() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') || '';

  // Form inputs (applied on Filter submit or dropdown changes)
  const [searchInput, setSearchInput] = useState('');
  const [categoryInput, setCategoryInput] = useState(initialCategory);
  const [locationInput, setLocationInput] = useState('');
  const [minPriceInput, setMinPriceInput] = useState('');
  const [maxPriceInput, setMaxPriceInput] = useState('');
  const [minQtyInput, setMinQtyInput] = useState('');

  // Applied API filters
  const [appliedFilters, setAppliedFilters] = useState({
    search: '',
    category: initialCategory,
    location: '',
    condition: '',
    status: '',
    minPrice: '',
    maxPrice: '',
    minQuantity: '',
    sortBy: 'newest',
  });

  const [page, setPage] = useState(1);
  const [filterError, setFilterError] = useState('');
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 12,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchMarketplace = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response = await getMarketplaceInventory({
        ...appliedFilters,
        page,
        limit: 12,
      });

      const data = response?.data || {};
      setItems(data.items || []);
      setPagination(
        data.pagination || {
          total: 0,
          page,
          limit: 12,
          totalPages: 1,
        }
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load marketplace inventory.'));
    } finally {
      setLoading(false);
    }
  }, [appliedFilters, page]);

  useEffect(() => {
    fetchMarketplace();
  }, [fetchMarketplace]);

  function handleApplyFilters(event) {
    event.preventDefault();
    setFilterError('');

    const minP = minPriceInput !== '' ? Number(minPriceInput) : undefined;
    const maxP = maxPriceInput !== '' ? Number(maxPriceInput) : undefined;
    const minQ = minQtyInput !== '' ? Number(minQtyInput) : undefined;

    if ((minP !== undefined && minP < 0) || (maxP !== undefined && maxP < 0)) {
      setFilterError('Price filters cannot be negative.');
      return;
    }

    if (minP !== undefined && maxP !== undefined && minP > maxP) {
      setFilterError('Minimum price cannot exceed maximum price.');
      return;
    }

    if (minQ !== undefined && minQ < 0) {
      setFilterError('Minimum quantity cannot be negative.');
      return;
    }

    setPage(1);
    setAppliedFilters((prev) => ({
      ...prev,
      search: searchInput.trim(),
      category: categoryInput.trim(),
      location: locationInput.trim(),
      minPrice: minPriceInput.trim(),
      maxPrice: maxPriceInput.trim(),
      minQuantity: minQtyInput.trim(),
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
    setFilterError('');
    setSearchInput('');
    setCategoryInput('');
    setLocationInput('');
    setMinPriceInput('');
    setMaxPriceInput('');
    setMinQtyInput('');
    setPage(1);
    setAppliedFilters({
      search: '',
      category: '',
      location: '',
      condition: '',
      status: '',
      minPrice: '',
      maxPrice: '',
      minQuantity: '',
      sortBy: 'newest',
    });
  }

  const hasActiveFilters = Boolean(
    appliedFilters.search ||
      appliedFilters.category ||
      appliedFilters.location ||
      appliedFilters.condition ||
      appliedFilters.status ||
      appliedFilters.minPrice ||
      appliedFilters.maxPrice ||
      appliedFilters.minQuantity ||
      appliedFilters.sortBy !== 'newest'
  );

  return (
    <MainLayout>
      <PageHeader
        eyebrow="B2B Exchange"
        title="Surplus Inventory Marketplace"
        description="Browse real-time available and partially reserved surplus lots from verified SurplusSync businesses."
        actions={
          canBuy(user) ? (
            <Link
              to="/buyer/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ShoppingBag className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>Buyer Dashboard</span>
            </Link>
          ) : null
        }
      />

      {/* Search & Filter Panel */}
      <Card className="mb-6">
        <form onSubmit={handleApplyFilters} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative lg:col-span-2">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by product name, description, or category..."
                aria-label="Search marketplace inventory"
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
              />
            </div>

            <input
              type="text"
              value={categoryInput}
              onChange={(e) => setCategoryInput(e.target.value)}
              placeholder="Category (exact match)..."
              aria-label="Filter by category"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />

            <input
              type="text"
              value={locationInput}
              onChange={(e) => setLocationInput(e.target.value)}
              placeholder="Pickup city / location..."
              aria-label="Filter by location"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <select
              value={appliedFilters.condition}
              onChange={(e) => handleImmediateSelect('condition', e.target.value)}
              aria-label="Filter by condition"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            >
              <option value="">All Conditions</option>
              {INVENTORY_CONDITIONS.map((cond) => (
                <option key={cond} value={cond}>
                  {cond}
                </option>
              ))}
            </select>

            <select
              value={appliedFilters.status}
              onChange={(e) => handleImmediateSelect('status', e.target.value)}
              aria-label="Filter by availability"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            >
              <option value="">All Purchasable Stock</option>
              <option value="Available">Available Only</option>
              <option value="Partially Reserved">Partially Reserved</option>
            </select>

            <input
              type="number"
              min="0"
              step="any"
              value={minPriceInput}
              onChange={(e) => setMinPriceInput(e.target.value)}
              placeholder="Min price"
              aria-label="Minimum price"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />

            <input
              type="number"
              min="0"
              step="any"
              value={maxPriceInput}
              onChange={(e) => setMaxPriceInput(e.target.value)}
              placeholder="Max price"
              aria-label="Maximum price"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />

            <input
              type="number"
              min="0"
              step="any"
              value={minQtyInput}
              onChange={(e) => setMinQtyInput(e.target.value)}
              placeholder="Min free qty"
              aria-label="Minimum unreserved quantity"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />

            <select
              value={appliedFilters.sortBy}
              onChange={(e) => handleImmediateSelect('sortBy', e.target.value)}
              aria-label="Sort marketplace listings"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            >
              {INVENTORY_SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {filterError ? (
            <p role="alert" className="text-xs font-medium text-rose-600">
              {filterError}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Button type="submit" variant="accent" size="sm">
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Apply Filters</span>
            </Button>
            {hasActiveFilters ? (
              <Button type="button" variant="secondary" size="sm" onClick={handleResetFilters}>
                Clear All
              </Button>
            ) : null}
            <span className="ml-auto text-xs font-medium text-slate-500">
              {pagination.total} listing{pagination.total === 1 ? '' : 's'} available
            </span>
          </div>
        </form>
      </Card>

      {/* Marketplace Content */}
      {loading ? (
        <MarketplaceSkeleton />
      ) : error ? (
        <ErrorState
          title="Could not load marketplace inventory"
          message={error}
          onRetry={fetchMarketplace}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Store}
          title={
            hasActiveFilters
              ? 'No inventory matches your current filters'
              : 'No surplus inventory currently available'
          }
          description={
            hasActiveFilters
              ? 'Try widening your price, quantity, or location filters to see more listings.'
              : 'Available listings published by SurplusSync sellers will appear here automatically.'
          }
          actionLabel={hasActiveFilters ? 'Reset Filters' : undefined}
          onAction={hasActiveFilters ? handleResetFilters : undefined}
        />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((listing) => (
              <InventoryCard key={listing._id} listing={listing} />
            ))}
          </div>

          {pagination.totalPages > 1 ? (
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
              <p className="text-xs text-slate-600">
                Page <strong className="text-navy-900">{pagination.page}</strong> of{' '}
                <strong className="text-navy-900">{pagination.totalPages}</strong> (
                {pagination.total} total)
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

