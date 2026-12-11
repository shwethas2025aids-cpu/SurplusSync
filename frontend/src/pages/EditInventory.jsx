import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getInventoryDetails,
  updateInventoryListing,
} from '../services/inventoryService';
import { extractErrorMessage, extractFieldErrors } from '../services/api';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import InventoryForm from '../components/inventory/InventoryForm';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorState from '../components/common/ErrorState';

export default function EditInventory() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [listing, setListing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [serverFieldErrors, setServerFieldErrors] = useState({});

  const fetchListing = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const response = await getInventoryDetails(id);
      const item = response?.data?.inventory || null;
      setListing(item);
    } catch (error) {
      setLoadError(extractErrorMessage(error, 'Failed to load inventory listing.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchListing();
  }, [fetchListing]);

  const ownerId =
    typeof listing?.seller === 'object' ? listing?.seller?._id : listing?.seller;
  const isOwner = Boolean(listing && user && ownerId === user._id);

  async function handleUpdate({ payload, files, removeImagePublicIds }) {
    setSubmitting(true);
    setServerError('');
    setServerFieldErrors({});

    try {
      const response = await updateInventoryListing(
        id,
        payload,
        files,
        removeImagePublicIds
      );
      toast.success(response?.message || 'Inventory listing updated successfully');
      navigate(`/inventory/${id}`);
    } catch (error) {
      const message = extractErrorMessage(
        error,
        'Failed to update inventory listing.'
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
        title="Edit Inventory Listing"
        description={
          listing
            ? `Updating details and stock settings for "${listing.productName}".`
            : 'Modify pricing, stock quantities, and images.'
        }
        actions={
          <Link
            to={`/inventory/${id}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Details</span>
          </Link>
        }
      />

      {loading ? (
        <LoadingSpinner fullHeight label="Loading inventory listing..." />
      ) : loadError ? (
        <ErrorState
          title="Unable to load listing"
          message={loadError}
          onRetry={fetchListing}
        />
      ) : !isOwner ? (
        <ErrorState
          title="Ownership Permission Required"
          message="You can only edit inventory listings created by your own business account."
        />
      ) : (
        <InventoryForm
          mode="edit"
          initialListing={listing}
          serverError={serverError}
          serverFieldErrors={serverFieldErrors}
          submitting={submitting}
          onSubmitListing={handleUpdate}
          onCancel={() => navigate(`/inventory/${id}`)}
        />
      )}
    </MainLayout>
  );
}

