interface Props {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}

export function Switch({ label, checked, onChange }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="inline-flex h-11 w-14 shrink-0 items-center justify-center"
    >
      <span className={`relative h-7 w-12 rounded-full transition-colors ${checked ? 'bg-accent' : 'bg-sunken ring-1 ring-line ring-inset'}`}>
        <span
          className={`absolute top-1 left-1 size-5 rounded-full shadow transition-transform ${checked ? 'translate-x-5 bg-accent-ink' : 'bg-ink-3'}`}
        />
      </span>
    </button>
  )
}
