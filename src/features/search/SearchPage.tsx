import { Search } from 'lucide-react'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageHeader } from '../../components/ui/PageHeader'

export function SearchPage() {
  return (
    <>
      <PageHeader title="Search" />
      <EmptyState icon={Search} title="Search is not built yet">
        Looking up films, series and people arrives together with the TMDB catalogue.
      </EmptyState>
    </>
  )
}
