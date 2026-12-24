import { Link } from 'react-router'
import { BackButton } from '../../features/details/BackButton'
import { Art, PersonIcon } from './Art'

/** The head of a full list: what it lists, and whose it is, with a way back to them. */
export function SubHeader({ title, owner, to, image, person }: { title: string; owner: string; to: string; image: string | null; person?: boolean }) {
  return (
    <>
      <BackButton />
      <div className="mt-5 flex items-center gap-4">
        <Art path={image} size="w185" alt="" icon={person ? PersonIcon : undefined} className="aspect-2/3 w-14 shrink-0 rounded-control" />
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
          <Link to={to} className="inline-flex min-h-8 items-center rounded font-medium text-lead-text">
            {owner}
          </Link>
        </div>
      </div>
    </>
  )
}
