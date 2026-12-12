import { Navigate, createBrowserRouter, type RouteObject } from 'react-router'

import { AppShell } from '@/app/layout/AppShell'
import { RouteErrorPage } from '@/app/RouteErrorPage'

export const appRoutes: RouteObject[] = [
  {
    path: '/',
    element: <AppShell />,
    errorElement: <RouteErrorPage />,
    hydrateFallbackElement: (
      <main className="grid min-h-screen place-items-center text-sm text-muted-foreground">
        Loading interface…
      </main>
    ),
    children: [
      { index: true, element: <Navigate to="/overview" replace /> },
      {
        path: 'overview',
        lazy: async () => ({
          Component: (await import('@/features/overview/OverviewPage')).OverviewPage,
        }),
      },
      {
        path: 'sales',
        lazy: async () => ({
          Component: (await import('@/features/sales/SalesPage')).SalesPage,
        }),
      },
      {
        path: 'sellers',
        lazy: async () => ({
          Component: (await import('@/features/sellers/SellersPage')).SellersPage,
        }),
      },
      {
        path: 'delivery',
        lazy: async () => ({
          Component: (await import('@/features/delivery/DeliveryPage')).DeliveryPage,
        }),
      },
      {
        path: 'customers',
        lazy: async () => ({
          Component: (await import('@/features/customers/CustomersPage')).CustomersPage,
        }),
      },
      {
        path: 'ml-insights',
        lazy: async () => ({
          Component: (await import('@/features/ml-insights/MlInsightsPage'))
            .MlInsightsPage,
        }),
      },
      {
        path: 'system-status',
        lazy: async () => ({
          Component: (await import('@/features/system-status/SystemStatusPage'))
            .SystemStatusPage,
        }),
      },
      {
        path: '*',
        lazy: async () => ({
          Component: (await import('@/features/not-found/NotFoundPage')).NotFoundPage,
        }),
      },
    ],
  },
]

export const router = createBrowserRouter(appRoutes)
