import { AnimatePresence, motion, useReducedMotionConfig } from 'motion/react'
import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { useAccount } from '../../account/store'
import { DESTINATIONS } from '../../app/destinations'
import { Avatar } from '../../features/account/shared'
import { useSettings } from '../../settings/store'
import { useTvMode } from '../../tv/mode'
import { useAutoHideNav } from './useAutoHideNav'
import { useTabNavigation } from './useTabNavigation'

export function FloatingNav() {
  const { pathname } = useLocation()
  const pinSetting = useSettings((s) => s.pinNav)
  const tv = useTvMode()
  // A remote has no swipe to bring a hidden bar back.
  const pinned = pinSetting || tv
  const goTo = useTabNavigation()
  const account = useAccount((s) => s.status)
  const reduced = useReducedMotionConfig()
  const { visible, controller } = useAutoHideNav(pinned, pathname)

  // Ctrl/Cmd + 1..6 jumps between destinations.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return
      const destination = DESTINATIONS[Number(event.key) - 1]
      if (!destination) return
      event.preventDefault()
      goTo(destination.path)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [goTo])

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--safe-bottom)+0.75rem)] z-40 flex justify-center px-3">
      <motion.nav
        aria-label="Main"
        initial={{ y: reduced ? 0 : 96, opacity: 0 }}
        // Stays mounted while hidden so keyboard and screen-reader users can still reach it.
        animate={{ y: visible || reduced ? 0 : 96, opacity: visible ? 1 : 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 34 }}
        style={{ pointerEvents: visible ? 'auto' : 'none' }}
        onPointerEnter={(event) => event.pointerType === 'mouse' && controller.hold('hover')}
        onPointerLeave={() => controller.release('hover')}
        onPointerDown={() => controller.show()}
        onFocus={(event) => event.target.matches(':focus-visible') && controller.hold('focus')}
        onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && controller.release('focus')}
        className="glass flex gap-1 rounded-bar p-1.5 shadow-float max-sm:gap-0 max-sm:p-1"
      >
        {DESTINATIONS.map(({ path, label, icon: Icon }, index) => {
          // Title and person pages belong to whichever tab they were opened from.
          const active = pathname === path
          return (
            <motion.button
              layout={!reduced}
              key={path}
              type="button"
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              data-tip={`${label} (Ctrl+${index + 1})`}
              onClick={() => goTo(path)}
              whileTap={{ scale: 0.92 }}
              className={`relative flex h-12 min-w-12 items-center justify-center gap-2 rounded-[18px] px-3 text-[15px] font-semibold transition-colors max-sm:min-w-11 max-sm:gap-1.5 max-sm:px-2.5 max-sm:text-sm ${active ? 'text-accent-ink' : 'text-ink-2 hover:text-ink'}`}
            >
              {active && (
                <motion.span
                  layoutId="nav-active"
                  className="absolute inset-0 rounded-[18px] bg-accent"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              {path === '/profile' && account?.email ? (
                <Avatar status={account} className="relative size-6 text-xs" />
              ) : (
                <Icon aria-hidden className="relative size-[22px]" strokeWidth={active ? 2.25 : 1.75} />
              )}
              {active && <span className="relative pr-1">{label}</span>}
            </motion.button>
          )
        })}
      </motion.nav>

      <AnimatePresence>
        {!visible && (
          <motion.button
            type="button"
            aria-label="Show navigation"
            onClick={() => controller.show()}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-auto absolute bottom-0 flex h-7 w-32 items-end justify-center pb-1"
          >
            <span className="h-1.5 w-16 rounded-full bg-ink-3/60" />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  )
}
