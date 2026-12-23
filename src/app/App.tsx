import { AnimatePresence, motion, MotionConfig } from 'motion/react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { TitleBar } from '../components/chrome/TitleBar'
import { FloatingNav } from '../components/navigation/FloatingNav'
import { ErrorBoundary } from '../components/ui/ErrorBoundary'
import { Toaster } from '../components/ui/Toaster'
import { DiscoverPage } from '../features/discover/DiscoverPage'
import { HomePage } from '../features/home/HomePage'
import { LibraryPage } from '../features/library/LibraryPage'
import { PlayerPage } from '../features/player/PlayerPage'
import { SearchPage } from '../features/search/SearchPage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { UpdateModal } from '../features/updates/UpdateModal'
import { useUpdatePrompt } from '../features/updates/useUpdatePrompt'
import { useUpdateSchedule } from '../features/updates/useUpdateSchedule'
import { hasTitleBar } from '../platform'
import type { MotionPref } from '../settings/schema'
import { useSettings } from '../settings/store'
import { useAppearance } from '../settings/useAppearance'

const REDUCED_MOTION: Record<MotionPref, 'user' | 'always' | 'never'> = {
  system: 'user',
  reduced: 'always',
  full: 'never',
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
      {/* One scroll container per screen, so each opens at the top. */}
      <motion.main
        key={location.pathname}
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
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ErrorBoundary>
      </motion.main>
    </AnimatePresence>
  )
}

function Nav() {
  return useLocation().pathname === '/play' ? null : <FloatingNav />
}

export function App() {
  useAppearance()
  useUpdateSchedule()
  const prompting = useUpdatePrompt()
  const motionPref = useSettings((s) => s.motion)

  return (
    <MotionConfig reducedMotion={REDUCED_MOTION[motionPref]}>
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
      </BrowserRouter>
    </MotionConfig>
  )
}
