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
      : Promise.resolve({ titles: [], marks: [], progress: [], views: [], collections: [], items: [], notes: [], settings: [] }),
  apply: (changes: Change[]): Promise<void> => (hasNativeShell ? invoke('library_apply', { changes }) : Promise.resolve()),
  size: (): Promise<number> => (hasNativeShell ? invoke('library_size') : Promise.resolve(0)),
}

export interface AccountStatus {
  /** Null when signed out. */
  email: string | null
  name: string | null
  /** A picture address at Google or GitHub. */
  picture: string | null
  /** How they can sign in: email, google, github. */
  providers: string[]
  /** This device's library belongs to the account and syncs. */
  ready: boolean
  localData: boolean
  syncedAt: number | null
  /** Changes not yet sent. */
  waiting: number
}

export interface Device {
  id: string
  /** What the app that signed in called itself. */
  agent: string | null
  created: number
  active: number
  current: boolean
}

/** Accounts live on the native side, which keeps the session. Only the installed app has them. */
export const account = {
  status: () => invoke<AccountStatus>('account_status'),
  providers: () => invoke<{ google: boolean; github: boolean }>('account_providers'),
  signIn: (email: string, password: string, create: boolean) => invoke<AccountStatus>('account_sign_in', { email, password, create }),
  signInWith: (provider: 'google' | 'github') => invoke<AccountStatus>('account_sign_in_with', { provider }),
  /** Puts this device's library in the account: added to it, or replaced by it. */
  start: (replace: boolean) => invoke<AccountStatus>('account_start', { replace }),
  sync: () => invoke<{ changed: boolean; status: AccountStatus }>('account_sync'),
  signOut: (everywhere: boolean, erase: boolean) => invoke<void>('account_sign_out', { everywhere, erase }),
  signOutOthers: () => invoke<void>('account_sign_out_others'),
  sessions: () => invoke<Device[]>('account_sessions'),
  endSession: (id: string) => invoke<void>('account_end_session', { id }),
  changePassword: (password: string) => invoke<void>('account_change_password', { password }),
  delete: () => invoke<void>('account_delete'),
  /** Writes the library to a file and resolves to its path. */
  exportLibrary: () => invoke<string>('account_export'),
}

/** Tells the native side whether to refuse new windows. The frames are told through their own name. */
export function setAdBlocking(enabled: boolean): void {
  if (!hasNativeShell) return
  invoke('set_ad_blocking', { enabled }).catch(report('change ad blocking'))
}

/** A real touch at a point of the page, which also reaches inside the player. Android only. */
export function tapPlayer(x: number, y: number): Promise<void> {
  if (!hasNativeShell || !isAndroid) return Promise.resolve()
  const scale = window.devicePixelRatio
  return invoke<void>('player_tap', { x: x * scale, y: y * scale }).catch(report('tap the player'))
}

/** Makes the desktop window follow the player into and out of full screen. */
export function setWindowFullscreen(fullscreen: boolean): void {
  if (!hasTitleBar) return
  getCurrentWindow().setFullscreen(fullscreen).catch(report('change full screen'))
}
