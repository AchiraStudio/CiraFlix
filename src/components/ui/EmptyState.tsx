import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

interface Props {
  icon: LucideIcon
  title: string
  children: ReactNode
  action?: ReactNode
}

/** Says why a screen is empty and what will fill it. */
export function EmptyState({ icon: Icon, title, children, action }: Props) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-2 py-16 text-center">
      <Icon aria-hidden className="size-10 text-lead-text" strokeWidth={1.5} />
      <h2 className="mt-5 text-xl font-semibold">{title}</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{children}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}
