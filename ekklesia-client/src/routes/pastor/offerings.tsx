import { createFileRoute } from '@tanstack/react-router'
import { OfferingsPage } from '@/components/dashboard/offerings-page'

export const Route = createFileRoute('/pastor/offerings')({
  component: () => <OfferingsPage role="pastor" />
})
