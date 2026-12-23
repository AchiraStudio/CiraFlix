import { BrandMark } from '../../components/ui/BrandMark'
import { Button } from '../../components/ui/Button'
import { useTabNavigation } from '../../components/navigation/useTabNavigation'
import { hasTitleBar } from '../../platform'

export function HomePage() {
  const goTo = useTabNavigation()
  return (
    <>
      {!hasTitleBar && (
        <div className="mb-6 flex items-center gap-2.5">
          <BrandMark />
          <span className="text-xl font-bold tracking-tight">CiraFlix</span>
        </div>
      )}

      {/* The stage the hero banner takes over in M3. */}
      <section className="relative flex min-h-[min(60vh,32rem)] flex-col justify-end overflow-hidden rounded-surface border border-line bg-raised p-6 sm:p-10">
        <div
          aria-hidden
          className="absolute inset-0 bg-[radial-gradient(120%_100%_at_100%_0%,color-mix(in_srgb,var(--sky)_38%,transparent),transparent_60%),radial-gradient(80%_80%_at_70%_100%,color-mix(in_srgb,var(--tangerine)_26%,transparent),transparent_65%)]"
        />
        <BrandMark className="absolute -top-10 -right-10 size-64 opacity-25 sm:size-96" />
        <div className="relative max-w-xl">
          <h1 className="text-4xl leading-[1.05] font-bold tracking-tight sm:text-5xl">Nothing to watch here yet</h1>
          <p className="mt-4 text-base leading-relaxed text-ink-2 sm:text-lg">
            The film and series catalogue is not connected. The featured banner, trending rows and Continue Watching appear here
            once it is.
          </p>
          <Button className="mt-6" onClick={() => goTo('/settings')}>
            Set up appearance
          </Button>
        </div>
      </section>
    </>
  )
}
