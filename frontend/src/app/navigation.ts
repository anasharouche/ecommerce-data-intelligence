import {
  Activity,
  Bike,
  BrainCircuit,
  LayoutDashboard,
  PackageSearch,
  ShoppingBag,
  Users,
  type LucideIcon,
} from 'lucide-react'

export interface NavigationItem {
  label: string
  path: string
  icon: LucideIcon
}

export const navigationItems: readonly NavigationItem[] = [
  { label: 'Executive Overview', path: '/overview', icon: LayoutDashboard },
  { label: 'Sales & Products', path: '/sales', icon: ShoppingBag },
  { label: 'Seller Analytics', path: '/sellers', icon: PackageSearch },
  { label: 'Delivery Analytics', path: '/delivery', icon: Bike },
  { label: 'Customer Experience', path: '/customers', icon: Users },
  { label: 'Historical ML Insights', path: '/ml-insights', icon: BrainCircuit },
  { label: 'System Status', path: '/system-status', icon: Activity },
]
