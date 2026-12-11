import { useEffect } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Boxes, LogIn, LogOut, UserPlus, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  getNavigationItems,
  getRoleLabel,
  getTradingRoleLabel,
} from '../../utils/roleHelpers';
import { extractErrorMessage } from '../../services/api';

/**
 * Responsive dark-navy B2B sidebar.
 * Automatically filters navigation links based on authenticated user's role & tradingRole.
 */
export default function Sidebar({
  navItems,
  activeItemId,
  onSelectItem,
  isCollapsed = false,
  isMobileOpen = false,
  onCloseMobile,
  footerSlot = null,
}) {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  const resolvedNavItems = Array.isArray(navItems) ? navItems : getNavigationItems(user);

  useEffect(() => {
    if (!isMobileOpen) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onCloseMobile?.();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileOpen, onCloseMobile]);

  async function handleLogout() {
    try {
      await logout();
      onCloseMobile?.();
      toast.success('Logged out successfully');
      navigate('/login', { replace: true });
    } catch (error) {
      toast.error(extractErrorMessage(error, 'Unable to log out cleanly.'));
    }
  }

  const widthClass = isCollapsed ? 'lg:w-20' : 'lg:w-64';

  return (
    <>
      {/* Mobile / Tablet Backdrop */}
      {isMobileOpen ? (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          aria-hidden="true"
          onClick={onCloseMobile}
        />
      ) : null}

      <aside
        aria-label="Primary navigation"
        className={`fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col bg-navy-900 text-slate-100 transition-all duration-200 lg:static lg:z-auto ${widthClass} ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
          <Link
            to="/"
            onClick={() => onCloseMobile?.()}
            className="flex min-w-0 items-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-xs">
              <Boxes className="h-5 w-5" aria-hidden="true" />
            </div>
            {!isCollapsed ? (
              <div className="min-w-0">
                <p className="truncate text-base font-bold tracking-tight text-white">
                  SurplusSync
                </p>
                <p className="truncate text-[11px] font-medium text-emerald-400">
                  B2B Surplus Exchange
                </p>
              </div>
            ) : null}
          </Link>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {isAuthenticated ? (
            resolvedNavItems.map((item) => {
              const Icon = item.icon;

              if (item.to) {
                return (
                  <NavLink
                    key={item.id}
                    to={item.to}
                    title={isCollapsed ? item.label : undefined}
                    onClick={() => {
                      onSelectItem?.(item.id);
                      onCloseMobile?.();
                    }}
                    className={({ isActive }) => {
                      const active = activeItemId ? item.id === activeItemId : isActive;
                      return `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                        active
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      } ${isCollapsed ? 'lg:justify-center lg:px-2' : ''}`;
                    }}
                  >
                    {Icon ? <Icon className="h-5 w-5 shrink-0" aria-hidden="true" /> : null}
                    {!isCollapsed ? <span className="truncate">{item.label}</span> : null}
                  </NavLink>
                );
              }

              const isActive = item.id === activeItemId;
              return (
                <a
                  key={item.id}
                  href={item.href || `#${item.id}`}
                  title={isCollapsed ? item.label : undefined}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => {
                    onSelectItem?.(item.id);
                    onCloseMobile?.();
                  }}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                    isActive
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  } ${isCollapsed ? 'lg:justify-center lg:px-2' : ''}`}
                >
                  {Icon ? <Icon className="h-5 w-5 shrink-0" aria-hidden="true" /> : null}
                  {!isCollapsed ? <span className="truncate">{item.label}</span> : null}
                </a>
              );
            })
          ) : (
            <div className="space-y-2 px-1">
              <Link
                to="/login"
                onClick={() => onCloseMobile?.()}
                title={isCollapsed ? 'Login' : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white ${
                  isCollapsed ? 'lg:justify-center lg:px-2' : ''
                }`}
              >
                <LogIn className="h-5 w-5 shrink-0" aria-hidden="true" />
                {!isCollapsed ? <span>Login</span> : null}
              </Link>
              <Link
                to="/register"
                onClick={() => onCloseMobile?.()}
                title={isCollapsed ? 'Register Business' : undefined}
                className={`flex items-center gap-3 rounded-lg bg-emerald-600 px-3 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 ${
                  isCollapsed ? 'lg:justify-center lg:px-2' : ''
                }`}
              >
                <UserPlus className="h-5 w-5 shrink-0" aria-hidden="true" />
                {!isCollapsed ? <span>Register</span> : null}
              </Link>
            </div>
          )}
        </nav>

        {/* Authenticated User Summary & Logout Footer */}
        {isAuthenticated && user ? (
          <div className="border-t border-slate-800 p-3">
            {!isCollapsed ? (
              <div className="mb-3 rounded-lg bg-slate-800/70 px-3 py-2.5">
                <p className="truncate text-xs font-semibold text-white">
                  {user.businessName}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-slate-400">
                  {getRoleLabel(user.role)}
                  {user.role === 'member' ? ` · ${getTradingRoleLabel(user.tradingRole)}` : ''}
                </p>
              </div>
            ) : null}

            <button
              type="button"
              onClick={handleLogout}
              title={isCollapsed ? 'Logout' : undefined}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                isCollapsed ? 'lg:justify-center lg:px-2' : ''
              }`}
            >
              <LogOut className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              {!isCollapsed ? <span>Logout</span> : null}
            </button>
          </div>
        ) : footerSlot && !isCollapsed ? (
          <div className="border-t border-slate-800 p-4 text-xs text-slate-400">
            {footerSlot}
          </div>
        ) : null}
      </aside>
    </>
  );
}
