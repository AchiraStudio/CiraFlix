/** The short facts beside a title or a person. Empty ones are left out. */
export function Facts({ rows }: { rows: [label: string, value: string][] }) {
  const known = rows.filter(([, value]) => value)
  if (!known.length) return null
  return (
    <dl className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-x-6 gap-y-3.5 rounded-surface border border-line bg-raised p-5 lg:grid-cols-2">
      {known.map(([label, value]) => (
        <div key={label}>
          <dt className="text-[13px] text-ink-3">{label}</dt>
          <dd className="mt-0.5 text-[15px] break-words select-text">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Prose on the left, facts on the right; stacked on narrow windows. */
export const ABOUT_GRID = 'mt-6 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]'
