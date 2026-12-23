import { cinelite } from './cinelite'
import type { Provider, ProviderId } from './types'
import { vidrift } from './vidrift'

export type { Media, PlayerEvent, Provider, ProviderId } from './types'

/** To add a source: implement `Provider`, list it here and allow its origin in the CSP. */
export const PROVIDERS: Record<ProviderId, Provider> = { vidrift, cinelite }

export const PROVIDER_IDS = Object.keys(PROVIDERS) as ProviderId[]

export const PROVIDER_OPTIONS = PROVIDER_IDS.map((id) => ({ value: id, label: PROVIDERS[id].name }))
