interface Props {
  label: string
  value: number
  min: number
  max: number
  step?: number
  format: (value: number) => string
  onChange: (value: number) => void
}

export function Slider({ label, value, min, max, step = 1, format, onChange }: Props) {
  return (
    <div className="flex w-full max-w-64 items-center gap-3">
      <input
        type="range"
        aria-label={label}
        aria-valuetext={format(value)}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-11 min-w-0 flex-1 accent-(--accent)"
      />
      <output className="min-w-12 text-right text-sm text-ink-2 tabular-nums">{format(value)}</output>
    </div>
  )
}
