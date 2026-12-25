import { QueryClientProvider } from '@tanstack/react-query'
import { AnimatePresence, motion, MotionConfig } from 'motion/react'
import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, type Location } from 'react-router'
import { useAccountSync } from '../account/store'
import { TitleBar } from '../components/chrome/TitleBar'
import { CollectionPicker } from '../components/library/CollectionPicker'
import { ContextMenu } from '../components/menu/ContextMenu'
import { FloatingNav } from '../components/navigation/FloatingNav'
import { ErrorBoundary } from '../components/ui/ErrorBoundary'
import { Toaster } from '../components/ui/Toaster'
import { Tooltip } from '../components/ui/Tooltip'
import { AccountPage } from '../features/account/AccountPage'
import { CastPage } from '../features/details/CastPage'
import { DetailsPage } from '../features/details/DetailsPage'
import { DiscoverPage } from '../features/discover/DiscoverPage'
import { HomePage } from '../features/home/HomePage'
import { LibraryPage } from '../features/library/LibraryPage'
import { CreditsPage } from '../features/person/CreditsPage'
import { PersonPage } from '../features/person/PersonPage'
import { PlayerPage } from '../features/player/PlayerPage'
import { SearchPage } from '../features/search/SearchPage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { UpdateModal } from '../features/updates/UpdateModal'
import { useUpdatePrompt } from '../features/updates/useUpdatePrompt'
import { useUpdateSchedule } from '../features/updates/useUpdateSchedule'
import { useLibrary } from '../library/store'
import { queryClient } from '../metadata/queries'
import { hasTitleBar, setAdBlocking, setWindowFullscreen } from '../platform'
import type { MotionPref } from '../settings/schema'
import { useSettings } from '../settings/store'
import { useAppearance } from '../settings/useAppearance'
import { useTvMode } from '../tv/mode'
import { useRemote } from '../tv/useRemote'
import { useScrollMemory } from './useScrollMemory'

const REDUCED_MOTION: Record<MotionPref, 'user' | 'always' | 'never'> = {
  system: 'user',
  reduced: 'always',
  full: 'never',
}

// The address arrives as a prop, so a screen that is fading out keeps showing
// its own page instead of switching to the next one early.
function Page({ location }: { location: Location }) {
  const scroll = useScrollMemory(location.key)
  return (
    // One scroll container per screen, so each opens at the top (or where you left it).
    <motion.main
      ref={scroll}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className="page relative h-full overflow-x-hidden overflow-y-auto"
    >
      <ErrorBoundary>
        <Routes location={location}>
          <Route path="/" element={<HomePage />} />
          <Route path="/discover" element={<DiscoverPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/library" element={<LibraryPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/profile" element={<AccountPage />} />
          <Route path="/movie/:id" element={<DetailsPage key="movie" type="movie" />} />
          <Route path="/tv/:id" element={<DetailsPage key="tv" type="tv" />} />
          <Route path="/movie/:id/cast" element={<CastPage key="movie" type="movie" />} />
          <Route path="/tv/:id/cast" element={<CastPage key="tv" type="tv" />} />
          <Route path="/person/:id" element={<PersonPage />} />
          <Route path="/person/:id/credits" element={<CreditsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ErrorBoundary>
    </motion.main>
  )
}

function Screens() {
  const location = useLocation()
  // Outside the animated page: the player fills the window and has its own header.
  if (location.pathname === '/play')
    return (
      <ErrorBoundary>
        <PlayerPage />
      </ErrorBoundary>
    )
  return (
    <AnimatePresence mode="wait" initial={false}>
      <Page key={location.pathname} location={location} />
    </AnimatePresence>
  )
}

function Nav() {
  return useLocation().pathname === '/play' ? null : <FloatingNav />
}

export function App() {
  useAppearance()
  useUpdateSchedule()
  useAccountSync()
  useRemote()
  const tv = useTvMode()
  const prompting = useUpdatePrompt()
  const motionPref = useSettings((s) => s.motion)
  const blockAds = useSettings((s) => s.blockAds)

  useEffect(() => setAdBlocking(blockAds), [blockAds])
  useEffect(() => void useLibrary.getState().load(), [])

  // A player going full screen fills the page; the window has to follow.
  useEffect(() => {
    const follow = () => setWindowFullscreen(document.fullscreenElement !== null)
    document.addEventListener('fullscreenchange', follow)
    return () => document.removeEventListener('fullscreenchange', follow)
  }, [])

  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion={tv ? 'always' : REDUCED_MOTION[motionPref]}>
        <BrowserRouter>
          <div aria-hidden className="ambient pointer-events-none fixed inset-0" />
          {/* Inert while the update dialog is up, so focus and clicks stay in it. */}
          <div inert={prompting} className="contents">
            <Screens />
            <Nav />
          </div>
          {hasTitleBar && <TitleBar dimmed={prompting} />}
          <Toaster />
          <UpdateModal open={prompting} />
          <ContextMenu />
          <CollectionPicker />
          <Tooltip />
        </BrowserRouter>
      </MotionConfig>
    </QueryClientProvider>
  )
}
