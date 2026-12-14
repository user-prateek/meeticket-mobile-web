/**
 * Journey first-mile cab UI only (`/journey`, `/journey-detail`, SRP).
 * Only for product `mode=3` (multi). Modes 1 (metro) and 2 (TGSRTC) ignore `sc=1`.
 * `/journey?mode=3&sc=1` turns it on; a new `/journey` entry without that clears it.
 *
 * Does NOT gate `/ride` or `/cab?direct=1` — those are a separate cab-only product.
 */

import { JOURNEY_MODE, parseJourneyMode } from '../constants/journeyMode'
import { getCapturedJourneyMode, hasRequiredTripParams } from './tripQuery'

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

function lastQueryValue(params, key) {
  const all = params.getAll(key)
  if (!all.length) return null
  return all[all.length - 1]
}

function journeyModeFromSearch(search) {
  const params = searchParamsFrom(search)
  // Prefer last `mode` when duplicated (e.g. …&mode=3&mode=2).
  const raw = lastQueryValue(params, 'mode')
  if (raw != null && raw !== '') return parseJourneyMode(raw)
  return parseJourneyMode(getCapturedJourneyMode())
}

/** First-mile cab is allowed only in multi mode (3). */
export function isShowCabAllowedForMode(mode) {
  return parseJourneyMode(mode) === JOURNEY_MODE.MULTI
}

/**
 * Sync journey cab visibility from the URL.
 * - mode 1 or 2 → always off (ignore sc=1)
 * - mode 3 + sc=1 → on
 * - mode 3 + trip coords without sc=1 → off
 * - other paths (incl. `/ride`) → leave session unchanged
 */
export function captureShowCabFromSearch(pathname, search) {
  if (pathname !== '/journey') return getShowCab()

  const mode = journeyModeFromSearch(search)
  if (!isShowCabAllowedForMode(mode)) {
    return persistShowCab(false)
  }

  const params = searchParamsFrom(search)
  const raw = String(params.get('sc') || params.get('show_cab') || params.get('showcab') || '').trim()
  if (raw === '1') return persistShowCab(true)

  // Bare /journey (Ola callback) must not clear a session already turned on.
  if (!hasRequiredTripParams(search)) return getShowCab()

  // Fresh multi journey without sc=1 — hide first-mile cab.
  return persistShowCab(false)
}
