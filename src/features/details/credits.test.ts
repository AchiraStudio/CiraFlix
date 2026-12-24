import { describe, expect, it } from 'vitest'
import type { Details } from '../../metadata/types'
import { castOf, crewOf, keyCredits } from './credits'

const details = (patch: Partial<Details>): Details => ({ id: 1, genres: [], production_companies: [], ...patch })
const person = (id: number, name: string) => ({ id, name, profile_path: null })

describe('title credits', () => {
  it('lists an actor once with every part they play', () => {
    const cast = castOf(details({ credits: { cast: [{ ...person(1, 'A'), character: 'Twin' }, { ...person(1, 'A'), character: 'Other twin' }, person(2, 'B')], crew: [] } }))
    expect(cast.map((c) => [c.id, c.role])).toEqual([[1, 'Twin, Other twin'], [2, '']])
  })

  it('groups the crew by department and merges one person’s jobs', () => {
    const crew = [
      { ...person(1, 'A'), job: 'Sound Mixer', department: 'Sound' },
      { ...person(2, 'B'), job: 'Director', department: 'Directing' },
      { ...person(3, 'C'), job: 'Screenplay', department: 'Writing' },
      { ...person(3, 'C'), job: 'Novel', department: 'Writing' },
    ]
    const groups = crewOf(details({ credits: { cast: [], crew } }))
    expect(groups.map((g) => g.department)).toEqual(['Directing', 'Writing', 'Sound'])
    expect(groups[1]!.people).toHaveLength(1)
    expect(groups[1]!.people[0]!.role).toBe('Screenplay, Novel')
    expect(keyCredits(details({ credits: { cast: [], crew } })).map((r) => [r.label, r.people.length])).toEqual([['Director', 1], ['Writers', 1]])
  })

  it('leads a series with its creators, not an episode director', () => {
    const rows = keyCredits(details({ created_by: [{ id: 9, name: 'Z' }], aggregate_credits: { cast: [], crew: [{ ...person(2, 'B'), jobs: [{ job: 'Director' }] }] } }))
    expect(rows.map((r) => r.label)).toEqual(['Created by'])
  })
})
