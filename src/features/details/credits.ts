import type { CastMember, CrewMember, Details } from '../../metadata/types'

export interface Credit {
  id: number
  name: string
  profile: string | null
  role: string
  /** How many episodes of a series the credit covers. */
  episodes?: number
}

const unique = (values: (string | undefined)[]) => [...new Set(values.filter(Boolean))].join(', ')
const creditsOf = (details: Details) => details.aggregate_credits ?? details.credits
const jobsOf = (member: CrewMember) => member.jobs?.map((j) => j.job) ?? (member.job ? [member.job] : [])

/** Cast in billing order, one entry per person however many parts they play. */
export function castOf(details: Details): Credit[] {
  const people = new Map<number, Credit>()
  for (const person of creditsOf(details)?.cast ?? []) {
    const role = unique(person.roles?.map((r) => r.character) ?? [person.character])
    const episodes = person.roles?.reduce((sum, r) => sum + r.episode_count, 0)
    const seen = people.get(person.id)
    if (seen) seen.role = unique([seen.role, role])
    else people.set(person.id, { id: person.id, name: person.name, profile: person.profile_path, role, ...(episodes && { episodes }) })
  }
  return [...people.values()]
}

const DEPARTMENTS = ['Directing', 'Writing', 'Production', 'Camera', 'Sound', 'Editing', 'Art', 'Costume & Make-Up', 'Visual Effects']

/** The whole crew by department, one entry per person in each. */
export function crewOf(details: Details): { department: string; people: Credit[] }[] {
  const departments = new Map<string, Map<number, Credit>>()
  for (const person of creditsOf(details)?.crew ?? []) {
    const name = person.department || 'Crew'
    const people = departments.get(name) ?? new Map<number, Credit>()
    departments.set(name, people)
    const role = unique(jobsOf(person))
    const seen = people.get(person.id)
    if (seen) seen.role = unique([...seen.role.split(', '), ...role.split(', ')])
    else people.set(person.id, { id: person.id, name: person.name, profile: person.profile_path, role })
  }
  const order = (name: string) => (DEPARTMENTS.indexOf(name) + 1 || DEPARTMENTS.length + 1)
  return [...departments]
    .sort(([a], [b]) => order(a) - order(b) || a.localeCompare(b))
    .map(([department, people]) => ({ department, people: [...people.values()] }))
}

const KEY_JOBS: [label: string, jobs: string[]][] = [
  ['Director', ['Director']],
  ['Writers', ['Screenplay', 'Writer', 'Story', 'Teleplay', 'Novel']],
  ['Producers', ['Producer', 'Executive Producer']],
  ['Music', ['Original Music Composer']],
  ['Cinematography', ['Director of Photography']],
]

/** The few names worth showing on the title page itself. */
export function keyCredits(details: Details): { label: string; people: { id: number; name: string }[] }[] {
  const crew = (creditsOf(details)?.crew ?? []) as (CastMember & CrewMember)[]
  const credited = KEY_JOBS.map(([label, jobs]) => ({
    label,
    people: crew
      .filter((person) => jobsOf(person).some((job) => jobs.includes(job)))
      .filter((person, index, all) => all.findIndex((other) => other.id === person.id) === index)
      .slice(0, 4),
  }))
  // A series' creators matter more than whoever directed one of its episodes.
  const series = details.created_by !== undefined
  const rows = series ? [{ label: 'Created by', people: details.created_by ?? [] }, ...credited.filter((row) => row.label !== 'Director')] : credited
  return rows.filter((row) => row.people.length)
}
