import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { createRequirement } from '../services/requirementService';
import { extractErrorMessage, extractFieldErrors } from '../services/api';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import RequirementForm from '../components/forms/RequirementForm';

export default function CreateRequirement() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [serverFieldErrors, setServerFieldErrors] = useState({});

  async function handleCreate(payload) {
    setSubmitting(true);
    setServerError('');
    setServerFieldErrors({});

    try {
      const response = await createRequirement(payload);
      const created = response?.data?.requirement;
      toast.success(response?.message || 'Buyer requirement created successfully');

      if (created?._id) {
        navigate(`/requirements/${created._id}`);
      } else {
        navigate('/requirements');
      }
    } catch (error) {
      const message = extractErrorMessage(error, 'Failed to create requirement.');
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
        title="Create Buyer Requirement"
        description="Define quantity, budget, location, and condition requirements to discover matching surplus sellers."
        actions={
          <Link
            to="/requirements"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Requirements</span>
          </Link>
        }
      />

      <RequirementForm
        mode="create"
        defaultLocation={user?.location || ''}
        serverError={serverError}
        serverFieldErrors={serverFieldErrors}
        submitting={submitting}
        onSubmitRequirement={handleCreate}
        onCancel={() => navigate('/requirements')}
      />
    </MainLayout>
  );
}

