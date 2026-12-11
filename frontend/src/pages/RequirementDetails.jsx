import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Calendar,
  Edit3,
  GitCompare,
  MapPin,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  closeRequirement,
  deleteRequirement,
  getRequirementById,
} from '../services/requirementService';
import { getTransactionsByRequirement } from '../services/transactionService';
import { normalizeAIError, summarizeRequirement } from '../services/aiService';
import { extractErrorMessage } from '../services/api';
import { formatCurrency, formatDate } from '../utils/formatters';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import StatusBadge from '../components/common/StatusBadge';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorState from '../components/common/ErrorState';
import ConfirmDialog from '../components/common/ConfirmDialog';

export default function RequirementDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [requirement, setRequirement] = useState(null);
  const [reqTransactions, setReqTransactions] = useState([]);
  const [txSummary, setTxSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [aiSummary, setAiSummary] = useState(null);
  const [summarizingAi, setSummarizingAi] = useState(false);
  const [aiSummaryError, setAiSummaryError] = useState('');

  const fetchRequirement = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [response, txResponse] = await Promise.all([
        getRequirementById(id),
        getTransactionsByRequirement(id).catch(() => null),
      ]);
      setRequirement(response?.data?.requirement || null);
      setReqTransactions(txResponse?.data?.transactions || []);
      setTxSummary(txResponse?.data?.summary || null);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to fetch buyer requirement details.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchRequirement();
  }, [fetchRequirement]);

  async function handleClose() {
    setClosing(true);
    try {
      const response = await closeRequirement(id);
      setRequirement(response?.data?.requirement || requirement);
      setConfirmCloseOpen(false);
      toast.success(response?.message || 'Requirement closed.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to close requirement.'));
    } finally {
      setClosing(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      const response = await deleteRequirement(id);
      toast.success(response?.message || 'Requirement deleted.');
      navigate('/requirements', { replace: true });
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete requirement.'));
      setDeleting(false);
    }
  }

  async function handleSummarizeRequirement() {
    if (!requirement || summarizingAi) return;
    setSummarizingAi(true);
    setAiSummaryError('');
    try {
      const res = await summarizeRequirement({
        productName: requirement.productName,
        category: requirement.category,
        description: requirement.description,
        requiredQuantity: requirement.requiredQuantity,
        unit: requirement.unit,
        targetPrice: requirement.targetPrice,
        preferredLocation: requirement.preferredLocation,
      });
      setAiSummary(res.data);
    } catch (err) {
      const normalized = normalizeAIError(err);
      setAiSummaryError(normalized.message);
      toast.error(normalized.message);
    } finally {
      setSummarizingAi(false);
    }
  }

  const fulfilled = requirement?.fulfilledQuantity || 0;
  const required = requirement?.requiredQuantity || 1;
  const pct = Math.min(100, Math.round((fulfilled / required) * 100));
  const canFindMatches =
    requirement && ['Open', 'Partially Fulfilled'].includes(requirement.status);
  const canEdit = requirement && requirement.status !== 'Fulfilled';
  const canClose = canFindMatches;
  const canDelete = requirement && fulfilled === 0;
  const contributions = requirement?.sellerContributions || [];

  return (
    <MainLayout>
      <PageHeader
        eyebrow="Requirement Details"
        title={requirement?.productName || 'Buyer Requirement'}
        description={
          requirement
            ? `${requirement.category} · Preferred location: ${requirement.preferredLocation}`
            : ''
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/requirements"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Requirements</span>
            </Link>

            {canFindMatches ? (
              <Link
                to={`/matching/requirement/${requirement._id}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Find Matches</span>
              </Link>
            ) : null}

            {requirement ? (
              <Link
                to={`/requests/requirement/${requirement._id}/offers`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
              >
                <GitCompare className="h-4 w-4" aria-hidden="true" />
                <span>Compare Offers</span>
              </Link>
            ) : null}

            {canEdit ? (
              <Link
                to={`/requirements/${requirement._id}/edit`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-navy-800"
              >
                <Edit3 className="h-4 w-4" aria-hidden="true" />
                <span>Edit</span>
              </Link>
            ) : null}

            {canClose ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setConfirmCloseOpen(true)}
              >
                <XCircle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                <span>Close</span>
              </Button>
            ) : null}

            {canDelete ? (
              <Button
                variant="danger"
                size="sm"
                onClick={() => setConfirmDeleteOpen(true)}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Delete</span>
              </Button>
            ) : null}
          </div>
        }
      />

      {loading ? (
        <LoadingSpinner fullHeight label="Loading requirement details..." />
      ) : error ? (
        <ErrorState
          title="Could not load requirement"
          message={error}
          onRetry={fetchRequirement}
        />
      ) : requirement ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card
              title="Specification & Sourcing Scope"
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={summarizingAi}
                    disabled={summarizingAi}
                    onClick={handleSummarizeRequirement}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    <span>AI Summary</span>
                  </Button>
                  <StatusBadge status={requirement.status} />
                </div>
              }
            >
              {aiSummaryError ? (
                <div
                  role="alert"
                  className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                >
                  {aiSummaryError}
                </div>
              ) : null}

              {aiSummary ? (
                <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-navy-900">
                      AI Sourcing Summary (Advisory Only — Saved Requirement Unchanged)
                    </span>
                    <button
                      type="button"
                      onClick={() => setAiSummary(null)}
                      className="font-medium text-slate-600 hover:text-slate-900"
                    >
                      Close
                    </button>
                  </div>
                  <p className="text-slate-800 leading-relaxed">{aiSummary.summary}</p>
                  {aiSummary.keySpecifications?.length > 0 ? (
                    <ul className="list-disc pl-4 text-slate-700 space-y-0.5">
                      {aiSummary.keySpecifications.map((spec, idx) => (
                        <li key={idx}>{spec}</li>
                      ))}
                    </ul>
                  ) : null}
                  {aiSummary.sourcingChecklist?.length > 0 ? (
                    <ul className="list-disc pl-4 text-slate-600 space-y-0.5">
                      {aiSummary.sourcingChecklist.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}

              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
                {requirement.description}
              </p>

              <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Minimum Condition
                  </dt>
                  <dd className="mt-1 font-semibold text-navy-900">
                    {requirement.minimumCondition}
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1 text-xs font-medium uppercase tracking-wider text-slate-500">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Preferred Location</span>
                  </dt>
                  <dd className="mt-1 font-medium text-slate-800">
                    {requirement.preferredLocation} (max {requirement.maxDistanceKm ?? 100} km)
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1 text-xs font-medium uppercase tracking-wider text-slate-500">
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Required-By Date</span>
                  </dt>
                  <dd className="mt-1 font-medium text-slate-800">
                    {formatDate(requirement.requiredByDate)}
                  </dd>
                </div>
              </dl>
            </Card>

            <Card
              title="Split Fulfillment Contributions"
              subtitle="Completed seller deliveries credited toward this requirement."
            >
              {contributions.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No completed seller contributions yet. Use Rule-Based Matching to discover
                  suitable suppliers.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-3 py-2.5">Seller ID</th>
                        <th className="px-3 py-2.5">Quantity Supplied</th>
                        <th className="px-3 py-2.5">Agreed Unit Price</th>
                        <th className="px-3 py-2.5">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {contributions.map((item, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2.5 font-mono text-slate-700">
                            {item.seller}
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-emerald-700">
                            {item.quantity} {requirement.unit}
                          </td>
                          <td className="px-3 py-2.5">
                            {formatCurrency(item.agreedUnitPrice)}
                          </td>
                          <td className="px-3 py-2.5 text-slate-500">
                            {formatDate(item.contributedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {reqTransactions.length > 0 ? (
                <div className="mt-5 border-t border-slate-100 pt-4">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Linked Split-Fulfillment Transactions (
                    {txSummary?.completedTransactions ?? 0} completed ·{' '}
                    {txSummary?.activeTransactions ?? 0} active)
                  </p>
                  <div className="space-y-2">
                    {reqTransactions.map((tx) => (
                      <div
                        key={tx._id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div>
                          <Link
                            to={`/transactions/${tx._id}`}
                            className="font-semibold text-navy-900 hover:underline"
                          >
                            {tx.seller?.businessName || 'Seller'} — {tx.quantity}{' '}
                            {requirement.unit}
                          </Link>
                          <p className="text-slate-500">
                            {formatCurrency(tx.agreedUnitPrice)}/{requirement.unit} · Total:{' '}
                            {formatCurrency(tx.totalAmount)}
                          </p>
                        </div>
                        <StatusBadge status={tx.status} />
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </Card>
          </div>

          <div className="space-y-6">
            <Card title="Quantity & Budget Summary">
              <div className="space-y-4">
                <div className="rounded-lg bg-slate-50 p-4">
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Target Unit Price
                  </p>
                  <p className="mt-1 text-2xl font-bold text-emerald-700">
                    {formatCurrency(requirement.targetPrice)}
                    <span className="ml-1 text-xs font-normal text-slate-500">
                      / {requirement.unit}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    Maximum Total Budget:{' '}
                    <strong>{formatCurrency(requirement.maximumBudget)}</strong>
                  </p>
                </div>

                <dl className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-lg border border-slate-200 p-2.5">
                    <dt className="text-slate-500">Required</dt>
                    <dd className="mt-1 text-base font-bold text-navy-900">
                      {requirement.requiredQuantity}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2.5">
                    <dt className="text-emerald-800">Fulfilled</dt>
                    <dd className="mt-1 text-base font-bold text-emerald-700">
                      {fulfilled}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-2.5">
                    <dt className="text-slate-500">Remaining</dt>
                    <dd className="mt-1 text-base font-bold text-navy-900">
                      {requirement.remainingQuantity}
                    </dd>
                  </div>
                </dl>

                <div>
                  <div className="mb-1 flex justify-between text-xs font-medium text-slate-600">
                    <span>Fulfillment</span>
                    <span>{pct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        isOpen={confirmCloseOpen}
        title="Close Buyer Requirement"
        message={
          requirement
            ? `Close "${requirement.productName}"? No further purchase matches are needed once closed.`
            : ''
        }
        confirmLabel="Close Requirement"
        confirmVariant="primary"
        loading={closing}
        onConfirm={handleClose}
        onCancel={() => setConfirmCloseOpen(false)}
      />

      <ConfirmDialog
        isOpen={confirmDeleteOpen}
        title="Delete Buyer Requirement"
        message={
          requirement
            ? `Are you sure you want to permanently delete "${requirement.productName}"?`
            : ''
        }
        confirmLabel="Delete Requirement"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </MainLayout>
  );
}

