import { Link } from 'react-router-dom';
import { Eye, ShieldCheck, UserCheck, UserX } from 'lucide-react';
import { formatDate } from '../../utils/formatters';
import { getRoleLabel, getTradingRoleLabel } from '../../utils/roleHelpers';
import Button from '../common/Button';

/**
 * Reusable admin table for inspecting registered accounts and safely toggling status.
 */
export default function AdminUserTable({
  users = [],
  currentAdminId = '',
  updatingId = null,
  onRequestStatusChange,
}) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
        <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <tr>
            <th className="px-4 py-3">Business &amp; Owner</th>
            <th className="px-4 py-3">Email &amp; Location</th>
            <th className="px-4 py-3">Role &amp; Capability</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Joined</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {users.map((item) => {
            const isSelf =
              Boolean(currentAdminId) && String(item._id) === String(currentAdminId);
            const busy = updatingId === item._id;

            return (
              <tr key={item._id} className="hover:bg-slate-50/70">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-navy-900">
                      {item.businessName}
                    </span>
                    {isSelf ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                        <ShieldCheck className="h-3 w-3" />
                        You
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-slate-500">{item.ownerName}</p>
                </td>

                <td className="px-4 py-3 text-xs">
                  <p className="font-medium text-slate-800">{item.email}</p>
                  <p className="text-slate-500">{item.location}</p>
                </td>

                <td className="px-4 py-3 text-xs">
                  <span className="inline-block rounded bg-slate-100 px-2 py-0.5 font-semibold text-navy-900">
                    {getRoleLabel(item.role)}
                  </span>
                  {item.role === 'member' ? (
                    <p className="mt-1 text-slate-600">
                      {getTradingRoleLabel(item.tradingRole)}
                    </p>
                  ) : null}
                </td>

                <td className="px-4 py-3 text-xs">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 font-semibold ${
                      item.isActive
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {item.isActive ? 'Active' : 'Deactivated'}
                  </span>
                </td>

                <td className="px-4 py-3 text-xs text-slate-500">
                  {formatDate(item.createdAt)}
                </td>

                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-2">
                    <Link
                      to={`/admin/users/${item._id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Details</span>
                    </Link>

                    <Button
                      type="button"
                      variant={item.isActive ? 'danger' : 'accent'}
                      size="sm"
                      loading={busy}
                      disabled={isSelf || Boolean(updatingId)}
                      title={
                        isSelf
                          ? 'Administrators cannot deactivate or modify their own status'
                          : undefined
                      }
                      onClick={() => onRequestStatusChange(item)}
                    >
                      {item.isActive ? (
                        <>
                          <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Deactivate</span>
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Activate</span>
                        </>
                      )}
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
