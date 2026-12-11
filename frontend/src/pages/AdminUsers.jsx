import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { ChevronLeft, ChevronRight, RefreshCw, Search, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getAdminUsers, updateAdminUserStatus } from '../services/adminService';
import { extractErrorMessage } from '../services/api';
import MainLayout from '../components/layout/MainLayout';
import PageHeader from '../components/layout/PageHeader';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import LoadingSpinner from '../components/common/LoadingSpinner';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import AdminUserTable from '../components/admin/AdminUserTable';

export default function AdminUsers() {
  const { user: currentAdmin } = useAuth();

  const [users, setUsers] = useState([]);
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [tradingRoleFilter, setTradingRoleFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [pendingTarget, setPendingTarget] = useState(null);
  const [statusReason, setStatusReason] = useState('');
  const [updatingId, setUpdatingId] = useState(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getAdminUsers({
        search: appliedSearch || undefined,
        role: roleFilter || undefined,
        tradingRole: tradingRoleFilter || undefined,
        isActive: activeFilter || undefined,
        page,
        limit: 10,
      });
      const data = response?.data || {};
      setUsers(data.items || []);
      setPagination(data.pagination || { total: 0, page, limit: 10, totalPages: 1 });
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load platform users.'));
    } finally {
      setLoading(false);
    }
  }, [appliedSearch, roleFilter, tradingRoleFilter, activeFilter, page]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchInput.trim());
  }

  function handleOpenStatusModal(targetUser) {
    if (String(targetUser._id) === String(currentAdmin?._id)) {
      toast.error('Administrators cannot deactivate their own account.');
      return;
    }
    setPendingTarget(targetUser);
    setStatusReason('');
  }

  async function handleConfirmStatusChange(e) {
    e.preventDefault();
    if (!pendingTarget || updatingId) return;

    const nextActive = !pendingTarget.isActive;
    setUpdatingId(pendingTarget._id);
    try {
      const res = await updateAdminUserStatus(pendingTarget._id, {
        isActive: nextActive,
        reason: statusReason,
      });
      toast.success(
        res?.message ||
          `User ${nextActive ? 'activated' : 'deactivated'} successfully.`
      );
      setPendingTarget(null);
      setStatusReason('');
      await fetchUsers();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to update user status.'));
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Admin Console"
          title="User Management"
          subtitle="Search business accounts, inspect profile details, and activate or deactivate access safely."
          actions={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={fetchUsers}
              disabled={loading}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Refresh</span>
            </Button>
          }
        />

        {/* Search & Filter Toolbar */}
        <Card>
          <form
            onSubmit={handleSearchSubmit}
            className="grid grid-cols-1 gap-3 md:grid-cols-5"
          >
            <div className="relative md:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search business, owner, email, or city..."
                aria-label="Search platform users"
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-emerald-600 focus:outline-none"
            >
              <option value="">All Roles</option>
              <option value="member">Member</option>
              <option value="admin">Admin</option>
            </select>

            <select
              aria-label="Filter by trading capability"
              value={tradingRoleFilter}
              onChange={(e) => {
                setTradingRoleFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-emerald-600 focus:outline-none"
            >
              <option value="">All Capabilities</option>
              <option value="buyer">Buyer Only</option>
              <option value="seller">Seller Only</option>
              <option value="both">Both Buyer &amp; Seller</option>
            </select>

            <div className="flex gap-2">
              <select
                aria-label="Filter by account status"
                value={activeFilter}
                onChange={(e) => {
                  setActiveFilter(e.target.value);
                  setPage(1);
                }}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-emerald-600 focus:outline-none"
              >
                <option value="">All Statuses</option>
                <option value="true">Active</option>
                <option value="false">Deactivated</option>
              </select>
              <Button type="submit" variant="primary" size="sm">
                Search
              </Button>
            </div>
          </form>
        </Card>

        <Card>
          {loading ? (
            <div className="py-12">
              <LoadingSpinner label="Loading platform users..." />
            </div>
          ) : error ? (
            <ErrorState
              title="Could not load users"
              message={error}
              onRetry={fetchUsers}
            />
          ) : users.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No matching user accounts"
              description="Try clearing search keywords or filter selections."
            />
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-slate-500">
                Showing {users.length} of {pagination.total} account(s)
              </p>

              <AdminUserTable
                users={users}
                currentAdminId={currentAdmin?._id}
                updatingId={updatingId}
                onRequestStatusChange={handleOpenStatusModal}
              />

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

        {/* Confirm Status Change Modal with Optional Reason */}
        {pendingTarget ? (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          >
            <form
              onSubmit={handleConfirmStatusChange}
              className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
            >
              <h2 className="text-lg font-bold text-navy-900">
                {pendingTarget.isActive ? 'Deactivate User Account?' : 'Activate User Account?'}
              </h2>
              <p className="text-sm text-slate-600">
                {pendingTarget.isActive
                  ? `Deactivating "${pendingTarget.businessName}" blocks sign-in and sets Available listings to Inactive.`
                  : `Reactivating "${pendingTarget.businessName}" restores their marketplace login access.`}
              </p>

              <div>
                <label
                  htmlFor="admin-user-status-reason"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Admin Note / Reason (Optional, max 500 chars)
                </label>
                <textarea
                  id="admin-user-status-reason"
                  rows={3}
                  maxLength={500}
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                  placeholder="Provide an audit note for account status change..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={Boolean(updatingId)}
                  onClick={() => setPendingTarget(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant={pendingTarget.isActive ? 'danger' : 'accent'}
                  loading={Boolean(updatingId)}
                  disabled={Boolean(updatingId)}
                >
                  {pendingTarget.isActive ? 'Confirm Deactivation' : 'Confirm Activation'}
                </Button>
              </div>
            </form>
          </div>
        ) : null}
      </div>
    </MainLayout>
  );
}

