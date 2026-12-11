import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Store,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  addToWatchlist,
  getWatchlist,
  removeFromWatchlist,
} from '../services/watchlistService';
import { extractErrorMessage } from '../services/api';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Button from '../components/common/Button';
import LoadingSpinner from '../components/common/LoadingSpinner';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import WatchlistCard from '../components/watchlist/WatchlistCard';

export default function Watchlist() {
  const { user, refreshUser } = useAuth();
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [removingId, setRemovingId] = useState(null);
  const [savingAltId, setSavingAltId] = useState(null);

  const savedIdSet = useMemo(() => {
    const ids = new Set((user?.watchlist || []).map((id) => String(id)));
    items.forEach((it) => {
      if (it.inventoryId) ids.add(String(it.inventoryId));
    });
    return ids;
  }, [user?.watchlist, items]);

  const fetchWatchlist = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getWatchlist({ page, limit: 10 });
      const data = response?.data || {};
      setItems(data.items || []);
      setPagination(data.pagination || { total: 0, page, limit: 10, totalPages: 1 });
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load your watchlist.'));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    fetchWatchlist();
  }, [fetchWatchlist]);

  async function handleRemove(inventoryId) {
    if (removingId) return;
    setRemovingId(inventoryId);
    try {
      await removeFromWatchlist(inventoryId);
      toast.success('Listing removed from watchlist');
      await refreshUser().catch(() => {});
      await fetchWatchlist();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to remove listing from watchlist.'));
    } finally {
      setRemovingId(null);
    }
  }

  async function handleSaveAlternative(inventoryId) {
    if (savingAltId) return;
    setSavingAltId(inventoryId);
    try {
      await addToWatchlist(inventoryId);
      toast.success('Alternative listing saved to watchlist');
      await refreshUser().catch(() => {});
      await fetchWatchlist();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to save alternative listing.'));
    } finally {
      setSavingAltId(null);
    }
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Buyer Watchlist"
          title="Saved Surplus Listings"
          subtitle="Monitor availability, pricing, and alternative sellers for listings you are evaluating."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={fetchWatchlist}
                disabled={loading}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Refresh</span>
              </Button>
              <Link
                to="/marketplace"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <Store className="h-4 w-4" aria-hidden="true" />
                <span>Browse Marketplace</span>
              </Link>
            </div>
          }
        />

        {loading ? (
          <LoadingSpinner fullHeight label="Loading saved watchlist..." />
        ) : error ? (
          <ErrorState
            title="Could not load watchlist"
            message={error}
            onRetry={fetchWatchlist}
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={BookmarkCheck}
            title="Your watchlist is empty"
            description="Browse the Surplus Marketplace and save listings you want to compare or track over time."
            action={
              <Link
                to="/marketplace"
                className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800"
              >
                <Store className="h-4 w-4" aria-hidden="true" />
                <span>Explore Listings</span>
              </Link>
            }
          />
        ) : (
          <div className="space-y-4">
            <p className="text-xs font-medium text-slate-500">
              Showing {items.length} of {pagination.total} saved listing
              {pagination.total === 1 ? '' : 's'}
            </p>

            <div className="space-y-4">
              {items.map((entry) => (
                <WatchlistCard
                  key={entry.inventoryId}
                  entry={entry}
                  savedIdSet={savedIdSet}
                  removingId={removingId}
                  savingAltId={savingAltId}
                  onRemove={handleRemove}
                  onSaveAlternative={handleSaveAlternative}
                />
              ))}
            </div>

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
    </MainLayout>
  );
}

