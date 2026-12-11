import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getRequirementById,
  updateRequirement,
} from '../services/requirementService';
import { extractErrorMessage, extractFieldErrors } from '../services/api';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import RequirementForm from '../components/forms/RequirementForm';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorState from '../components/common/ErrorState';

export default function EditRequirement() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [requirement, setRequirement] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [serverFieldErrors, setServerFieldErrors] = useState({});

  const fetchRequirement = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const response = await getRequirementById(id);
      setRequirement(response?.data?.requirement || null);
    } catch (error) {
      setLoadError(extractErrorMessage(error, 'Failed to load buyer requirement.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchRequirement();
  }, [fetchRequirement]);

  const ownerId =
    typeof requirement?.buyer === 'object'
      ? requirement?.buyer?._id
      : requirement?.buyer;
  const isOwner = Boolean(requirement && user && ownerId === user._id);
  const isFulfilled = requirement?.status === 'Fulfilled';

  async function handleUpdate(payload) {
    setSubmitting(true);
    setServerError('');
    setServerFieldErrors({});

    try {
      const response = await updateRequirement(id, payload);
      toast.success(response?.message || 'Buyer requirement updated successfully');
      navigate(`/requirements/${id}`);
    } catch (error) {
      const message = extractErrorMessage(error, 'Failed to update requirement.');
      setServerError(message);
      setServerFieldErrors(extractFieldErrors(error));
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <MainLayout>
      <PageHeader
        eyebrow="Buyer Procurement"
        title="Edit Requirement"
        description={
          requirement
            ? `Updating procurement specifications for "${requirement.productName}".`
            : 'Update buyer requirement fields.'
        }
        actions={
          <Link
            to={`/requirements/${id}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Details</span>
          </Link>
        }
      />

      {loading ? (
        <LoadingSpinner fullHeight label="Loading buyer requirement..." />
      ) : loadError ? (
        <ErrorState
          title="Unable to load requirement"
          message={loadError}
          onRetry={fetchRequirement}
        />
      ) : !isOwner ? (
        <ErrorState
          title="Ownership Permission Required"
          message="You are not authorized to edit another buyer's private requirement."
        />
      ) : isFulfilled ? (
        <ErrorState
          title="Requirement Already Fulfilled"
          message="Fulfilled requirements cannot be edited once all requested quantity has been supplied."
        />
      ) : (
        <RequirementForm
          mode="edit"
          initialRequirement={requirement}
          serverError={serverError}
          serverFieldErrors={serverFieldErrors}
          submitting={submitting}
          onSubmitRequirement={handleUpdate}
          onCancel={() => navigate(`/requirements/${id}`)}
        />
      )}
    </MainLayout>
  );
}

