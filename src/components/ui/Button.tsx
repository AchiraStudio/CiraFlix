import type { ButtonHTMLAttributes } from 'react'

const VARIANTS = {
  primary: 'bg-lead text-lead-ink hover:brightness-110',
  secondary: 'bg-sunken text-ink border border-line hover:border-ink-3',
  ghost: 'text-ink-2 hover:text-ink hover:bg-sunken',
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS
}

export function Button({ variant = 'primary', className = '', type = 'button', ...props }: Props) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-5 text-[15px] font-semibold transition active:scale-[0.97] ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  )
}
