const TAG = /^(\d{4})-(\d{2})-(\d+)$/

/**
 * Releases are tagged yyyy-mm-revision; the revision restarts at 1 each month.
 * `version` is the same release as semver, which the installers require.
 */
export function nextRelease(tags, date) {
  const year = date.getUTCFullYear()
  const month = date.getUTCMonth() + 1
  const prefix = `${year}-${String(month).padStart(2, '0')}`
  const revisions = tags
    .map((tag) => TAG.exec(tag))
    .filter((match) => match && `${match[1]}-${match[2]}` === prefix)
    .map((match) => Number(match[3]))
  const revision = Math.max(0, ...revisions) + 1

  // Android's versionCode is year * 1000000 + month * 1000 + revision.
  if (revision > 999) throw new Error(`More than 999 releases in ${prefix}`)

  return { tag: `${prefix}-${revision}`, version: `${year}.${month}.${revision}` }
}

export function releaseTags(tags) {
  return tags.filter((tag) => TAG.test(tag))
}

export function manifests({ repository, tag, version, notes, date, signature, apkSha256, apkSize }) {
  const base = `https://github.com/${repository}/releases/download/${tag}`
  return {
    desktop: {
      version,
      notes,
      pub_date: date.toISOString(),
      platforms: {
        'windows-x86_64': { signature, url: `${base}/CiraFlix-windows-x64-setup.exe` },
      },
    },
    android: { version, notes, url: `${base}/CiraFlix-android.apk`, sha256: apkSha256, size: apkSize },
  }
}
