import {
  Activity,
  BarChart3,
  Bell,
  BookmarkCheck,
  Building2,
  ClipboardList,
  Inbox,
  LayoutDashboard,
  MessageSquare,
  Package,
  PlusCircle,
  ReceiptText,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  TrendingUp,
  Users,
} from 'lucide-react';

/**
 * Check if the user has one of the allowed account roles ('member' | 'admin').
 * @param {object|null} user
 * @param {string|string[]} allowedRoles
 */
export function hasRole(user, allowedRoles) {
  if (!user || !user.role) return false;
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
  return roles.includes(user.role);
}

/**
 * Return true if the authenticated account is a platform administrator.
 * @param {object|null} user
 */
export function isAdmin(user) {
  return user?.role === 'admin';
}

/**
 * Return true if the authenticated account is a standard business member.
 * @param {object|null} user
 */
export function isMember(user) {
  return user?.role === 'member';
}

/**
 * Return true if a member account has buyer trading capability ('buyer' or 'both').
 * Matches Backend authorizeTradingCapability('buyer') middleware.
 * @param {object|null} user
 */
export function canBuy(user) {
  return (
    isMember(user) &&
    (user?.tradingRole === 'buyer' || user?.tradingRole === 'both')
  );
}

/**
 * Return true if a member account has seller trading capability ('seller' or 'both').
 * Matches Backend authorizeTradingCapability('seller') middleware.
 * @param {object|null} user
 */
export function canSell(user) {
  return (
    isMember(user) &&
    (user?.tradingRole === 'seller' || user?.tradingRole === 'both')
  );
}

/**
 * Check whether the user satisfies a trading capability requirement.
 * @param {object|null} user
 * @param {'buyer'|'seller'|'any'} capability
 */
export function hasTradingCapability(user, capability) {
  if (!isMember(user)) return false;
  if (capability === 'buyer') return canBuy(user);
  if (capability === 'seller') return canSell(user);
  if (capability === 'any') return canBuy(user) || canSell(user);
  return false;
}

/**
 * Validate both account role and optional trading capability for a route.
 * @param {object|null} user
 * @param {{ allowedRoles?: string[], requiredCapability?: 'buyer'|'seller'|'any' }} rules
 * @returns {{ allowed: boolean, reason: string }}
 */
export function checkRouteAuthorization(user, { allowedRoles, requiredCapability } = {}) {
  if (!user) {
    return {
      allowed: false,
      reason: 'Please sign in to access this page.',
    };
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !hasRole(user, allowedRoles)) {
    return {
      allowed: false,
      reason: `This area requires ${allowedRoles.join(' or ')} account access.`,
    };
  }

  if (requiredCapability && !hasTradingCapability(user, requiredCapability)) {
    if (isAdmin(user)) {
      return {
        allowed: false,
        reason: 'Member trading workflows are restricted to business member accounts.',
      };
    }

    return {
      allowed: false,
      reason: `Your business account (${getTradingRoleLabel(
        user.tradingRole
      )}) does not include ${requiredCapability} permissions.`,
    };
  }

  return { allowed: true, reason: '' };
}

/**
 * Human-readable label for backend account role.
 * @param {string} role
 */
export function getRoleLabel(role) {
  if (role === 'admin') return 'Admin';
  if (role === 'member') return 'Member';
  return 'Guest';
}

/**
 * Human-readable label for backend trading capability.
 * @param {string} tradingRole
 */
export function getTradingRoleLabel(tradingRole) {
  if (tradingRole === 'buyer') return 'Buyer Only';
  if (tradingRole === 'seller') return 'Seller Only';
  if (tradingRole === 'both') return 'Buyer & Seller';
  return 'Not Configured';
}

/**
 * Determine the default landing route inside the app after authentication.
 * @param {object|null} user
 */
export function getDefaultAuthenticatedRoute(user) {
  if (isAdmin(user)) {
    return '/admin';
  }
  return '/dashboard';
}

/**
 * Navigation definitions with explicit RBAC and trading-capability visibility rules.
 */
const APP_NAV_DEFINITIONS = [
  {
    id: 'admin-overview',
    label: 'Admin Overview',
    to: '/admin',
    icon: ShieldCheck,
    allowedRoles: ['admin'],
  },
  {
    id: 'admin-users',
    label: 'User Management',
    to: '/admin/users',
    icon: Users,
    allowedRoles: ['admin'],
  },
  {
    id: 'admin-inventory',
    label: 'Platform Inventory',
    to: '/admin/inventory',
    icon: Package,
    allowedRoles: ['admin'],
  },
  {
    id: 'admin-transactions',
    label: 'Platform Transactions',
    to: '/admin/transactions',
    icon: ReceiptText,
    allowedRoles: ['admin'],
  },
  {
    id: 'admin-reviews',
    label: 'Review Moderation',
    to: '/admin/reviews',
    icon: ShieldAlert,
    allowedRoles: ['admin'],
  },
  {
    id: 'admin-activities',
    label: 'Platform Activity',
    to: '/admin/activities',
    icon: Activity,
    allowedRoles: ['admin'],
  },
  {
    id: 'dashboard',
    label: 'Dashboard',
    to: '/dashboard',
    icon: LayoutDashboard,
    allowedRoles: ['member'],
  },
  {
    id: 'buyer-dashboard',
    label: 'Buyer Overview',
    to: '/buyer/dashboard',
    icon: ShoppingBag,
    allowedRoles: ['member'],
    requiredCapability: 'buyer',
  },
  {
    id: 'seller-dashboard',
    label: 'Seller Overview',
    to: '/seller/dashboard',
    icon: TrendingUp,
    allowedRoles: ['member'],
    requiredCapability: 'seller',
  },
  {
    id: 'marketplace',
    label: 'Marketplace',
    to: '/marketplace',
    icon: Store,
    allowedRoles: ['member', 'admin'],
  },
  {
    id: 'my-inventory',
    label: 'My Inventory',
    to: '/inventory/my-listings',
    icon: Package,
    allowedRoles: ['member'],
    requiredCapability: 'seller',
  },
  {
    id: 'add-inventory',
    label: 'Add Inventory',
    to: '/inventory/add',
    icon: PlusCircle,
    allowedRoles: ['member'],
    requiredCapability: 'seller',
  },
  {
    id: 'requirements',
    label: 'Requirements',
    to: '/requirements',
    icon: ClipboardList,
    allowedRoles: ['member'],
    requiredCapability: 'buyer',
  },
  {
    id: 'sent-requests',
    label: 'Sent Requests',
    to: '/requests/sent',
    icon: Send,
    allowedRoles: ['member'],
    requiredCapability: 'buyer',
  },
  {
    id: 'received-requests',
    label: 'Received Requests',
    to: '/requests/received',
    icon: Inbox,
    allowedRoles: ['member'],
    requiredCapability: 'seller',
  },
  {
    id: 'watchlist',
    label: 'Watchlist',
    to: '/watchlist',
    icon: BookmarkCheck,
    allowedRoles: ['member'],
    requiredCapability: 'buyer',
  },
  {
    id: 'buyer-transactions',
    label: 'Buyer Orders',
    to: '/transactions/buyer',
    icon: ReceiptText,
    allowedRoles: ['member'],
    requiredCapability: 'buyer',
  },
  {
    id: 'seller-transactions',
    label: 'Seller Orders',
    to: '/transactions/seller',
    icon: ReceiptText,
    allowedRoles: ['member'],
    requiredCapability: 'seller',
  },
  {
    id: 'messages',
    label: 'Messages',
    to: '/messages',
    icon: MessageSquare,
    allowedRoles: ['member', 'admin'],
  },
  {
    id: 'notifications',
    label: 'Notifications',
    to: '/notifications',
    icon: Bell,
    allowedRoles: ['member', 'admin'],
  },
  {
    id: 'activity',
    label: 'Activity Feed',
    to: '/activity',
    icon: Activity,
    allowedRoles: ['member', 'admin'],
  },
  {
    id: 'ai-assistant',
    label: 'AI Assistant',
    to: '/ai-assistant',
    icon: Sparkles,
    allowedRoles: ['member', 'admin'],
  },
  {
    id: 'analytics',
    label: 'Analytics',
    to: '/analytics',
    icon: BarChart3,
    allowedRoles: ['member', 'admin'],
  },
  {
    id: 'reviews',
    label: 'Business Reviews',
    to: '/reviews',
    icon: Star,
    allowedRoles: ['member', 'admin'],
  },
  {
    id: 'profile',
    label: 'Business Profile',
    to: '/profile',
    icon: Building2,
    allowedRoles: ['member', 'admin'],
  },
  {
    id: 'settings',
    label: 'Settings',
    to: '/settings',
    icon: Settings,
    allowedRoles: ['member', 'admin'],
  },
];

/**
 * Build role-filtered navigation items for the authenticated user.
 * @param {object|null} user
 */
export function getNavigationItems(user) {
  if (!user) return [];

  return APP_NAV_DEFINITIONS.filter((item) => {
    const { allowed } = checkRouteAuthorization(user, {
      allowedRoles: item.allowedRoles,
      requiredCapability: item.requiredCapability,
    });
    return allowed;
  });
}

