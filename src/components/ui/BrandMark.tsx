import { useId } from 'react'

/** The logo without its white tile: a blue "C" around an orange play triangle. Same geometry as app-icon.svg. */
export function BrandMark({ className = 'size-8' }: { className?: string }) {
  // Gradient ids are page-wide, so each copy of the mark needs its own.
  const id = useId()
  const ring = `${id}ring`
  const play = `${id}play`

  return (
    <svg viewBox="104 141 756 756" aria-hidden className={className}>
      <defs>
        <linearGradient id={ring} gradientUnits="userSpaceOnUse" x1="259.2" y1="277.9" x2="750.2" y2="804.5">
          <stop offset="0" stopColor="#00b0fe" />
          <stop offset="0.083" stopColor="#01aeff" />
          <stop offset="0.208" stopColor="#06a0fe" />
          <stop offset="0.347" stopColor="#0c90fd" />
          <stop offset="0.486" stopColor="#1180fe" />
          <stop offset="0.625" stopColor="#156ffd" />
          <stop offset="0.764" stopColor="#1a61fe" />
          <stop offset="0.861" stopColor="#1c55fe" />
          <stop offset="0.924" stopColor="#1b4efd" />
          <stop offset="1" stopColor="#1b4efc" />
        </linearGradient>
        <linearGradient id={play} gradientUnits="userSpaceOnUse" x1="396" y1="396" x2="594" y2="594">
          <stop offset="0" stopColor="#feb001" />
          <stop offset="0.179" stopColor="#feb001" />
          <stop offset="0.321" stopColor="#fe9d00" />
          <stop offset="0.5" stopColor="#fe8501" />
          <stop offset="0.679" stopColor="#fe6d01" />
          <stop offset="0.857" stopColor="#fe5300" />
          <stop offset="0.964" stopColor="#fe4d00" />
        </linearGradient>
      </defs>
      <path fill={`url(#${ring})`} d="M811.7 290A369.9 369.9 0 1 0 811.6 749.9L730 668.2A254.1 254.1 0 1 1 729.9 371.7Z" />
      <path fill={`url(#${play})`} d="M414 359.4A8.5 8.5 0 0 1 427.1 352.3L679.2 511.4A10.5 10.5 0 0 1 678.8 529.5L427.5 671.7A9 9 0 0 1 414.1 663.8Z" />
    </svg>
  )
}
