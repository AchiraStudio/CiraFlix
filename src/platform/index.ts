/** The only place the frontend talks to Tauri. Everything degrades cleanly in a plain browser. */
import { Channel, invoke, isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import type { Change, Snapshot } from '../library/state'
import type { ThemePref } from '../settings/schema'

export const isAndroid = /Android/i.test(navigator.userAgent)

/** The desktop window has no OS title bar, so the app draws its own. */
export const hasTitleBar = isTauri() && !isAndroid

export interface AppInfo {
  version: string
  os: string
  arch: string
}

/** Resolves to null outside the native shell. */
export async function getAppInfo(): Promise<AppInfo | null> {
  if (!isTauri()) return null
  return invoke<AppInfo>('app_info')
}

export interface UpdateInfo {
  version: string
  notes: string
}

export interface UpdateProgress {
  stage: 'download' | 'confirm' | 'install'
  downloaded: number
  total?: number | null
}

export async function checkForUpdate(): Promise<UpdateInfo | null> {
  if (!isTauri()) return null
  return invoke<UpdateInfo | null>('update_check')
}

export async function installUpdate(onProgress: (progress: UpdateProgress) => void): Promise<void> {
  // Android omits the byte counts on stages that have none.
  const channel = new Channel<Omit<UpdateProgress, 'downloaded'> & { downloaded?: number }>()
  channel.onmessage = (progress) => onProgress({ ...progress, downloaded: progress.downloaded ?? 0 })
  await invoke('update_install', { onProgress: channel })
}

const report = (action: string) => (error: unknown) => console.warn(`Could not ${action}`, error)

/** Keeps native window chrome in step with the app theme. */
export function setNativeTheme(pref: ThemePref): void {
  if (!hasTitleBar) return
  getCurrentWindow()
    .setTheme(pref === 'system' ? null : pref)
    .catch(report('set the window theme'))
}

export const windowControls = {
  minimize: () => void getCurrentWindow().minimize().catch(report('minimize')),
  toggleMaximize: () => void getCurrentWindow().toggleMaximize().catch(report('maximize')),
  close: () => void getCurrentWindow().close().catch(report('close')),
}

/** Calls back with the maximized state now and after every resize. Returns an unsubscribe. */
export function watchMaximized(onChange: (maximized: boolean) => void): () => void {
  const appWindow = getCurrentWindow()
  const read = () => appWindow.isMaximized().then(onChange, report('read the window state'))
  void read()
  const listener = appWindow.onResized(() => void read())
  return () => void listener.then((unlisten) => unlisten())
}

export const hasNativeShell = isTauri()

/** Why a TMDB request failed, as the native side reports it. */
export interface TmdbFailure {
  kind: 'no-token' | 'vault' | 'rejected' | 'not-found' | 'server' | 'offline' | 'invalid' | 'unavailable'
  message: string
  retry: boolean
}

const noShell: TmdbFailure = { kind: 'unavailable', message: 'Browsing works in the installed app.', retry: false }

/** The token is stored and used by the native side and never comes back here. */
export const tmdb = {
  get: <T>(path: string, query: Record<string, string>) =>
    isTauri() ? invoke<T>('tmdb_get', { path, query }) : Promise.reject<T>(noShell),
  status: () => invoke<{ ownToken: boolean; builtIn: boolean }>('tmdb_status'),
  saveToken: (token: string) => invoke<void>('tmdb_save_token', { token }),
  verify: () => invoke<void>('tmdb_verify_token'),
  removeToken: () => invoke<void>('tmdb_remove_token'),
}

/** The SQLite library. A browser preview has none, and keeps changes only until reload. */
export const library = {
  load: (): Promise<Snapshot> =>
    hasNativeShell
      ? invoke('library_load')
      : Promise.resolve({ titles: [], marks: [], progress: [], views: [], collections: [], items: [] }),
  apply: (changes: Change[]): Promise<void> => (hasNativeShell ? invoke('library_apply', { changes }) : Promise.resolve()),
  size: (): Promise<number> => (hasNativeShell ? invoke('library_size') : Promise.resolve(0)),
}

/** Tells the native side whether to refuse new windows. The frames are told through their own name. */
export function setAdBlocking(enabled: boolean): void {
  if (!hasNativeShell) return
  invoke('set_ad_blocking', { enabled }).catch(report('change ad blocking'))
}

/** Makes the desktop window follow the player into and out of full screen. */
export function setWindowFullscreen(fullscreen: boolean): void {
  if (!hasTitleBar) return
  getCurrentWindow().setFullscreen(fullscreen).catch(report('change full screen'))
}
