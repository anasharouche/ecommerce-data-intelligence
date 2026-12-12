import { PlaceholderPage } from '@/components/PlaceholderPage'

export function SystemStatusPage() {
  return (
    <PlaceholderPage
      title="System Status"
      subtitle="A future read-only view of API liveness and readiness."
      scope="Local service status scope"
      description="No health request is emitted by this foundation. The presence of this route does not imply that the backend is connected, available, or healthy."
    />
  )
}
