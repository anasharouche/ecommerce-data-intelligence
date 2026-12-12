import { Construction, ShieldCheck } from 'lucide-react'

import { PageHeader } from '@/components/PageHeader'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'

interface PlaceholderPageProps {
  title: string
  subtitle: string
  scope: string
  description: string
  mlGovernance?: boolean
}

export function PlaceholderPage({
  title,
  subtitle,
  scope,
  description,
  mlGovernance = false,
}: PlaceholderPageProps) {
  return (
    <section aria-labelledby="page-title">
      <div id="page-title">
        <PageHeader title={title} subtitle={subtitle} scope={scope} />
      </div>

      <Card className="rounded-xl border bg-card shadow-[var(--shadow-sm)]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Construction aria-hidden="true" className="size-5 text-primary" />
            Foundation ready
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <p className="max-w-3xl leading-7 text-muted-foreground">{description}</p>
          <Separator />
          <Alert>
            <ShieldCheck aria-hidden="true" />
            <AlertTitle>Data integration not yet implemented</AlertTitle>
            <AlertDescription>
              This page is an interface placeholder only. It does not call the backend,
              display live status, or present business metrics.
            </AlertDescription>
          </Alert>
          {mlGovernance ? (
            <Alert
              className="border-warning-foreground/30 bg-warning text-warning-foreground"
              data-testid="ml-warning"
            >
              <ShieldCheck aria-hidden="true" />
              <AlertTitle>Historical experimental evidence only</AlertTitle>
              <AlertDescription className="text-warning-foreground">
                No inference, prediction, operational scoring, alerting, or automated
                use is permitted. Generalization and production readiness remain NO-GO.
              </AlertDescription>
            </Alert>
          ) : null}
        </CardContent>
      </Card>
    </section>
  )
}
