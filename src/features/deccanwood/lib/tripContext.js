const TRIP_KEY = 'dw:trip:v1'

function firstParam(params, keys) {
  for (const key of keys) {
    const value = params.get(key)
    if (value != null && String(value).trim() !== '') return String(value).trim()
  }
  return ''
}

function parseCoord(value) {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function isValidLat(value) {
  return value != null && value >= -90 && value <= 90
}

function isValidLon(value) {
  return value != null && value >= -180 && value <= 180
}

function emptyTrip() {
  return {
    fromLat: null,
    fromLon: null,
    toLat: null,
    toLon: null,
    from: '',
    to: '',
  }
}

function readStoredTrip() {
  if (typeof sessionStorage === 'undefined') return emptyTrip()
  try {
    const raw = sessionStorage.getItem(TRIP_KEY)
    if (!raw) return emptyTrip()
    const parsed = JSON.parse(raw)
    return { ...emptyTrip(), ...(parsed && typeof parsed === 'object' ? parsed : {}) }
  } catch {
    return emptyTrip()
  }
}

function writeStoredTrip(trip) {
  if (typeof sessionStorage === 'undefined') return trip
  try {
    sessionStorage.setItem(TRIP_KEY, JSON.stringify(trip))
  } catch {
    /* ignore quota / private mode */
  }
  return trip
}

/** Capture optional pickup/drop coords from the Deccanwood entry URL. */
export function captureDeccanwoodTripFromSearch(search = '') {
  const raw = String(search || '')
  const params = new URLSearchParams(raw.startsWith('?') ? raw.slice(1) : raw)
  const prev = readStoredTrip()
  const fromLat = parseCoord(firstParam(params, ['from_lat', 'fromLat']))
  const fromLon = parseCoord(firstParam(params, ['from_lon', 'fromLon', 'fromLng']))
  const toLat = parseCoord(firstParam(params, ['to_lat', 'toLat']))
  const toLon = parseCoord(firstParam(params, ['to_lon', 'toLon', 'toLng']))
  const from = firstParam(params, ['from', 'fromPlace'])
  const to = firstParam(params, ['to', 'toPlace'])

  const next = { ...prev }
  if (isValidLat(fromLat) && isValidLon(fromLon)) {
    next.fromLat = fromLat
    next.fromLon = fromLon
  }
  if (isValidLat(toLat) && isValidLon(toLon)) {
    next.toLat = toLat
    next.toLon = toLon
  }
  if (from) next.from = from
  if (to) next.to = to
  return writeStoredTrip(next)
}

export function loadDeccanwoodTrip() {
  return readStoredTrip()
}

export function hasUserTripCoords(trip = loadDeccanwoodTrip()) {
  return isValidLat(trip?.fromLat) && isValidLon(trip?.fromLon)
}
