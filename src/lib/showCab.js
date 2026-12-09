/**
 * First-mile cab / Ola is on by default (live).
 * `/journey?sc=0` turns it off for this session if needed.
 * `/journey?sc=1` keeps it on. Bare Ola callback `/journey` does not clear the session.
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
  if (typeof sessionStorage === 'undefined') return true
  const raw = sessionStorage.getItem(SHOW_CAB_KEY)
  if (raw == null) return true
  return raw === '1'
}

export function persistShowCab(on) {
  writeShowCab(Boolean(on))
  return Boolean(on)
}

export function captureShowCabFromSearch(pathname, search) {
  if (pathname !== '/journey') return getShowCab()

  const params = searchParamsFrom(search)
  const raw = String(params.get('sc') || params.get('show_cab') || params.get('showcab') || '').trim()
  if (raw === '0') return persistShowCab(false)
  if (raw === '1') return persistShowCab(true)

  // Bare /journey (Ola callback) must not clear a session already set.
  if (!hasRequiredTripParams(search)) return getShowCab()

  return persistShowCab(true)
}
