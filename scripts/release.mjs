// Used by .github/workflows/release.yml.
//   node scripts/release.mjs version            next tag and version, as step outputs
//   node scripts/release.mjs config <version>   Tauri config overlay for that version
//   node scripts/release.mjs publish <dir>      update manifests and release notes
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { manifests, nextRelease, releaseTags } from './release-lib.mjs'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const [command, argument] = process.argv.slice(2)

if (command === 'version') {
  const { tag, version } = nextRelease(git('tag', '--list').split('\n'), new Date())
  const output = `tag=${tag}\nversion=${version}\n`
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, output)
  process.stdout.write(output)
} else if (command === 'config') {
  const overlay = { version: argument, bundle: { createUpdaterArtifacts: true } }
  writeFileSync('src-tauri/tauri.release.conf.json', JSON.stringify(overlay))
} else if (command === 'publish') {
  const { TAG, VERSION, GITHUB_REPOSITORY } = process.env
  if (!TAG || !VERSION || !GITHUB_REPOSITORY) throw new Error('TAG, VERSION and GITHUB_REPOSITORY are required')

  const previous = releaseTags(git('tag', '--list', '--sort=-creatordate', '--merged', 'HEAD').split('\n'))[0]
  const notes = previous ? git('log', `${previous}..HEAD`, '--pretty=format:- %s') : '- First release'
  const apk = readFileSync(join(argument, 'CiraFlix-android.apk'))

  const { desktop, android } = manifests({
    repository: GITHUB_REPOSITORY,
    tag: TAG,
    version: VERSION,
    notes,
    date: new Date(),
    signature: readFileSync(join(argument, 'CiraFlix-windows-x64-setup.exe.sig'), 'utf8').trim(),
    apkSha256: createHash('sha256').update(apk).digest('hex'),
    apkSize: apk.length,
  })
  writeFileSync(join(argument, 'latest.json'), JSON.stringify(desktop, null, 2))
  writeFileSync(join(argument, 'android.json'), JSON.stringify(android, null, 2))
  writeFileSync('release-notes.md', notes)
} else {
  throw new Error(`Unknown command: ${command}`)
}
