import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  BarChart3,
  ClipboardCheck,
  PackageSearch,
  Truck,
  Landmark,
  Building2,
  FileSignature,
  Gauge,
  ScrollText,
  ShieldCheck,
  Bell,
  Receipt,
  Store,
  ShoppingCart,
  RotateCcw,
  GraduationCap,
  Megaphone,
  FileText,
  LifeBuoy,
  UserRound,
  CreditCard,
  MapPin,
  Settings2,
  Boxes,
} from 'lucide-react';

/**
 * Information architecture for the authenticated app.
 *
 * Grouping rule: groups follow the user's *job*, not the database.
 * Head office works across the network (approve, monitor, bill, supply);
 * franchisees work on one branch (report, reorder, learn, get help).
 * Keep franchisee nav short — CLAUDE.md: franchisee UI stays simple.
 */

export type NavBadgeKey = 'pendingApprovals' | 'cartItems' | 'unread';

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  /** Extra paths that should mark this item active (detail pages etc.) */
  match?: string[];
  badge?: NavBadgeKey;
  keywords?: string[];
}

export interface NavGroup {
  label: string | null;
  items: NavItem[];
}

export type AppAudience = 'head_office' | 'franchisee';

export const audienceForRole = (role: string | null | undefined): AppAudience =>
  role === 'franchisor' || role === 'admin' ? 'head_office' : 'franchisee';

export const HEAD_OFFICE_NAV: NavGroup[] = [
  {
    label: null,
    items: [
      { title: 'Overview', href: '/franchisor-dashboard', icon: LayoutDashboard, keywords: ['home', 'dashboard'] },
      { title: 'Network analytics', href: '/franchisor-analytics', icon: BarChart3, keywords: ['reports', 'performance', 'kpi'] },
    ],
  },
  {
    label: 'Operations',
    items: [
      { title: 'Order approvals', href: '/order-approvals', icon: ClipboardCheck, badge: 'pendingApprovals', keywords: ['approve', 'review'] },
      { title: 'Orders', href: '/orders', icon: PackageSearch, match: ['/orders/', '/order-management'] },
      { title: 'Shipping', href: '/shipping-management', icon: Truck, keywords: ['delivery', 'shipments'] },
      { title: 'Product catalog', href: '/product-catalog', icon: Boxes, keywords: ['products', 'pricing', 'sku'] },
    ],
  },
  {
    label: 'Finance',
    items: [
      { title: 'Financial overview', href: '/financial-dashboard', icon: Landmark, keywords: ['royalty', 'billing', 'invoices', 'payments', 'revenue'] },
    ],
  },
  {
    label: 'Supply chain',
    items: [
      { title: 'Suppliers', href: '/suppliers', icon: Building2, match: ['/suppliers/create', '/suppliers/products', '/suppliers/:id'] },
      { title: 'Purchase orders', href: '/suppliers/purchase-orders', icon: ScrollText, match: ['/suppliers/purchase-orders/'] },
      { title: 'Supplier contracts', href: '/suppliers/contracts', icon: FileSignature },
      { title: 'Supplier performance', href: '/suppliers/performance', icon: Gauge },
    ],
  },
  {
    label: 'Administration',
    items: [
      { title: 'Users & access', href: '/iam-management', icon: ShieldCheck, keywords: ['iam', 'roles', 'permissions'] },
      { title: 'Notifications', href: '/notifications', icon: Bell, badge: 'unread' },
    ],
  },
];

export const FRANCHISEE_NAV: NavGroup[] = [
  {
    label: null,
    items: [
      { title: 'Home', href: '/franchisee-dashboard', icon: LayoutDashboard, keywords: ['dashboard', 'overview'] },
    ],
  },
  {
    label: 'Sales',
    items: [
      { title: 'Submit sales report', href: '/franchisee/sales-upload', icon: Receipt, keywords: ['upload', 'daily sales', 'report'] },
      { title: 'Branch performance', href: '/franchisee-analytics', icon: BarChart3, keywords: ['analytics'] },
    ],
  },
  {
    label: 'Ordering',
    items: [
      { title: 'Product catalog', href: '/product-catalog', icon: Store, keywords: ['shop', 'supplies'] },
      { title: 'Cart', href: '/cart', icon: ShoppingCart, badge: 'cartItems', match: ['/checkout'] },
      { title: 'My orders', href: '/orders', icon: PackageSearch, match: ['/orders/', '/order-confirmation/'] },
      { title: 'Quick reorder', href: '/franchisee/inventory-order', icon: RotateCcw, keywords: ['inventory', 'restock'] },
    ],
  },
  {
    label: 'Resources',
    items: [
      { title: 'Training', href: '/franchisee-training', icon: GraduationCap },
      { title: 'Marketing assets', href: '/franchisee/marketing-assets', icon: Megaphone },
      { title: 'Contract & package', href: '/franchisee/contract-package', icon: FileText },
    ],
  },
  {
    label: 'Help',
    items: [
      { title: 'Support requests', href: '/franchisee/support-requests', icon: LifeBuoy, keywords: ['ticket', 'help'] },
    ],
  },
];

/** Account pages live in the user menu, not the main nav. */
export const ACCOUNT_NAV: NavItem[] = [
  { title: 'Profile', href: '/profile', icon: UserRound },
  { title: 'Notifications', href: '/notifications', icon: Bell },
  { title: 'Notification settings', href: '/notification-settings', icon: Settings2 },
  { title: 'Payment methods', href: '/payment-methods', icon: CreditCard },
  { title: 'Delivery addresses', href: '/addresses', icon: MapPin },
];

export const navForAudience = (audience: AppAudience) =>
  audience === 'head_office' ? HEAD_OFFICE_NAV : FRANCHISEE_NAV;

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

/** match: exact path, 'prefix/' (startsWith), or a pattern with ':id' (UUID segment). */
export const isItemActive = (item: NavItem, pathname: string) =>
  pathname === item.href ||
  (item.match ?? []).some((m) =>
    m.includes(':id')
      ? new RegExp(`^${m.replace(':id', UUID)}$`, 'i').test(pathname)
      : m.endsWith('/')
        ? pathname.startsWith(m)
        : pathname === m
  );

/** Resolve breadcrumb trail for the current path from the nav config. */
export const resolveTrail = (audience: AppAudience, pathname: string) => {
  for (const group of navForAudience(audience)) {
    for (const item of group.items) {
      if (isItemActive(item, pathname)) {
        return { group: group.label, item };
      }
    }
  }
  const account = ACCOUNT_NAV.find((i) => i.href === pathname);
  if (account) return { group: 'Account', item: account };
  return null;
};
