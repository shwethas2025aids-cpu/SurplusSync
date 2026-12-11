import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { createInventoryListing } from '../services/inventoryService';
import { extractErrorMessage, extractFieldErrors } from '../services/api';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import InventoryForm from '../components/inventory/InventoryForm';

export default function AddInventory() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [serverFieldErrors, setServerFieldErrors] = useState({});

  async function handleCreate({ payload, files }) {
    setSubmitting(true);
    setServerError('');
    setServerFieldErrors({});

    try {
      const response = await createInventoryListing(payload, files);
      const createdListing = response?.data?.inventory;
      toast.success(response?.message || 'Inventory listing created successfully');

      if (createdListing?._id) {
        navigate(`/inventory/${createdListing._id}`);
      } else {
        navigate('/inventory/my-listings');
      }
    } catch (error) {
      const message = extractErrorMessage(
        error,
        'Failed to create inventory listing. Please review your details.'
      );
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
        eyebrow="Seller Inventory"
        title="Add Surplus Inventory"
        description="List excess or near-expiry B2B stock with pricing, quantities, dates, and optional product images."
        actions={
          <Link
            to="/inventory/my-listings"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to My Listings</span>
          </Link>
        }
      />

      <InventoryForm
        mode="create"
        defaultPickupLocation={user?.location || ''}
        serverError={serverError}
        serverFieldErrors={serverFieldErrors}
        submitting={submitting}
        onSubmitListing={handleCreate}
        onCancel={() => navigate('/inventory/my-listings')}
      />
    </MainLayout>
  );
}

