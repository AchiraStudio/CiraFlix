/**
 * Releases are named yyyy-mm-revision (2026-01-3). Installers need semver, so the
 * same release is 2026.1.3 inside the app.
 */
export function formatVersion(version: string): string {
  const match = /^(\d{4})\.(\d{1,2})\.(\d+)$/.exec(version)
  if (!match) return version
  const [, year, month, revision] = match
  return `${year}-${month!.padStart(2, '0')}-${revision}`
}
