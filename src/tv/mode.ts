/** Whether the app is being driven from a sofa with a remote. */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { isAndroid } from '../platform'
import { useSettings } from '../settings/store'

// Cheap boxes often claim a touchscreen and a phone's name, so a remote that
// has actually been used counts too, and is remembered.
export const useRemoteSeen = create<{ seen: boolean }>()(persist<{ seen: boolean }>(() => ({ seen: false }), { name: 'ciraflix.remote' }))

const looksLikeTv = isAndroid && (/TV|AFT|BRAVIA|MXQ/i.test(navigator.userAgent) || window.matchMedia('(pointer: none)').matches)

const resolve = (pref: 'auto' | 'on' | 'off', seen: boolean) => pref === 'on' || (pref === 'auto' && (looksLikeTv || seen))

export const useTvMode = () => {
  const pref = useSettings((s) => s.tvMode)
  const seen = useRemoteSeen((s) => s.seen)
  return resolve(pref, seen)
}

/** For code outside React. */
export const isTvMode = () => resolve(useSettings.getState().tvMode, useRemoteSeen.getState().seen)
