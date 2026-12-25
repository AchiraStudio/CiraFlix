/**
 * The remote: arrows move the focus, OK presses it, holding OK (or Menu) opens
 * its right-click menu. Back is Android's own, see `platform/back.ts`.
 */
import { useEffect } from 'react'
import { isAndroid } from '../platform'
import { useSettings } from '../settings/store'
import { isTvMode, useRemoteSeen, useTvMode } from './mode'
import { pickNext, type Direction } from './spatial'

const ARROWS: Record<string, Direction> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }
const CONTROLS = 'a[href], button, input, textarea, summary, [tabindex]:not([tabindex="-1"])'
const HOLD_MS = 600

const isText = (element: Element) =>
  element instanceof HTMLTextAreaElement ||
  (element instanceof HTMLInputElement && !['checkbox', 'radio', 'range', 'button', 'submit'].includes(element.type))

const usable = (element: HTMLElement) => {
  if (element.matches(':disabled') || element.closest('[inert], [aria-hidden="true"], [data-tv-skip]')) return false
  const box = element.getBoundingClientRect()
  return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== 'hidden'
}

/** An open dialog keeps the focus inside it. */
const scope = (): ParentNode => [...document.querySelectorAll('dialog[open]')].at(-1) ?? document

function focus(element: HTMLElement) {
  element.focus({ preventScroll: true })
  // The navigation bar floats; scrolling for it would move the page underneath.
  if (!element.closest('nav')) element.scrollIntoView({ block: 'center', inline: 'nearest' })
}

function move(direction: Direction) {
  const current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
  const all = [...scope().querySelectorAll<HTMLElement>(CONTROLS)].filter((element) => element !== current && usable(element))
  const inNav = (element: Element) => element.closest('nav') !== null

  if (!current) {
    // Nothing focused yet: start with the first thing in view.
    const inView = all.filter((element) => {
      const box = element.getBoundingClientRect()
      return !inNav(element) && box.bottom > 0 && box.top < window.innerHeight && box.right > 0 && box.left < window.innerWidth
    })
    // A screen may say where a viewer most likely wants to start.
    const fallback = inView.find((element) => element.matches('[data-tv-first]')) ?? inView[0] ?? all[0]
    if (fallback) focus(fallback)
    return
  }

  const pick = (list: HTMLElement[]) => list[pickNext(current.getBoundingClientRect(), list.map((e) => e.getBoundingClientRect()), direction)]
  // Content and the floating bar are separate: the bar overlaps the page, so
  // geometry alone would land on it halfway down.
  let next = pick(all.filter((element) => inNav(element) === inNav(current)))
  if (!next && inNav(current) && direction === 'up') {
    next = all.filter((element) => !inNav(element) && element.getBoundingClientRect().bottom <= window.innerHeight).at(-1)
  }
  if (!next && !inNav(current)) {
    const page = current.closest('main')
    const vertical = direction === 'up' || direction === 'down'
    const before = page?.scrollTop ?? 0
    // Rows further on may not exist until they are nearly on screen.
    if (vertical) page?.scrollBy({ top: (direction === 'down' ? 1 : -1) * window.innerHeight * 0.4 })
    const moved = vertical && page !== null && page.scrollTop !== before
    // Left at the edge, or the bottom of the page, leads to the navigation bar.
    if (!moved && (direction === 'left' || direction === 'down')) {
      next = all.find((element) => inNav(element) && element.getAttribute('aria-current') === 'page') ?? all.find(inNav)
    }
  }
  if (next) focus(next)
}

/** Keys that belong to the focused control rather than to moving around. */
function ownsKey(target: Element, direction: Direction) {
  if (target.closest('[role=listbox], [role=menu]')) return true
  const horizontal = direction === 'left' || direction === 'right'
  if (horizontal) return isText(target) || target.matches('input[type=range]') || target.closest('[data-tv-arrows="horizontal"]') !== null
  return target instanceof HTMLTextAreaElement
}

export function useRemote() {
  const tv = useTvMode()

  useEffect(() => {
    document.documentElement.toggleAttribute('data-tv', tv)
  }, [tv])

  useEffect(() => {
    let held: { element: HTMLElement; timer: number; long: boolean } | null = null
    const openMenu = (element: Element) => element.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return
      const target = event.target as HTMLElement
      const direction = ARROWS[event.key]
      // A first D-pad press on an Android device turns TV mode on by itself.
      if (direction && isAndroid && useSettings.getState().tvMode === 'auto' && !isText(target)) useRemoteSeen.setState({ seen: true })
      if (!isTvMode()) return

      if (direction) {
        // Text fields keep left and right for the caret; every field lets up and down leave.
        if (ownsKey(target, direction)) return
        move(direction)
      } else if (event.key === 'ContextMenu') {
        openMenu(target)
      } else if (event.key === 'Enter' && target.matches('a[href], button') && !target.closest('[role=listbox], [role=menu]')) {
        // Pressed on release, so that holding can mean something else.
        if (!event.repeat && !held) {
          const press = { element: target, long: false, timer: 0 }
          press.timer = window.setTimeout(() => {
            press.long = true
            openMenu(press.element)
          }, HOLD_MS)
          held = press
        }
      } else return
      // Capture phase: controls with their own arrow handling must not act too.
      event.preventDefault()
      event.stopPropagation()
    }

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || !held) return
      const { element, timer, long } = held
      held = null
      clearTimeout(timer)
      event.preventDefault()
      if (!long && element.isConnected) element.click()
    }

    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('keyup', onKeyUp, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('keyup', onKeyUp, true)
      if (held) clearTimeout(held.timer)
    }
  }, [])
}
