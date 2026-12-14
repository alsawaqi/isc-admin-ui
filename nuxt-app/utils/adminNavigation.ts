import { adminAccessTargets } from './adminAccess'

export type AdminNavItem = {
  label: string
  icon?: string
  to?: string
  children?: AdminNavItem[]
}

export type AdminNavSection = {
  label: string
  items: AdminNavItem[]
}

const shortcuts = [
  { path: '/admin/orders/ordersplaced', icon: 'ri-shopping-cart-2-line' },
  { path: '/admin/product/viewproducts', icon: 'ri-box-3-line' },
  { path: '/admin/product/stock', icon: 'ri-stack-line' },
  { path: '/admin/product/import', icon: 'ri-file-excel-2-line' },
]

export function dashboardShortcuts(permissions: string[]) {
  return shortcuts.flatMap(({ path, icon }) => {
    const page = adminAccessTargets.find(target => target.path === path)
    return page && permissions.includes(page.permission) ? [{ ...page, icon }] : []
  })
}

export function buildAdminNavigation(permissions: string[]): AdminNavSection[] {
  // Match middleware/permission.ts. Groups are labels, not extra access checks.
  const granted = new Set(permissions)
  const pages = (...keys: string[]): AdminNavItem[] => keys.flatMap(key =>
    granted.has(key)
      ? adminAccessTargets.filter(page => page.permission === key).map(page => ({ label: page.label, to: page.path }))
      : [],
  )
  const group = (label: string, children: AdminNavItem[], icon?: string): AdminNavItem[] =>
    children.length ? [{ label, icon, children }] : []

  return [
    {
      label: 'Overview',
      items: pages('dashboard').map(page => ({
        ...page,
        icon: page.to === '/admin' ? 'ri-home-4-line' : 'ri-clipboard-line',
      })),
    },
    {
      label: 'Commerce',
      items: [
        ...group('Products', [
          ...group('Product Categories', pages(
            'departments', 'import product categories', 'product category', 'sub departments',
            'sub sub departments', 'addproductsdescription', 'view products description',
          )),
          ...pages('product types', 'product brands', 'product manufacture', 'product master', 'product stock'),
          ...group('Product Activation', pages('product activation')),
        ], 'ri-box-3-line'),
        ...group('Orders', pages(
          'orders placed', 'order packaging', 'order dispatched', 'order shipments', 'order pickup', 'order delivery',
        ), 'ri-shopping-cart-2-line'),
        ...group('Vendors', pages(
          'vendors', 'vendor users', 'vendor registration requests', 'vendor requests', 'vendor orders', 'vendor payouts',
        ), 'ri-store-2-line'),
        ...group('Customers', pages('customers', 'customer types'), 'ri-user-heart-line'),
        ...pages('support tickets').map(page => ({ ...page, icon: 'ri-customer-service-2-line' })),
      ],
    },
    {
      label: 'Administration',
      items: [
        ...group('Users & roles', pages('add new user', 'define roles', 'assign roles'), 'ri-group-line'),
        ...group('Geography', pages('country', 'state', 'region', 'districts', 'city', 'locations'), 'ri-map-pin-line'),
        ...group('Shipping', pages('create shippers', 'view shippers'), 'ri-truck-line'),
        ...group('Settings', pages('system parameters', 'titles and designations', 'contact departments'), 'ri-settings-3-line'),
      ],
    },
  ].filter(section => section.items.length)
}

// Detail pages share their list's permission but not always its URL (e.g. /orders/packing/123).
export function activeAdminDestination(path: string, permission: unknown): string | undefined {
  const normalized = path.replace(/\/$/, '')
  const exact = adminAccessTargets.find(page => page.path === normalized)
  if (exact) return exact.path
  const pages = adminAccessTargets.filter(page => page.permission === permission)
  if (normalized === '/admin/product/undo-import') return '/admin/product/import'
  return pages.filter(page => normalized.startsWith(page.path + '/'))
    .sort((a, b) => b.path.length - a.path.length)[0]?.path ?? pages[0]?.path
}
