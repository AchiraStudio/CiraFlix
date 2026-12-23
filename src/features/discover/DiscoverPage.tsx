import { Compass } from 'lucide-react'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageHeader } from '../../components/ui/PageHeader'

export function DiscoverPage() {
  return (
    <>
      <PageHeader title="Discover" />
      <EmptyState icon={Compass} title="Browsing is not built yet">
        Genres, filters and collections arrive together with the TMDB catalogue.
      </EmptyState>
    </>
  )
}
