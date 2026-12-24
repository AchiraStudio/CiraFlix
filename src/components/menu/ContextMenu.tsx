import { ArrowLeft, ClipboardPaste, Copy, House, RotateCw, Scissors, Search, Settings, TextSelect } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { queryClient } from '../../metadata/queries'
import { useCloseOnBack } from '../../platform/back'
import { useToasts } from '../../stores/toast'
import { place } from '../ui/placement'
import { itemsFor, type MenuItem } from './registry'

interface Open {
  x: number
  y: number
  groups: MenuItem[][]
  focused: HTMLElement | null
}

type Field = HTMLInputElement | HTMLTextAreaElement

const isTextField = (element: Element): element is Field =>
  element instanceof HTMLTextAreaElement ||
  (element instanceof HTMLInputElement && ['text', 'search', 'password', 'url', 'email', 'number'].includes(element.type))

const copy = (text: string) =>
  void navigator.clipboard.writeText(text).catch(() => useToasts.getState().push('Could not copy. Press Ctrl+C.', 'error'))

function editingItems(field: Field): MenuItem[] {
  const selected = field.value.slice(field.selectionStart ?? 0, field.selectionEnd ?? 0)
  // A password is never put on the clipboard.
  const locked = !selected || field.type === 'password'
  // `insertText` and `delete` go through the field, so React sees the change and undo works.
  const edit = (command: 'insertText' | 'delete', value?: string) => {
    field.focus()
    document.execCommand(command, false, value)
  }
  return [
    { label: 'Cut', icon: Scissors, disabled: locked, onSelect: () => (copy(selected), edit('delete')) },
    { label: 'Copy', icon: Copy, disabled: locked, onSelect: () => copy(selected) },
    {
      label: 'Paste',
      icon: ClipboardPaste,
      onSelect: () =>
        void navigator.clipboard.readText().then(
          (text) => edit('insertText', text),
          () => useToasts.getState().push('Could not read the clipboard. Press Ctrl+V.', 'error'),
        ),
    },
    { label: 'Select all', icon: TextSelect, disabled: !field.value, onSelect: () => (field.focus(), field.select()) },
  ]
}

function Panel({ menu, onClose }: { menu: Open; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null)
  useCloseOnBack(onClose)

  const enabled = () => [...(panel.current?.querySelectorAll<HTMLButtonElement>('[role=menuitem]:not(:disabled)') ?? [])]

  useLayoutEffect(() => {
    const element = panel.current!
    const { left, top } = place({ left: menu.x, top: menu.y, bottom: menu.y }, element.getBoundingClientRect())
    Object.assign(element.style, { left: `${left}px`, top: `${top}px`, visibility: 'visible' })
    element.focus({ preventScroll: true })
  }, [menu])

  useEffect(() => {
    const outside = (event: Event) => !panel.current?.contains(event.target as Node) && onClose()
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('scroll', outside, true)
    window.addEventListener('resize', onClose)
    window.addEventListener('blur', onClose)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('scroll', outside, true)
      window.removeEventListener('resize', onClose)
      window.removeEventListener('blur', onClose)
    }
  }, [onClose])

  const onKeyDown = (event: KeyboardEvent) => {
    const buttons = enabled()
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    if (step) buttons[(index + step + buttons.length + (index < 0 && step < 0 ? 1 : 0)) % buttons.length]?.focus()
    else if (event.key === 'Escape' || event.key === 'Tab') {
      onClose()
      menu.focused?.focus()
    } else return
    event.preventDefault()
    event.stopPropagation()
  }

  return (
    <div
      ref={panel}
      role="menu"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="glass fixed z-60 min-w-52 rounded-control p-1 shadow-float outline-none"
      style={{ visibility: 'hidden', left: 0, top: 0 }}
    >
      {menu.groups.map((group, index) => (
        <div key={index} className={index ? 'mt-1 border-t border-line pt-1' : ''}>
          {group.map(({ label, icon: Icon, onSelect, disabled }) => (
            <button
              key={label}
              type="button"
              role="menuitem"
              disabled={disabled}
              onPointerEnter={(event) => event.currentTarget.focus({ preventScroll: true })}
              onClick={() => {
                onClose()
                menu.focused?.focus()
                onSelect()
              }}
              className="flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium outline-none focus:bg-ink/10 disabled:opacity-40"
            >
              {Icon && <Icon aria-hidden className="size-4 text-ink-3" />}
              <span className="max-w-64 truncate">{label}</span>
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}

/** Replaces the browser's right-click menu everywhere in the app. The players have their own. */
export function ContextMenu() {
  const [menu, setMenu] = useState<Open | null>(null)
  const navigate = useNavigate()
  const { pathname } = useLocation()

  useEffect(() => {
    const onContextMenu = (event: MouseEvent) => {
      const target = event.target as HTMLElement
      // A long press in a text field keeps the phone's own cut/copy/paste bar,
      // which can reach the clipboard where the web page can't.
      if ((event as PointerEvent).pointerType === 'touch' && isTextField(target)) return
      event.preventDefault()
      const own = itemsFor(target)
      const field = isTextField(target) ? editingItems(target) : []
      const selection = field.length ? '' : (window.getSelection()?.toString().trim() ?? '')
      const picked: MenuItem[] = selection
        ? [
            { label: 'Copy', icon: Copy, onSelect: () => copy(selection) },
            {
              label: `Search for “${selection.slice(0, 40)}”`,
              icon: Search,
              onSelect: () => void navigate(`/search?q=${encodeURIComponent(selection.slice(0, 80))}`),
            },
          ]
        : []
      const general: MenuItem[] = [
        { label: 'Back', icon: ArrowLeft, disabled: !window.history.state?.idx, onSelect: () => void navigate(-1) },
        ...(pathname === '/play'
          ? []
          : [
              { label: 'Refresh', icon: RotateCw, onSelect: () => void queryClient.invalidateQueries() },
              ...(pathname === '/' ? [] : [{ label: 'Home', icon: House, onSelect: () => void navigate('/') }]),
              ...(pathname === '/settings' ? [] : [{ label: 'Settings', icon: Settings, onSelect: () => void navigate('/settings') }]),
            ]),
      ]
      // The keyboard's menu key reports no pointer position.
      const rect = target.getBoundingClientRect()
      const fromKeyboard = !event.clientX && !event.clientY
      setMenu({
        x: fromKeyboard ? rect.left + 8 : event.clientX,
        y: fromKeyboard ? rect.bottom : event.clientY,
        groups: [own, field, picked, general].filter((group) => group.length),
        focused: document.activeElement as HTMLElement | null,
      })
    }
    document.addEventListener('contextmenu', onContextMenu)
    return () => document.removeEventListener('contextmenu', onContextMenu)
  }, [navigate, pathname])

  const [close] = useState(() => () => setMenu(null))
  return menu ? <Panel menu={menu} onClose={close} /> : null
}
