import { ArrowLeft, SearchX } from 'lucide-react'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

export function NotFoundPage() {
  return (
    <section
      className="grid min-h-[60vh] place-items-center"
      aria-labelledby="not-found-title"
    >
      <Card className="w-full max-w-lg rounded-xl text-center shadow-[var(--shadow-sm)]">
        <CardContent className="flex flex-col items-center gap-4 py-10">
          <SearchX aria-hidden="true" className="size-10 text-primary" />
          <h1 id="not-found-title" className="text-2xl font-bold">
            Page not found
          </h1>
          <p className="text-muted-foreground">
            The requested frontend route does not exist.
          </p>
          <Button asChild>
            <Link to="/overview">
              <ArrowLeft aria-hidden="true" />
              Return to overview
            </Link>
          </Button>
        </CardContent>
      </Card>
    </section>
  )
}
