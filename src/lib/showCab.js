/**
 * Journey first-mile cab UI only (`/journey`, `/journey-detail`, SRP).
 * `/journey?sc=1` turns it on for this session; later journey pages keep that choice.
 * A new `/journey` entry with trip coords and no `sc=1` turns it off again.
 *
 * Does NOT gate `/ride` or `/cab?direct=1` — those are a separate cab-only product.
 */

import { hasRequiredTripParams } from './tripQuery'

const SHOW_CAB_KEY = 'mt:show-cab'

function searchParamsFrom(source) {
  if (source instanceof URLSearchParams) return source
  return new URLSearchParams(source ?? '')
}

function writeShowCab(on) {
  if (typeof sessionStorage === 'undefined') return
  sessionStorage.setItem(SHOW_CAB_KEY, on ? '1' : '0')
}

export function getShowCab() {
  if (typeof sessionStorage === 'undefined') return false
  return sessionStorage.getItem(SHOW_CAB_KEY) === '1'
}

export function persistShowCab(on) {
  writeShowCab(Boolean(on))
  return Boolean(on)
}

/**
 * Sync journey cab visibility from the URL.
 * - `/journey?sc=1` → on
 * - `/journey` with trip coords and no sc=1 → off
 * - other paths (incl. `/ride`) → leave session unchanged
 */
export function captureShowCabFromSearch(pathname, search) {
  if (pathname !== '/journey') return getShowCab()

  const params = searchParamsFrom(search)
  const raw = String(params.get('sc') || params.get('show_cab') || params.get('showcab') || '').trim()
  if (raw === '1') return persistShowCab(true)

  // Bare /journey (Ola callback) must not clear a session already turned on.
  if (!hasRequiredTripParams(search)) return getShowCab()

  // Fresh journey search without sc=1 — hide first-mile cab.
  return persistShowCab(false)
}
