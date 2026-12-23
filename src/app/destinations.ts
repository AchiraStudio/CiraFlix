import { Compass, House, Library, Search, Settings, type LucideIcon } from 'lucide-react'

export interface Destination {
  path: string
  label: string
  icon: LucideIcon
}

export const DESTINATIONS: readonly Destination[] = [
  { path: '/', label: 'Home', icon: House },
  { path: '/discover', label: 'Discover', icon: Compass },
  { path: '/search', label: 'Search', icon: Search },
  { path: '/library', label: 'Library', icon: Library },
  { path: '/settings', label: 'Settings', icon: Settings },
]
