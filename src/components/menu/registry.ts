import type { LucideIcon } from 'lucide-react'

export interface MenuItem {
  label: string
  icon?: LucideIcon
  onSelect: () => void
  disabled?: boolean
}

const owners = new WeakMap<Element, () => MenuItem[]>()

/** A ref that gives an element its own entries in the app's right-click menu. */
export const menuRef = (items: () => MenuItem[]) => (element: Element | null) => {
  if (element) owners.set(element, items)
}

/** The entries of the nearest element that has any. */
export function itemsFor(target: Element | null): MenuItem[] {
  for (let element = target; element; element = element.parentElement) {
    const items = owners.get(element)
    if (items) return items()
  }
  return []
}
