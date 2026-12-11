import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Building2,
  Mail,
  MapPin,
  Package,
  Phone,
  ReceiptText,
  Star,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getAdminUserDetails,
  updateAdminUserStatus,
} from '../services/adminService';
import { extractErrorMessage } from '../services/api';
import { formatDate } from '../utils/formatters';
import { getRoleLabel, getTradingRoleLabel } from '../utils/roleHelpers';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorState from '../components/common/ErrorState';

export default function AdminUserDetails() {
  const { id } = useParams();
  const { user: currentAdmin } = useAuth();

  const [targetUser, setTargetUser] = useState(null);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toggling, setToggling] = useState(false);

  const fetchUser = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getAdminUserDetails(id);
      setTargetUser(response?.data?.user || null);
      setStats(response?.data?.stats || null);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to fetch user details.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  const isSelf = Boolean(currentAdmin?._id && targetUser?._id && String(currentAdmin._id) === String(targetUser._id));

  async function handleToggleStatus() {
    if (!targetUser || toggling || isSelf) return;
    setToggling(true);
    try {
      const nextActive = !targetUser.isActive;
      const res = await updateAdminUserStatus(targetUser._id, {
        isActive: nextActive,
      });
      setTargetUser(res?.data?.user || targetUser);
      toast.success(
        res?.message ||
          `Account ${nextActive ? 'activated' : 'deactivated'} successfully.`
      );
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to update user status.'));
    } finally {
      setToggling(false);
    }
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Admin User Inspection"
          title={targetUser?.businessName || 'User Account Details'}
          subtitle={targetUser ? `${targetUser.ownerName} · ${targetUser.email}` : ''}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/admin/users"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Back to Users</span>
              </Link>

              {targetUser ? (
                <Button
                  type="button"
                  variant={targetUser.isActive ? 'danger' : 'accent'}
                  size="sm"
                  loading={toggling}
                  disabled={isSelf || toggling}
                  title={
                    isSelf
                      ? 'Administrators cannot deactivate their own account'
                      : undefined
                  }
                  onClick={handleToggleStatus}
                >
                  {targetUser.isActive ? (
                    <>
                      <UserX className="h-4 w-4" aria-hidden="true" />
                      <span>Deactivate Account</span>
                    </>
                  ) : (
                    <>
                      <UserCheck className="h-4 w-4" aria-hidden="true" />
                      <span>Activate Account</span>
                    </>
                  )}
                </Button>
              ) : null}
            </div>
          }
        />

        {loading ? (
          <LoadingSpinner fullHeight label="Loading user account details..." />
        ) : error ? (
          <ErrorState
            title="Could not load user"
            message={error}
            onRetry={fetchUser}
          />
        ) : targetUser ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card title="Business & Contact Information" className="lg:col-span-2">
              <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Business Name
                  </dt>
                  <dd className="mt-1 flex items-center gap-1.5 font-bold text-navy-900">
                    <Building2 className="h-4 w-4" />
                    <span>{targetUser.businessName}</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Owner Name
                  </dt>
                  <dd className="mt-1 font-medium text-slate-800">{targetUser.ownerName}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Email Address
                  </dt>
                  <dd className="mt-1 flex items-center gap-1.5 text-slate-800">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    <span>{targetUser.email}</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Phone
                  </dt>
                  <dd className="mt-1 flex items-center gap-1.5 text-slate-800">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    <span>{targetUser.phone}</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Location &amp; Address
                  </dt>
                  <dd className="mt-1 flex items-start gap-1.5 text-slate-800">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>
                      {targetUser.location} — {targetUser.address}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Category &amp; Capability
                  </dt>
                  <dd className="mt-1 text-slate-800">
                    {targetUser.businessCategory} · {getRoleLabel(targetUser.role)}
                    {targetUser.role === 'member'
                      ? ` (${getTradingRoleLabel(targetUser.tradingRole)})`
                      : ''}
                  </dd>
                </div>
              </dl>

              {targetUser.description ? (
                <div className="mt-5 border-t border-slate-100 pt-4 text-sm text-slate-700">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Business Description
                  </p>
                  <p className="mt-1 whitespace-pre-line">{targetUser.description}</p>
                </div>
              ) : null}
            </Card>

            <Card title="Activity & Standing">
              <dl className="space-y-3 text-sm">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <dt className="text-slate-500">Account Status</dt>
                  <dd>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        targetUser.isActive
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {targetUser.isActive ? 'Active' : 'Deactivated'}
                    </span>
                  </dd>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <dt className="flex items-center gap-1.5 text-slate-500">
                    <Package className="h-4 w-4" />
                    Inventory Listings
                  </dt>
                  <dd className="font-bold text-navy-900">{stats?.listingsCount ?? 0}</dd>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <dt className="flex items-center gap-1.5 text-slate-500">
                    <ReceiptText className="h-4 w-4" />
                    Platform Transactions
                  </dt>
                  <dd className="font-bold text-navy-900">
                    {stats?.transactionsCount ?? 0}
                  </dd>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <dt className="flex items-center gap-1.5 text-slate-500">
                    <Star className="h-4 w-4 text-amber-500" />
                    Seller Rating
                  </dt>
                  <dd className="font-bold text-amber-700">
                    {(targetUser.averageRating || 0).toFixed(1)} (
                    {targetUser.totalReviews || 0})
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-500">Registered On</dt>
                  <dd className="text-slate-700">{formatDate(targetUser.createdAt)}</dd>
                </div>
              </dl>

              {targetUser.role === 'member' ? (
                <div className="mt-4 pt-3 border-t border-slate-100">
                  <Link
                    to={`/businesses/${targetUser._id}/reviews`}
                    className="text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    Inspect Public Business Reviews
                  </Link>
                </div>
              ) : null}
            </Card>
          </div>
        ) : null}
      </div>
    </MainLayout>
  );
}
