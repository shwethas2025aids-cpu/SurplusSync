import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  RefreshCw,
  ShieldAlert,
  Star,
  Trash2,
} from 'lucide-react';
import {
  deleteAdminReview,
  getAdminReviews,
  moderateAdminReview,
} from '../services/adminService';
import { extractErrorMessage } from '../services/api';
import { formatDateTime } from '../utils/formatters';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import LoadingSpinner from '../components/common/LoadingSpinner';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import ConfirmDialog from '../components/common/ConfirmDialog';

export default function AdminReviews() {
  const [reviews, setReviews] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [moderationTarget, setModerationTarget] = useState(null);
  const [moderationNote, setModerationNote] = useState('');
  const [moderating, setModerating] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchReviews = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getAdminReviews({ page, limit: 10 });
      const data = response?.data || {};
      setReviews(data.items || []);
      setPagination(data.pagination || { total: 0, page, limit: 10, totalPages: 1 });
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load platform reviews.'));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  function openModerationModal(review) {
    setModerationTarget(review);
    setModerationNote(review.moderationNote || '');
  }

  async function handleSubmitModeration(e) {
    e.preventDefault();
    if (!moderationTarget || moderating) return;

    const nextHidden = !moderationTarget.isHidden;
    setModerating(true);
    try {
      const res = await moderateAdminReview(moderationTarget._id, {
        isHidden: nextHidden,
        moderationNote,
      });
      toast.success(
        res?.message || `Review ${nextHidden ? 'hidden' : 'restored'} cleanly.`
      );
      setModerationTarget(null);
      setModerationNote('');
      await fetchReviews();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to moderate review.'));
    } finally {
      setModerating(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await deleteAdminReview(deleteTarget._id);
      toast.success(res?.message || 'Review permanently deleted.');
      setDeleteTarget(null);
      await fetchReviews();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete review.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Admin Console"
          title="Business Review Moderation"
          subtitle="Hide inappropriate feedback, restore published reviews, or remove policy violations with automatic seller rating recalculation."
          actions={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={fetchReviews}
              disabled={loading}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Refresh</span>
            </Button>
          }
        />

        <Card>
          {loading ? (
            <div className="py-12">
              <LoadingSpinner label="Loading platform reviews..." />
            </div>
          ) : error ? (
            <ErrorState
              title="Could not load reviews"
              message={error}
              onRetry={fetchReviews}
            />
          ) : reviews.length === 0 ? (
            <EmptyState
              icon={ShieldAlert}
              title="No business reviews submitted yet"
              description="Submitted buyer ratings and moderation records will appear here."
            />
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-slate-500">
                Showing {reviews.length} of {pagination.total} total review(s)
              </p>

              <div className="space-y-4">
                {reviews.map((rev) => {
                  const buyer = typeof rev.buyer === 'object' ? rev.buyer : null;
                  const seller = typeof rev.seller === 'object' ? rev.seller : null;
                  const rating = Number(rev.rating) || 0;

                  return (
                    <article
                      key={rev._id}
                      className={`rounded-xl border p-4 shadow-xs ${
                        rev.isHidden
                          ? 'border-amber-200 bg-amber-50/60'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 text-sm font-bold text-navy-900">
                              <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                              {rating}/5
                            </span>
                            {rev.isHidden ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                                <EyeOff className="h-3 w-3" />
                                Hidden by Moderation
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                                <CheckCircle2 className="h-3 w-3" />
                                Published
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600">
                            Buyer:{' '}
                            <strong className="text-slate-900">
                              {buyer?.businessName || 'Buyer'}
                            </strong>{' '}
                            → Seller:{' '}
                            {seller?._id ? (
                              <Link
                                to={`/businesses/${seller._id}/reviews`}
                                className="font-semibold text-emerald-700 hover:underline"
                              >
                                {seller.businessName}
                              </Link>
                            ) : (
                              <strong>Seller</strong>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Submitted {formatDateTime(rev.createdAt)}
                            {rev.moderatedAt
                              ? ` · Moderated ${formatDateTime(rev.moderatedAt)}`
                              : ''}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            variant={rev.isHidden ? 'accent' : 'secondary'}
                            size="sm"
                            disabled={moderating || deleting}
                            onClick={() => openModerationModal(rev)}
                          >
                            {rev.isHidden ? (
                              <>
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Restore</span>
                              </>
                            ) : (
                              <>
                                <EyeOff className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                                <span>Hide Review</span>
                              </>
                            )}
                          </Button>

                          <Button
                            type="button"
                            variant="danger"
                            size="sm"
                            disabled={moderating || deleting}
                            onClick={() => setDeleteTarget(rev)}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Delete</span>
                          </Button>
                        </div>
                      </div>

                      <p className="mt-3 whitespace-pre-line text-sm text-slate-700">
                        {rev.comment}
                      </p>

                      {rev.moderationNote ? (
                        <p className="mt-2 rounded bg-amber-100/70 px-3 py-1.5 text-xs text-amber-950">
                          <strong>Moderation Note:</strong> {rev.moderationNote}
                        </p>
                      ) : null}
                    </article>
                  );
                })}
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

        {/* Hide/Restore Moderation Modal */}
        {moderationTarget ? (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          >
            <form
              onSubmit={handleSubmitModeration}
              className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
            >
              <h2 className="text-lg font-bold text-navy-900">
                {moderationTarget.isHidden ? 'Restore Review to Public?' : 'Hide Review from Public?'}
              </h2>
              <p className="text-xs text-slate-600">
                {moderationTarget.isHidden
                  ? 'Restoring makes this review visible again and includes it in the seller average rating.'
                  : 'Hiding removes this review from public pages and recalculates the seller rating cleanly.'}
              </p>

              <div>
                <label
                  htmlFor="admin-review-moderation-note"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Moderation Note (Optional, max 500 chars)
                </label>
                <textarea
                  id="admin-review-moderation-note"
                  rows={3}
                  maxLength={500}
                  value={moderationNote}
                  onChange={(e) => setModerationNote(e.target.value)}
                  placeholder="Enter internal moderation note..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={moderating}
                  onClick={() => setModerationTarget(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant={moderationTarget.isHidden ? 'accent' : 'primary'}
                  loading={moderating}
                  disabled={moderating}
                >
                  {moderationTarget.isHidden ? 'Confirm Restore' : 'Confirm Hide'}
                </Button>
              </div>
            </form>
          </div>
        ) : null}

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title="Permanently Delete Review?"
          message="This removes the review permanently from MongoDB and recalculates the seller rating. Consider hiding instead if you want an audit record."
          confirmLabel="Delete Review"
          variant="danger"
          loading={deleting}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </MainLayout>
  );
}

