import { createFileRoute } from '@tanstack/react-router'
import { OfferingsPage } from '@/components/dashboard/offerings-page'

export const Route = createFileRoute('/assistant/offerings')({
  component: () => <OfferingsPage role="assistant" />
})
