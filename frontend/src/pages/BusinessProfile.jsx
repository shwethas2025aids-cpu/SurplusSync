import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  Building2,
  Package,
  RefreshCw,
  ShieldCheck,
  Star,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getOwnProfile, updateOwnProfile } from '../services/userService';
import { extractErrorMessage } from '../services/api';
import {
  ALLOWED_LOGO_TYPES,
  LOGO_MAX_BYTES,
  updateProfileSchema,
} from '../validation/phase13Schemas';
import { formatDate } from '../utils/formatters';
import { getRoleLabel, getTradingRoleLabel } from '../utils/roleHelpers';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import FormInput from '../components/common/FormInput';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorState from '../components/common/ErrorState';

export default function BusinessProfile() {
  const { refreshUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [logoError, setLogoError] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: {
      businessName: '',
      ownerName: '',
      phone: '',
      businessCategory: '',
      location: '',
      address: '',
      tradingRole: 'both',
      description: '',
    },
  });

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getOwnProfile();
      const loadedUser = response?.data?.user || null;
      const loadedStats = response?.data?.stats || null;
      setProfile(loadedUser);
      setStats(loadedStats);

      if (loadedUser) {
        reset({
          businessName: loadedUser.businessName || '',
          ownerName: loadedUser.ownerName || '',
          phone: loadedUser.phone || '',
          businessCategory: loadedUser.businessCategory || '',
          location: loadedUser.location || '',
          address: loadedUser.address || '',
          tradingRole: loadedUser.tradingRole || 'both',
          description: loadedUser.description || '',
        });
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to fetch business profile.'));
    } finally {
      setLoading(false);
    }
  }, [reset]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    return () => {
      if (logoPreview && logoPreview.startsWith('blob:')) {
        URL.revokeObjectURL(logoPreview);
      }
    };
  }, [logoPreview]);

  function handleLogoChange(event) {
    setLogoError('');
    const file = event.target.files?.[0];
    if (!file) {
      setLogoFile(null);
      setLogoPreview('');
      return;
    }

    if (!ALLOWED_LOGO_TYPES.has(file.type)) {
      setLogoError('Only JPEG, PNG, and WebP images are allowed.');
      setLogoFile(null);
      return;
    }

    if (file.size > LOGO_MAX_BYTES) {
      setLogoError('Logo file size must not exceed 5 MB.');
      setLogoFile(null);
      return;
    }

    if (logoPreview && logoPreview.startsWith('blob:')) {
      URL.revokeObjectURL(logoPreview);
    }
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  }

  async function onSubmit(values) {
    if (submitting) return;
    setSubmitting(true);
    setServerError('');

    try {
      const response = await updateOwnProfile(values, logoFile);
      const updated = response?.data?.user || null;
      if (updated) {
        setProfile(updated);
        reset({
          businessName: updated.businessName || '',
          ownerName: updated.ownerName || '',
          phone: updated.phone || '',
          businessCategory: updated.businessCategory || '',
          location: updated.location || '',
          address: updated.address || '',
          tradingRole: updated.tradingRole || 'both',
          description: updated.description || '',
        });
      }
      setLogoFile(null);
      setLogoPreview('');
      await refreshUser().catch(() => {});
      toast.success(response?.message || 'Business profile updated successfully');
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to update business profile.');
      setServerError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  const displayLogo = logoPreview || profile?.logo?.url || '';

  return (
    <MainLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Business Identity"
          title="Business Profile"
          subtitle="Manage your public company information, business logo, and trading capability."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {profile?._id && profile.role === 'member' ? (
                <Link
                  to={`/businesses/${profile._id}/reviews`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Star className="h-4 w-4 text-amber-500" aria-hidden="true" />
                  <span>View Public Reviews</span>
                </Link>
              ) : null}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={loadProfile}
                disabled={loading}
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Refresh</span>
              </Button>
            </div>
          }
        />

        {loading ? (
          <LoadingSpinner fullHeight label="Loading business profile..." />
        ) : error ? (
          <ErrorState
            title="Could not load business profile"
            message={error}
            onRetry={loadProfile}
          />
        ) : profile ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Summary Column */}
            <div className="lg:col-span-4 space-y-6">
              <Card>
                <div className="flex flex-col items-center text-center">
                  {displayLogo ? (
                    <img
                      src={displayLogo}
                      alt={profile.businessName}
                      className="h-24 w-24 rounded-2xl border border-slate-200 object-cover shadow-xs"
                    />
                  ) : (
                    <div className="flex h-24 w-24 items-center justify-center rounded-2xl bg-navy-900 text-2xl font-bold text-emerald-400">
                      {(profile.businessName || 'B').charAt(0).toUpperCase()}
                    </div>
                  )}

                  <h2 className="mt-4 text-lg font-bold text-navy-900">
                    {profile.businessName}
                  </h2>
                  <p className="text-xs text-slate-500">{profile.email}</p>

                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-navy-900">
                      {getRoleLabel(profile.role)}
                    </span>
                    {profile.role === 'member' ? (
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700">
                        {getTradingRoleLabel(profile.tradingRole)}
                      </span>
                    ) : null}
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-semibold ${
                        profile.isActive
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {profile.isActive ? 'Active Account' : 'Inactive'}
                    </span>
                  </div>
                </div>

                <dl className="mt-6 space-y-3 border-t border-slate-100 pt-4 text-xs">
                  <div className="flex items-center justify-between">
                    <dt className="flex items-center gap-1.5 text-slate-500">
                      <TrendingUp className="h-3.5 w-3.5" />
                      Completed Trades
                    </dt>
                    <dd className="font-bold text-navy-900">
                      {stats?.completedTradesCount ?? 0}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="flex items-center gap-1.5 text-slate-500">
                      <Star className="h-3.5 w-3.5 text-amber-500" />
                      Average Rating
                    </dt>
                    <dd className="font-bold text-amber-700">
                      {(stats?.averageRating || 0).toFixed(1)} ({stats?.totalReviews ?? 0}{' '}
                      reviews)
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="flex items-center gap-1.5 text-slate-500">
                      <Package className="h-3.5 w-3.5" />
                      Active Listings
                    </dt>
                    <dd className="font-bold text-emerald-700">
                      {stats?.activeListingsCount ?? 0}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="flex items-center gap-1.5 text-slate-500">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Member Since
                    </dt>
                    <dd className="font-medium text-slate-700">
                      {formatDate(profile.createdAt)}
                    </dd>
                  </div>
                </dl>
              </Card>
            </div>

            {/* Edit Form Column */}
            <div className="lg:col-span-8">
              <Card
                title="Update Business Information"
                subtitle="Account email and system role are fixed by authentication security rules."
              >
                <form
                  onSubmit={handleSubmit(onSubmit)}
                  noValidate
                  className="space-y-5"
                >
                  {serverError ? (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                      <span>{serverError}</span>
                    </div>
                  ) : null}

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormInput
                      label="Business Name"
                      error={errors.businessName?.message}
                      required
                      {...register('businessName')}
                    />
                    <FormInput
                      label="Owner / Representative Name"
                      error={errors.ownerName?.message}
                      required
                      {...register('ownerName')}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormInput
                      label="Contact Phone"
                      error={errors.phone?.message}
                      required
                      {...register('phone')}
                    />
                    <FormInput
                      label="Primary Business Category"
                      error={errors.businessCategory?.message}
                      required
                      {...register('businessCategory')}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormInput
                      label="City / Region"
                      error={errors.location?.message}
                      required
                      {...register('location')}
                    />

                    {profile.role === 'member' ? (
                      <FormInput
                        label="Trading Capability"
                        as="select"
                        error={errors.tradingRole?.message}
                        required
                        {...register('tradingRole')}
                      >
                        <option value="buyer">Buyer Only</option>
                        <option value="seller">Seller Only</option>
                        <option value="both">Both Buyer &amp; Seller</option>
                      </FormInput>
                    ) : (
                      <div className="space-y-1.5">
                        <span className="block text-sm font-medium text-slate-700">
                          System Role
                        </span>
                        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-600">
                          {getRoleLabel(profile.role)}
                        </p>
                      </div>
                    )}
                  </div>

                  <FormInput
                    label="Warehouse / Registered Address"
                    error={errors.address?.message}
                    required
                    {...register('address')}
                  />

                  <FormInput
                    label="Business Description"
                    as="textarea"
                    placeholder="Describe your company's primary product lines, warehouse pickup hours, and B2B trading focus..."
                    error={errors.description?.message}
                    {...register('description')}
                  />

                  {/* Business Logo Upload */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                    <label
                      htmlFor="business-logo-input"
                      className="flex items-center gap-2 text-sm font-medium text-navy-900"
                    >
                      <Upload className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                      <span>Business Logo (Optional · JPEG, PNG, WebP · Max 5 MB)</span>
                    </label>
                    <input
                      id="business-logo-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleLogoChange}
                      disabled={submitting}
                      className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-navy-900 hover:file:bg-slate-100"
                    />
                    {logoError ? (
                      <p className="text-xs text-rose-600">{logoError}</p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
                    <Button
                      type="submit"
                      variant="accent"
                      loading={submitting}
                      disabled={submitting || (!isDirty && !logoFile)}
                    >
                      <Building2 className="h-4 w-4" aria-hidden="true" />
                      <span>Save Business Profile</span>
                    </Button>
                  </div>
                </form>
              </Card>
            </div>
          </div>
        ) : null}
      </div>
    </MainLayout>
  );
}
