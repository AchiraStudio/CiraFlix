import { Library } from 'lucide-react'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageHeader } from '../../components/ui/PageHeader'

export function LibraryPage() {
  return (
    <>
      <PageHeader title="Library" />
      <EmptyState icon={Library} title="Your library is not built yet">
        Watchlist, favourites, history and collections will be saved on this device.
      </EmptyState>
    </>
  )
}
