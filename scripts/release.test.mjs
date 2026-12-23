import { describe, expect, it } from 'vitest'
import { manifests, nextRelease } from './release-lib.mjs'

const january = new Date('2027-01-15T12:00:00Z')

describe('nextRelease', () => {
  it('starts each month at revision 1', () => {
    expect(nextRelease(['2026-12-7'], january)).toEqual({ tag: '2027-01-1', version: '2027.1.1' })
  })

  it('counts past the highest revision of the month, ignoring other tags', () => {
    expect(nextRelease(['2027-01-2', '2027-01-10', 'v9', ''], january)).toEqual({
      tag: '2027-01-11',
      version: '2027.1.11',
    })
  })

  it('refuses a revision that would break the Android version code', () => {
    expect(() => nextRelease(['2027-01-999'], january)).toThrow(/999/)
  })
})

describe('manifests', () => {
  it('points both updaters at the assets of this tag', () => {
    const { desktop, android } = manifests({
      repository: 'owner/app',
      tag: '2027-01-1',
      version: '2027.1.1',
      notes: '- Fix',
      date: january,
      signature: 'sig',
      apkSha256: 'abc',
      apkSize: 5,
    })
    const base = 'https://github.com/owner/app/releases/download/2027-01-1'
    expect(desktop.platforms['windows-x86_64']).toEqual({
      signature: 'sig',
      url: `${base}/CiraFlix-windows-x64-setup.exe`,
    })
    expect(android).toMatchObject({ url: `${base}/CiraFlix-android.apk`, sha256: 'abc' })
  })
})
