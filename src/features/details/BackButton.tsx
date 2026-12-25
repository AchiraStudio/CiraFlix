import { ArrowLeft } from 'lucide-react'
import { useNavigate } from 'react-router'

export function BackButton() {
  const navigate = useNavigate()
  return (
    <button
      type="button"
      aria-label="Back"
      // A remote has its own Back key.
      data-tv-skip
      // Opened from a link with no history, "back" means Home.
      onClick={() => void (window.history.state?.idx ? navigate(-1) : navigate('/'))}
      className="glass inline-flex size-11 items-center justify-center rounded-control shadow-float"
    >
      <ArrowLeft aria-hidden className="size-5" />
    </button>
  )
}
