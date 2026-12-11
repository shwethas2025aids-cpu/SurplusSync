import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  Info,
  Lock,
  ShieldCheck,
  Sliders,
  UserX,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { deactivateOwnProfile, updateOwnProfile } from '../services/userService';
import { extractErrorMessage } from '../services/api';
import { formatDate } from '../utils/formatters';
import { getRoleLabel, getTradingRoleLabel } from '../utils/roleHelpers';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import ConfirmDialog from '../components/common/ConfirmDialog';

export default function Settings() {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();

  const [selectedTradingRole, setSelectedTradingRole] = useState(
    user?.tradingRole || 'both'
  );
  const [savingRole, setSavingRole] = useState(false);

  const [confirmDeactivateOpen, setConfirmDeactivateOpen] = useState(false);
  const [deactivating, setDeactivating] = useState(false);
  const [deactivateError, setDeactivateError] = useState('');

  async function handleSaveTradingRole() {
    if (!user || user.role !== 'member' || savingRole) return;
    if (selectedTradingRole === user.tradingRole) {
      toast('Trading capability is already set to this option.');
      return;
    }

    setSavingRole(true);
    try {
      await updateOwnProfile({ tradingRole: selectedTradingRole });
      await refreshUser();
      toast.success(`Trading capability updated to ${getTradingRoleLabel(selectedTradingRole)}`);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to update trading capability.'));
    } finally {
      setSavingRole(false);
    }
  }

  async function handleConfirmDeactivate() {
    if (deactivating) return;
    setDeactivating(true);
    setDeactivateError('');
    try {
      const response = await deactivateOwnProfile();
      setConfirmDeactivateOpen(false);
      toast.success(response?.message || 'Business profile deactivated.');
      await logout().catch(() => {});
      navigate('/login', { replace: true });
    } catch (err) {
      const msg = extractErrorMessage(
        err,
        'Unable to deactivate account. Ensure no active stock reservations remain.'
      );
      setDeactivateError(msg);
      setConfirmDeactivateOpen(false);
      toast.error(msg);
    } finally {
      setDeactivating(false);
    }
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Preferences & Access"
          title="Account Settings"
          subtitle="Manage backend-supported trading preferences and inspect account security status."
          actions={
            <Link
              to="/profile"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <span>Edit Business Profile</span>
            </Link>
          }
        />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Account Summary */}
          <Card
            title="Account Status & Identity"
            subtitle="Read-only account attributes verified by backend authentication."
          >
            <dl className="space-y-3 text-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <dt className="text-slate-500">Registered Email</dt>
                <dd className="font-semibold text-navy-900">{user?.email || '—'}</dd>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <dt className="text-slate-500">Account Role</dt>
                <dd className="font-semibold text-navy-900">{getRoleLabel(user?.role)}</dd>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <dt className="text-slate-500">Account Status</dt>
                <dd>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      user?.isActive
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    {user?.isActive ? 'Active' : 'Deactivated'}
                  </span>
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Member Since</dt>
                <dd className="text-slate-700">{formatDate(user?.createdAt)}</dd>
              </div>
            </dl>
          </Card>

          {/* Trading Capability Settings */}
          <Card
            title="Trading Capability Preference"
            subtitle="Persisted directly to MongoDB via PUT /api/users/profile."
          >
            {user?.role === 'member' ? (
              <div className="space-y-4">
                <div className="flex items-start gap-2.5 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                  <Sliders className="mt-0.5 h-4 w-4 shrink-0 text-navy-900" aria-hidden="true" />
                  <span>
                    Choose whether your account accesses buyer procurement workflows, seller
                    surplus listing tools, or both.
                  </span>
                </div>

                <div>
                  <label
                    htmlFor="settings-trading-role"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Active Trading Role
                  </label>
                  <select
                    id="settings-trading-role"
                    value={selectedTradingRole}
                    onChange={(e) => setSelectedTradingRole(e.target.value)}
                    disabled={savingRole}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                  >
                    <option value="buyer">Buyer Only</option>
                    <option value="seller">Seller Only</option>
                    <option value="both">Both Buyer &amp; Seller</option>
                  </select>
                </div>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="accent"
                    loading={savingRole}
                    disabled={savingRole || selectedTradingRole === user?.tradingRole}
                    onClick={handleSaveTradingRole}
                  >
                    Save Trading Role
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-2.5 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-navy-900" />
                <span>
                  Administrator accounts govern platform oversight and do not hold buyer/seller
                  trading roles.
                </span>
              </div>
            )}
          </Card>

          {/* Password Change Notice (Honest Backend Limitation) */}
          <Card
            title="Password & Credentials"
            subtitle="Authentication is secured using HttpOnly JWT cookies."
          >
            <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-navy-900" aria-hidden="true" />
              <div>
                <p className="font-semibold text-navy-900">
                  Self-Service Password Change Unavailable
                </p>
                <p className="mt-1">
                  The current SurplusSync backend API does not provide a self-service password
                  change or password reset endpoint. Passwords remain hashed in MongoDB and are
                  never exposed to the frontend.
                </p>
              </div>
            </div>
          </Card>

          {/* Account Deactivation (Real DELETE /api/users/profile) */}
          <Card
            title="Account Deactivation"
            subtitle="Backed by DELETE /api/users/profile."
          >
            <div className="space-y-3 text-xs leading-relaxed text-slate-600">
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <p className="font-semibold">Deactivate Business Profile</p>
                  <p className="mt-0.5">
                    Deactivating sets your account to inactive, clears your active session, and
                    marks Available inventory listings as Inactive. Deactivation is blocked if any
                    listing holds active reserved stock. Permanent hard deletion of historical
                    trade records is not supported by the backend.
                  </p>
                </div>
              </div>

              {deactivateError ? (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                >
                  {deactivateError}
                </div>
              ) : null}

              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  disabled={deactivating}
                  onClick={() => setConfirmDeactivateOpen(true)}
                >
                  <UserX className="h-4 w-4" aria-hidden="true" />
                  <span>Deactivate My Account</span>
                </Button>
              </div>
            </div>
          </Card>
        </div>

        <ConfirmDialog
          open={confirmDeactivateOpen}
          title="Deactivate Business Account?"
          message="Your session will end immediately, your Available listings will become Inactive, and you will no longer be able to sign in or receive messages unless reactivated by an administrator."
          confirmLabel="Confirm Deactivation"
          variant="danger"
          loading={deactivating}
          onConfirm={handleConfirmDeactivate}
          onCancel={() => setConfirmDeactivateOpen(false)}
        />
      </div>
    </MainLayout>
  );
}
